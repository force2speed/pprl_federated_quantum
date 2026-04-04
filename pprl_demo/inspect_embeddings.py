import torch
import joblib
import json
from federated_transformation import PatientEncoder
from torch.nn import functional as F

with open('hospital_a_academic.json', 'r') as f:
    data_a = json.load(f)[:5]

with open('hospital_b_academic.json', 'r') as f:
    data_b = json.load(f)[:5]

vectorizer = joblib.load('vectorizer.pkl')
model = PatientEncoder(input_size=400, embedding_size=16)
model.load_state_dict(torch.load('global_model.pth'))
model.eval()

def generate_embedding(record):
    clean_string = f"{record.get('FIRST', '')} {record.get('LAST', '')} {record.get('BIRTHDATE', '')} {record.get('ZIP', '')}".lower()
    base_vector = vectorizer.transform([clean_string]).toarray()
    tensor_data = torch.tensor(base_vector, dtype=torch.float32)
    with torch.no_grad():
        embedding, _ = model(tensor_data)
    return embedding[0]

emb_a1 = generate_embedding(data_a[0])
emb_b1 = generate_embedding(data_b[0])
emb_b2 = generate_embedding(data_b[1])

print(f"emb_a1 (raw): {emb_a1}")
print(f"emb_b1 (raw): {emb_b1}")
print(f"Raw Cosine A1-B1: {F.cosine_similarity(emb_a1.unsqueeze(0), emb_b1.unsqueeze(0)).item():.4f}")
print(f"Raw Cosine A1-B2: {F.cosine_similarity(emb_a1.unsqueeze(0), emb_b2.unsqueeze(0)).item():.4f}")

# Mean centered
def mc(emb):
    return emb - emb.mean()

print(f"MC Cosine A1-B1: {F.cosine_similarity(mc(emb_a1).unsqueeze(0), mc(emb_b1).unsqueeze(0)).item():.4f}")
print(f"MC Cosine A1-B2: {F.cosine_similarity(mc(emb_a1).unsqueeze(0), mc(emb_b2).unsqueeze(0)).item():.4f}")

# Stats on the TF-IDF vectors
clean_a1 = f"{data_a[0].get('FIRST', '')} {data_a[0].get('LAST', '')} {data_a[0].get('BIRTHDATE', '')} {data_a[0].get('ZIP', '')}".lower()
clean_b1 = f"{data_b[0].get('FIRST', '')} {data_b[0].get('LAST', '')} {data_b[0].get('BIRTHDATE', '')} {data_b[0].get('ZIP', '')}".lower()
v1 = torch.tensor(vectorizer.transform([clean_a1]).toarray(), dtype=torch.float32)
v2 = torch.tensor(vectorizer.transform([clean_b1]).toarray(), dtype=torch.float32)

print(f"TF-IDF Cosine A1-B1: {F.cosine_similarity(v1, v2).item():.4f}")
