# Yapay Zekâ Destekli Finansal İstihbarat Platformu (AI-Powered Financial Intelligence Platform)

<p align="left">
  <a href="../README.md">English</a> | <strong>Türkçe</strong>
</p>

![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-v0.5.0-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Qdrant](https://img.shields.io/badge/Qdrant-Vector%20DB-DC244C)
![Testler](https://img.shields.io/badge/Backend%20Testleri-71%20Ge%C3%A7ti-16A34A)

**FastAPI**, **PostgreSQL**, **Scikit-learn / XGBoost**, **Qdrant**, **Google Gemini (sağlayıcıdan bağımsız)** ve koyu temalı **React + TypeScript + Recharts** arayüzü üzerine kurulu, uçtan uca çalışan bir **Finansal İstihbarat, Anomali Tespiti, RAG ve Karar Destek Platformu**dur.

Yüksek hacimli işlem verilerini (`284.807` kredi kartı işlemi) ve finansal politika belgelerini (PDF/TXT) işler; deterministik finansal analizler hesaplar, Isolation Forest ile istatistiksel anomalileri skorlar, 3 farklı öğrenme yaklaşımından 5 ML modelini karşılaştırır, Qdrant RAG ile belge kaynaklarını getirir ve LLM'in sayı uydurmasına veya halüsinasyon yapmasına izin vermeden kanıta dayalı risk değerlendirmesi ile doğal dil yanıtları üretir.

---

## Öne Çıkan Özellikler (Uçtan Uca)

- **Finansal Analiz & PostgreSQL Aktarımı:** PostgreSQL `COPY` ile hızlı CSV yükleme, 10 doğrulanmış finansal metrik, yüzdelik dilimler (`p25–p99`), normal/fraud karşılaştırması, 8 tutar dilimi ve göreceli 48 saatlik saatlik dağılım.
- **Üretim Anomali Tespiti:** Denetimsiz **Isolation Forest** temel modeli (`contamination=0.002`, `n_estimators=200`); `Confusion Matrix (TP/FP/FN/TN)`, `Precision`, `Recall`, `F1-Score`, `PR-AUC` (rastgele tabana göre `85.36x` artış), `ROC-AUC` ve `Precision@K` (`Top-100 / Top-500 / Top-1000`).
- **Kontrollü ML Model Kıyaslaması:** Veri sızıntısız `60/20/20` katmanlı bölme ile **Existing Isolation Forest**, **Improved Isolation Forest**, **Local Outlier Factor (LOF)**, **Random Forest** ve **XGBoost** deneyleri (çevrimdışı modeller otomatik canlıya alınmaz; shadow-mode yönetişimi uygulanır).
- **Doküman İşleme & Qdrant RAG:** Güvenli PDF/TXT yükleme, `PyMuPDF` ile sayfa numaralı metin çıkarma, örtüşmeli parçalama (`chunking`), yerel CPU **FastEmbed** (`BAAI/bge-small-en-v1.5` — 0 API kotası) veya bulut embedding desteği ve kalıcı **Qdrant** vektör araması.
- **Kaynak Destekli Çoklu-Intent AI Assistant:** Önce Python kuralları + belirsiz durumlarda LLM fallback kullanan hibrit yönlendirici (`financial_analytics`, `anomaly_analysis`, `document_search`, `general`). Saf belge sorusunda `0` pasaj bulunursa LLM hiç çağrılmadan `insufficient_context` döner.
- **Otomatik AI Insights & Decision Support Motoru:** Bonferroni düzeltmeli Wilson güven aralıkları, `<%50` kanıt kapsamasında skor uydurmayan `insufficient_evidence` korumalı `0–100` veri seti risk endeksi, 10 öncelikli öneri ve varsayılan `use_llm=false` (ilk açılışta **0 LLM token**) + isteğe bağlı Gemini zenginleştirme (otomatik deterministik fallback ile).
- **5 Sayfalık Canlı Web Arayüzü:** Responsive React + TypeScript + Tailwind + Recharts uygulaması (`Dashboard`, `Anomaly Detection`, `Decision Support`, `AI Assistant`, `Reports & Export Center`); gerçek tarayıcı `.csv`, `.json`, `.md` indirme, otomatik `/health` sağlık rozeti ve `375px` mobil uyumluluk.

---

## Sistem Mimarisi

```mermaid
flowchart LR
    subgraph Frontend["Frontend (React 18 + TypeScript + Vite + Recharts)"]
        UI["5 Canlı Sayfa: Dashboard · Anomalies · Decision Support · AI Assistant · Reports"]
        Proxy["Vite Dev Proxy (/api & /health)"]
        UI --> Proxy
    end

    subgraph Backend["FastAPI Backend (v0.5.0 · 17 Endpoint)"]
        API["REST Router Katmanı (/api/v1/*)"]
        Router["Hibrit Çoklu-Intent Yönlendirici (Kurallar + LLM Fallback)"]
        Analytics["Finansal Analiz & Karar Destek Motoru (Pandas + Wilson/Bonferroni)"]
        Anomaly["Isolation Forest Tespit & Değerlendirme"]
        RAG["PyMuPDF + Chunker + FastEmbed Semantik Arama"]
        LLM["Sağlayıcıdan Bağımsız LLM İstemcisi (Gemini / OpenAI / Ollama)"]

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

    subgraph Storage["Kalıcı Depolama & Çevrimdışı Deneyler"]
        PG[("PostgreSQL 16\n(datasets, transactions, anomaly_runs, documents)")]
        Qdrant[("Qdrant Vektör DB\n(kalıcı yerel chunk + kosinüs arama)")]
        Exp["Çevrimdışı ML Çıktıları\n(docs/model-experiments/experiment_results.json)"]
    end

    Proxy --> API
    Analytics <--> PG
    Anomaly <--> PG
    RAG <--> PG
    RAG <--> Qdrant
    Analytics -. salt-okunur .-> Exp
```

---

## Arayüz Tanıtımı ve Ekran Görüntüleri (`docs/screenshots/`)

| Sayfa | Rota | Öne Çıkan Canlı Bileşenler | Ekran Görüntüsü |
|---|---|---|---|
| **Dashboard Overview** | `/` | 6 KPI kartı (`284.8K` işlem, `25.16M` birimsiz brüt akış, ayrı Ortalama `88.35` ve Medyan `22.00`, Doğrulanmış Fraud `492`, Tespit Edilen Anomali `570`), 4 Recharts grafik, 2×2 `ACTUAL × PREDICTED` Confusion Matrix, her grafik altında 4'lü (`Finding / Evidence / Interpretation / Recommended Action`) yorum paneli ve kilitli Gemini zenginleştirme. | `docs/screenshots/dashboard.png` |
| **Anomaly Detection** | `/anomalies` | Sayfalamalı, aramalı, sıralamalı şüpheli işlem tablosu (`ROW-ID`, göreceli zaman, birimsiz tutar, anomali skoru, ayrı `TP`/`FP` gerçek sınıf sütunu), Canlı Production Isolation Forest vs salt-okunur Çevrimdışı ML Benchmark seçicisi ve onaylı `Run Detection`. | `docs/screenshots/anomalies.png` |
| **Decision Support** | `/decision-support` | `75.0 / 100 (HIGH)` risk endeksi, 6 kategori değerlendirmesi, 3'lü epistemik ayrım (`Verified Findings` / `Model Outputs` / `Interpretations`), kanıt & kısıtlamalı öncelikli öneriler ve isteğe bağlı Gemini zenginleştirme. | `docs/screenshots/decision-support.png` |
| **AI Assistant** | `/assistant` | Canlı `/api/v1/assistant/query` sohbeti, güvenli GFM Markdown (`react-markdown` + `remark-gfm`), çoklu-intent rozetleri, açılır doğrulanmış backend kanıtı, `RAG Document Scope` filtresi ve sayfa/skorlu kaynak kartları. | `docs/screenshots/ai-assistant.png` |
| **Reports & Export Center** | `/reports` | Canlı önizleme ve gerçek tarayıcı Blob indirmeleri: Yönetici Özeti (`.md`), Decision Support Risk Raporu (`.json`), Finansal Analiz (`.json`), Anomali Kayıtları (`.csv`) + Değerlendirme (`.json`) ve `Export All Bundle (JSON)`. | `docs/screenshots/reports.png` |

| Dashboard | Anomaly Detection |
| :---: | :---: |
| ![Dashboard](screenshots/dashboard.png) | ![Anomaly Detection](screenshots/anomalies.png) |

| Decision Support | AI Assistant | Reports & Export Center |
| :---: | :---: | :---: |
| ![Decision Support](screenshots/decision-support.png) | ![AI Assistant](screenshots/ai-assistant.png) | ![Reports](screenshots/reports.png) |

---

## ML Model Karşılaştırma Sonuçları

Beş model, aynı veri sızıntısız **%60 Eğitim (`170.883` işlem, `295` fraud) / %20 Doğrulama (`56.962` işlem, `99` fraud) / %20 Kilitli Test (`56.962` işlem, `98` fraud)** katmanlı bölmesi üzerinde değerlendirildi (`RobustScaler` yalnızca Eğitim verisinde eğitildi).

Tam deney raporu: [day4_model_comparison_report.md](model-experiments/day4_model_comparison_report.md) · Ham JSON: [experiment_results.json](model-experiments/experiment_results.json)

| Model | Yaklaşım | Precision | Recall | F1-Score | PR-AUC | ROC-AUC | TP | FP | FN | Eğitim (s) | Tahmin (s) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Existing Isolation Forest** | Denetimsiz | `0.2586` | `0.3061` | `0.2804` | `0.1564` | `0.9539` | `30` | `86` | `68` | `2.663` | `1.285` |
| **Improved Isolation Forest** (`F3`, `n=100`, `max_samples=0.05`) | Denetimsiz | `0.3000` | `0.3673` | `0.3303` | `0.2826` | `0.9598` | `36` | `84` | `62` | `2.408` | `0.926` |
| **Local Outlier Factor (LOF)** (`normal-only`, `novelty=True`, `k=50`) | Yarı-Denetimli | `0.4129` | `0.6531` | `0.5059` | `0.3791` | `0.9565` | `64` | `91` | `34` | `216.126` | `142.579` |
| **Random Forest** (`n=200`, `max_depth=14`, `thr=0.3493`) | Denetimli | `0.8283` | **`0.8367`** | `0.8325` | `0.8301` | `0.9642` | **`82`** | `17` | **`16`** | `206.256` | `0.529` |
| **XGBoost** (`scale_pos_weight=1.0`, `thr=0.4655`) | Denetimli | **`0.9186`** | `0.8061` | **`0.8587`** | **`0.8718`** | **`0.9783`** | `79` | **`7`** | `19` | `12.829` | **`0.224`** |

> **Yönetişim Notu:** Denetimsiz modeller fraud etiketlerini görmez; denetimli modeller geçmiş etiketlerden öğrenir. Veri setinde `1.081` tekrar eden satır (`19` fraud) bulunması ve zaman-dışı (out-of-time) test yapılmamış olması nedeniyle **hiçbir çevrimdışı aday otomatik canlıya alınmaz**; canlı PostgreSQL modeli `Isolation Forest` olarak korunur, `XGBoost` ise **shadow mode** doğrulaması için önerilir (`REC-ML-01`).

| Metrik Karşılaştırması | Precision-Recall Eğrileri | Eğitim & Tahmin Süreleri |
| :---: | :---: | :---: |
| ![Metrikler](model-experiments/figures/precision_recall_comparison.png) | ![PR Eğrileri](model-experiments/figures/pr_curves.png) | ![Süreler](model-experiments/figures/training_and_inference_times.png) |

---

## Teknik Dokümantasyon ve Case Study Dizini

| Belge | İçerik |
|---|---|
| [CASE_STUDY.md](CASE_STUDY.md) | 15 bölümlük kapsamlı finansal istihbarat ve fraud risk vaka çalışması |
| [DECISION_SUPPORT.md](DECISION_SUPPORT.md) | İstatistiksel risk motoru (`Wilson` + `Bonferroni`), eşit ağırlıklı risk endeksi ve 10 öncelikli öneri kuralı |
| [AI_INSIGHTS.md](AI_INSIGHTS.md) | Otomatik finansal içgörü mimarisi, grounding sınırları ve deterministik fallback tasarımı |
| [day4_model_comparison_report.md](model-experiments/day4_model_comparison_report.md) | 4. Gün ML model deneyleri, özellik mühendisliği ve FP/FN parasal hata analizi |
| [day4_model_comparison.ipynb](model-experiments/day4_model_comparison.ipynb) | Tekrarlanabilir Google Colab deney defteri |

---

## Kullanılan Teknolojiler

| Katman | Teknolojiler |
|---|---|
| **Frontend** | React 18, TypeScript 5.6, Vite 6, Tailwind CSS 3.4, React Router 6, Axios, Recharts 2.15, Lucide React, `react-markdown`, `remark-gfm` |
| **Backend & API** | Python 3.11+, FastAPI (`v0.5.0`), Uvicorn, Pydantic v2, Pydantic Settings, SQLAlchemy 2.0, `httpx` |
| **Veri & ML** | Pandas, NumPy, Scikit-learn (`IsolationForest`, `LocalOutlierFactor`, `RandomForestClassifier`, `RobustScaler`), XGBoost |
| **RAG & LLM** | PyMuPDF (`pymupdf`), FastEmbed (`BAAI/bge-small-en-v1.5`), Qdrant (`qdrant-client`), Sağlayıcıdan Bağımsız LLM İstemcisi (`Google Gemini`, `OpenAI`, `Ollama`) |
| **Veritabanı & Test** | PostgreSQL 16 (`psycopg2-binary`, toplu `COPY`), Kalıcı Yerel Qdrant, `pytest` (71 otomatik backend testi) |

---

## Hızlı Kurulum ve Çalıştırma

### Ön Koşullar
- **Python 3.11+**, **Node.js 20+** (`npm`), **PostgreSQL 16** (yerel veya Docker konteyneri `fip-postgres`)
- **Veri Seti:** Kaggle [Credit Card Fraud Detection](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud) (`creditcard.csv`) dosyasını `data/raw/creditcard.csv` konumuna koyun (`.gitignore` ile korunur).

### 1. Ortam Değişkenleri (`.env`)
```powershell
Copy-Item .env.example .env
```
Yerel `.env` içine PostgreSQL şifrenizi ve isteğe bağlı `GEMINI_API_KEY` anahtarınızı girin. `.env` dosyası Git'e **asla** eklenmez. Frontend tarafında `frontend/.env` oluşturmadan bırakıldığında Vite dahili `/api/v1` proxy'si (`http://127.0.0.1:8000`) otomatik çalışır.

### 2. Backend Kurulum ve Başlatma
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\pip.exe install -r backend\requirements.txt

docker start fip-postgres
.\.venv\Scripts\python.exe backend\scripts\init_and_test_db.py
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --reload-dir backend --host 127.0.0.1 --port 8000
```
- Swagger UI: `http://127.0.0.1:8000/docs` · Health: `http://127.0.0.1:8000/health`

### 3. Frontend Kurulum ve Başlatma
```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```
- Canlı arayüz: `http://127.0.0.1:5173`

### 4. Test ve Derleme Komutları
```powershell
# Backend testleri (71 test, sıfır harici API çağrısı)
.\.venv\Scripts\python.exe -m pytest backend\tests\ -q

# Frontend TypeScript kontrolü ve üretim derlemesi
cd frontend
npx tsc --noEmit
npm run build
```

---

## Veri Seti Kaynağı ve Bilinen Sınırlamalar

- **Veri Seti:** Kaggle / ULB [Credit Card Fraud Detection (`mlg-ulb/creditcardfraud`)](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud) (`284.807` işlem, `492` fraud = `%0.1727`).
- **PCA Anonimliği (`V1–V28`):** Özellikler PCA dönüşümüdür; kart sahibi, üye işyeri veya ülke bilgisi yoktur.
- **Birimsiz Brüt Akış (Para Birimi Yok):** Veri setinde para birimi bulunmadığı için `$`/`€` eklenmez; işlem hacmi gelir veya kâr değildir.
- **48 Saatlik Göreceli Pencere:** `Time` sütunu ilk işlemden geçen saniyedir; takvim tarihi veya mevsimsellik iddiası yapılmaz.
- **Anomali ≠ Doğrulanmış Fraud:** Denetimsiz Isolation Forest yalnızca istatistiksel aykırı değer işaretler; analist incelemesi gerektirir.
- **Görsel PDF'ler (OCR):** `PyMuPDF` yalnızca gömülü metin katmanını okur; taranmış görsel PDF'ler için OCR ön işlemesi gerekir.

---

## Gelecek Geliştirme Önerileri

1. **Docker Compose ile Tek Komutla Kurulum:** PostgreSQL, Qdrant, FastAPI ve React/Nginx katmanlarını tek `docker compose up` dosyasında birleştirme.
2. **Taranmış PDF'ler İçin OCR Desteği:** Görsel tabanlı finansal raporlar için Tesseract veya Vision OCR katmanı.
3. **Kimlik Doğrulama & RBAC:** JWT/OAuth2 oturum yönetimi, rol bazlı yetkilendirme ve kalıcı kullanıcı bazlı sohbet geçmişi.
4. **Gerçek Zamanlı Akış & Shadow-Mode Skorlama:** Canlı işlem akışında `XGBoost` + `Improved Isolation Forest` çift katmanlı gölge değerlendirme ve veri kayması (drift) izleme.
5. **Frontend Bundle Parçalama:** `vite.config.ts` içinde `manualChunks` ile Recharts ve Markdown kütüphanelerini ayrı chunk'lara bölme.
