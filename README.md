# AI-Powered Financial Intelligence Platform

<p align="left">
  <strong>English</strong> | <a href="docs/README.tr.md">Türkçe (Turkish)</a>
</p>

![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-v0.5.0-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Qdrant](https://img.shields.io/badge/Qdrant-Vector%20DB-DC244C)
![Tests](https://img.shields.io/badge/Backend%20Tests-71%20Passed-16A34A)

An end-to-end **Financial Intelligence, Anomaly Detection, RAG, and Decision Support Platform** built with **FastAPI**, **PostgreSQL**, **Scikit-learn / XGBoost**, **Qdrant**, **Google Gemini (provider-independent)**, and a dark-mode **React + TypeScript + Recharts** executive dashboard.

It ingests high-volume transaction data (`284,807` card transactions) and financial policy documents (PDF/TXT), computes deterministic financial analytics, scores statistical anomalies with Isolation Forest, benchmarks 5 ML models across 3 learning paradigms, retrieves policy citations via Qdrant RAG, and synthesizes evidence-backed risk assessments and natural-language answers without letting an LLM invent numbers or hallucinate documents.

---

## Key Capabilities (End-to-End)

- **Financial Analytics & PostgreSQL Ingestion:** Bulk CSV ingestion via PostgreSQL `COPY`, 10 verified financial metrics, amount percentiles (`p25–p99`), class comparisons, 8 amount brackets, and 48-hour relative hourly distributions.
- **Production Anomaly Detection:** Unsupervised **Isolation Forest** baseline (`contamination=0.002`, `n_estimators=200`) with full confusion matrix (`TP/FP/FN/TN`), `Precision`, `Recall`, `F1-Score`, `PR-AUC` (`85.36x` lift over random baseline), `ROC-AUC`, and `Precision@K` (`Top-100 / Top-500 / Top-1000`).
- **Controlled ML Model Benchmarking:** Zero-leakage `60/20/20` stratified comparison across **Existing Isolation Forest**, **Improved Isolation Forest**, **Local Outlier Factor (LOF)**, **Random Forest**, and **XGBoost** with explicit shadow-mode governance (no automatic production promotion).
- **Document Processing & Qdrant RAG:** Safe PDF/TXT upload, `PyMuPDF` page-preserving extraction, configurable overlapping chunking, local CPU **FastEmbed** (`BAAI/bge-small-en-v1.5`, zero API quota) or cloud embeddings, and persistent **Qdrant** semantic search with deterministic deduplication.
- **Grounded Multi-Intent AI Assistant:** Hybrid rule-first + optional LLM-fallback router supporting single- and multi-intent questions (`financial_analytics`, `anomaly_analysis`, `document_search`, `general`). Pure document queries with `0` retrieved chunks short-circuit to `insufficient_context` without calling the LLM.
- **Automated AI Insights & Decision Support Engine:** Bonferroni-adjusted Wilson confidence intervals, transparent `0–100` dataset-level risk index with `<50%` `insufficient_evidence` guard, 10 prioritized recommendations, strict separation of observed metrics vs. model estimates, and optional on-demand Gemini enrichment (`use_llm=false` by default = `0` LLM tokens on page load) with automatic deterministic fallback.
- **5-Page Live Executive Web App:** Responsive React + TypeScript + Tailwind + Recharts interface (`Dashboard`, `Anomaly Detection`, `Decision Support`, `AI Assistant`, `Reports & Export Center`) supporting real client-side `.csv`, `.json`, and `.md` exports, automatic `/health` monitoring, and `375px` mobile ergonomics.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Frontend["Frontend (React 18 + TypeScript + Vite + Recharts)"]
        UI["5 Live Pages: Dashboard · Anomalies · Decision Support · AI Assistant · Reports"]
        Proxy["Vite Dev Proxy (/api & /health)"]
        UI --> Proxy
    end

    subgraph Backend["FastAPI Backend (v0.5.0 · 17 Endpoints)"]
        API["REST Routers (/api/v1/*)"]
        Router["Hybrid Multi-Intent Router (Rules + LLM Fallback)"]
        Analytics["Financial Analytics & Decision Support Engine (Pandas + Wilson/Bonferroni)"]
        Anomaly["Isolation Forest Detector & Evaluator"]
        RAG["PyMuPDF + Chunker + FastEmbed Retrieval"]
        LLM["Provider-Independent LLM Client (Gemini / OpenAI / Ollama)"]

        API --> Analytics
        API --> Anomaly
        API --> RAG
        API --> Router
        Router --> Analytics
        Router --> Anomaly
        Router --> RAG
        Analytics --> LLM
        Anomaly --> LLM
        RAG --> LLM
    end

    subgraph Storage["Persistence & Offline Benchmarks"]
        PG[("PostgreSQL 16\n(datasets, transactions, anomaly_runs, documents)")]
        Qdrant[("Qdrant Vector DB\n(persistent local chunks + cosine search)")]
        Exp["Offline ML Artifacts\n(docs/model-experiments/experiment_results.json)"]
    end

    Proxy --> API
    Analytics <--> PG
    Anomaly <--> PG
    RAG <--> PG
    RAG <--> Qdrant
    Analytics -. read-only .-> Exp
```

---

## Interface Showcase (5 Live Pages)

Screenshots are organized under `docs/screenshots/` (captured from the live local stack on Dataset #1 `creditcard.csv`):

| Page | Route | What It Connects To & Displays | Screenshot File |
|---|---|---|---|
| **Dashboard Overview** | `/` | 6 Stripe-style KPI cards (`284.8K` tx, `25.16M` unitless gross flow, separated Average `88.35` & Median `22.00`, Confirmed Fraud `492`, Detected Anomalies `570`), 4 Recharts visuals, 2×2 `ACTUAL × PREDICTED` Confusion Matrix, 4-part `Finding / Evidence / Interpretation / Recommended Action` panels, and locked on-demand Gemini enrichment. | `docs/screenshots/dashboard.png` |
| **Anomaly Detection** | `/anomalies` | Paginated, searchable, sortable outlier console (`ROW-ID`, relative time, unitless amount, anomaly score, separate Ground-Truth `TP`/`FP` column), active Production Isolation Forest vs. read-only Offline ML Benchmarks selector, and confirmed `Run Detection`. | `docs/screenshots/anomalies.png` |
| **Decision Support** | `/decision-support` | `75.0 / 100 (HIGH)` dataset risk index, 6 category evaluations, 3-part epistemic separation (`Verified Findings` / `Model Outputs` / `Interpretations`), priority-filtered recommendations with evidence & limitations, and opt-in Gemini enrichment. | `docs/screenshots/decision-support.png` |
| **AI Assistant** | `/assistant` | Live `POST /api/v1/assistant/query` chat, safe GFM Markdown rendering (`react-markdown` + `remark-gfm`), multi-intent badges, collapsible verified backend evidence, `RAG Document Scope` filter, and clickable page/chunk citation cards. | `docs/screenshots/ai-assistant.png` |
| **Reports & Export Center** | `/reports` | Live master-detail preview and real browser Blob downloads: Executive Summary (`.md`), Decision Support Risk Report (`.json`), Financial Analytics Snapshot (`.json`), Anomaly Records (`.csv`) + Evaluation (`.json`), and `Export All Bundle (JSON)`. | `docs/screenshots/reports.png` |

> **Live UI Screenshots:** Once captured into `docs/screenshots/` using the project's live stack (`dashboard.png`, `anomalies.png`, `decision-support.png`, `ai-assistant.png`, `reports.png`), they render directly below:

| Executive Dashboard | Anomaly Detection |
| :---: | :---: |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Anomaly Detection](docs/screenshots/anomalies.png) |

| Decision Support | AI Assistant (RAG + Gemini) | Reports & Export Center |
| :---: | :---: | :---: |
| ![Decision Support](docs/screenshots/decision-support.png) | ![AI Assistant](docs/screenshots/ai-assistant.png) | ![Reports](docs/screenshots/reports.png) |

---

## ML Model Comparison Results

Five models across three learning paradigms were evaluated offline on an identical zero-leakage **60% Train (`170,883` tx, `295` fraud) / 20% Validation (`56,962` tx, `99` fraud) / 20% Locked Test (`56,962` tx, `98` fraud)** stratified split (`RobustScaler` fitted on Train only).

Full report: [docs/model-experiments/day4_model_comparison_report.md](docs/model-experiments/day4_model_comparison_report.md) · Raw JSON: [docs/model-experiments/experiment_results.json](docs/model-experiments/experiment_results.json)

| Model | Paradigm | Precision | Recall | F1-Score | PR-AUC | ROC-AUC | TP | FP | FN | Train (s) | Predict (s) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Existing Isolation Forest** | Unsupervised | `0.2586` | `0.3061` | `0.2804` | `0.1564` | `0.9539` | `30` | `86` | `68` | `2.663` | `1.285` |
| **Improved Isolation Forest** (`F3`, `n=100`, `max_samples=0.05`) | Unsupervised | `0.3000` | `0.3673` | `0.3303` | `0.2826` | `0.9598` | `36` | `84` | `62` | `2.408` | `0.926` |
| **Local Outlier Factor (LOF)** (`normal-only`, `novelty=True`, `k=50`) | Semi-Supervised | `0.4129` | `0.6531` | `0.5059` | `0.3791` | `0.9565` | `64` | `91` | `34` | `216.126` | `142.579` |
| **Random Forest** (`n=200`, `max_depth=14`, `thr=0.3493`) | Supervised | `0.8283` | **`0.8367`** | `0.8325` | `0.8301` | `0.9642` | **`82`** | `17` | **`16`** | `206.256` | `0.529` |
| **XGBoost** (`scale_pos_weight=1.0`, `thr=0.4655`) | Supervised | **`0.9186`** | `0.8061` | **`0.8587`** | **`0.8718`** | **`0.9783`** | `79` | **`7`** | `19` | `12.829` | **`0.224`** |

> **Governance Note:** Unsupervised models (`Isolation Forest`) do not see fraud labels and detect statistical novelty; supervised models (`XGBoost`, `Random Forest`) learn from labeled fraud. Because `creditcard.csv` retains `1,081` exact duplicate rows (`19` fraud) and has only `98` test frauds without an out-of-time split, **no offline candidate is auto-promoted** — the active PostgreSQL production baseline remains `Isolation Forest` (`PR-AUC 0.1475`, `570` flagged anomalies, `TP=136`, `FP=434`, `FN=356` on full 284,807 rows), while `XGBoost` is recommended for **shadow-mode validation** (`REC-ML-01`).

| Precision / Recall / F1 / PR-AUC | Precision-Recall Curves | Training & Inference Latency |
| :---: | :---: | :---: |
| ![Metric Comparison](docs/model-experiments/figures/precision_recall_comparison.png) | ![PR Curves](docs/model-experiments/figures/pr_curves.png) | ![Latency](docs/model-experiments/figures/training_and_inference_times.png) |

---

## Technical Documentation & Case Study Index

| Document | Scope |
|---|---|
| [docs/CASE_STUDY.md](docs/CASE_STUDY.md) | 15-section executive financial intelligence & fraud risk case study on `creditcard.csv` |
| [docs/DECISION_SUPPORT.md](docs/DECISION_SUPPORT.md) | Statistical risk engine (`Wilson` + `Bonferroni`), equal-weight index, and 10 prioritized recommendation rules |
| [docs/AI_INSIGHTS.md](docs/AI_INSIGHTS.md) | Automated financial insights architecture, grounding boundaries, and deterministic fallback behavior |
| [docs/model-experiments/day4_model_comparison_report.md](docs/model-experiments/day4_model_comparison_report.md) | Detailed Day 4 ML experimentation methodology, ablation study, and FP/FN monetary error analysis |
| [docs/model-experiments/day4_model_comparison.ipynb](docs/model-experiments/day4_model_comparison.ipynb) | Reproducible Google Colab experiment notebook |
| [docs/README.tr.md](docs/README.tr.md) | Full Turkish documentation (Türkçe dokümantasyon) |

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript 5.6, Vite 6, Tailwind CSS 3.4, React Router 6, Axios, Recharts 2.15, Lucide React, `react-markdown`, `remark-gfm` |
| **Backend & API** | Python 3.11+, FastAPI (`v0.5.0`), Uvicorn, Pydantic v2, Pydantic Settings, SQLAlchemy 2.0, `httpx` |
| **Data & ML** | Pandas, NumPy, Scikit-learn (`IsolationForest`, `LocalOutlierFactor`, `RandomForestClassifier`, `RobustScaler`), XGBoost |
| **RAG & LLM** | PyMuPDF (`pymupdf`), FastEmbed (`BAAI/bge-small-en-v1.5`), Qdrant (`qdrant-client`), Provider-Independent LLM Client (`Google Gemini`, `OpenAI`, `Ollama`) |
| **Storage & Testing** | PostgreSQL 16 (`psycopg2-binary`, bulk `COPY`), Persistent Local Qdrant, `pytest` (71 automated backend tests) |

---

## Quick Start

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and `npm`
- **PostgreSQL 16** (local install or Docker container, e.g., `fip-postgres` on `localhost:5432`)
- **Dataset:** Download Kaggle [Credit Card Fraud Detection](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud) (`creditcard.csv`) and place it at `data/raw/creditcard.csv` (ignored by Git).

### 1. Environment Configuration
```powershell
Copy-Item .env.example .env
```
Edit `.env` with your local PostgreSQL password and optional `GEMINI_API_KEY` (only needed for live LLM explanations and AI Assistant replies; all deterministic analytics, RAG retrieval, and tests work with zero LLM API keys).

> **Frontend Proxy Note:** `frontend/.env.example` documents `VITE_API_BASE_URL`. Leaving `frontend/.env` unset defaults to `/api/v1` via Vite's built-in proxy (`frontend/vite.config.ts` → `http://127.0.0.1:8000`) with zero CORS changes required.

### 2. Backend Setup & Run
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\pip.exe install -r backend\requirements.txt

# Start PostgreSQL (Docker example)
docker start fip-postgres

# Initialize tables & verify DB connection
.\.venv\Scripts\python.exe backend\scripts\init_and_test_db.py

# Start FastAPI backend on http://127.0.0.1:8000
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --reload-dir backend --host 127.0.0.1 --port 8000
```
- Swagger UI: `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/health`

### 3. Frontend Setup & Run
```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```
- Open the live platform at `http://127.0.0.1:5173`

### 4. Verification & Tests
```powershell
# Backend test suite (71 unit & API integration tests, 0 external API calls)
.\.venv\Scripts\python.exe -m pytest backend\tests\ -q

# Frontend TypeScript check & production build
cd frontend
npx tsc --noEmit
npm run build
```

---

## API Overview (17 Endpoints)

Full interactive OpenAPI documentation is available at `http://127.0.0.1:8000/docs`.

| Domain | Method | Endpoint | Purpose |
|---|---|---|---|
| **Health** | `GET` | `/health` | API and PostgreSQL connectivity status |
| **Datasets** | `GET` | `/api/v1/datasets` | List ingested datasets and analysis status |
| | `POST` | `/api/v1/datasets/upload` | Upload, validate, and bulk-ingest CSV via PostgreSQL `COPY` |
| | `GET` | `/api/v1/datasets/{id}/summary` | Dataset schema, duplicate counts, class split, and limitations |
| **Analytics** | `GET` | `/api/v1/datasets/{id}/financial-analysis` | 10 financial metrics, percentiles, 8 amount brackets, 48h hourly breakdown |
| **Anomalies** | `POST` | `/api/v1/datasets/{id}/anomalies/detect` | Trigger Isolation Forest anomaly scoring run |
| | `GET` | `/api/v1/datasets/{id}/anomalies/runs` | List historical anomaly runs for a dataset |
| | `GET` | `/api/v1/datasets/{id}/anomalies` | Paginated anomaly records sorted by descending anomaly score |
| | `GET` | `/api/v1/datasets/{id}/anomalies/evaluation` | Confusion matrix (`TP/FP/FN/TN`), Precision, Recall, F1, PR-AUC, ROC-AUC, Precision@K |
| **RAG Documents** | `POST` | `/api/v1/documents/upload` | Validate & store PDF/TXT with UUID filename and DB metadata |
| | `GET` | `/api/v1/documents` | List uploaded documents and indexing status |
| | `GET` | `/api/v1/documents/{doc_id}` | Inspect document metadata, page count, and chunk count |
| | `POST` | `/api/v1/documents/{doc_id}/index` | Extract text, chunk with overlap, embed, and upsert into Qdrant |
| | `POST` | `/api/v1/documents/search` | Semantic passage retrieval with document/page references and cosine scores |
| **AI Assistant** | `POST` | `/api/v1/assistant/query` | Hybrid multi-intent routing + grounded LLM synthesis with citations & evidence |
| **AI Insights** | `GET` | `/api/v1/insights` | Automated financial, anomaly, trend, and ML benchmark insights (`use_llm=false` supported) |
| **Decision Support** | `GET` | `/api/v1/decision-support` | Statistical risk assessment (`Wilson`/`Bonferroni`), risk index, and prioritized actions |

---

## Dataset Source & Known Limitations

- **Dataset Source:** Kaggle / ULB Machine Learning Group — [Credit Card Fraud Detection (`mlg-ulb/creditcardfraud`)](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud) (`284,807` transactions, `492` confirmed fraud = `0.1727%`).
- **PCA Anonymization (`V1–V28`):** Features `V1–V28` are PCA-transformed; no cardholder ID, merchant category, geography, or device fingerprint exists.
- **Unitless Gross Flow (No Currency):** The dataset contains no currency column. Amounts are displayed without `$`/`€` symbols and represent gross transaction flow — **never** institutional revenue or profit.
- **48-Hour Relative Time Window:** `Time` records elapsed seconds from the first transaction without calendar dates or time zones. Hourly spikes are intra-window observations, not proven seasonal trends.
- **Anomaly ≠ Confirmed Fraud:** Unsupervised Isolation Forest identifies statistical outliers for analyst review, not verified fraudulent activity.
- **Scanned Image PDFs (OCR):** `PyMuPDF` extracts embedded text layers; image-only scanned PDFs raise a clear validation error and require OCR preprocessing.
- **Stateless Assistant:** `/api/v1/assistant/query` processes each request statelessly (conversation history is managed client-side per session).

---

## Future Improvements

1. **One-Command Docker Compose Stack:** Bundle PostgreSQL, Qdrant, FastAPI, and Nginx/React into a single `docker compose up` workflow.
2. **OCR Support for Scanned PDFs:** Add Tesseract or Vision OCR fallback for image-only financial statements and regulatory scans.
3. **Authentication & RBAC:** Add OAuth2/JWT user authentication, role-based access control, and persistent per-user assistant chat threads.
4. **Streaming & Shadow-Mode Scoring:** Score live transaction streams with dual-layer shadow evaluation (`XGBoost` + `Improved Isolation Forest`) and drift alerting.
5. **Frontend Bundle Code-Splitting:** Configure `vite.config.ts` `manualChunks` to split Recharts and Markdown vendors into lazy-loaded chunks.
