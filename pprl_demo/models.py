from pydantic import BaseModel
from typing import Set, List

class PatientTokens(BaseModel):
    id: str
    
    # Semantic Vector Embedding (16-D float list)
    cbf: List[float]

class LinkageRequest(BaseModel):
    """
    The main request payload for our Zero-Trust architecture. 
    Node A (Initiator) specifies the tokens and exactly where the Matchmaker should forward them.
    The Matchmaker acts purely as a stateless routing proxy.
    """
    # Federated Query: Initiator (Node A) sends its tokens to Matchmaker
    query: List[PatientTokens]
    
    # Routing: Matchmaker forwards query to this address (Node B)
    target_node_url: str

class EvaluateQueryRequest(BaseModel):
    """
    The payload that an Edge Node (e.g. Hospital B) receives from the Matchmaker.
    It contains the initiator's external tokens to evaluate against the edge node's local In-Memory dataset.
    """
    # The query forwarded from the Matchmaker
    query: List[PatientTokens]

class MatchPair(BaseModel):
    id_a: str
    id_b: str
    score: float

class MatchResult(BaseModel):
    matches: List[MatchPair]
