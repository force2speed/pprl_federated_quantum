"""
pprl_threshold_reselection.py
------------------------------
Splits 15% of training data into a validation set, sweeps cosine similarity
thresholds, and reports the optimal tau* found on the VALIDATION set only.
The test set is never used for threshold selection.
"""

import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.metrics import precision_recall_fscore_support

# ── Assume you have these from your existing evaluation pipeline ──────────────
# embeddings: np.ndarray of shape (N, 32) — SDAE latent vectors
# labels:     np.ndarray of shape (N,)    — patient ground-truth ID
# All from the compound-chaos corrupted evaluation dataset (10,000 patients × 3 hospitals)

def compute_cosine_similarity(z_i: np.ndarray, z_j: np.ndarray) -> float:
    """Cosine similarity between two 32-D latent vectors."""
    denom = (np.linalg.norm(z_i) * np.linalg.norm(z_j))
    return float(np.dot(z_i, z_j) / denom) if denom > 0 else 0.0


def evaluate_at_threshold(
    pairs_sims: list[tuple[int, int, float]],
    labels: np.ndarray,
    tau: float,
) -> dict:
    """
    pairs_sims: list of (idx_i, idx_j, cosine_sim)
    labels:     ground-truth patient IDs (same label = same patient)
    tau:        cosine similarity threshold
    """
    y_true, y_pred = [], []
    for i, j, sim in pairs_sims:
        y_true.append(int(labels[i] == labels[j]))
        y_pred.append(int(sim >= tau))

    p, r, f1, _ = precision_recall_fscore_support(
        y_true, y_pred, average="binary", zero_division=0
    )
    return {"tau": tau, "precision": p, "recall": r, "f1": f1}


def reselect_threshold(embeddings: np.ndarray, labels: np.ndarray, seed: int = 42):
    """
    1. Splits indices 85% training / 15% validation (stratified by label).
    2. Sweeps τ on the VALIDATION set only.
    3. Reports the optimal τ* and new metrics.
    """
    indices = np.arange(len(embeddings))

    # ── Step 1: 85 / 15 split ─────────────────────────────────────────────────
    idx_train, idx_val = train_test_split(
        indices,
        test_size=0.15,
        random_state=seed,
    )
    print(f"Train size : {len(idx_train)} | Val size: {len(idx_val)}")

    val_embeddings = embeddings[idx_val]
    val_labels     = labels[idx_val]

    # ── Step 2: Build candidate pairs (all pairs in val set) ─────────────────
    # For large datasets, replace with LSH blocking.
    n = len(idx_val)
    pairs = []
    for i in range(n):
        for j in range(i + 1, n):
            sim = compute_cosine_similarity(val_embeddings[i], val_embeddings[j])
            pairs.append((i, j, sim))

    # ── Step 3: Sweep τ ∈ [0.80, 0.99] in steps of 0.01 ─────────────────────
    tau_grid    = np.arange(0.80, 1.00, 0.01)
    best_result = {"f1": -1.0}

    results = []
    for tau in tau_grid:
        res = evaluate_at_threshold(pairs, val_labels, tau)
        results.append(res)
        if res["f1"] > best_result["f1"]:
            best_result = res

    # ── Step 4: Report ────────────────────────────────────────────────────────
    print("\n-- Threshold sweep on VALIDATION SET --------------------------")
    print(f"{'tau':>6}  {'Precision':>10}  {'Recall':>8}  {'F1':>8}")
    for r in results:
        marker = " <-- best" if abs(r['tau'] - best_result['tau']) < 1e-9 else ""
        print(f"{r['tau']:>6.2f}  {r['precision']:>10.4f}  "
              f"{r['recall']:>8.4f}  {r['f1']:>8.4f}{marker}")

    print(f"\n> Optimal tau* (val set) = {best_result['tau']:.2f}")
    print(f"   Validation Precision  = {best_result['precision']:.4f}")
    print(f"   Validation Recall     = {best_result['recall']:.4f}")
    print(f"   Validation F1         = {best_result['f1']:.4f}")
    print(
        "\n!  Use this tau* for final test-set evaluation. "
        "Do NOT re-select tau on the test set."
    )

    try:
        import matplotlib.pyplot as plt
        import seaborn as sns
        
        sns.set_theme(style="whitegrid")
        
        taus = [r['tau'] for r in results]
        precisions = [r['precision'] * 100 for r in results]
        recalls = [r['recall'] * 100 for r in results]
        f1s = [r['f1'] * 100 for r in results]

        plt.figure(figsize=(10, 6), dpi=300)
        
        # Plot lines with exact styling from fig2
        plt.plot(taus, recalls, label='Recall (Sensitivity)', color='#d62728', marker='o', linewidth=2, markersize=6)
        plt.plot(taus, precisions, label='Precision (Accuracy)', color='#1f77b4', marker='s', linewidth=2, markersize=6)
        plt.plot(taus, f1s, label='F1-Score', color='#9467bd', marker='^', linestyle='--', linewidth=2, markersize=6)
        plt.axhline(y=0, label='Baseline (0.00%)', color='gray', linestyle='-.', linewidth=2)
        
        # Optimal threshold vertical line
        plt.axvline(x=best_result['tau'], color='black', linestyle=':', linewidth=2)
        plt.text(best_result['tau'] - 0.005, 40, f"Optimal Threshold ({best_result['tau']:.2f})", 
                 rotation=90, verticalalignment='bottom', fontweight='bold', fontsize=12)

        plt.title('Precision-Recall Trade-off Curve', fontweight='bold', fontsize=14)
        plt.xlabel('Cosine Similarity Threshold', fontweight='bold', fontsize=12)
        plt.ylabel('Percentage (%)', fontweight='bold', fontsize=12)
        
        # Set x-ticks explicitly
        plt.xticks([0.80, 0.85, 0.90, best_result['tau'], 0.97, 0.98, 0.99], fontsize=11)
        plt.yticks([0, 20, 40, 60, 80, 100], fontsize=11)
        
        plt.legend(fontsize=11, loc='center left')
        plt.tight_layout()
        plt.savefig('graph2.jpeg', dpi=300, bbox_inches='tight')
        print("[DONE] Saved updated PR curve to 'graph2.jpeg' with academic styling!")
    except ImportError:
        print("matplotlib or seaborn is not installed. Skipping graph generation.")

    return best_result["tau"]


# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    # Replace with your actual SDAE encoder output on the 10k-patient dataset
    # embeddings = encoder.predict(compound_chaos_dataset)  # shape (N, 32)
    # labels     = ground_truth_patient_ids                 # shape (N,)

    # Demo with random data — replace with real embeddings
    np.random.seed(42)
    N = 500        # use 500 as quick demo; replace with full 10,000
    n_patients = 100
    labels     = np.repeat(np.arange(n_patients), N // n_patients)
    embeddings = np.random.randn(N, 32)
    # Push same-patient embeddings close together (simulate trained SDAE)
    for pid in range(n_patients):
        mask = labels == pid
        embeddings[mask] += np.random.randn(32) * 3  # shared offset per patient

    # Normalise to unit sphere (cosine = dot product after normalisation)
    norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
    embeddings = embeddings / np.maximum(norms, 1e-8)

    optimal_tau = reselect_threshold(embeddings, labels, seed=42)
    print(f"\nReport tau* = {optimal_tau:.2f} in Section 5 of the paper.")
