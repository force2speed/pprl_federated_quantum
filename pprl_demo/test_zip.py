import torch
import joblib
import torch.nn.functional as F
from federated_transformation import PatientEncoder

# Load model and vectorizer
vectorizer = joblib.load('vectorizer.pkl')
model = PatientEncoder()
model.load_state_dict(torch.load('global_model.pth'))
model.eval()

def get_embedding(string):
    base_vector = vectorizer.transform([string.lower()]).toarray()
    tensor_data = torch.tensor(base_vector, dtype=torch.float32)
    with torch.no_grad():
        embedding, _ = model(tensor_data)
    return embedding[0]

# Test 1: Exact Match
str_a = "john smith 1980-05-12 90210"
str_b = "john smith 1980-05-12 90210"
emb_a = get_embedding(str_a)
emb_b = get_embedding(str_b)

# Test 2: Missing ZIP code (Extra column in one, but not the other)
str_c = "john smith 1980-05-12 "
emb_c = get_embedding(str_c)

# Test 3: Completely different patient
str_d = "mary johnson 1992-11-20 30514"
emb_d = get_embedding(str_d)

print(f"Similarity (Exact Match): {F.cosine_similarity(emb_a.unsqueeze(0), emb_b.unsqueeze(0)).item():.4f}")
print(f"Similarity (Missing ZIP): {F.cosine_similarity(emb_a.unsqueeze(0), emb_c.unsqueeze(0)).item():.4f}")
print(f"Similarity (Different Patient): {F.cosine_similarity(emb_a.unsqueeze(0), emb_d.unsqueeze(0)).item():.4f}")
