import json
import torch
import torch.nn as nn
import torch.optim as optim
import torch.nn.functional as F
from sklearn.feature_extraction.text import TfidfVectorizer

with open('hospital_a_academic.json', 'r') as f:
    data_a = json.load(f)[:500]

clean_strings = [f"{r.get('FIRST', '')} {r.get('LAST', '')} {r.get('BIRTHDATE', '')} {r.get('ZIP', '')}".lower() for r in data_a]

vectorizer = TfidfVectorizer(analyzer='char_wb', ngram_range=(2, 3), max_features=400)
tensor_data = torch.tensor(vectorizer.fit_transform(clean_strings).toarray(), dtype=torch.float32)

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
        embedding = F.normalize(embedding, p=2, dim=1) 
        reconstruction = self.decoder(embedding)
        return embedding, reconstruction

model = PatientEncoder()
optimizer = optim.Adam(model.parameters(), lr=0.005)
criterion = nn.MSELoss() 
model.train()

from torch.utils.data import TensorDataset, DataLoader
dataset = TensorDataset(tensor_data)
loader = DataLoader(dataset, batch_size=32, shuffle=True)

for epoch in range(10): 
    for batch_data in loader:
        optimizer.zero_grad()
        # Adding a simple spread loss to ensure embeddings do not collapse
        batch = batch_data[0]
        embedding, reconstruction = model(batch)
        
        # Calculate standard MSE
        loss_mse = criterion(reconstruction, batch)
        
        # Calculate Cosine Variance Penalty (Spread Loss)
        # We want the average cosine similarity between different items in the batch to be close to 0
        sim_matrix = F.cosine_similarity(embedding.unsqueeze(1), embedding.unsqueeze(0), dim=-1)
        # remove self-similarity (diagonal)
        sim_matrix = sim_matrix - torch.eye(sim_matrix.size(0))
        # Add penalty for vectors being too similar
        spread_loss = sim_matrix.mean() 
        
        # Total loss
        loss = loss_mse + spread_loss * 0.1
        
        loss.backward()
        optimizer.step()

model.eval()
with torch.no_grad():
    embs, _ = model(tensor_data[:10])

print("Cosine 0 and 1:", F.cosine_similarity(embs[0].unsqueeze(0), embs[1].unsqueeze(0)).item())
print("Cosine 0 and 2:", F.cosine_similarity(embs[0].unsqueeze(0), embs[2].unsqueeze(0)).item())
