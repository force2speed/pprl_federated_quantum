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
            nn.Linear(128, input_size)
            # Removed Sigmoid for BCEWithLogitsLoss
        )

    def forward(self, x):
        embedding_raw = self.encoder(x)
        reconstruction_logits = self.decoder(embedding_raw)
        embedding = F.normalize(embedding_raw, p=2, dim=1) 
        return embedding, reconstruction_logits

model = PatientEncoder()
optimizer = optim.Adam(model.parameters(), lr=0.005) # Increased LR slightly
criterion = nn.BCEWithLogitsLoss() 
model.train()

for epoch in range(150): # Increased epochs
    optimizer.zero_grad()
    embedding, reconstruction_logits = model(tensor_data)
    loss = criterion(reconstruction_logits, tensor_data)
    loss.backward()
    optimizer.step()
    if epoch % 50 == 0:
        print(f"Epoch {epoch} Loss: {loss.item():.4f}")

model.eval()
with torch.no_grad():
    embs, _ = model(tensor_data[:10])

print("Cosine 0 and 1:", F.cosine_similarity(embs[0].unsqueeze(0), embs[1].unsqueeze(0)).item())
print("Cosine 0 and 2:", F.cosine_similarity(embs[0].unsqueeze(0), embs[2].unsqueeze(0)).item())
