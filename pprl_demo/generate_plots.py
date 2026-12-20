import matplotlib.pyplot as plt
import numpy as np

# --- IEEE Formatting Setup ---
plt.style.use('seaborn-v0_8-whitegrid')
plt.rcParams.update({
    'font.size': 12,
    'axes.titlesize': 14,
    'axes.labelsize': 12,
    'legend.fontsize': 11,
    'figure.dpi': 300 
})

def plot_model_comparison():
    """Generates a grouped bar chart comparing F-SDAE to the Baseline."""
    metrics = ['Recall', 'Precision', 'F1-Score']
    fsdae_scores = [18.62, 40.27, 25.46]  
    baseline_scores = [0.00, 0.00, 0.00]

    x = np.arange(len(metrics))
    width = 0.35

    fig, ax = plt.subplots(figsize=(8, 5))
    rects1 = ax.bar(x - width/2, fsdae_scores, width, label='F-SDAE (AI)', color='#2ca02c', edgecolor='black')
    rects2 = ax.bar(x + width/2, baseline_scores, width, label='Baseline (Exact Hash)', color='#7f7f7f', edgecolor='black')

    ax.set_ylabel('Percentage (%)', fontweight='bold')
    ax.set_title('Model Performance on "Compound Chaos" Dataset', fontweight='bold')
    ax.set_xticks(x)
    ax.set_xticklabels(metrics, fontweight='bold')
    ax.set_ylim(0, 50)
    ax.legend()

   # Add data labels for F-SDAE (Green Bars)
    for rect in rects1:
        height = rect.get_height()
        ax.annotate(f'{height}%',
                    xy=(rect.get_x() + rect.get_width() / 2, height),
                    xytext=(0, 3), 
                    textcoords="offset points",
                    ha='center', va='bottom', fontweight='bold')

    # Add explicit "0.00%" labels for Baseline (Grey Bars)
    for rect in rects2:
        ax.annotate('0.00%',
                    xy=(rect.get_x() + rect.get_width() / 2, 0), # Anchor at y=0
                    xytext=(0, 3), 
                    textcoords="offset points",
                    ha='center', va='bottom', fontweight='bold', color='#555555')

    plt.tight_layout()
    plt.savefig('fig1_model_comparison.png')
    print("✅ Saved 'fig1_model_comparison.png'")

def plot_threshold_optimization():
    """Generates a line plot showing the Precision-Recall curve across thresholds."""
    thresholds = [0.80, 0.85, 0.90, 0.95, 0.97, 0.98, 0.99]
    recall = [65.16, 55.46, 40.48, 18.62, 8.34, 3.80, 0.62]
    precision = [1.23, 2.74, 8.32, 40.27, 74.60, 88.37, 96.88]
    f1_score = [2.42, 5.22, 13.80, 25.46, 15.00, 7.29, 1.23] 

    fig, ax = plt.subplots(figsize=(8, 5))

    ax.plot(thresholds, recall, marker='o', linestyle='-', color='#d62728', label='Recall (Sensitivity)', linewidth=2)
    ax.plot(thresholds, precision, marker='s', linestyle='-', color='#1f77b4', label='Precision (Accuracy)', linewidth=2)
    ax.plot(thresholds, f1_score, marker='^', linestyle='--', color='#9467bd', label='F1-Score', linewidth=2)
    
    # NEW: The flat grey baseline
    ax.plot(thresholds, [0]*len(thresholds), linestyle='-.', color='#7f7f7f', label='Baseline (0.00%)', linewidth=2)

    # Highlight the Optimal Threshold (0.95)
    ax.axvline(x=0.95, color='black', linestyle=':', linewidth=1.5)
    ax.text(0.945, 65, 'Optimal Threshold (0.95)', rotation=90, verticalalignment='center', fontweight='bold')

    ax.set_xlabel('Cosine Similarity Threshold', fontweight='bold')
    ax.set_ylabel('Percentage (%)', fontweight='bold')
    ax.set_title('Precision-Recall Trade-off Curve', fontweight='bold')
    ax.set_xticks(thresholds)
    
    # NEW: Moved legend to upper left to prevent overlap
    ax.legend(loc='center left')
    
    plt.tight_layout()
    plt.savefig('fig2_threshold_optimization.png')
    print("✅ Saved 'fig2_threshold_optimization.png'")

if __name__ == "__main__":
    plot_model_comparison()
    plot_threshold_optimization()