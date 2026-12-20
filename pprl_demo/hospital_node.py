from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
import torch
import joblib

# Import our AI Brain
from federated_transformation import PatientEncoder

app = FastAPI(title="Hospital Edge Node")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------
# 1. INITIALIZE THE EDGE NODE AI
# ---------------------------------------------------------
try:
    vectorizer = joblib.load('vectorizer.pkl')
    # We use 400 features and 16 dimensions as defined in our architecture
    global_model = PatientEncoder(input_size=400, embedding_size=16)
    global_model.load_state_dict(torch.load('global_model.pth'))
    global_model.eval() 
    print("✅ Node successfully loaded the Federated AI Transformation Model.")
except Exception as e:
    print(f"⚠️ WARNING: AI Model not found ({e}). Run federated_transformation.py first!")

# In-memory database for the federated PPRL session
LOCAL_RECORDS: List[Dict[str, Any]] = []

# ---------------------------------------------------------
# 2. DATA MODELS (PYDANTIC)
# ---------------------------------------------------------
class PatientTokens(BaseModel):
    id: str
    cbf: List[float] 

class EvaluateQueryRequest(BaseModel):
    query: List[PatientTokens]

class MatchPair(BaseModel):
    id_a: str
    id_b: str
    score: float
    source_node: Optional[str] = "" # Added to match proxy schema

class MatchResult(BaseModel):
    matches: List[MatchPair]

# ---------------------------------------------------------
# 3. FASTAPI ENDPOINTS
# ---------------------------------------------------------
@app.post("/tokenize", response_model=List[PatientTokens])
def process_tokenize(records: List[Dict[str, Any]]):
    global LOCAL_RECORDS
    LOCAL_RECORDS = records
    print(f"\n[NODE STORAGE] Storing {len(records)} raw records in RAM.")
    
    tokenized_results = []
    
    for row in records:
        pid = str(row.get("patient_id", row.get("Id", "")))
        if not pid: continue
            
        clean_string = f"{row.get('FIRST', '')} {row.get('LAST', '')} {row.get('BIRTHDATE', '')} {row.get('ZIP', '')} {row.get('PHONE', '')} {row.get('ADDRESS_1', '')}".lower()
        
        base_vector = vectorizer.transform([clean_string]).toarray()
        tensor_data = torch.tensor(base_vector, dtype=torch.float32)
        
        with torch.no_grad():
            embedding, _ = global_model(tensor_data)
            
        vector_list = embedding[0].tolist()
        tokenized_results.append(PatientTokens(id=pid, cbf=vector_list))
        
    return tokenized_results

@app.post("/evaluate-query", response_model=MatchResult)
def evaluate_query(request: EvaluateQueryRequest):
    print(f"\n[FEDERATED EVALUATOR] Evaluating query against local RAM.")
    
    local_vectors = []
    patient_ids = []
    
    # 1. Generate local semantic embeddings
    for row in LOCAL_RECORDS:
        pid = str(row.get("patient_id", row.get("Id", "")))
        if not pid: continue
        patient_ids.append(pid)
        
        clean_string = f"{row.get('FIRST', '')} {row.get('LAST', '')} {row.get('BIRTHDATE', '')} {row.get('ZIP', '')} {row.get('PHONE', '')} {row.get('ADDRESS_1', '')}".lower()
        base_vector = vectorizer.transform([clean_string]).toarray()
        tensor_data = torch.tensor(base_vector, dtype=torch.float32)
        
        with torch.no_grad():
            embedding, _ = global_model(tensor_data)
            local_vectors.append(embedding[0])
            
    matches = []
    
    # 2. Compare incoming vectors against local dataset
    for external_patient in request.query:
        ext_tensor = torch.tensor(external_patient.cbf, dtype=torch.float32)
        ext_tensor_centered = ext_tensor - ext_tensor.mean()
        ext_tensor_centered = ext_tensor_centered.unsqueeze(0)
        
        for i, local_vec in enumerate(local_vectors):
            loc_tensor_centered = local_vec - local_vec.mean()
            loc_tensor_centered = loc_tensor_centered.unsqueeze(0)
            
            sim_score = torch.cosine_similarity(ext_tensor_centered, loc_tensor_centered)
            val = float(sim_score.item())
            
            if val > 0.95:
                matches.append(MatchPair(
                    id_a=external_patient.id,
                    id_b=patient_ids[i],
                    score=val * 100.0,
                    source_node="" # Matchmaker will overwrite this
                ))
                
    return MatchResult(matches=matches)