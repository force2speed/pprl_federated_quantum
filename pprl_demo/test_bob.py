import torch
import joblib
import torch.nn.functional as F
from federated_transformation import PatientEncoder

# Load model and vectorizer
vectorizer = joblib.load('vectorizer.pkl')
model = PatientEncoder()
model.load_state_dict(torch.load('global_model.pth'))
model.eval()

def get_embedding(record):
    clean_string = f"{record.get('FIRST', '')} {record.get('LAST', '')} {record.get('BIRTHDATE', '')} {record.get('ZIP', '')}".lower()
    base_vector = vectorizer.transform([clean_string]).toarray()
    tensor_data = torch.tensor(base_vector, dtype=torch.float32)
    with torch.no_grad():
        embedding, _ = model(tensor_data)
    return embedding[0]

rec_a2 = {"patient_id": "A-2", "FIRST": "Bob", "LAST": "Smith", "BIRTHDATE": "1975-07-30"}
rec_b2 = {"patient_id": "B-2", "FIRST": "Bob", "LAST": "Smith", "BIRTHDATE": "1975-07-30", "ZIP":"2312"}

emb_a2 = get_embedding(rec_a2)
emb_b2 = get_embedding(rec_b2)

print(f"Similarity A-2 vs B-2: {F.cosine_similarity(emb_a2.unsqueeze(0), emb_b2.unsqueeze(0)).item():.4f}")
