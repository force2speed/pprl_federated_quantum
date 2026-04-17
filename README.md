# pprl_federated_quantum — PQ‑Secure: Federated PPRL Prototype

This repository contains a research prototype for federated, privacy‑preserving record linkage (PPRL) using a stacked denoising autoencoder (F‑SDAE), a stateless Matchmaker, and a React frontend. The project demonstrates a zero‑trust end‑to‑end flow (tokenization at edge nodes → federated matching → ZKP verification → PQC archival).

Quick highlights
- F‑SDAE (AI) learns 16/32‑dim semantic embeddings that are robust to "Compound Chaos" (1–3 simultaneous corruptions per record).
- Federated star topology: multiple FastAPI hospital edge nodes + stateless Matchmaker (client provides target_node_urls).
- Threshold for accepting matches: **0.95** (empirically selected as F1‑optimal for the Compound Chaos benchmark).
- PQ‑Secure glue: Groth16 ZKP proofs and hybrid PQC vault (CRYSTALS‑Kyber + X25519 + dual signatures).

Contents of this README
1. Quick start (run the demo locally)
2. Generate / prepare datasets
3. Backend: run Matchmaker and Hospital nodes
4. Frontend: run the React UI
5. Evaluation & metrics
6. Key files and where to look
7. Troubleshooting
8. License & contact

---

## 1) Quick start (Windows bash / Git Bash)
Open separate terminals for each process (Matchmaker, Hospital nodes, Frontend). From the repo root:

```bash
# 1. Prepare Python virtual environment
cd "pprl_demo"
py -3 -m venv .venv
# Activate (Git Bash / bash on Windows)
source .venv/Scripts/activate
# If using WSL or Linux:
# source .venv/bin/activate

# 2. Install Python deps
pip install --upgrade pip
pip install -r requirements.txt
```

Now start services (each in its own terminal):

```bash
# Matchmaker (Cloud Aggregator)
uvicorn matchmaker_node:app --port 8000 --reload

# Hospital Edge Node A (Initiator)
uvicorn hospital_node:app --port 8001 --reload

# Hospital Edge Node B
uvicorn hospital_node:app --port 8002 --reload

# Hospital Edge Node C (optional)
uvicorn hospital_node:app --port 8003 --reload
```

Open the frontend (separate terminal):

```bash
cd "QUANTUM/client2"
npm install
# Development server
npm run dev
# (or build for production)
# npm run build
```
The Vite dev server typically shows the local URL (e.g. `http://localhost:8080`).

## 2) Generate / prepare datasets
Two helper scripts exist in `pprl_demo/`:
- `generate_data.py` — downloads FEBRL dataset (recordlinkage) and exposes raw frames.
- `generate_chaos_data.py` — builds the expanded baseline (`clean_patient_data_expanded.csv`) and the Compound Chaos dataset (`chaos_patient_data.csv`).

Run (from `pprl_demo` venv):

```bash
py generate_chaos_data.py
```

Notes:
- `generate_chaos_data.py` will create `clean_patient_data_expanded.csv` and `chaos_patient_data.csv`.
- If `recordlinkage` is missing, install it in the venv: `pip install recordlinkage`.

## 3) Backend notes (what each service does)
- `hospital_node.py`
  - Endpoints: `/tokenize` (tokenize JSON records and store them in-memory), `/evaluate-query` (evaluate federated queries forwarded by matchmaker).
  - The node keeps `LOCAL_RECORDS` in memory only (no PHI is written to disk by the node during runtime).
  - Match acceptance threshold is currently locked at **0.95**. To change it, edit the comparison in `hospital_node.py` where `val > 0.95`.
  - The node expects `vectorizer.pkl` and `global_model.pth` to exist in `pprl_demo/` for semantic embedding inference.

- `matchmaker_node.py`
  - Receives the initiator's tokenized query + `target_node_urls` array and forwards the query to each target URL (stateless broadcast).
  - Aggregates and returns `MatchPair` results with source node metadata.

## 4) Frontend (React / QUANTUM/client2)
- Main page for patient discovery is `src/pages/DiscoveryPage.tsx`. The project includes `sampleData` and a UI to load sample JSON into nodes, tokenize locally, and broadcast linkage queries.
- Typical commands:

```bash
cd QUANTUM/client2
npm install
npm run dev   # start dev server
# npm run build  # build production bundle
```

## 5) Evaluation & metrics
- `evaluate.py` computes latent embeddings for the clean vs chaos datasets and performs a threshold sweep (τ ∈ [0.80, 0.99]). It prints Recall, Precision, and F1 for each tested threshold and indicates the empirically optimal threshold (0.95).

Run the evaluator from within the `pprl_demo` venv:

```bash
py evaluate.py
```

If you want the fast matrix N×N evaluation, `evaluate.py` contains a `run_rigorous_evaluation()` mode which computes the full cosine similarity matrix and reports TP/FP/FN/TN counts (may be heavy on memory for very large datasets).

## 6) Key files (where to look)
- `pprl_demo/`
  - `hospital_node.py` — edge node implementation (tokenize/evaluate endpoints)
  - `matchmaker_node.py` — matchmaker / aggregator (broadcast router)
  - `models.py` — Pydantic schemas shared across services
  - `federated_transformation.py` — F‑SDAE model and helpers
  - `generate_chaos_data.py` — dataset generator for Compound Chaos
  - `generate_data.py` — FEBRL fetcher
  - `evaluate.py` — evaluation and threshold sweep scripts
  - `global_model.pth` and `vectorizer.pkl` — trained model & vectorizer (required for inference)
- `QUANTUM/client2/` — React/TypeScript frontend; `src/pages/DiscoveryPage.tsx` is the main discovery UI

## 7) Troubleshooting
- `ModuleNotFoundError: No module named 'recordlinkage'` → install in the venv: `pip install recordlinkage`.
- If `py` command is not found, try `python` or `python3` depending on your environment.
- Vite dev server port: defaults printed by `npm run dev` — if port conflicts arise, change `PORT` env var or Vite config.
- Large similarity matrices can use a lot of RAM — for big datasets prefer LSH/blocked evaluation or smaller sample sizes.

## 8) Security & data handling notes
- The demo intentionally keeps raw records in memory (`LOCAL_RECORDS`) at the hospital node; this is **by design** to simulate zero‑trust/locality (records are not persisted by the node across restarts).
- The matchmaker is stateless and routes tokens only. The project includes ZKP verification logic in its design and placeholders for PQC vault flows; review `matchmaker_node.py` and `pprl_demo/` docs for implemented details.

## 9) Contribution, citation, and contact
If you use or build on this work for academic purposes, cite the project/paper and include the authors: Dhruv Dhoundiyal and Chintu Kadian, VIT Chennai.

For questions or to contribute, open an issue or contact the authors by email:
- dhruv.dhoundiyal2023@vitstudent.ac.in
- chintu.kadian2023@vitstudent.ac.in

## 10) License
Add your preferred license file (`LICENSE`). If you want a recommended license for academic prototypes, consider the MIT license or an OSI‑approved permissive license.

---

Happy to add a short `docker-compose.yml` to run the matchmaker + 3 hospital nodes + frontend, or to add CI scripts or a quick-run script that launches all services concurrently. Which would you like next?
