import requests
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import concurrent.futures # Added for parallel broadcasting

app = FastAPI(title="Matchmaker Proxy Node (Cloud Aggregator)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- MODELS ---
class PatientTokens(BaseModel):
    id: str
    cbf: List[float]

class LinkageRequest(BaseModel):
    query: List[PatientTokens]
    target_node_urls: List[str]  # CHANGED: Now accepts an array of N hospitals!

class MatchPair(BaseModel):
    id_a: str
    id_b: str
    score: float
    source_node: Optional[str] = "Unknown" # Tracks which hospital found the match

class MatchResult(BaseModel):
    matches: List[MatchPair]

# --- ENDPOINTS ---
@app.post("/link-records", response_model=MatchResult)
def link_records(request: LinkageRequest):
    print(f"\n[MATCHMAKER] Broadcasting query ({len(request.query)} patients) to {len(request.target_node_urls)} edge nodes.")
    
    if not request.query or not request.target_node_urls:
        return MatchResult(matches=[])

    all_matches = []

    # Function to ping a single hospital node
    def check_node(url):
        target_url = f"{url.rstrip('/')}/evaluate-query"
        try:
            print(f"  -> Pinging Node: {url}")
            response = requests.post(
                target_url, 
                json={"query": [q.dict() for q in request.query]},
                timeout=30
            )
            if response.status_code == 200:
                data = response.json()
                matches = data.get("matches", [])
                # Tag each match with the hospital URL so the frontend knows who it is
                for m in matches:
                    m["source_node"] = url 
                return matches
            else:
                print(f"  [!] Node {url} returned {response.status_code}")
        except Exception as e:
            print(f"  [X] Connection to {url} failed: {e}")
        return []

    # Broadcast concurrently to all N nodes
    with concurrent.futures.ThreadPoolExecutor() as executor:
        results = executor.map(check_node, request.target_node_urls)
        for res in results:
            all_matches.extend(res)
            
    print(f"[MATCHMAKER] Aggregation complete. Found {len(all_matches)} total cross-node matches.")
    return MatchResult(matches=all_matches)