import torch
import torch.nn as nn
import torch.optim as optim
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

def supervised_contrastive_loss(embeddings, labels, temperature=0.07):
    labels = labels.reshape(-1, 1)
    if embeddings.size(0) < 2:
        return embeddings.new_zeros(())

    logits = embeddings @ embeddings.T / temperature
    logits = logits - logits.max(dim=1, keepdim=True).values.detach()
    non_self = ~torch.eye(embeddings.size(0), dtype=torch.bool, device=embeddings.device)
    positives = labels.eq(labels.T) & non_self
    valid_anchors = positives.any(dim=1)
    if not valid_anchors.any():
        return embeddings.new_zeros(())

    exp_logits = torch.exp(logits) * non_self
    log_prob = logits - torch.log(exp_logits.sum(dim=1, keepdim=True).clamp_min(1e-12))
    positive_log_prob = (log_prob * positives).sum(dim=1) / positives.sum(dim=1).clamp_min(1)
    return -positive_log_prob[valid_anchors].mean()


def train_local_model(
    model,
    data,
    epochs=10,
    labels=None,
    adversarial_weight=0.0,
    contrastive_weight=0.0,
):
    optimizer = optim.Adam(model.parameters(), lr=0.001)
    criterion = nn.MSELoss() 
    model.train()
    
    tensors = (data,) if labels is None else (data, labels)
    dataset = TensorDataset(*tensors)
    loader = DataLoader(dataset, batch_size=32, shuffle=True)
    
    for epoch in range(epochs):
        for batch_data in loader:
            batch = batch_data[0]
            batch_labels = batch_data[1] if labels is not None else None
            corrupted_batch = corrupt_batch(batch, dropout_rate=0.25)
            
            optimizer.zero_grad()
            embedding, reconstruction = model(corrupted_batch)
            
            # Standard reconstruction loss AGAINST the ORIGINAL uncorrupted batch
            loss_mse = criterion(reconstruction, batch)
            loss = loss_mse

            if adversarial_weight:
                permutation = torch.randperm(batch.size(0), device=batch.device)
                interpolation = torch.rand(batch.size(0), 1, device=batch.device)
                interpolated_embedding = F.normalize(
                    interpolation * embedding
                    + (1.0 - interpolation) * embedding[permutation],
                    p=2,
                    dim=1,
                )
                interpolated_target = (
                    interpolation * batch
                    + (1.0 - interpolation) * batch[permutation]
                )
                interpolated_reconstruction = model.decoder(interpolated_embedding)
                loss_interpolation = criterion(
                    interpolated_reconstruction, interpolated_target
                )
                loss = loss + adversarial_weight * loss_interpolation

            if contrastive_weight and batch_labels is not None:
                clean_embedding, _ = model(batch)
                paired_embeddings = torch.cat((embedding, clean_embedding), dim=0)
                paired_labels = torch.cat((batch_labels, batch_labels), dim=0)
                loss_contrastive = supervised_contrastive_loss(
                    paired_embeddings, paired_labels
                )
                loss = loss + contrastive_weight * loss_contrastive
            
            # Spread Loss (Cosine Variance Penalty) to prevent Hypersphere collapse
            # This forces the patient vectors to actually spread out on the sphere
            sim_matrix = F.cosine_similarity(embedding.unsqueeze(1), embedding.unsqueeze(0), dim=-1)
            identity = torch.eye(sim_matrix.size(0), device=sim_matrix.device)
            spread_loss = (sim_matrix - identity).mean()
            
            # Reduced Spread Loss weight to 0.05 to allow corrupted variations to clump together securely 
            loss = loss + (spread_loss * 0.05)
            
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