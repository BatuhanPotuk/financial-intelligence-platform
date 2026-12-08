# AI-Powered Financial Intelligence Platform

Finansal işlem verilerini analiz eden, olağan dışı işlem davranışlarını tespit eden ve finansal riskleri ortaya çıkaran AI destekli karar destek sistemi.

Bu sürüm (**1. Gün — Backend & ML Altyapısı**), [Credit Card Fraud Detection](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud) veri seti üzerinde veri yükleme, doğrulama, PostgreSQL entegrasyonu, finansal analiz, Isolation Forest anomali tespiti, dengesiz sınıf değerlendirme metrikleri ve Swagger destekli FastAPI REST servislerini içerir.

---

## Teknoloji Yığını

- **Backend & API:** Python 3.14, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings
- **Veri İşleme & Analitik:** Pandas, NumPy
- **Anomali Tespiti & Değerlendirme:** Scikit-learn (`IsolationForest`, `RobustScaler`, `average_precision_score`, `roc_auc_score`, `confusion_matrix`)
- **Veritabanı:** PostgreSQL 16, SQLAlchemy 2.0, `psycopg2-binary` (toplu aktarım için PostgreSQL `COPY`)

---

## Klasör Mimarisi

```text
financial-intelligence-platform/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI giriş noktası & Swagger yapılandırması
│   │   ├── config.py                # .env tabanlı tip güvenli ayarlar
│   │   ├── api/routes/              # HTTP endpoint katmanı (datasets, analytics, anomalies)
│   │   ├── database/                # SQLAlchemy engine, session, PostgreSQL COPY ingestion
│   │   ├── models/                  # ORM tabloları (db_models.py) & Pydantic şemaları (schemas.py)
│   │   ├── data_processing/         # CSV okuma, şema/tip doğrulama, kontrollü temizlik, profilleme
│   │   ├── financial_analytics/     # 10 temel finansal metrik, tutar ve zaman dağılımları
│   │   ├── anomaly_detection/       # Isolation Forest pipeline ve PR-AUC/F1/Precision@K değerlendirme
│   │   └── services/                # API ile veri/ML/DB katmanları arası orkestrasyon
│   ├── scripts/                     # CLI doğrulama script'leri
│   └── requirements.txt
├── data/
│   ├── raw/                         # Orijinal değiştirilmemiş CSV dosyaları (Git dışı)
│   └── processed/                   # Geçici çıktılar (Git dışı)
├── .env.example
├── .gitignore
└── README.md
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

`.env` içindeki `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` bilgilerini kendi PostgreSQL kurulumuna göre düzenle. (Şifreler kesinlikle kaynak koda yazılmaz.)

### 3. PostgreSQL'i başlat (Docker ile hızlı kurulum)

```powershell
docker run --name fip-postgres `
  -e POSTGRES_USER=postgres `
  -e POSTGRES_PASSWORD=postgres `
  -e POSTGRES_DB=financial_intelligence `
  -p 5432:5432 -d postgres:16
```

### 4. Veri setini yerleştir

Kaggle'dan indirdiğin `creditcard.csv` dosyasını ham ve değiştirilmemiş olarak `data/raw/creditcard.csv` konumuna koy.

---

## CLI Doğrulama Script'leri

```powershell
# 1. Ham CSV dosyasını incele (sütunlar, tipler, eksik/duplikat, class dağılımı, sınırlamalar)
python backend\scripts\inspect_dataset.py

# 2. PostgreSQL bağlantısını doğrula, tabloları oluştur ve CSV'yi veritabanına aktar
python backend\scripts\init_and_test_db.py --ingest data\raw\creditcard.csv

# 3. Finansal analiz modülünü PostgreSQL verisi üzerinde çalıştır
python backend\scripts\run_financial_analysis.py --dataset-id 1

# 4. Isolation Forest anomali tespitini ve değerlendirme metriklerini çalıştır
python backend\scripts\run_anomaly_detection.py --dataset-id 1
```

---

## FastAPI Sunucusunu Çalıştırma & Swagger UI

Proje kök dizininden sunucuyu başlat:

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --reload-dir backend --host 127.0.0.1 --port 8000
```

Tarayıcıda Swagger arayüzünü aç:
- **Swagger UI:** http://127.0.0.1:8000/docs
- **ReDoc:** http://127.0.0.1:8000/redoc
- **Health Check:** http://127.0.0.1:8000/health

---

## API Endpoint Özeti

| Method | Endpoint | Açıklama |
|---|---|---|
| `GET` | `/health` | API ve PostgreSQL bağlantı durumu |
| `GET` | `/api/v1/datasets` | Veritabanındaki tüm veri setlerini ve analiz durumlarını listeler |
| `POST` | `/api/v1/datasets/upload` | CSV dosyası yükler, doğrular, kontrollü temizler ve PostgreSQL'e aktarır |
| `GET` | `/api/v1/datasets/{dataset_id}/summary` | Veri seti özeti, sütun tipleri, duplikatlar, class dağılımı ve sınırlamalar |
| `GET` | `/api/v1/datasets/{dataset_id}/financial-analysis` | 10 temel finansal metrik, tutar dilimleri ve saatlik zaman dağılımı (JSON) |
| `POST` | `/api/v1/datasets/{dataset_id}/anomalies/detect` | Isolation Forest anomali tespitini başlatır ve sonuçları PostgreSQL'e kaydeder |
| `GET` | `/api/v1/datasets/{dataset_id}/anomalies/runs` | Veri setine ait tüm anomali koşumlarını listeler |
| `GET` | `/api/v1/datasets/{dataset_id}/anomalies` | Tespit edilen anomalileri yüksek anomali skoruna göre sayfalı döndürür |
| `GET` | `/api/v1/datasets/{dataset_id}/anomalies/evaluation` | Confusion Matrix, Precision, Recall, F1-score, PR-AUC, ROC-AUC ve Precision@K metrikleri |

### Örnek İstek (`POST /api/v1/datasets/1/anomalies/detect`)

```json
{
  "contamination": 0.002,
  "n_estimators": 200,
  "include_time": false,
  "random_state": 42
}
```

---

## Önemli Veri Bilimi ve Alan Notları

1. **`V1–V28` Anonimliği:** `V1–V28` sütunları gizlilik nedeniyle PCA ile dönüştürülmüş sayısal bileşenlerdir; gerçek iş/finansal anlamları bilinmemektedir ve uydurulmamıştır.
2. **Anomali ≠ Fraud:** Isolation Forest gözetimsiz bir istatistiksel aykırı değer tespit algoritmasıdır (`Class` sütununu görmez). Tespit edilen anomaliler doğrulanmış fraud değil, öncelikli inceleme gerektiren olağan dışı işlem davranışlarıdır (örneğin çok yüksek tutarlı normal işlemler yüksek anomali skoru alabilir).
3. **Sınıf Dengesizliği:** Veri setinde fraud oranı **%0.1727** (492 / 284,807) olduğundan Accuracy tek başına yanıltıcıdır; model değerlendirmesi **Precision, Recall, F1-score, PR-AUC** ve **Precision@K** metrikleriyle yapılır.
