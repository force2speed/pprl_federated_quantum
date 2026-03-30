import argparse
import json
import os
import random
import sys
import time
from typing import Any, Dict, List, Optional, Tuple

import requests


def _post_with_retries(
    url: str, payload: Any, timeout: int = 10, max_attempts: int = 5, backoff_base: float = 0.5
) -> Optional[requests.Response]:
    """POST JSON to `url` with retries and exponential backoff. Returns Response or None."""
    attempt = 0
    while attempt < max_attempts:
        try:
            resp = requests.post(url, json=payload, timeout=timeout)
            return resp
        except requests.RequestException as e:
            wait = backoff_base * (2 ** attempt) + random.uniform(0, 0.1)
            print(f"WARN: attempt {attempt+1}/{max_attempts} failed for {url}: {e}. retrying in {wait:.2f}s")
            time.sleep(wait)
            attempt += 1
    print(f"ERROR: All {max_attempts} attempts failed for {url}")
    return None


def post_tokenize(url: str, hospital_name: str, patients: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    # The tokenizer expects a JSON *list* of records (not wrapped). Field names are expected
    # in the uppercase form used by the tokenizer (e.g. FIRST, LAST, BIRTHDATE, ZIP, MAIDEN).
    payload = patients
    resp = _post_with_retries(url, payload, timeout=10)
    if resp is None:
        return None

    print(f"POST {url} -> status {resp.status_code}")
    try:
        return resp.json()
    except ValueError:
        print(f"ERROR: Non-JSON response from {url}: {resp.text}")
        return None


def post_linkage(url: str, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    resp = _post_with_retries(url, payload, timeout=15)
    if resp is None:
        return None

    print(f"POST {url} -> status {resp.status_code}")
    try:
        return resp.json()
    except ValueError:
        print(f"ERROR: Non-JSON response from {url}: {resp.text}")
        return None


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="End-to-end PPRL client test")
    p.add_argument("--matchmaker-url", default="http://localhost:8000/link-records", help="Matchmaker URL")
    p.add_argument("--node-a-url", default="http://localhost:8001/tokenize", help="Hospital A tokenizer URL")
    p.add_argument("--node-b-url", default="http://localhost:8002/tokenize", help="Hospital B tokenizer URL")
    p.add_argument("--save-output", nargs="?", const="test_results.json", help="If provided, save matchmaker JSON to this file")
    p.add_argument("--no-assert", action="store_true", help="Skip assertions about expected matches")
    p.add_argument("--dump-tokens", action="store_true", help="Print the raw token payloads returned by the tokenizer nodes")
    p.add_argument("--max-retries", type=int, default=5, help="Max retries for HTTP requests")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    # Small mock dataset for Hospital A (clean).
    # Use the uppercase keys the tokenizer expects (FIRST, LAST, BIRTHDATE, ZIP, MAIDEN optional).
    hospital_a_patients = [
        {
            "patient_id": "A-1",
            "FIRST": "Alice",
            "LAST": "Nguyen",
            "BIRTHDATE": "1982-03-15",
            "ZIP": "98101",
            "ADDRESS": "123 Pine St",
            "PHONE": "206-555-0101",
            "EMAIL": "alice.nguyen@example.com",
        },
        {
            "patient_id": "A-2",
            "FIRST": "Bob",
            "LAST": "Smith",
            "BIRTHDATE": "1975-07-30",
            "ZIP": "98102",
            "ADDRESS": "456 Oak Ave",
            "PHONE": "206-555-0202",
            "EMAIL": "bob.smith@example.com",
        },
        {
            "patient_id": "A-3",
            "FIRST": "Carol",
            "LAST": "O'Connor",
            "BIRTHDATE": "1990-11-05",
            "ZIP": "98103",
            "ADDRESS": "789 Maple Blvd",
            "PHONE": "206-555-0303",
            "EMAIL": "carol.oconnor@example.com",
        },
    ]

    # Hospital B dataset: slightly altered versions (typos/missing ZIP) to simulate real-world differences.
    hospital_b_patients = [
        {
            "patient_id": "B-1",
            "FIRST": "Alice",
            "LAST": "Nguyen",
            "BIRTHDATE": "1982-03-15",
            # ZIP intentionally omitted to test missing-data flow
            "ADDRESS": "123 Pine St",
            "PHONE": "206-555-0101",
            "EMAIL": "alice.nguyen@exmple.com",
        },
        {
            "patient_id": "B-2",
            "FIRST": "Bob",
            "LAST": "Smith",
            "BIRTHDATE": "1975-07-30",
            "ZIP": "98102",
            "ADDRESS": "456 Oak Ave",
            "PHONE": "206-555-0202",
            "EMAIL": "bsmith@example.net",
        },
        {
            "patient_id": "B-3",
            "FIRST": "Carol",
            "LAST": "OConnor",
            "BIRTHDATE": "1990-11-05",
            "ZIP": "98103",
            "ADDRESS": "789 Maple Blvd",
            "PHONE": "206-555-0303",
            "EMAIL": "carol.o@example.com",
        },
    ]

    # Endpoints (can be overridden with CLI flags)
    tokenize_a_url = args.node_a_url
    tokenize_b_url = args.node_b_url
    linkage_url = args.matchmaker_url

    print(f"Sending Hospital A data to edge tokenizer ({tokenize_a_url})")
    tokens_a = post_tokenize(tokenize_a_url, "Hospital A", hospital_a_patients)
    if tokens_a is None:
        print("Aborting: could not obtain tokens from Hospital A edge node.")
        return 1

    print(f"Sending Hospital B data to edge tokenizer ({tokenize_b_url})")
    tokens_b = post_tokenize(tokenize_b_url, "Hospital B", hospital_b_patients)
    if tokens_b is None:
        print("Aborting: could not obtain tokens from Hospital B edge node.")
        return 2

    # Optional: dump tokens for debugging
    if args.dump_tokens:
        print("\n--- Tokens from Hospital A ---")
        try:
            print(json.dumps(tokens_a, indent=2))
        except Exception:
            print(str(tokens_a))
        print("\n--- Tokens from Hospital B ---")
        try:
            print(json.dumps(tokens_b, indent=2))
        except Exception:
            print(str(tokens_b))

    # The matchmaker's LinkageRequest model now expects `query` and `target_node_url`.
    # Initiator (Node A) sends its tokens to the Matchmaker Proxy.
    # The Matchmaker forwards these to Node B's /evaluate-query.
    linkage_payload = {
        "query": tokens_a, 
        "target_node_url": "http://localhost:8002" # Node B's address
    }

    print(f"Sending federated linkage request to matchmaker proxy ({linkage_url})")
    linkage_result = post_linkage(linkage_url, linkage_payload)
    if linkage_result is None:
        print("Aborting: linkage request failed or returned non-JSON response.")
        return 3

    # Pretty-print result. Try to find common match keys, otherwise dump whole response.
    print("\nMatchmaker response JSON:")
    if isinstance(linkage_result, dict):
        if "matches" in linkage_result:
            print(json.dumps(linkage_result["matches"], indent=2))
        elif "matched_pairs" in linkage_result:
            print(json.dumps(linkage_result["matched_pairs"], indent=2))
        else:
            print(json.dumps(linkage_result, indent=2))
    else:
        print(linkage_result)

    # Basic assertions: expected true-positive pairs from our mock data
    expected_pairs: List[Tuple[str, str]] = [("A-1", "B-1"), ("A-2", "B-2"), ("A-3", "B-3")]
    found_pairs = set()
    if isinstance(linkage_result, dict) and "matches" in linkage_result:
        for m in linkage_result["matches"]:
            a_id = m.get("id_a") or m.get("a_id") or m.get("left_id")
            b_id = m.get("id_b") or m.get("b_id") or m.get("right_id")
            if a_id and b_id:
                found_pairs.add((a_id, b_id))

    # Check expected pairs are present (subset)
    missing = [p for p in expected_pairs if p not in found_pairs]
    if missing:
        print(f"ASSERTION FAILED: Expected pairs missing: {missing}")
        # Save output if requested for debugging
        if args.save_output:
            try:
                with open(args.save_output, "w", encoding="utf-8") as fh:
                    json.dump(linkage_result, fh, indent=2)
                print(f"Saved matchmaker output to {args.save_output}")
            except Exception as e:
                print(f"Failed to save output: {e}")
        return 4

    print("All expected pairs found.")

    if args.save_output:
        try:
            with open(args.save_output, "w", encoding="utf-8") as fh:
                json.dump(linkage_result, fh, indent=2)
            print(f"Saved matchmaker output to {args.save_output}")
        except Exception as e:
            print(f"Failed to save output: {e}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
