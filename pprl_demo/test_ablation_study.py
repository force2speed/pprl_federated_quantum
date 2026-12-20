import unittest

import numpy as np
import torch

from benchmark import identity_key, pairwise_metrics
from federated_transformation import (
    PatientEncoder,
    supervised_contrastive_loss,
    train_local_model,
)


class AblationStudyTests(unittest.TestCase):
    def test_identity_key_removes_hospital_record_suffix(self):
        self.assertEqual(identity_key("rec-123-org"), "rec-123")
        self.assertEqual(identity_key("rec-123-dup-0"), "rec-123")

    def test_pairwise_metrics_count_true_and_false_links(self):
        scores = np.array([[0.99, 0.96], [0.20, 0.10]])
        truth = np.array([[True, False], [False, True]])

        metrics = pairwise_metrics(scores, truth, threshold=0.95)

        self.assertEqual(metrics, {"precision": 0.5, "recall": 0.5, "f1": 0.5})

    def test_supervised_contrastive_loss_is_finite_and_differentiable(self):
        embeddings = torch.tensor(
            [[1.0, 0.0], [0.9, 0.1], [0.0, 1.0], [0.1, 0.9]],
            requires_grad=True,
        )
        labels = torch.tensor([0, 0, 1, 1])

        loss = supervised_contrastive_loss(embeddings, labels)
        loss.backward()

        self.assertTrue(torch.isfinite(loss))
        self.assertIsNotNone(embeddings.grad)

    def test_trainer_runs_with_both_optional_loss_terms(self):
        torch.manual_seed(1)
        data = torch.rand(4, 8)
        labels = torch.tensor([0, 1, 0, 2])
        model = PatientEncoder(input_size=8, embedding_size=2)

        weights = train_local_model(
            model,
            data,
            epochs=1,
            labels=labels,
            adversarial_weight=0.5,
            contrastive_weight=1.0,
        )

        self.assertTrue(weights)


if __name__ == "__main__":
    unittest.main()
