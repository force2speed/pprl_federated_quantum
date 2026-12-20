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
The repository includes two 500-record FEBRL files for the benchmark. To regenerate them, `pprl_demo/generate_data.py` downloads FEBRL4 and writes `hospital_a_academic.json` and `hospital_b_academic.json`.

Run (from `pprl_demo` venv):

```bash
python generate_data.py
```

Notes:
- Regenerating the files requires the optional `recordlinkage` package: `pip install recordlinkage`.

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
- `benchmark.py` trains reconstruction-only, adversarial, contrastive, and full-loss F-SDAE configurations, then reports pairwise Recall, Precision, and F1 over the bundled A/B records. The default cosine threshold is 0.95.

Run from the `pprl_demo` directory:

```bash
python benchmark.py --epochs 10 --threshold 0.95
```

The reported values are calculated from the checked-in FEBRL sample and may differ from results in the paper.

## 6) Key files (where to look)
- `pprl_demo/`
  - `hospital_node.py` — edge node implementation (tokenize/evaluate endpoints)
  - `matchmaker_node.py` — matchmaker / aggregator (broadcast router)
  - `models.py` — Pydantic schemas shared across services
  - `federated_transformation.py` — F‑SDAE model and helpers
  - `generate_data.py` — FEBRL4 data fetcher
  - `benchmark.py` — F-SDAE loss-term ablation and pairwise metrics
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


