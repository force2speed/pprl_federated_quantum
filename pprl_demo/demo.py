#!/usr/bin/env python
# demo.py
import argparse
import random
import hashlib
import unicodedata
from collections import defaultdict
from pathlib import Path

import pandas as pd
from pybloom_live import BloomFilter


# Demo dataset options. Prefer the newer schema (`patients.csv`) if present.
DATA_CSV_OPTIONS = [
    Path(__file__).parent / "data" / "patients.csv",
    Path(__file__).parent.parent / "data" / "patients_with_pii.csv",
]


def _strip_accents(s: str) -> str:
    """Convert accented Unicode to ASCII-ish (best-effort) for stable comparison."""
    if not s:
        return ""
    s = unicodedata.normalize("NFKD", str(s))
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return s


def _normalize_text(s: str) -> str:
    s = _strip_accents(s)
    s = s.upper().strip()
    # Collapse internal whitespace and remove common punctuation.
    s = " ".join(s.split())
    for ch in [",", ".", "-", "(", ")", "/"]:
        s = s.replace(ch, " ")
    s = "".join(s.split())
    return s


def _normalize_date(d: str) -> str:
    if not d or str(d).strip() == "":
        return ""
    # Expect YYYY-MM-DD in the dataset; keep stable formatting.
    d = str(d).strip()
    return d


def _normalize_zip(z: str) -> str:
    if not z or str(z).strip() == "":
        return ""
    z = str(z).strip()
    # Keep digits only for blocking/similarity.
    digits = "".join(ch for ch in z if ch.isdigit())
    return digits[:10]


def _trigrams(s: str) -> list[str]:
    s = _normalize_text(s)
    if not s:
        return []
    if len(s) < 3:
        return [s]
    return [s[i : i + 3] for i in range(0, len(s) - 2)]


def _hmac_sha256(secret: str, value: str) -> str:
    # Simple salted hash for demo purposes. In real deployments use a proper keyed HMAC.
    # This is still one-way and prevents other hospitals from recovering identity without the secret.
    payload = f"{secret}|{value}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _name_token_set(secret: str, first: str, last: str) -> set[str]:
    # Use FIRST+LAST to get a better "fingerprint" under typos.
    full = f"{first} {last}".strip()
    toks = _trigrams(full)
    return {_hmac_sha256(secret, f"NAME_TRIGRAM|{t}") for t in toks}


def _first_token_set(secret: str, first: str) -> set[str]:
    toks = _trigrams(str(first))
    return {_hmac_sha256(secret, f"FIRST_TRIGRAM|{t}") for t in toks}


def _text_token_set(secret: str, value: str, prefix: str) -> set[str]:
    # Generic token set for non-name text fields (MAIDEN, CITY, COUNTY, STATE, etc.)
    v = _normalize_text(value)
    toks = _trigrams(v) if len(v) >= 3 else ([v] if v else [])
    return {_hmac_sha256(secret, f"{prefix}|{t}") for t in toks}


def _jaccard_sim(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a.intersection(b))
    union = len(a.union(b))
    return (inter / union) if union > 0 else 0.0


def _blocking_token(secret: str, dob: str) -> str:
    # Blocking should be robust to name/formatting typos.
    # For the demo we rely primarily on DOB (we do not intentionally noise it).
    return _hmac_sha256(secret, f"BLOCK_DOB|{_normalize_date(dob)}")


def _soundex(s: str) -> str:
    """
    Basic Soundex implementation (no external deps).
    Produces a 4-character code: first letter + 3 digits (0-padded).
    """
    s = _strip_accents(s).upper()
    # Keep letters only.
    letters = "".join(ch for ch in s if "A" <= ch <= "Z")
    if not letters:
        return ""

    first_letter = letters[0]
    mapping = {
        "B": "1",
        "F": "1",
        "P": "1",
        "V": "1",
        "C": "2",
        "G": "2",
        "J": "2",
        "K": "2",
        "Q": "2",
        "S": "2",
        "X": "2",
        "Z": "2",
        "D": "3",
        "T": "3",
        "L": "4",
        "M": "5",
        "N": "5",
        "R": "6",
    }

    def code_for(ch: str) -> str:
        # Vowels and separators map to "0" and are removed in compression.
        return mapping.get(ch, "0")

    # Convert letters to codes, then remove consecutive duplicates and zeros.
    codes = [code_for(ch) for ch in letters]
    filtered = []
    prev = None
    for c in codes:
        if c == prev:
            continue
        prev = c
        if c != "0":
            filtered.append(c)

    sndx = first_letter + "".join(filtered)
    sndx = (sndx + "0000")[:4]
    return sndx


def _blocking_token_zip_first_soundex(secret: str, zip_code: str, first: str) -> str:
    # Pass 2 blocking: hashed ZIP + phonetic code for FIRST.
    return _hmac_sha256(
        secret,
        f"BLOCK_ZIP_SOUNDEX|ZIP={_normalize_zip(zip_code)}|SNDX={_soundex(first)}",
    )


def _blocking_token_soundex_first_last(secret: str, first: str, last: str) -> str:
    # Pass 2 dynamic blocking when ZIP is missing: hashed phonetic codes for FIRST+LAST.
    return _hmac_sha256(
        secret,
        f"BLOCK_SOUNDEX_FL|SNDX1={_soundex(first)}|SNDX2={_soundex(last)}",
    )


def _simulate_hospitals(
    df: pd.DataFrame,
    id_col: str,
    overlap_frac: float = 0.35,
    seed: int = 1,
    noise_rate: float = 0.12,
) -> tuple[pd.DataFrame, pd.DataFrame, set[str]]:
    """
    Create Hospital A and Hospital B splits with controlled overlap (ground truth).
    - Shared patients appear in both A and B with noisy identifiers (typos/format noise).
    - Non-shared patients are disjoint between A and B (so false matches are meaningful).
    """
    rng = random.Random(seed)
    ids = df[id_col].astype(str).tolist()
    rng.shuffle(ids)
    n_shared = max(1, int(len(ids) * overlap_frac))
    shared_ids = set(ids[:n_shared])
    remaining = ids[n_shared:]
    rng.shuffle(remaining)
    half = len(remaining) // 2
    a_unique_ids = set(remaining[:half])
    b_unique_ids = set(remaining[half:])

    a_df = df[df[id_col].astype(str).isin(shared_ids | a_unique_ids)].copy()
    b_df = df[df[id_col].astype(str).isin(shared_ids | b_unique_ids)].copy()

    # Apply noise only to shared records in B to simulate "same patient typed differently".
    shared_mask_b = b_df[id_col].astype(str).isin(shared_ids)

    def maybe_typo(s: str) -> str:
        if rng.random() >= noise_rate or not s or str(s).strip() == "":
            return s
        s = str(s)
        if len(s) < 3:
            return s
        i = rng.randint(0, len(s) - 2)
        # Simple adjacent transposition.
        return s[:i] + s[i + 1] + s[i] + s[i + 2 :]

    for col in ["FIRST", "LAST", "MAIDEN", "CITY", "COUNTY", "STATE"]:
        if col in b_df.columns:
            b_df.loc[shared_mask_b, col] = b_df.loc[shared_mask_b, col].apply(maybe_typo)

    if "ZIP" in b_df.columns:
        # Drop last digit sometimes (common address normalization mismatch).
        def maybe_zip(z: str) -> str:
            if rng.random() >= noise_rate or not z or str(z).strip() == "":
                return z
            digits = "".join(ch for ch in str(z) if ch.isdigit())
            if len(digits) < 2:
                return z
            return digits[:-1]

        b_df.loc[shared_mask_b, "ZIP"] = b_df.loc[shared_mask_b, "ZIP"].apply(maybe_zip)

    return a_df.reset_index(drop=True), b_df.reset_index(drop=True), shared_ids


def _match_privacy_preserving(
    hospital_a: pd.DataFrame,
    hospital_b: pd.DataFrame,
    id_col: str,
    secret: str,
    decision_threshold: float = 62.0,
    margin_of_victory: float = 0.05,
    tier2_threshold: float = 80.0,
    tier2_margin_of_victory: float = 0.15,
    first_veto_threshold: float = 0.20,
):
    """
    Privacy-preserving demo:
    - Hospitals convert identity fields into hashed token sets (no raw values are returned).
    - Candidate blocking uses a Bloom filter over hashed tokens.
    - Refinement uses Jaccard similarity between hashed name trigram token sets.
    """
    # Required columns for this demo.
    required_cols = ["FIRST", "LAST"]
    for c in required_cols:
        if c not in hospital_a.columns or c not in hospital_b.columns:
            raise ValueError(f"Missing required column `{c}` in dataset.")

    # Optional fields.
    has_dob = "BIRTHDATE" in hospital_a.columns and "BIRTHDATE" in hospital_b.columns
    has_zip = "ZIP" in hospital_a.columns and "ZIP" in hospital_b.columns
    has_state = "STATE" in hospital_a.columns and "STATE" in hospital_b.columns
    has_city = "CITY" in hospital_a.columns and "CITY" in hospital_b.columns
    has_county = "COUNTY" in hospital_a.columns and "COUNTY" in hospital_b.columns
    has_maiden = "MAIDEN" in hospital_a.columns and "MAIDEN" in hospital_b.columns

    # Prepare hashed token sets for Hospital B once.
    b_name_tokens: list[set[str]] = []
    b_first_tokens: list[set[str]] = []
    b_maiden_tokens: list[set[str]] = []
    b_city_tokens: list[set[str]] = []
    b_county_tokens: list[set[str]] = []
    b_state_tokens: list[set[str]] = []
    b_maiden_present: list[bool] = []
    b_city_present: list[bool] = []
    b_county_present: list[bool] = []
    b_state_present: list[bool] = []
    b_dob_token = []
    b_dob_present: list[bool] = []
    b_zip_token = []
    b_zip_present: list[bool] = []
    b_block_dob_token = []
    b_block_zip_first_token = []
    b_block_soundex_fl_token = []

    for _, row in hospital_b.iterrows():
        first = row.get("FIRST", "")
        last = row.get("LAST", "")
        b_name_tokens.append(_name_token_set(secret, str(first), str(last)))
        b_first_tokens.append(_first_token_set(secret, str(first)))

        maiden_val = row.get("MAIDEN", "") if has_maiden else ""
        city_val = row.get("CITY", "") if has_city else ""
        county_val = row.get("COUNTY", "") if has_county else ""
        state_val = row.get("STATE", "") if has_state else ""

        maiden_norm = _normalize_text(maiden_val)
        city_norm = _normalize_text(city_val)
        county_norm = _normalize_text(county_val)
        state_norm = _normalize_text(state_val)

        b_maiden_present.append(has_maiden and len(maiden_norm) > 0)
        b_city_present.append(has_city and len(city_norm) > 0)
        b_county_present.append(has_county and len(county_norm) > 0)
        b_state_present.append(has_state and len(state_norm) > 0)

        b_maiden_tokens.append(_text_token_set(secret, maiden_val, "MAIDEN_TRIGRAM") if (has_maiden and len(maiden_norm) > 0) else set())
        b_city_tokens.append(_text_token_set(secret, city_val, "CITY_TRIGRAM") if (has_city and len(city_norm) > 0) else set())
        b_county_tokens.append(_text_token_set(secret, county_val, "COUNTY_TRIGRAM") if (has_county and len(county_norm) > 0) else set())
        b_state_tokens.append(_text_token_set(secret, state_val, "STATE_TRIGRAM") if (has_state and len(state_norm) > 0) else set())

        if has_dob:
            dob_norm = _normalize_date(row.get("BIRTHDATE", ""))
            b_dob_present.append(len(dob_norm) > 0)
            b_dob_token.append(_hmac_sha256(secret, f"DOB|{dob_norm}"))
        else:
            b_dob_present.append(False)
            b_dob_token.append("")

        if has_zip:
            zip_norm = _normalize_zip(row.get("ZIP", ""))
            b_zip_present.append(len(zip_norm) > 0)
            b_zip_token.append(_hmac_sha256(secret, f"ZIP|{zip_norm}"))
        else:
            b_zip_present.append(False)
            b_zip_token.append("")

        dob_for_block = row.get("BIRTHDATE", "") if has_dob else ""
        b_block_dob_token.append(_blocking_token(secret, str(dob_for_block)))

        zip_for_block = row.get("ZIP", "") if has_zip else ""
        zip_norm = _normalize_zip(str(zip_for_block)) if has_zip else ""
        if has_zip and len(zip_norm) > 0:
            b_block_zip_first_token.append(
                _blocking_token_zip_first_soundex(secret, str(zip_for_block), str(first))
            )
            b_block_soundex_fl_token.append("")
        else:
            b_block_zip_first_token.append("")
            b_block_soundex_fl_token.append(
                _blocking_token_soundex_first_last(secret, str(first), str(last))
            )

    # Multi-pass blocking buckets (Pass 1: DOB, Pass 2 dynamic on ZIP presence).
    b_bucket_dob = defaultdict(list)
    b_bucket_zip_first = defaultdict(list)
    b_bucket_soundex_fl = defaultdict(list)
    for idx, bt1 in enumerate(b_block_dob_token):
        b_bucket_dob[bt1].append(idx)
    for idx, bt2 in enumerate(b_block_zip_first_token):
        if bt2:
            b_bucket_zip_first[bt2].append(idx)
    for idx, bt3 in enumerate(b_block_soundex_fl_token):
        if bt3:
            b_bucket_soundex_fl[bt3].append(idx)

    bf_dob = BloomFilter(capacity=max(10000, len(hospital_b) * 2), error_rate=0.01)
    for bt1 in b_bucket_dob.keys():
        bf_dob.add(bt1)

    bf_zip_first = BloomFilter(capacity=max(10000, len(hospital_b) * 2), error_rate=0.01)
    for bt2 in b_bucket_zip_first.keys():
        bf_zip_first.add(bt2)

    bf_soundex_fl = BloomFilter(capacity=max(10000, len(hospital_b) * 2), error_rate=0.01)
    for bt3 in b_bucket_soundex_fl.keys():
        bf_soundex_fl.add(bt3)

    matches = []
    margin_abs = (margin_of_victory * 100.0) if margin_of_victory <= 1.0 else margin_of_victory
    tier2_margin_abs = (
        (tier2_margin_of_victory * 100.0) if tier2_margin_of_victory <= 1.0 else tier2_margin_of_victory
    )
    first_veto_threshold_01 = first_veto_threshold
    for _, a_row in hospital_a.iterrows():
        a_id = str(a_row[id_col])

        a_last = str(a_row.get("LAST", ""))
        a_first = str(a_row.get("FIRST", ""))
        a_zip = a_row.get("ZIP", "") if has_zip else ""
        a_dob = a_row.get("BIRTHDATE", "") if has_dob else ""

        a_maiden_tok = _text_token_set(secret, a_row.get("MAIDEN", ""), "MAIDEN_TRIGRAM") if has_maiden else set()
        a_city_tok = _text_token_set(secret, a_row.get("CITY", ""), "CITY_TRIGRAM") if has_city else set()
        a_county_tok = _text_token_set(secret, a_row.get("COUNTY", ""), "COUNTY_TRIGRAM") if has_county else set()
        a_state_tok = _text_token_set(secret, a_row.get("STATE", ""), "STATE_TRIGRAM") if has_state else set()

        candidate_idx_set = set()

        # Pass 1: DOB blocking.
        if has_dob:
            a_block_dob = _blocking_token(secret, str(a_dob))
            if a_block_dob in bf_dob:
                candidate_idx_set.update(b_bucket_dob.get(a_block_dob, []))

        # Pass 2 dynamic blocking:
        # - if ZIP present: ZIP + Soundex(FIRST)
        # - if ZIP missing: Soundex(FIRST) + Soundex(LAST)
        if has_zip:
            zip_norm = _normalize_zip(str(a_zip))
            if len(zip_norm) > 0:
                a_block_zip_first = _blocking_token_zip_first_soundex(secret, str(a_zip), str(a_first))
                if a_block_zip_first in bf_zip_first:
                    candidate_idx_set.update(b_bucket_zip_first.get(a_block_zip_first, []))
            else:
                a_block_soundex_fl = _blocking_token_soundex_first_last(secret, str(a_first), str(a_last))
                if a_block_soundex_fl in bf_soundex_fl:
                    candidate_idx_set.update(b_bucket_soundex_fl.get(a_block_soundex_fl, []))

        if not candidate_idx_set:
            continue

        candidate_idxs = list(candidate_idx_set)

        a_name_set = _name_token_set(secret, a_first, a_last)
        a_first_tokens = _first_token_set(secret, a_first)
        a_dob_norm = _normalize_date(a_dob) if has_dob else ""
        a_dob_present = has_dob and len(a_dob_norm) > 0
        a_dob_tok = _hmac_sha256(secret, f"DOB|{a_dob_norm}") if has_dob else ""

        a_zip_norm = _normalize_zip(a_zip) if has_zip else ""
        a_zip_present = has_zip and len(a_zip_norm) > 0
        a_zip_tok = _hmac_sha256(secret, f"ZIP|{a_zip_norm}") if has_zip else ""

        a_maiden_present = has_maiden and len(_normalize_text(a_row.get("MAIDEN", ""))) > 0
        a_city_present = has_city and len(_normalize_text(a_row.get("CITY", ""))) > 0
        a_county_present = has_county and len(_normalize_text(a_row.get("COUNTY", ""))) > 0
        a_state_present = has_state and len(_normalize_text(a_row.get("STATE", ""))) > 0

        name_available = len(a_name_set) > 0

        top1 = None  # (score, b_id, dob_match)
        top2 = None  # (score, b_id, dob_match)
        weights = {
            "name": 0.50,
            "maiden": 0.10,
            "dob": 0.25,
            "zip": 0.10,
            "location": 0.05,
        }
        for bi in candidate_idxs:
            # Similarity computations are guarded by "availability" so missing fields never
            # accidentally contribute 0 (or match when both are empty).
            name_sim = _jaccard_sim(a_name_set, b_name_tokens[bi])
            name_avail = name_available and len(b_name_tokens[bi]) > 0

            # Anti-twin veto: if FIRST-name similarity is too low, reject this candidate.
            # This prevents DOB/last-only collisions from producing risky false merges.
            a_first_present = len(_normalize_text(a_first)) > 0
            b_first_present = len(b_first_tokens[bi]) > 0
            if a_first_present and b_first_present:
                first_sim = _jaccard_sim(a_first_tokens, b_first_tokens[bi])
                if first_sim < first_veto_threshold_01:
                    continue

            dob_available = a_dob_present and b_dob_present[bi]
            dob_match = 1.0 if (dob_available and b_dob_token[bi] == a_dob_tok) else 0.0

            zip_available = a_zip_present and b_zip_present[bi]
            zip_match = 1.0 if (zip_available and b_zip_token[bi] == a_zip_tok) else 0.0

            maiden_available = has_maiden and a_maiden_present and b_maiden_present[bi]
            maiden_sim = _jaccard_sim(a_maiden_tok, b_maiden_tokens[bi]) if maiden_available else 0.0

            # Location blend: average only over fields that exist on both sides.
            location_sims = []
            if has_state and a_state_present and b_state_present[bi]:
                location_sims.append(_jaccard_sim(a_state_tok, b_state_tokens[bi]))
            if has_city and a_city_present and b_city_present[bi]:
                location_sims.append(_jaccard_sim(a_city_tok, b_city_tokens[bi]))
            if has_county and a_county_present and b_county_present[bi]:
                location_sims.append(_jaccard_sim(a_county_tok, b_county_tokens[bi]))

            location_available = len(location_sims) > 0
            location_sim = sum(location_sims) / len(location_sims) if location_sims else 0.0

            available_weights = []
            weighted_sum = 0.0
            if name_avail:
                available_weights.append(weights["name"])
                weighted_sum += weights["name"] * name_sim
            if maiden_available:
                available_weights.append(weights["maiden"])
                weighted_sum += weights["maiden"] * maiden_sim
            if dob_available:
                available_weights.append(weights["dob"])
                weighted_sum += weights["dob"] * dob_match
            if zip_available:
                available_weights.append(weights["zip"])
                weighted_sum += weights["zip"] * zip_match
            if location_available:
                available_weights.append(weights["location"])
                weighted_sum += weights["location"] * location_sim

            total_w = sum(available_weights)
            if total_w <= 0:
                score = 0.0
            else:
                # Reallocate missing weights proportionally.
                score = 100.0 * (weighted_sum / total_w)

            b_id = str(hospital_b.iloc[bi][id_col])

            if top1 is None or score > top1[0]:
                top2 = top1
                top1 = (score, b_id, dob_match)
            elif top2 is None or score > top2[0]:
                top2 = (score, b_id, dob_match)

        if top1 is None:
            continue

        # Tiered ambiguity rejection + tiered thresholding:
        # If DOB contributed (dob_match==1), use standard threshold/margin.
        # If DOB did not contribute (dob_match==0), require stronger evidence.
        dob_contributed = top1[2] > 0
        tier_threshold = decision_threshold if dob_contributed else tier2_threshold
        tier_margin_abs = margin_abs if dob_contributed else tier2_margin_abs

        if top2 is not None and (top1[0] - top2[0]) < tier_margin_abs:
            continue

        if top1[0] >= tier_threshold:
            matches.append((a_id, top1[1], float(top1[0])))

    return matches


def _evaluate_links(hospital_a: pd.DataFrame, hospital_b: pd.DataFrame, matches: list[tuple[str, str, float]], id_col: str, shared_ids: set[str]):
    # Build lookup from A_id -> (B_id, score) for the strongest match per A_id.
    best_by_a = {}
    for a_id, b_id, score in matches:
        if a_id not in best_by_a or score > best_by_a[a_id][1]:
            best_by_a[a_id] = (b_id, score)

    tp = fp = 0
    false_negatives = []
    false_positives = []

    # For FP details: map B records by their id.
    b_by_id = {str(row[id_col]): row for _, row in hospital_b.iterrows()}

    # Precision/recall are computed only relative to the shared ground truth.
    true_shared_ids_a = {str(r[id_col]) for _, r in hospital_a.iterrows() if str(r[id_col]) in shared_ids}

    for _, a_row in hospital_a.iterrows():
        a_id = str(a_row[id_col])
        predicted = best_by_a.get(a_id)
        is_true = a_id in shared_ids

        if not is_true:
            # We predicted something for a non-shared patient => false positive.
            if predicted is not None:
                fp += 1
                pred_b_id, pred_score = predicted
                b_row = b_by_id.get(str(pred_b_id))
                false_positives.append(
                    {
                        "A_id": a_id,
                        "A_FIRST": a_row.get("FIRST", ""),
                        "A_LAST": a_row.get("LAST", ""),
                        "A_MAIDEN": a_row.get("MAIDEN", ""),
                        "A_BIRTHDATE": a_row.get("BIRTHDATE", ""),
                        "A_ZIP": a_row.get("ZIP", ""),
                        "A_CITY": a_row.get("CITY", ""),
                        "A_COUNTY": a_row.get("COUNTY", ""),
                        "A_STATE": a_row.get("STATE", ""),
                        "Predicted_B_id": str(pred_b_id),
                        "Predicted_Score": pred_score,
                        "B_FIRST": b_row.get("FIRST", "") if b_row is not None else "",
                        "B_LAST": b_row.get("LAST", "") if b_row is not None else "",
                        "B_MAIDEN": b_row.get("MAIDEN", "") if b_row is not None else "",
                        "B_BIRTHDATE": b_row.get("BIRTHDATE", "") if b_row is not None else "",
                        "B_ZIP": b_row.get("ZIP", "") if b_row is not None else "",
                        "B_CITY": b_row.get("CITY", "") if b_row is not None else "",
                        "B_COUNTY": b_row.get("COUNTY", "") if b_row is not None else "",
                        "B_STATE": b_row.get("STATE", "") if b_row is not None else "",
                    }
                )
            continue

        # is_true == True: this is a true patient that should be linked to itself in B.
        if predicted is None:
            false_negatives.append(
                {
                    "A_id": a_id,
                    "FIRST": a_row.get("FIRST", ""),
                    "LAST": a_row.get("LAST", ""),
                    "MAIDEN": a_row.get("MAIDEN", ""),
                    "BIRTHDATE": a_row.get("BIRTHDATE", ""),
                    "ZIP": a_row.get("ZIP", ""),
                    "CITY": a_row.get("CITY", ""),
                    "STATE": a_row.get("STATE", ""),
                    "COUNTY": a_row.get("COUNTY", ""),
                    "Predicted_B_id": None,
                    "Score": None,
                }
            )
            continue

        pred_b_id, pred_score = predicted
        if pred_b_id == a_id:
            tp += 1
        else:
            # Wrong link for a true patient => both FP (harms precision) and FN (misses the correct link).
            fp += 1
            false_negatives.append(
                {
                    "A_id": a_id,
                    "FIRST": a_row.get("FIRST", ""),
                    "LAST": a_row.get("LAST", ""),
                    "MAIDEN": a_row.get("MAIDEN", ""),
                    "BIRTHDATE": a_row.get("BIRTHDATE", ""),
                    "ZIP": a_row.get("ZIP", ""),
                    "CITY": a_row.get("CITY", ""),
                    "STATE": a_row.get("STATE", ""),
                    "COUNTY": a_row.get("COUNTY", ""),
                    "Predicted_B_id": pred_b_id,
                    "Score": pred_score,
                }
            )

    fn = len(true_shared_ids_a) - tp
    precision = (tp / (tp + fp)) if (tp + fp) > 0 else 0.0
    recall = (tp / (tp + fn)) if (tp + fn) > 0 else 0.0
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "precision": precision,
        "recall": recall,
        "false_negatives": false_negatives,
        "false_positives": false_positives,
    }


def main():
    parser = argparse.ArgumentParser(description="Privacy-preserving demo record linkage")
    parser.add_argument("--data", type=str, default=None, help="Path to CSV dataset to use")
    parser.add_argument("--noise-rate", type=float, default=0.12, help="Noise/typo rate for Hospital B")
    parser.add_argument("--overlap-frac", type=float, default=0.35, help="Fraction of shared patients")
    parser.add_argument("--threshold", type=float, default=62.0, help="Decision threshold for matches")
    parser.add_argument("--margin", type=float, default=0.05, help="Top-1 vs Top-2 margin (0-1 means fraction of 100 score)")
    parser.add_argument("--tier2-threshold", type=float, default=80.0, help="Threshold when DOB did not contribute (score scale 0-100)")
    parser.add_argument(
        "--tier2-margin",
        type=float,
        default=0.15,
        help="Top-1 vs Top-2 margin when DOB did not contribute (0-1 means fraction of 100 score)",
    )
    parser.add_argument("--seed", type=int, default=1, help="Random seed for simulation split")
    args = parser.parse_args()

    data_csv = None
    if args.data:
        data_csv = Path(args.data)
        if not data_csv.exists():
            raise FileNotFoundError(f"Dataset not found: {data_csv}")
    else:
        for opt in DATA_CSV_OPTIONS:
            if opt.exists():
                data_csv = opt
                break
    if data_csv is None:
        raise FileNotFoundError("Could not find any dataset. Looked for: " + ", ".join(str(p) for p in DATA_CSV_OPTIONS))

    df = pd.read_csv(data_csv)

    # Support both schemas: old demo used `patient_id`; new dataset uses `Id`.
    if "patient_id" in df.columns:
        id_col = "patient_id"
    elif "Id" in df.columns:
        id_col = "Id"
    else:
        raise ValueError(f"Could not find patient id column. Found columns: {list(df.columns)[:20]}")

    # Basic sanity.
    for col in ["FIRST", "LAST", "BIRTHDATE", "ZIP", "STATE"]:
        if col in df.columns:
            df[col] = df[col].astype(str).fillna("")

    # Simulate cross-hospital overlap.
    a, b, shared_ids = _simulate_hospitals(
        df, id_col=id_col, overlap_frac=args.overlap_frac, seed=args.seed, noise_rate=args.noise_rate
    )

    # Shared secret used for hashing. In real multi-hospital deployments, this comes from a secure key management process.
    secret = "demo-shared-secret-change-me"

    matches = _match_privacy_preserving(
        hospital_a=a,
        hospital_b=b,
        id_col=id_col,
        secret=secret,
        decision_threshold=args.threshold,
        margin_of_victory=args.margin,
        tier2_threshold=args.tier2_threshold,
        tier2_margin_of_victory=args.tier2_margin,
    )

    metrics = _evaluate_links(a, b, matches, id_col=id_col, shared_ids=shared_ids)
    print(f"Dataset: {data_csv.name} | A rows: {len(a)} | B rows: {len(b)} | Shared patients: {len(shared_ids)}")
    print(f"Matches found: {len(matches)}")
    print(f"Metrics: precision={metrics['precision']:.3f} recall={metrics['recall']:.3f} tp={metrics['tp']} fp={metrics['fp']} fn={metrics['fn']}")

    if metrics.get("false_positives"):
        print("\nFalse positives (incorrect merges):")
        for row in metrics["false_positives"][:10]:
            print(
                "A: "
                f"{row['A_FIRST']} {row['A_LAST']} | DOB={row['A_BIRTHDATE']} | ZIP={row['A_ZIP']} | State={row['A_STATE']} | City={row['A_CITY']} | County={row['A_COUNTY']}"
            )
            print(
                "B: "
                f"{row['B_FIRST']} {row['B_LAST']} | DOB={row['B_BIRTHDATE']} | ZIP={row['B_ZIP']} | State={row['B_STATE']} | City={row['B_CITY']} | County={row['B_COUNTY']}"
            )
            print(f"Score={row['Predicted_Score']} | A_id={row['A_id']} -> Predicted_B_id={row['Predicted_B_id']}")

    if metrics.get("false_negatives"):
        print("\nFalse negatives (remaining missed true links):")
        for row in metrics["false_negatives"][:20]:
            print(
                f"A_id={row['A_id']} | {row['FIRST']} {row['LAST']} | DOB={row['BIRTHDATE']} | ZIP={row['ZIP']} "
                f"| PredB={row['Predicted_B_id']} | Score={row['Score']}"
            )

    for a_id, b_id, score in matches[:15]:
        print(f"A({a_id}) -> B({b_id}) score={score:.1f}")


if __name__ == "__main__":
    main()