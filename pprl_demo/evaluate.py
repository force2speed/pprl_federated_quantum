import pandas as pd
import torch
import joblib
from federated_transformation import PatientEncoder # Ensure filename matches

print("Loading F-SDAE Global Model & Vectorizer...")
vectorizer = joblib.load('vectorizer.pkl')
global_model = PatientEncoder(input_size=400, embedding_size=16)
global_model.load_state_dict(torch.load('global_model.pth'))
global_model.eval()

print("Loading Expanded Datasets...")
clean_df = pd.read_csv("clean_patient_data_expanded.csv")
chaos_df = pd.read_csv("chaos_patient_data.csv")

def get_latent_vectors(df):
    """Passes dataframe through TF-IDF and F-SDAE to get 16D vectors"""
    vectors = []
    for _, row in df.iterrows():
        # UPDATED: Now concatenates all 6 columns, including SSN/Phone and Address
        clean_string = f"{row.get('FIRST', '')} {row.get('LAST', '')} {row.get('BIRTHDATE', '')} {row.get('ZIP', '')} {row.get('PHONE', '')} {row.get('ADDRESS_1', '')}".lower()
        
        base_vector = vectorizer.transform([clean_string]).toarray()
        tensor_data = torch.tensor(base_vector, dtype=torch.float32)
        
        with torch.no_grad():
            embedding, _ = global_model(tensor_data)
            vectors.append(embedding[0])
    return vectors
def run_rigorous_evaluation(clean_df, noisy_df, threshold=0.95):
    import time
    print("Generating latent embeddings (this takes a moment)...")
    
    clean_vectors = get_latent_vectors(clean_df)
    noisy_vectors = get_latent_vectors(noisy_df)
    
    start_time = time.time()
    print("Calculating N x N similarity matrix (25,000,000 combinations)...")
    
    # 1. Convert lists of tensors to a single 2D matrix (N x 16)
    clean_tensor = torch.stack(clean_vectors)
    noisy_tensor = torch.stack(noisy_vectors)
    
    # 2. Mean center and normalize for ultra-fast Cosine Similarity
    clean_tensor = clean_tensor - clean_tensor.mean(dim=1, keepdim=True)
    noisy_tensor = noisy_tensor - noisy_tensor.mean(dim=1, keepdim=True)
    clean_norm = torch.nn.functional.normalize(clean_tensor, p=2, dim=1)
    noisy_norm = torch.nn.functional.normalize(noisy_tensor, p=2, dim=1)
    
    # 3. Calculate all 25 million similarity scores at once using dot product
    similarity_matrix = torch.mm(clean_norm, noisy_norm.t())
    
    # 4. Filter by your 80% threshold
    matches_mask = similarity_matrix > threshold
    
    # 5. Define Ground Truth: The diagonal (i == j) are the TRUE matches
    N = len(clean_df)
    diagonal_mask = torch.eye(N, dtype=torch.bool)
    off_diagonal_mask = ~diagonal_mask
    
    # 6. Calculate the Confusion Matrix
    TP = (matches_mask & diagonal_mask).sum().item()   # True Positives (Correct matches)
    FP = (matches_mask & off_diagonal_mask).sum().item() # False Positives (Wrong matches)
    FN = (~matches_mask & diagonal_mask).sum().item()  # False Negatives (Missed matches)
    TN = (~matches_mask & off_diagonal_mask).sum().item()# True Negatives (Correctly ignored)
    
    # 7. Calculate Academic Metrics
    precision = TP / (TP + FP) if (TP + FP) > 0 else 0.0
    recall = TP / (TP + FN) if (TP + FN) > 0 else 0.0
    f1_score = 2 * (precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0
    fpr = FP / (FP + TN) if (FP + TN) > 0 else 0.0
    
    latency = (time.time() - start_time) * 1000 # Convert to milliseconds
    
    print("\n" + "="*60)
    print(" ADVANCED ACADEMIC METRICS: F-SDAE MODEL")
    print("="*60)
    print(f"Total Combinations Checked: {N * N:,}")
    print(f"Matrix Inference Latency:   {latency:.2f} ms")
    print("-" * 60)
    print(f"True Positives (Recovered): {TP:,}")
    print(f"False Positives (Errors):   {FP:,}")
    print(f"Missed Matches (FN):        {FN:,}")
    print("-" * 60)
    print(f"Recall (Sensitivity):       {recall:.4f}  ({recall*100:.2f}%)")
    print(f"Precision (Accuracy):       {precision:.4f}  ({precision*100:.2f}%)")
    print(f"F1-Score:                   {f1_score:.4f}")
    print(f"False Positive Rate (FPR):  {fpr:.6f}")
    print("="*60)

# Replace the execution line at the bottom of your script with this:
run_rigorous_evaluation(clean_df, chaos_df)

import numpy as np
from pprl_threshold_reselection import reselect_threshold

print("\n--- Running Validation-Split Threshold Selection ---")
# 1. Convert lists of tensors to numpy arrays
clean_npy = torch.stack(get_latent_vectors(clean_df)).cpu().numpy()
noisy_npy = torch.stack(get_latent_vectors(chaos_df)).cpu().numpy()

# 2. Stack them together into a single dataset
embeddings = np.vstack((clean_npy, noisy_npy))

# 3. Create ground-truth labels (0 to N-1 for clean, and repeated for noisy)
N = len(clean_df)
labels = np.concatenate((np.arange(N), np.arange(N)))

# 4. Run the validation-set threshold sweep
optimal_tau = reselect_threshold(embeddings, labels, seed=42)

print(f"\n[DONE] You can safely report tau* = {optimal_tau:.2f} in your paper!")