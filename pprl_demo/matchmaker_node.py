import requests
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from models import LinkageRequest, MatchResult

app = FastAPI(title="Matchmaker Proxy Node")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/link-records", response_model=MatchResult)
def link_records(request: LinkageRequest):
    """
    Federated Routing Proxy:
    Receives CBF query from Node A, forwards to Node B, and returns results.
    """
    print(f"\n[MATCHMAKER PROXY] Received federated linkage request with {len(request.query)} tokens.")
    print(f"[MATCHMAKER PROXY] Blindly forwarding query to target node: {request.target_node_url}")
    
    if not request.query or not request.target_node_url:
        return MatchResult(matches=[])

    # Proxy the request to the target edge node (Hospital B)
    # The target node is expected to have its own local dataset already loaded.
    target_url = f"{request.target_node_url.rstrip('/')}/evaluate-query"
    
    try:
        print(f"[MATCHMAKER PROXY] Dispatching POST request to evaluate-query API at {target_url}")
        response = requests.post(
            target_url, 
            json={"query": [q.dict() for q in request.query]},
            timeout=30
        )
        
        if response.status_code != 200:
            print(f"[MATCHMAKER PROXY ERROR] Target node returned {response.status_code}: {response.text}")
            raise HTTPException(status_code=response.status_code, detail="Target node error")
            
        print("[MATCHMAKER PROXY] Successfully received evaluation results from Node B. Returning to Node A.")
        return MatchResult(**response.json())
        
    except requests.RequestException as e:
        print(f"[MATCHMAKER PROXY ERROR] Connection to target node failed: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to connect to target node: {e}")
