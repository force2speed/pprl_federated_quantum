import torch
import torch.nn as nn
import torch.optim as optim
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
import joblib
import torch.nn.functional as F
import json
from torch.utils.data import TensorDataset, DataLoader

# ---------------------------------------------------------
# 1. DEFINE THE NEURAL NETWORK (THE TRANSFORMATION MODEL)
# ---------------------------------------------------------
class PatientEncoder(nn.Module):
    def __init__(self, input_size=400, embedding_size=16): 
        super(PatientEncoder, self).__init__()
        self.encoder = nn.Sequential(
            nn.Linear(input_size, 128),
            nn.LeakyReLU(0.1), 
            nn.Linear(128, embedding_size) 
        )
        self.decoder = nn.Sequential(
            nn.Linear(embedding_size, 128),
            nn.LeakyReLU(0.1), 
            nn.Linear(128, input_size),
            nn.Sigmoid()
        )

    def forward(self, x):
        embedding = self.encoder(x)
        # Hyperspherical projection
        embedding = F.normalize(embedding, p=2, dim=1) 
        reconstruction = self.decoder(embedding)
        return embedding, reconstruction

# ---------------------------------------------------------
# 2. LOCAL TRAINING FUNCTION (WHAT HAPPENS ON THE EDGE)
# ---------------------------------------------------------

def corrupt_batch(tensor, dropout_rate=0.25):
    """
    Simulates missing columns or typos by randomly zeroing out TF-IDF features.
    """
    mask = (torch.rand(tensor.shape, device=tensor.device) > dropout_rate).float()
    return tensor * mask

def train_local_model(model, data, epochs=10):
    optimizer = optim.Adam(model.parameters(), lr=0.001)
    criterion = nn.MSELoss() 
    model.train()
    
    dataset = TensorDataset(data)
    loader = DataLoader(dataset, batch_size=32, shuffle=True)
    
    for epoch in range(epochs):
        for batch_data in loader:
            batch = batch_data[0]
            corrupted_batch = corrupt_batch(batch, dropout_rate=0.25)
            
            optimizer.zero_grad()
            embedding, reconstruction = model(corrupted_batch)
            
            # Standard reconstruction loss AGAINST the ORIGINAL uncorrupted batch
            loss_mse = criterion(reconstruction, batch)
            
            # Spread Loss (Cosine Variance Penalty) to prevent Hypersphere collapse
            # This forces the patient vectors to actually spread out on the sphere
            sim_matrix = F.cosine_similarity(embedding.unsqueeze(1), embedding.unsqueeze(0), dim=-1)
            identity = torch.eye(sim_matrix.size(0), device=sim_matrix.device)
            spread_loss = (sim_matrix - identity).mean()
            
            # Reduced Spread Loss weight to 0.05 to allow corrupted variations to clump together securely 
            loss = loss_mse + (spread_loss * 0.05)
            
            loss.backward()
            optimizer.step()
            
    return model.state_dict() 

if __name__ == "__main__":
    print("🌍 Loading PRIVATE Hospital JSON Data for True Federated Training...")
    
    try:
        with open('hospital_a_academic.json', 'r') as f:
            data_a = json.load(f)
        with open('hospital_b_academic.json', 'r') as f:
            data_b = json.load(f)
    except FileNotFoundError:
        print("❌ ERROR: Could not find hospital JSON files. Ensure they are in the same folder.")
        exit()

    # Format the data exactly how the edge nodes will format it
    def extract_clean_strings(records):
        return [f"{r.get('FIRST', '')} {r.get('LAST', '')} {r.get('BIRTHDATE', '')} {r.get('ZIP', '')}".lower() for r in records]

    strings_a = extract_clean_strings(data_a)
    strings_b = extract_clean_strings(data_b)
    all_strings = strings_a + strings_b

    print(f"✅ Loaded {len(all_strings)} local patient records. Preparing Medical N-Gram Vectors...")
    
    vectorizer = TfidfVectorizer(analyzer='char_wb', ngram_range=(2, 3), max_features=400)
    vectorizer.fit(all_strings) 
    
    tensor_a = torch.tensor(vectorizer.transform(strings_a).toarray(), dtype=torch.float32)
    tensor_b = torch.tensor(vectorizer.transform(strings_b).toarray(), dtype=torch.float32)

    # ---------------------------------------------------------
    # 3. THE FEDERATED LEARNING LOOP (FED-AVG)
    # ---------------------------------------------------------
    print("\n🚀 Starting Federated Learning (FedAvg) Protocol...")

    global_model = PatientEncoder()

    for round_num in range(1, 4):
        print(f"--- FL Round {round_num} ---")
        
        model_a = PatientEncoder()
        model_a.load_state_dict(global_model.state_dict())
        
        model_b = PatientEncoder()
        model_b.load_state_dict(global_model.state_dict())
        
        print("Hospital A: Training locally on private medical records...")
        weights_a = train_local_model(model_a, tensor_a) 
        
        print("Hospital B: Training locally on private medical records...")
        weights_b = train_local_model(model_b, tensor_b) 
        
        print("Central Hub: Averaging weights (Data remains private!)...")
        averaged_weights = {}
        for key in weights_a.keys():
            averaged_weights[key] = (weights_a[key] + weights_b[key]) / 2.0
            
        global_model.load_state_dict(averaged_weights)

    print("\n🎉 Federated Training Complete!")

    print("\n💾 Saving Medical Vectorizer and Model Weights to Disk...")
    joblib.dump(vectorizer, 'vectorizer.pkl')
    torch.save(global_model.state_dict(), 'global_model.pth')
    print("✅ vectorizer.pkl and global_model.pth saved successfully.")