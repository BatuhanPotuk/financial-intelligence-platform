# AI-Powered Financial Intelligence Platform

Finansal işlem verilerini analiz eden, olağan dışı işlem davranışlarını tespit eden, kurumsal dokümanlarda semantik bilgi erişimi (RAG) sunan ve doğal dil sorularını doğrulanmış veriye dayalı (grounded) yanıtlayan AI destekli karar destek platformu.

- **1. Gün (Tamamlandı):** Credit Card Fraud Detection veri seti üzerinde CSV doğrulama, kontrollü temizlik, PostgreSQL entegrasyonu (`Dataset ID = 1`), 10 metrikli finansal analiz, Isolation Forest anomali tespiti ve dengesiz sınıf değerlendirme API'leri.
- **2. Gün (Tamamlandı):** Finansal PDF/TXT doküman yükleme, `PyMuPDF`/TXT metin çıkarma, örtüşen chunking, embedding üretimi (yerel `FastEmbed` veya `Gemini`/`OpenAI` API), `Qdrant` vektör veritabanı ve kaynak/sayfa referanslı semantik arama altyapısı.
- **3. Gün (Tamamlandı):** Hibrit (önce Python kuralı, belirsizse LLM fallback) ve çoklu-intent destekli yönlendirme, merkezi LLM istemcisi (`Google Gemini`, `OpenAI`, yerel `Ollama`), RAG + LLM kaynaklı soru-cevap, backend analitik + LLM entegrasyonu ve `POST /api/v1/assistant/query` API'si.

---

## Teknoloji Yığını ve Seçim Gerekçeleri

### 1. Gün — Veri, Analitik & Anomali Tespiti
- **Backend & API:** Python 3.14, FastAPI (`v0.3.0`), Uvicorn, Pydantic v2, Pydantic Settings
- **Veri İşleme & Analitik:** Pandas, NumPy
- **Anomali Tespiti:** Scikit-learn (`IsolationForest`, `RobustScaler`, `average_precision_score`, `roc_auc_score`)
- **Veritabanı:** PostgreSQL 16, SQLAlchemy 2.0, `psycopg2-binary` (toplu aktarım için PostgreSQL `COPY`)

### 2. Gün — RAG Altyapısı & Belge Zekâsı
| Bileşen | Seçilen Teknoloji | Seçim Gerekçesi |
|---|---|---|
| **PDF Metin Çıkarma** | `PyMuPDF` (`pymupdf`) | Hızlı C tabanlı motor, sayfa bazlı (`page_number`) güvenilir metin çıkarımı, harici Java bağımlılığı yok. |
| **Metin Temizleme & Chunking** | Saf Python | `chunk_size`, `chunk_overlap`, deterministik `chunk_id` ve sayfa referansı üzerinde tam kontrol; gereksiz framework karmaşıklığı eklemez. |
| **Embedding Üretimi** | Merkezi `EmbeddingProvider` (`fastembed` yerel varsayılan + `Gemini` / `OpenAI` API) | Yerel `BAAI/bge-small-en-v1.5` (~50 MB CPU ONNX) API anahtarı olmadan pratik semantik arama sağlar; `.env` üzerinden harici API'ye geçişi destekler. |
| **Vektör Veritabanı** | `Qdrant` (`qdrant-client`, yerel kalıcı mod) | Pydantic v2 / Python 3.14 uyumlu, ek Docker konteyneri gerektirmez (`data/vector_store/`), kosinüs benzerliği, `document_id` filtresi ve deterministik UUID5 ile duplikat önleme sunar. |

### 3. Gün — LLM Entegrasyonu & Hibrit Yönlendirme
| Bileşen | Seçilen Teknoloji | Seçim Gerekçesi |
|---|---|---|
| **LLM İstemcisi** | Merkezi `BaseLLMProvider` (`httpx` üzerinden `Google Gemini`, `OpenAI`, yerel `Ollama`) | Ek ağır SDK gerektirmez (`httpx` zaten kurulu), varsayılan `gemini-3.5-flash-lite` ile başlık tabanlı (`x-goog-api-key`) güvenli kimlik doğrulama, timeout ve `429`/`5xx` yeniden deneme sağlar. |
| **Intent Sınıflandırma** | Hibrit `HybridIntentClassifier` (Python kuralları + opsiyonel LLM fallback) | Belirgin sorularda `<1 ms` hız ve `0 token` maliyeti; belirsiz sorularda LLM fallback; tek soruda birden fazla alanı kapsayan **çoklu-intent** desteği. |
| **Test** | `pytest` + `httpx.MockTransport` | 55 otomatik birim ve API entegrasyon testi; ücretli API çağrısı yapmadan ve PostgreSQL Dataset ID 1'e dokunmadan çalışır. |

---

## Klasör ve Sistem Mimarisi

```text
financial-intelligence-platform/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI giriş noktası (v0.3.0, 15 endpoint) & Swagger (/docs)
│   │   ├── config.py                # .env tabanlı merkezi DB, RAG & LLM ayarları
│   │   ├── api/routes/              # HTTP katmanı: datasets, analytics, anomalies, documents, assistant
│   │   ├── database/                # SQLAlchemy engine, session, PostgreSQL COPY ingestion
│   │   ├── models/                  # ORM tabloları & Pydantic şemaları
│   │   ├── data_processing/         # 1. Gün: CSV yükleme, doğrulama, temizleme, profilleme
│   │   ├── financial_analytics/     # 1. Gün: 10 temel finansal metrik, tutar & zaman dağılımları
│   │   ├── anomaly_detection/       # 1. Gün: Isolation Forest & PR-AUC/F1/Precision@K
│   │   ├── rag/                     # 2. Gün: text_extractor, chunker, embeddings, vector_store
│   │   ├── llm/                     # 3. Gün: LLM & hibrit yönlendirme çekirdeği
│   │   │   ├── intent_classifier.py # Kural öncelikli + LLM fallback çoklu-intent sınıflandırıcı
│   │   │   ├── prompts.py           # Halüsinasyon önleyici grounding prompt şablonları
│   │   │   └── client.py            # Gemini / OpenAI / Ollama merkezi LLM istemcisi
│   │   └── services/                # Orkestrasyon: dataset, analytics, anomaly, document, retrieval, assistant
│   ├── scripts/                     # CLI doğrulama script'leri ve örnek finansal politika belgesi
│   ├── tests/                       # 55 pytest birim & API entegrasyon testi
│   └── requirements.txt
├── data/
│   ├── raw/                         # Orijinal değiştirilmemiş creditcard.csv (Git dışı)
│   ├── processed/                   # Geçici çıktılar (Git dışı)
│   ├── documents/                   # Yüklenen PDF/TXT belgeleri - UUID dosya adları (Git dışı)
│   └── vector_store/                # Yerel kalıcı Qdrant vektör veritabanı (Git dışı)
├── .env.example
├── .gitignore
└── README.md
```

### 3. Gün Doğal Dil Asistan Akışı (`POST /api/v1/assistant/query`)
```text
Kullanıcı Sorusu ──► Hibrit Intent Sınıflandırıcı (Önce Python kuralları, belirsizse LLM fallback)
                           │
         ┌─────────────────┼─────────────────┬──────────────────┐
         ▼                 ▼                 ▼                  ▼
financial_analytics  anomaly_analysis  document_search       general
(1. Gün Pandas/DB)  (1. Gün IsoForest) (2. Gün Qdrant RAG)  (Kavramsal)
         │                 │                 │                  │
         │                 │      [0 pasaj? -> LLM çağrılmaz,   │
         │                 │       insufficient_context döner]  │
         └─────────────────┴─────────────────┴──────────────────┘
                                   │  Çoklu-intent destekli doğrulanmış bağlam
                                   ▼
                     Grounded Prompt Builder (prompts.py)
                     (Sayı uydurma yok, kaynak/sayfa zorunlu, anomali ≠ fraud)
                                   │
                                   ▼
                     LLM Provider (Gemini / OpenAI / Ollama)
                                   │
                                   ▼
            JSON Yanıt: answer + intent(s) + sources + analytical_data + token_usage
```

---

## Kurulum

### 1. Sanal ortam oluştur ve bağımlılıkları kur (Windows)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r backend\requirements.txt
```

### 2. Ortam değişkenlerini (`.env`) ayarla

```powershell
Copy-Item .env.example .env
```

`.env` dosyası `.gitignore` ile korunur; API anahtarları ve şifreler **asla** kaynak koda yazılmaz.

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `POSTGRES_HOST` / `PORT` / `DB` / `USER` / `PASSWORD` | `localhost:5432/financial_intelligence` | PostgreSQL bağlantı bilgileri |
| `DOCUMENTS_DIR` / `MAX_DOCUMENT_SIZE_MB` | `data/documents` / `20` | Belge depolama klasörü ve boyut sınırı |
| `CHUNK_SIZE` / `CHUNK_OVERLAP` | `800` / `150` | Chunk boyutu ve örtüşme karakter sayısı |
| `EMBEDDING_PROVIDER` / `EMBEDDING_MODEL` | `local` / `BAAI/bge-small-en-v1.5` | Embedding sağlayıcısı (`local`, `gemini`, `openai`) |
| `VECTOR_DB_PATH` / `VECTOR_DB_COLLECTION` | `data/vector_store` / `financial_documents` | Yerel kalıcı Qdrant ayarları (opsiyonel `QDRANT_URL`) |
| `LLM_PROVIDER` | `gemini` | LLM sağlayıcısı: `gemini`, `openai` veya `ollama` |
| `LLM_MODEL` | `gemini-3.5-flash-lite` | Kullanılacak LLM modeli (`gpt-4o-mini` veya `llama3.2`) |
| `LLM_TEMPERATURE` / `LLM_MAX_TOKENS` | `0.1` / `1024` | Olgusal sadakat için düşük sıcaklık ve çıktı token limiti |
| `LLM_TIMEOUT_SECONDS` | `30.0` | LLM HTTP zaman aşımı süresi (saniye) |
| `LLM_ENABLE_INTENT_FALLBACK` | `true` | Belirsiz sorularda hibrit LLM intent fallback'ini açar/kapatır |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | *(yerel `.env`)* | Bulut API anahtarları (`.env` Git'e girmez) |
| `GEMINI_BASE_URL` / `OLLAMA_BASE_URL` | *(opsiyonel)* | Vertex AI Express veya yerel Ollama URL override |

### 3. PostgreSQL ve FastAPI Sunucusunu Başlat

```powershell
# Docker Desktop açıkken PostgreSQL konteynerini başlat:
docker start fip-postgres

# FastAPI sunucusunu başlat:
cd C:\Users\berat\Desktop\finans\financial-intelligence-platform
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --reload-dir backend --host 127.0.0.1 --port 8000
```

- **Swagger UI:** http://127.0.0.1:8000/docs
- **Health Check:** http://127.0.0.1:8000/health

---

## API Endpoint Özeti (Toplam 15 Endpoint)

### 1. Gün — Veri Setleri, Finansal Analiz & Anomali Tespiti
| Method | Endpoint | Açıklama |
|---|---|---|
| `GET` | `/health` | API ve PostgreSQL bağlantı durumu |
| `GET` | `/api/v1/datasets` | Kayıtlı veri setlerini ve analiz durumlarını listeler |
| `POST` | `/api/v1/datasets/upload` | CSV yükler, doğrular, temizler ve PostgreSQL'e aktarır |
| `GET` | `/api/v1/datasets/{dataset_id}/summary` | Veri seti özeti, duplikatlar, class dağılımı ve sınırlamalar |
| `GET` | `/api/v1/datasets/{dataset_id}/financial-analysis` | 10 temel finansal metrik, tutar dilimleri ve saatlik dağılım |
| `POST` | `/api/v1/datasets/{dataset_id}/anomalies/detect` | Isolation Forest anomali tespitini çalıştırır |
| `GET` | `/api/v1/datasets/{dataset_id}/anomalies/runs` | Anomali koşum geçmişini listeler |
| `GET` | `/api/v1/datasets/{dataset_id}/anomalies` | Tespit edilen anomalileri skor sırasına göre döndürür |
| `GET` | `/api/v1/datasets/{dataset_id}/anomalies/evaluation` | Precision, Recall, F1, PR-AUC, ROC-AUC, Confusion Matrix, Precision@K |

### 2. Gün — Belge Yönetimi & Semantik Arama (RAG)
| Method | Endpoint | Açıklama |
|---|---|---|
| `POST` | `/api/v1/documents/upload` | PDF veya TXT doküman yükler, doğrular ve PostgreSQL'e metadata kaydeder (`201`) |
| `GET` | `/api/v1/documents` | Yüklenen tüm belgeleri ve işlem durumlarını listeler |
| `GET` | `/api/v1/documents/{document_id}` | Belge metadata, sayfa/chunk sayısı ve işlem durumunu döndürür |
| `POST` | `/api/v1/documents/{document_id}/index` | Metin çıkarma, chunking, embedding ve Qdrant indeksleme (duplikat korumalı) |
| `POST` | `/api/v1/documents/search` | Doğal dil sorusuyla semantik arama ve kaynak pasaj döndürme |

### 3. Gün — LLM Doğal Dil Finansal Asistanı
| Method | Endpoint | Açıklama |
|---|---|---|
| `POST` | `/api/v1/assistant/query` | Hibrit intent yönlendirme, RAG + Analitik bağlamı ve kaynaklı LLM yanıtı |

---

## 3. Gün Örnek Asistan İstekleri (`POST /api/v1/assistant/query`)

### 1. Finansal Analitik Sorusu (Backend Pandas/PostgreSQL → Gemini)
```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/v1/assistant/query" -ContentType "application/json" -Body (@{question="Ortalama islem tutari ve fraud orani nedir?"; dataset_id=1} | ConvertTo-Json) | ConvertTo-Json -Depth 6
```

### 2. Çoklu-Intent Sorusu (Politika RAG + Isolation Forest Anomalileri → Gemini)
```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/v1/assistant/query" -ContentType "application/json" -Body (@{question="According to the financial policy, how should we review the detected anomalies?"; dataset_id=1} | ConvertTo-Json) | ConvertTo-Json -Depth 6
```

Örnek yanıt yapısı:
```json
{
  "question": "According to the financial policy, how should we review the detected anomalies?",
  "intent": "anomaly_analysis",
  "intents": ["anomaly_analysis", "document_search"],
  "is_multi_intent": true,
  "intent_confidence": 0.95,
  "intent_method": "rule_based",
  "answer": "Based on the financial policy and verified analytics data... (Source: sample_financial_policy.txt, Section 3 & 4)",
  "sources": [{ "document_name": "sample_financial_policy.txt", "page_number": null, "similarity_score": 0.801163 }],
  "analytical_data": { "anomaly_analysis": { "anomaly_count": 570, "evaluation": { "metrics": { "pr_auc": 0.1475 } } } },
  "provider": "gemini",
  "model": "gemini-3.5-flash-lite",
  "token_usage": { "prompt_tokens": 2764, "completion_tokens": 298, "total_tokens": 3062 },
  "status": "completed",
  "warnings": [],
  "error": null
}
```

---

## Testleri Çalıştırma

```powershell
.\.venv\Scripts\python.exe -m pytest backend\tests\ -v
```

Tüm 55 birim ve entegrasyon testi mock LLM/embedding ve bellek içi SQLite + Qdrant ile çalışır; harici API kotası harcamaz ve PostgreSQL'deki **Dataset ID 1** verisine dokunmaz.

---

## Mevcut Sınırlamalar ve Gelecek İyileştirmeler

1. **Durumsuz (Stateless) Asistan (3. Gün İlk Sürüm):** Her `/assistant/query` isteği bağımsız işlenir; kullanıcı bazlı çok turlu sohbet geçmişi (*conversation memory*) ilerleyen aşamalar için planlanmıştır.
2. **Taranmış / Görsel PDF'ler (OCR Sınırlaması):** `PyMuPDF` yalnızca gömülü metin katmanını okur; görsel PDF'ler için OCR (ör. Tesseract) gelecek iyileştirmedir.
3. **Sayısal Hesaplama ve SQL Güvenliği:** LLM ham işlem satırlarından hesaplama yapmaz ve kullanıcı prompt'undan serbest SQL üretmez; tüm sayısal metrikler doğrulanmış Python/Pandas/PostgreSQL servislerinden sağlanır.
4. **`V1–V28` Anonimliği & Anomali ≠ Fraud:** `V1–V28` PCA bileşenleri için iş anlamı uydurulmaz; Isolation Forest istatistiksel aykırı değer tespit eder (doğrulanmış fraud değildir) ve sınıf dengesizliği (%0.1727 fraud) nedeniyle PR-AUC, Precision, Recall ve F1-score ile değerlendirilir.
5. **Windows PowerShell 5.1 Türkçe Karakter Notu:** PowerShell 5.1 varsayılan konsol kodlaması UTF-8 JSON çıktısında Türkçe karakterleri bozuk gösterebilir (API yanıtı gerçekte saf UTF-8'dir; Swagger UI'da veya `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8` sonrasında düzgün görünür).
