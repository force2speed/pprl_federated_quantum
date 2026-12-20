import argparse
import json
import re
from pathlib import Path

import numpy as np
import torch
from sklearn.feature_extraction.text import TfidfVectorizer

from federated_transformation import PatientEncoder, train_local_model


DATA_DIR = Path(__file__).resolve().parent
ABLATIONS = (
    ("Recon only", 0.0, 0.0),
    ("+ Adversarial", 0.5, 0.0),
    ("+ Contrastive", 0.0, 1.0),
    ("Full F-SDAE (AI)", 0.5, 1.0),
)


def identity_key(patient_id):
    return re.sub(r"-(?:org|dup-\d+)$", "", str(patient_id))


def record_text(record):
    fields = (record.get(name) or "" for name in ("FIRST", "LAST", "BIRTHDATE", "ZIP"))
    return " ".join(str(value) for value in fields).lower()


def pairwise_metrics(scores, truth, threshold):
    predicted = scores >= threshold
    tp = int(np.logical_and(predicted, truth).sum())
    fp = int(np.logical_and(predicted, ~truth).sum())
    fn = int(np.logical_and(~predicted, truth).sum())
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {"precision": precision, "recall": recall, "f1": f1}


def run_ablation(data_dir=DATA_DIR, epochs=10, threshold=0.95, seed=7):
    with (data_dir / "hospital_a_academic.json").open() as source:
        hospital_a = json.load(source)
    with (data_dir / "hospital_b_academic.json").open() as source:
        hospital_b = json.load(source)

    all_records = hospital_a + hospital_b
    vectorizer = TfidfVectorizer(
        analyzer="char_wb", ngram_range=(2, 3), max_features=400
    )
    vectors = vectorizer.fit_transform(
        [record_text(record) for record in all_records]
    ).toarray()
    training_data = torch.tensor(vectors, dtype=torch.float32)
    identities = [identity_key(record["patient_id"]) for record in all_records]
    label_ids = {identity: index for index, identity in enumerate(sorted(set(identities)))}
    labels = torch.tensor(
        [label_ids[identity] for identity in identities],
        dtype=torch.long,
    )

    a_count = len(hospital_a)
    a_data = training_data[:a_count]
    b_data = training_data[a_count:]
    truth = np.equal.outer(
        identities[:a_count],
        identities[a_count:],
    )
    results = []

    for name, adversarial_weight, contrastive_weight in ABLATIONS:
        torch.manual_seed(seed)
        model = PatientEncoder(input_size=training_data.shape[1], embedding_size=16)
        train_local_model(
            model,
            training_data,
            epochs=epochs,
            labels=labels,
            adversarial_weight=adversarial_weight,
            contrastive_weight=contrastive_weight,
        )
        model.eval()
        with torch.no_grad():
            a_embeddings, _ = model(a_data)
            b_embeddings, _ = model(b_data)
            scores = (a_embeddings @ b_embeddings.T).cpu().numpy()
        results.append((name, pairwise_metrics(scores, truth, threshold)))

    return results


def main():
    parser = argparse.ArgumentParser(
        description="Evaluate F-SDAE loss-term ablations on the bundled noisy records."
    )
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--threshold", type=float, default=0.95)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()
    if args.epochs < 1:
        parser.error("--epochs must be positive")
    if not -1.0 <= args.threshold <= 1.0:
        parser.error("--threshold must be between -1 and 1")

    results = run_ablation(epochs=args.epochs, threshold=args.threshold, seed=args.seed)
    print(f"Ablation results at cosine threshold {args.threshold:.2f}")
    print(f"{'Configuration':<22} {'Recall (%)':>11} {'Prec. (%)':>11} {'F1 (%)':>9}")
    for name, metrics in results:
        print(
            f"{name:<22} {100 * metrics['recall']:>11.2f} "
            f"{100 * metrics['precision']:>11.2f} {100 * metrics['f1']:>9.2f}"
        )


if __name__ == "__main__":
    main()
