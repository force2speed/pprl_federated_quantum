import base64
import json
from typing import List, Dict, Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import anonlink
from clkhash.schema import from_json_dict
from clkhash.clk import generate_clks

from models import PatientTokens, EvaluateQueryRequest, MatchResult, MatchPair

app = FastAPI(title="Hospital Edge Node")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

SECRET = "demo-shared-secret-change-me"

# In-memory database for the federated PPRL session (stateless / zero-trust)
LOCAL_RECORDS: List[Dict[str, Any]] = []

# Define a fully compliant clkhash v1 linkage schema
SCHEMA_DICT = {
    "version": 1,
    "clkConfig": {
        "l": 1024,
        "k": 20,
        "kdf": {"type": "HKDF", "hash": "SHA256"},
        "hash": {"type": "doubleHash"}
    },
    "features": [
        {"identifier": "FIRST", "format": {"type": "string", "case": "upper"}, "hashing": {"ngram": 2}},
        {"identifier": "LAST", "format": {"type": "string", "case": "upper"}, "hashing": {"ngram": 2}},
        {"identifier": "BIRTHDATE", "format": {"type": "string"}, "hashing": {"ngram": 2}},
        {"identifier": "ZIP", "format": {"type": "string"}, "hashing": {"ngram": 2}}
    ]
}
schema = from_json_dict(SCHEMA_DICT)

@app.post("/tokenize", response_model=List[PatientTokens])
def process_tokenize(records: List[Dict[str, Any]]):
    """
    Ingests raw patient PII, returns Cryptographic Bloom Filters (CBFs),
    and populates the local in-memory store for future federated queries.
    """
    global LOCAL_RECORDS
    LOCAL_RECORDS = records
    print(f"\n[NODE STORAGE] In-memory LOCAL_STORE updated. Storing {len(records)} raw records for this session.")
    
    tokenized_results = []
    
    # Prepare data for clkhash (list of tuples matching schema)
    pii_data = []
    patient_ids = []
    
    for row in records:
        pid = str(row.get("patient_id", row.get("Id", "")))
        if not pid:
            continue
            
        patient_ids.append(pid)
        # Extract fields matching our schema. Uppercase names to match schema requirements.
        pii_data.append((
            str(row.get("FIRST", "")).upper(),
            str(row.get("LAST", "")).upper(),
            str(row.get("BIRTHDATE", "")),
            str(row.get("ZIP", "00000"))[:5]
        ))

    if not pii_data:
        return []

    # Generate CLKs (Cryptographic Linkage Keys)
    # clkhash 0.18 prefers a single secret string for key derivation.
    clks = generate_clks(pii_data, schema, SECRET)
    
    # Pack into response model with Base64 encoding for the bitsets
    for pid, clk in zip(patient_ids, clks):
        tokenized_results.append(PatientTokens(
            id=pid,
            cbf=base64.b64encode(clk).decode("utf-8")
        ))

    print(f"[NODE TOKENIZE] Local tokenization complete for {len(tokenized_results)} records.")
    return tokenized_results

@app.post("/evaluate-query", response_model=MatchResult)
def evaluate_query(request: EvaluateQueryRequest):
    """
    Simulates Federated Local Computation.
    Ingests an external CBF query (from Node A via Matchmaker) and 
    compares it against its own local dataset.
    """
    print(f"\n[FEDERATED EVALUATOR] Evaluating federated query locally (Query Size: {len(request.query)})")
    
    if not LOCAL_RECORDS:
        print("[FEDERATED EVALUATOR] Warning: No local records found in RAM (Stateless/Session Expired?)")
        return MatchResult(matches=[])
        
    if not request.query:
        return MatchResult(matches=[])

    # 1. Generate CBFs for own local records from the in-memory RAM store
    pii_data = []
    patient_ids = []
    for row in LOCAL_RECORDS:
        pid = str(row.get("patient_id", row.get("Id", "")))
        if not pid: continue
        patient_ids.append(pid)
        pii_data.append((
            str(row.get("FIRST", "")).upper(),
            str(row.get("LAST", "")).upper(),
            str(row.get("BIRTHDATE", "")),
            str(row.get("ZIP", "00000"))[:5]
        ))
    
    local_clks = generate_clks(pii_data, schema, SECRET)
    
    # 2. Decode incoming query from Base64
    external_cbfs = [base64.b64decode(p.cbf) for p in request.query]
    
    # 3. Find matches using anonlink
    try:
        # Threshold 0.85
        results = anonlink.candidate_generation.find_candidate_pairs(
            [external_cbfs, local_clks],
            anonlink.similarities.dice_coefficient,
            0.85
        )
        
        similarities, dataset_indices, record_indices = results
        indices_ext = record_indices[0]
        indices_local = record_indices[1]
        
        matches = []
        for sim, idx_ext, idx_local in zip(similarities, indices_ext, indices_local):
            matches.append(MatchPair(
                id_a=request.query[idx_ext].id,
                id_b=patient_ids[idx_local],
                score=float(sim * 100)
            ))
            
        print(f"[FEDERATED EVALUATOR] Local comparison complete. Found {len(matches)} matches.")
        return MatchResult(matches=matches)
        
    except Exception as e:
        print(f"[FEDERATED EVALUATOR] ERROR during local matching: {e}")
        return MatchResult(matches=[])
