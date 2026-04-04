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
        embedding_raw = self.encoder(x)
        # Pass the unnormalized vector to the decoder so it has magnitude variance
        reconstruction = self.decoder(embedding_raw)
        
        # Still return the normalized embedding for our cosine similarity matching!
        embedding = F.normalize(embedding_raw, p=2, dim=1) 
        return embedding, reconstruction

model = PatientEncoder()
optimizer = optim.Adam(model.parameters(), lr=0.001)
criterion = nn.MSELoss() 
model.train()

for epoch in range(50):
    optimizer.zero_grad()
    embedding, reconstruction = model(tensor_data)
    loss = criterion(reconstruction, tensor_data)
    loss.backward()
    optimizer.step()

model.eval()
with torch.no_grad():
    embs, _ = model(tensor_data[:10])

print("Norms:", torch.norm(embs, dim=1))
print("Cosine 0 and 1:", F.cosine_similarity(embs[0].unsqueeze(0), embs[1].unsqueeze(0)).item())

