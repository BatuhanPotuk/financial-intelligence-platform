# AI-Powered Financial Intelligence Platform

Finansal işlem verilerini analiz eden, olağan dışı işlem davranışlarını tespit eden ve kurumsal finansal dokümanlar üzerinde semantik bilgi erişimi (RAG) sunan AI destekli karar destek platformu.

- **1. Gün (Tamamlandı):** Credit Card Fraud Detection veri seti üzerinde CSV doğrulama, kontrollü temizlik, PostgreSQL entegrasyonu (`Dataset ID = 1`), 10 metrikli finansal analiz, Isolation Forest anomali tespiti ve dengesiz sınıf değerlendirme API'leri.
- **2. Gün (Tamamlandı):** Finansal PDF/TXT doküman yükleme, `PyMuPDF`/TXT metin çıkarma, örtüşen chunking, embedding üretimi (yerel `FastEmbed` veya `Gemini`/`OpenAI` API), `Qdrant` vektör veritabanı ve kaynak/sayfa referanslı semantik arama altyapısı.
- **3. Gün (Planlanan):** LLM tabanlı soru-cevap sentezi, AI finansal içgörü üretimi ve karar destek katmanı.

---

## Teknoloji Yığını ve Seçim Gerekçeleri

### 1. Gün — Veri, Analitik & Anomali Tespiti
- **Backend & API:** Python 3.14, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings
- **Veri İşleme & Analitik:** Pandas, NumPy
- **Anomali Tespiti:** Scikit-learn (`IsolationForest`, `RobustScaler`, `average_precision_score`, `roc_auc_score`)
- **Veritabanı:** PostgreSQL 16, SQLAlchemy 2.0, `psycopg2-binary` (toplu aktarım için PostgreSQL `COPY`)

### 2. Gün — RAG Altyapısı & Belge Zekâsı
| Bileşen | Seçilen Teknoloji | Seçim Gerekçesi |
|---|---|---|
| **PDF Metin Çıkarma** | `PyMuPDF` (`pymupdf`) | Hızlı C tabanlı motor, sayfa bazlı (`page_number`) güvenilir metin çıkarımı, harici Java bağımlılığı yok. |
| **Metin Temizleme & Chunking** | Saf Python | `chunk_size`, `chunk_overlap`, deterministik `chunk_id` ve sayfa referansı üzerinde tam kontrol; gereksiz framework karmaşıklığı (LangChain/LlamaIndex) eklemez. |
| **Embedding Üretimi** | Merkezi `EmbeddingProvider` (`fastembed` yerel varsayılan + `Gemini` / `OpenAI` API desteği) | Yerel `BAAI/bge-small-en-v1.5` (~50 MB CPU ONNX) API anahtarı olmadan pratik semantik arama sağlar; `.env` üzerinden tek satırla Gemini/OpenAI API'ye geçiş ve HTTP `429` yeniden deneme desteği sunar. |
| **Vektör Veritabanı** | `Qdrant` (`qdrant-client`, yerel kalıcı mod) | Pydantic v2 / Python 3.14 ile tam uyumlu, ek Docker konteyneri gerektirmez (`data/vector_store/`), kosinüs benzerliği, `document_id` filtreleme ve deterministik UUID5 nokta ID'si ile duplikat önleme sunar; istenirse `QDRANT_URL` ile sunucuya taşınabilir. |
| **Test** | `pytest` + `httpx` | İzole bellek içi SQLite + Qdrant ve HTTP mock transport ile hızlı, tekrarlanabilir birim ve API entegrasyon testleri. |

---

## Klasör ve RAG Mimarisi

```text
financial-intelligence-platform/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI giriş noktası (v0.2.0) & Swagger (/docs)
│   │   ├── config.py                # .env tabanlı merkezi DB & RAG ayarları
│   │   ├── api/routes/              # HTTP katmanı: datasets, analytics, anomalies, documents
│   │   ├── database/                # SQLAlchemy engine, session, PostgreSQL COPY ingestion
│   │   ├── models/                  # ORM tabloları (Dataset, Transaction, AnomalyRun, AnomalyResult, Document) & Pydantic şemaları
│   │   ├── data_processing/         # 1. Gün: CSV yükleme, doğrulama, temizleme, profilleme
│   │   ├── financial_analytics/     # 1. Gün: 10 temel finansal metrik, tutar & zaman dağılımları
│   │   ├── anomaly_detection/       # 1. Gün: Isolation Forest & PR-AUC/F1/Precision@K
│   │   ├── rag/                     # 2. Gün: RAG çekirdek modülleri
│   │   │   ├── text_extractor.py    # PDF (PyMuPDF) & TXT çıkarma, boşluk temizleme
│   │   │   ├── chunker.py           # Yapılandırılabilir chunk_size / chunk_overlap & metadata
│   │   │   ├── embeddings.py        # Local FastEmbed, Gemini, OpenAI embedding sağlayıcıları
│   │   │   └── vector_store.py      # Qdrant depolama, document_id filtresi & kosinüs arama
│   │   └── services/                # Orkestrasyon: dataset, analytics, anomaly, document, retrieval
│   ├── scripts/                     # CLI doğrulama script'leri ve örnek finansal politika belgesi
│   ├── tests/                       # 2. Gün pytest birim & API entegrasyon testleri (21 test)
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

### RAG Veri Akışı (2. Gün)
```text
PDF / TXT Yükleme ──► Güvenlik Doğrulaması (uzantı, MIME, %PDF- imzası, boyut, UUID ad)
                           │
                           ├──► Disk (data/documents/<uuid>.<ext>)
                           └──► PostgreSQL (documents metadata tablosu — tam metin kopyalanmaz)
                                       │
İndeksleme (/index) ───────────────────▼
  PyMuPDF / TXT Çıkarma ──► Örtüşen Chunking (sayfa & belge metadata'sı)
                                       │
                                       ▼
                        Embedding Üretimi (FastEmbed / Gemini / OpenAI)
                                       │
                                       ▼
                        Qdrant Vektör Veritabanı (deterministik UUID5 upsert)
                                       │
Semantik Arama (/search) ──────────────▼
  Doğal Dil Sorusu ──► Soru Embedding ──► Kosinüs Benzerliği + document_id Filtresi
                                       │
                                       ▼
                        Kaynak Pasajlar (text, document_name, page_number, similarity_score, chunk_id)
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
| `DOCUMENTS_DIR` | `data/documents` | Yüklenen PDF/TXT belgelerinin güvenli saklama klasörü |
| `MAX_DOCUMENT_SIZE_MB` | `20` | Maksimum belge yükleme boyutu (MB) |
| `CHUNK_SIZE` | `800` | Chunk başına hedef maksimum karakter uzunluğu (`100–4000`) |
| `CHUNK_OVERLAP` | `150` | Ardışık chunk'lar arası bağlam koruma örtüşmesi |
| `EMBEDDING_PROVIDER` | `local` | Embedding sağlayıcısı: `local` (FastEmbed), `gemini`, veya `openai` |
| `EMBEDDING_MODEL` | `BAAI/bge-small-en-v1.5` | Kullanılacak embedding modeli (`gemini-embedding-001` veya `text-embedding-3-small`) |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | *(isteğe bağlı)* | Harici embedding API seçildiğinde kullanılır |
| `VECTOR_DB_PATH` | `data/vector_store` | Yerel kalıcı Qdrant depolama klasörü |
| `VECTOR_DB_COLLECTION` | `financial_documents` | Qdrant koleksiyon adı |
| `QDRANT_URL` | *(boş)* | İsteğe bağlı uzak Qdrant sunucu adresi |

### 3. PostgreSQL'i başlat (Docker)

```powershell
# İlk kurulum:
docker run --name fip-postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=financial_intelligence -p 5432:5432 -d postgres:16

# Sonraki açılışlarda mevcut veriyi korumak için:
docker start fip-postgres
```

### 4. FastAPI Sunucusunu Başlat

```bat
.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --reload-dir backend --host 127.0.0.1 --port 8000
```

- **Swagger UI:** http://127.0.0.1:8000/docs
- **Health Check:** http://127.0.0.1:8000/health

---

## API Endpoint Özeti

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
| `POST` | `/api/v1/documents/upload` | PDF veya TXT finansal doküman yükler, doğrular ve PostgreSQL'e metadata kaydeder (`201`) |
| `GET` | `/api/v1/documents` | Yüklenen tüm belgeleri ve işlem durumlarını listeler |
| `GET` | `/api/v1/documents/{document_id}` | Tekil belgenin metadata, sayfa/chunk sayısı ve durum bilgisini döndürür |
| `POST` | `/api/v1/documents/{document_id}/index` | Metin çıkarma, chunking, embedding ve Qdrant indeksleme yapar (değişmemiş belgede tekrarı atlar) |
| `POST` | `/api/v1/documents/search` | Doğal dil sorusuyla semantik benzerlik araması yapar ve kaynak pasajları döndürür |

---

## 2. Gün Örnek API Kullanımı

### 1. Belge Yükleme (`POST /api/v1/documents/upload`)
```powershell
curl.exe -X POST "http://127.0.0.1:8000/api/v1/documents/upload" -F "file=@backend/scripts/sample_financial_policy.txt;type=text/plain"
```

Örnek yanıt (`201 Created`):
```json
{
  "message": "Document uploaded and registered successfully. Call /index to extract and embed.",
  "document": {
    "id": "5b9f3c7e-1234-4a5b-9c8d-0123456789ab",
    "original_filename": "sample_financial_policy.txt",
    "file_type": "txt",
    "file_size_bytes": 2418,
    "uploaded_at": "2026-12-10T20:45:00Z",
    "indexed_at": null,
    "processing_status": "uploaded",
    "page_count": null,
    "chunk_count": 0,
    "embedding_model": null,
    "error_message": null
  }
}
```

### 2. Belge İndeksleme (`POST /api/v1/documents/{document_id}/index`)
```powershell
curl.exe -X POST "http://127.0.0.1:8000/api/v1/documents/DOCUMENT_ID/index" -H "Content-Type: application/json" -d "{}"
```

Örnek yanıt (`200 OK`):
```json
{
  "message": "Document extracted, chunked, embedded, and indexed into vector database.",
  "already_indexed": false,
  "chunks_indexed": 4,
  "warnings": [],
  "document": {
    "id": "5b9f3c7e-1234-4a5b-9c8d-0123456789ab",
    "original_filename": "sample_financial_policy.txt",
    "file_type": "txt",
    "processing_status": "indexed",
    "page_count": null,
    "chunk_count": 4,
    "embedding_model": "local:BAAI/bge-small-en-v1.5"
  }
}
```

> Aynı endpoint değişmemiş bir belge için tekrar çağrıldığında SHA-256 içerik hash'i ve model imzası kontrol edilerek gereksiz embedding üretimi atlanır (`"already_indexed": true`). Yeniden indeksleme istenirse `{"force_reindex": true}` gönderilebilir.

### 3. Semantik Arama (`POST /api/v1/documents/search`)
```powershell
curl.exe -X POST "http://127.0.0.1:8000/api/v1/documents/search" -H "Content-Type: application/json" -d "{\"query\": \"Which factors are considered in fraud risk assessment?\", \"top_k\": 3}"
```

Örnek yanıt (`200 OK`):
```json
{
  "query": "Which factors are considered in fraud risk assessment?",
  "document_id_filter": null,
  "total_results": 3,
  "embedding_model": "local:BAAI/bge-small-en-v1.5",
  "retrieval_note": "Semantic retrieval returns the most relevant source passages with document and page references. Full LLM-generated answers will be added in Day 3.",
  "results": [
    {
      "chunk_id": "5b9f3c7e-1234-4a5b-9c8d-0123456789ab:p0:c1",
      "document_id": "5b9f3c7e-1234-4a5b-9c8d-0123456789ab",
      "document_name": "sample_financial_policy.txt",
      "page_number": null,
      "chunk_index": 1,
      "similarity_score": 0.84215,
      "text": "Fraud Risk Assessment Factors: The risk team evaluates abnormal transaction velocity, sudden amount spikes..."
    }
  ]
}
```

---

## Testleri Çalıştırma

```bat
.venv\Scripts\python.exe -m pytest backend\tests\ -v
```

Testler izole bellek içi SQLite + Qdrant ve mock embedding transport kullanır; PostgreSQL'deki mevcut **Dataset ID 1** verisine ve harici API kotalarına dokunmaz.

---

## Mevcut Sınırlamalar ve Veri Bilimi Notları

1. **Taranmış / Görsel PDF'ler (OCR Sınırlaması):** `PyMuPDF` yalnızca PDF içindeki gömülü metin katmanını okur. Taranmış (image-only) PDF belgeleri standart metin çıkarımıyla okunamaz; sistem bunu yakalayıp açıkça OCR gerektiğini bildiren `422` hatası döner. OCR desteği gelecek aşamalarda eklenebilir.
2. **Sadece Semantik Erişim (2. Gün Kapsamı):** `/api/v1/documents/search` endpoint'i kaynak metin pasajlarını belge ve sayfa referansıyla döndürür; yanıt uydurmaz. Tam LLM yanıt üretimi ve karar destek içgörüleri **3. Gün** kapsamında eklenecektir.
3. **İlk Yerel Embedding İndirmesi:** `EMBEDDING_PROVIDER=local` seçiliyse `FastEmbed` ilk canlı indekslemede `BAAI/bge-small-en-v1.5` ONNX modelini (~50 MB) bir kez yerel önbelleğe indirir.
4. **`V1–V28` Anonimliği & Anomali ≠ Fraud (1. Gün):** `V1–V28` sütunları PCA ile anonimleştirilmiş sayısal bileşenlerdir ve gerçek iş anlamları uydurulmamıştır. Isolation Forest istatistiksel aykırı değer tespit eder; sonuçlar doğrulanmış fraud değil öncelikli risk sinyalidir ve sınıf dengesizliği (%0.1727 fraud) nedeniyle PR-AUC, Precision, Recall ve F1-score ile değerlendirilir.
