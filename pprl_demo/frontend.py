import ast
import json
from typing import Any, List, Optional

import requests
import streamlit as st


st.set_page_config(page_title="Decentralized ZK Matcher Demo", layout="wide")


def parse_input(text: str) -> Optional[List[dict]]:
    """Accept either JSON or a Python list-of-dicts literal and return list of dicts."""
    if not text or not text.strip():
        return None
    # Try JSON first
    try:
        parsed = json.loads(text)
        if isinstance(parsed, list):
            return parsed
    except Exception:
        pass

    # Fallback to Python literal
    try:
        parsed = ast.literal_eval(text)
        if isinstance(parsed, list):
            return parsed
    except Exception:
        pass

    return None


def tokenize_node(url: str, records: List[dict]) -> Optional[List[dict]]:
    try:
        resp = requests.post(url, json=records, timeout=10)
    except requests.RequestException as e:
        st.error(f"Failed to contact tokenizer at {url}: {e}")
        return None

    if resp.status_code != 200:
        st.error(f"Tokenizer returned status {resp.status_code}: {resp.text}")
        return None

    try:
        return resp.json()
    except Exception as e:
        st.error(f"Invalid JSON from tokenizer: {e}")
        return None


def link_records(url: str, query: List[dict], target_node_url: str) -> Optional[dict]:
    payload = {"query": query, "target_node_url": target_node_url}
    try:
        resp = requests.post(url, json=payload, timeout=20)
    except requests.RequestException as e:
        st.error(f"Failed to contact matchmaker at {url}: {e}")
        return None

    if resp.status_code != 200:
        st.error(f"Matchmaker returned status {resp.status_code}: {resp.text}")
        return None

    try:
        return resp.json()
    except Exception as e:
        st.error(f"Invalid JSON from matchmaker: {e}")
        return None


def ensure_session_keys():
    for k, v in {
        "a_raw": "",
        "b_raw": "",
        "a_tokens": None,
        "b_tokens": None,
        "last_match_result": None,
    }.items():
        if k not in st.session_state:
            st.session_state[k] = v


ensure_session_keys()

st.title("🔒 Decentralized Zero-Knowledge Patient Matcher")

st.markdown(
    "This demo shows how raw PII stays inside hospital edge nodes. Paste small mock patient lists on the left/right and click 'Tokenize Locally' to see only anonymized tokens leave the hospital boundary."
)

# Config
with st.expander("Config (endpoints)", expanded=False):
    colc1, colc2, colc3 = st.columns([1, 2, 1])
    with colc1:
        node_a_url = st.text_input("Hospital A tokenizer URL", value="http://localhost:8001/tokenize")
    with colc2:
        matchmaker_url = st.text_input("Matchmaker URL", value="http://localhost:8000/link-records")
    with colc3:
        node_b_url = st.text_input("Hospital B tokenizer URL", value="http://localhost:8002/tokenize")


col1, col2, col3 = st.columns([1, 1, 1])

with col1:
    st.subheader("🏥 Hospital A Node")
    st.write("Paste raw mock patient data (JSON or Python list-of-dicts). Include a `patient_id` field.")
    default_a = (
        "[{'patient_id': 'A-1', 'FIRST': 'Alice', 'LAST': 'Nguyen', 'BIRTHDATE': '1982-03-15', 'ZIP': '98101'},\n"
        " {'patient_id': 'A-2', 'FIRST': 'Bob', 'LAST': 'Smith', 'BIRTHDATE': '1975-07-30', 'ZIP': '98102'}]"
    )
    a_text = st.text_area("Hospital A raw data", value=st.session_state.get("a_raw") or default_a, height=200)
    if st.button("🔐 Tokenize Locally", key="tokenize_a"):
        parsed = parse_input(a_text)
        if parsed is None:
            st.error("Unable to parse input. Please provide a JSON list or Python list-of-dicts.")
        else:
            st.session_state["a_raw"] = a_text
            with st.spinner("Tokenizing locally on Hospital A..."):
                tokens = tokenize_node(node_a_url, parsed)
            if tokens is not None:
                st.success("Tokenization complete — raw PII remained local.")
                st.session_state["a_tokens"] = tokens

    # Visual proof area
    if st.session_state.get("a_tokens"):
        st.markdown("**Sample: raw PII → SHA-256 HMAC → Tokens**")
        ra, arrow, ta = st.columns([1, 0.2, 1])
        with ra:
            st.write("Raw (slice)")
            try:
                parsed = parse_input(st.session_state.get("a_raw", ""))
                st.json(parsed[:2])
            except Exception:
                st.write("(raw preview unavailable)")
        with arrow:
            st.markdown("<div style='text-align:center;font-size:20px'>➡️ <br><small>SHA-256 HMAC</small></div>", unsafe_allow_html=True)
        with ta:
            st.write("Anonymized tokens (slice)")
            st.json(st.session_state["a_tokens"][:2])

with col2:
    st.subheader("🧭 Central Matchmaker Hub")
    st.write("Use the center control to ask the matchmaker to link the previously-tokenized datasets.")
    link_disabled = not (st.session_state.get("a_tokens") and st.session_state.get("b_tokens"))
    if link_disabled:
        st.info("Waiting for both Hospital A and Hospital B to produce tokens.")
    if st.button("🔗 Link Records Securely", key="link_btn", disabled=link_disabled):
        with st.spinner("Initiating federated query via matchmaker..."):
            # Target Node B is where the actual comparison happens.
            # We send A's tokens as the query to be evaluated by B.
            st.info(f"🌐 Initiator (Hospital A) configured federated routing. Sending query of {len(st.session_state['a_tokens'])} tokens to Matchmaker, instructing it to evaluate against Node B ({node_b_url}).")
            result = link_records(matchmaker_url, st.session_state["a_tokens"], node_b_url)
        if result is not None:
            matches = result.get("matches") or []
            if matches:
                import pandas as pd

                df = pd.DataFrame(matches)
                st.markdown("**Match Results**")
                st.dataframe(df[["id_a", "id_b", "score"]])

                perfect = sum(1 for r in matches if float(r.get("score", 0)) >= 100.0)
                st.metric(label="Perfect matches (score==100)", value=str(perfect))
            else:
                st.warning("No matches returned by matchmaker.")

            st.session_state["last_match_result"] = result

    if st.session_state.get("last_match_result"):
        st.markdown("**Last run summary**")
        st.json(st.session_state["last_match_result"])

with col3:
    st.subheader("🏥 Hospital B Node")
    st.write("Paste raw mock patient data (JSON or Python list-of-dicts). Include a `patient_id` field.")
    default_b = (
        "[{'patient_id': 'B-1', 'FIRST': 'Alice', 'LAST': 'Nguyen', 'BIRTHDATE': '1982-03-15'},\n"
        " {'patient_id': 'B-2', 'FIRST': 'Bob', 'LAST': 'Smith', 'BIRTHDATE': '1975-07-30'}]"
    )
    b_text = st.text_area("Hospital B raw data", value=st.session_state.get("b_raw") or default_b, height=200)
    if st.button("🔐 Tokenize Locally", key="tokenize_b"):
        parsed = parse_input(b_text)
        if parsed is None:
            st.error("Unable to parse input. Please provide a JSON list or Python list-of-dicts.")
        else:
            st.session_state["b_raw"] = b_text
            with st.spinner("Tokenizing locally on Hospital B..."):
                tokens = tokenize_node(node_b_url, parsed)
            if tokens is not None:
                st.success("Tokenization complete — raw PII remained local.")
                st.session_state["b_tokens"] = tokens

    if st.session_state.get("b_tokens"):
        st.markdown("**Sample: raw PII → SHA-256 HMAC → Tokens**")
        ra, arrow, ta = st.columns([1, 0.2, 1])
        with ra:
            st.write("Raw (slice)")
            try:
                parsed = parse_input(st.session_state.get("b_raw", ""))
                st.json(parsed[:2])
            except Exception:
                st.write("(raw preview unavailable)")
        with arrow:
            st.markdown("<div style='text-align:center;font-size:20px'>⬅️ <br><small>SHA-256 HMAC</small></div>", unsafe_allow_html=True)
        with ta:
            st.write("Anonymized tokens (slice)")
            st.json(st.session_state["b_tokens"][:2])


st.markdown("---")
st.caption("Demo Dashboard — privacy-preserving flow: raw PII never leaves hospital edge nodes. Tokens and linkage are opaque to the matchmaker.")
