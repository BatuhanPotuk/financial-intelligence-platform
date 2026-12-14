# AI Insights — Automated Financial Intelligence

**Proje:** AI-Powered Financial Intelligence Platform  
**API Sürümü:** `v0.4.0` (`GET /api/v1/insights`)  
**Kapsam:** Mevcut finansal analiz (1. Gün), Isolation Forest anomali tespiti (1. Gün), 4. Gün ML model deney sonuçları (`docs/model-experiments/`) ve provider-independent LLM katmanı (3. Gün — Google Gemini / OpenAI / Ollama) üzerine kurulu otomatik, kanıta dayalı finansal içgörü motoru.

---

## 1. AI Insights Architecture

AI Insights katmanı, mevcut backend mimarisini yeniden yazmadan ve gereksiz veritabanı sorguları oluşturmadan **iki aşamalı doğrulanmış mimari** kullanır:

```text
GET /api/v1/insights?dataset_id=1&use_llm=true&language=tr
        │
        ▼
AIInsightsService (backend/app/services/insights_service.py)
        ├── 1. analytics_service.get_or_compute_financial_analysis()  (Önbellekli Pandas/PostgreSQL özeti)
        ├── 2. anomaly_service.get_anomaly_results() & get_model_evaluation() (Isolation Forest sonuçları)
        ├── 3. docs/model-experiments/experiment_results.json         (Salt-okunur 4. Gün ML kıyaslaması)
        │
        ▼
Deterministic Evidence Generators (backend/app/insights/generators.py)
  • Financial Performance & Risk Insights
  • Anomaly & FP/FN Trade-off Insights (Anomaly != Fraud kuralı zorunlu)
  • Intra-Window Trend & Pattern Insights (48 saatlik pencere kısıtı zorunlu)
  • ML Experiment Benchmark Insight (Üretim modelini otomatik değiştirmez)
        │
        ▼  (Sadece doğrulanmış kompakt JSON — ham transaction satırları ASLA gönderilmez)
LLM Explainer (backend/app/insights/llm_explainer.py -> app.llm.BaseLLMProvider)
  • Gemini / OpenAI / Ollama ile yönetici özeti + doğal dil açıklamaları (strict JSON)
  • Evidence, Category, Severity ve Limitations alanları Python tarafında kilitli kalır
  • API hatası veya geçersiz JSON durumunda doğrulanmış deterministik içgörülere otomatik fallback
        │
        ▼
Structured JSON Response (InsightsResponse)
```

### Temel Tasarım İlkeleri
- **Sıfır Sayısal Halüsinasyon:** Tüm sayısal hesaplamalar Python/Pandas/PostgreSQL tarafından yapılır; LLM asla ham işlem satırı görmez ve `evidence` alanındaki sayıları değiştiremez.
- **Sağlayıcıdan Bağımsız LLM:** 3. Gündeki `BaseLLMProvider` (`GeminiLLMProvider` varsayılan `gemini-3.5-flash-lite`, `OpenAILLMProvider`, `OllamaLLMProvider`) doğrudan yeniden kullanılır.
- **Kesintisiz Dayanıklılık (Graceful Fallback):** Gemini API hatası (`429`, `timeout`, eksik `GEMINI_API_KEY`) veya LLM'in bozuk JSON dönmesi durumunda endpoint çökmez; `ai_explanation_status` alanı ve `warnings` ile birlikte doğrulanmış deterministik içgörüleri döndürür.

---

## 2. Financial Performance Insights

`generate_financial_performance_insights()` mevcut `financial_analysis_json` çıktısından şu 3 kanıta dayalı içgörüyü üretir:

1. **Transaction Volume and Right-Skewed Amount Distribution (`Financial Performance`):**
   - `total_transactions` (`284,807`), `total_amount` (`25,162,590.01`), `mean_amount` (`88.35`), `median_amount` (`22.00`), `max_amount` (`25,691.16`), `p95`/`p99` yüzdelikleri ve `mean_to_median_ratio` (`4.02x`).
   - Sağa çarpık dağılımı ve işlem hacminin gelir/kâr ile eş anlamlı olmadığını açıklar.
2. **Fraud Rate Concentration and Severe Class Imbalance (`Risk`):**
   - `fraud_rate_pct` (`0.1727%`), `fraud_transactions` (`492`), normal vs fraud ortalama (`88.29` vs `122.21`) ve medyan (`22.00` vs `9.25`) ayrışması.
3. **Elevated Fraud Rate in Specific Transaction Amount Brackets (`Risk`):**
   - Tutar dilimlerinde genel ortalamanın belirgin üstüne çıkan yoğunlukları tespit eder (ör. `0.00` diliminde `%1.4795` fraud oranı — genel ortalamanın `~8.57x` katı).

Eksik veya boş finansal analiz durumunda sahte yorum üretmez; `"Insufficient Financial Analytics Data"` bildirimi döner.

---

## 3. Anomaly Insights

`generate_anomaly_insights()` mevcut `anomaly_runs` ve `anomaly_results` verilerini kullanarak iki içgörü üretir:

1. **Statistical Anomaly Detection Summary (`Anomaly`):**
   - Tespit edilen anomali sayısı (`570`), anomali oranı (`%0.2001`), en yüksek skorlu örnek işlemlerin tutarları ve bu üst grupta meşru (`Class=0`) işlemlerin varlığı.
   - **Anomali ≠ Fraud Kuralı:** Bir işlemin Isolation Forest tarafından anomali işaretlenmesi onun kesinlikle fraud olduğu anlamına gelmez; yüksek tutarlı normal alışverişler de yüksek anomali skoru alabilir.
2. **Anomaly Model False Positive and False Negative Trade-off (`Anomaly`):**
   - `precision` (`0.2386`), `recall` (`0.2764`), `f1_score` (`0.2561`), `pr_auc` (`0.1475`, `85.36x` lift), `roc_auc` (`0.9506`), `FP` (`434`) ve `FN` (`356`) değerlerinin operasyonel anlamını (analist alarm yorgunluğu vs kaçan fraud riski) açıklar.

Henüz anomali koşumu yapılmamış bir veri setinde çökmeden `"No Completed Anomaly Detection Run Available"` döner.

---

## 4. Trend and Pattern Analysis

`generate_trend_and_pattern_insights()` yalnızca mevcut zaman penceresinin desteklediği örüntüleri raporlar:

- Veri seti yalnızca **`48.0` saatlik** göreceli saniye penceresi kapsadığı ve takvim tarihi içermediği için **uzun vadeli, haftalık veya mevsimsel trend iddiasında bulunmaz**; bu kısıtı her zaman `limitations` alanında açıkça belirtir.
- Desteklenen pencere içi örüntüler: en yoğun işlem saati (`21h-22h`, `9,895` işlem), en yüksek fraud sayısına sahip saat (`11h-12h`, `43` fraud), en yüksek fraud oranlı saat (`26h-27h`, `%2.0548`) ve ilk 24 saat (`0–24h`) ile ikinci 24 saat (`24–48h`) karşılaştırması.
- Zaman dağılımı eksikse trend varmış gibi yorum yapılmaz (`"Insufficient Time Data for Trend Analysis"`).

### ML Model Experiments Bağlantısı (`docs/model-experiments/experiment_results.json`)
`include_ml_experiments=true` olduğunda `AIInsightsService`, 4. Gün Colab PRO deneylerinin kilitli %20 test seti (`56,962` işlem, `98` fraud) sonuçlarını salt-okunur olarak özetler (**üretim modelini otomatik değiştirmez**):
- **Existing Isolation Forest:** `PR-AUC=0.1564`, `F1=0.2804`, `FP=86`, `FN=68`, tahmin `1.285s`
- **Improved Isolation Forest:** `PR-AUC=0.2826` (`+80.7%`), `F1=0.3303`, `FP=84`, `FN=62`, tahmin `0.926s`
- **Local Outlier Factor (LOF, semi-supervised `novelty=True`, `k=50`):** `PR-AUC=0.3791`, `F1=0.5059`, `Recall=0.6531`, `FP=91`, `FN=34`, tahmin `142.579s`
- **XGBoost (Supervised):** `PR-AUC=0.8718`, `Precision=0.9186`, `Recall=0.8061`, `F1=0.8587`, `FP=7`, `FN=19`, tahmin `0.224s`

---

## 5. LLM Integration

- Mevcut `app.llm.create_llm_provider(settings)` fabrikası yeniden kullanılır (`LLM_PROVIDER=gemini`, `LLM_MODEL=gemini-3.5-flash-lite`, `GEMINI_API_KEY` yalnızca `.env` içinde).
- `enrich_insights_with_llm()` doğrulanmış içgörülerin yalnızca `summary`, `interpretation` ve `recommendation` metinlerini yönetici diline uygunlaştırır ve `executive_summary` üretir.
- `title`, `category`, `severity`, `evidence` ve `limitations` alanları LLM çıktısıyla **asla ezilmez** — sayısal kanıt ile yorum tutarlılığı garanti altına alınır.
- Hata yönetimi durumları (`ai_explanation_status`):
  - `llm_enriched`: LLM geçerli JSON döndü ve açıklamalar zenginleştirildi.
  - `deterministic_only`: `use_llm=false` ile saf Python içgörüleri döndü.
  - `fallback_llm_error`: Eksik API anahtarı, HTTP `429` hız limiti veya zaman aşımında deterministik içgörülere düşüldü.
  - `fallback_invalid_json`: LLM şemaya uymayan veya bozuk JSON döndüğünde deterministik içgörülere düşüldü.

---

## 6. API Structure

### Endpoint
`GET /api/v1/insights`

### Query Parametreleri
| Parametre | Tip | Varsayılan | Açıklama |
|---|---|---|---|
| `dataset_id` | `int` | `1` | PostgreSQL'deki hedef veri seti ID'si |
| `category` | `str \| None` | `None` | Filtre: `Financial Performance`, `Anomaly`, `Trend`, `Risk` |
| `severity` | `str \| None` | `None` | Filtre: `Low`, `Medium`, `High` |
| `use_llm` | `bool` | `true` | Mevcut LLM sağlayıcısı ile açıklama zenginleştirmeyi açar/kapatır |
| `include_ml_experiments` | `bool` | `true` | Salt-okunur 4. Gün ML deney karşılaştırmasını dahil eder |
| `language` | `str` | `tr` | Çıktı dili (`tr` veya `en`) |

### HTTP Durum Kodları
- `200 OK`: Yapılandırılmış `InsightsResponse` döndü (LLM hatasında güvenli fallback + `warnings` dahil).
- `400 Bad Request`: Geçersiz `category`, `severity` veya `language`.
- `404 Not Found`: İstenen `dataset_id` PostgreSQL'de bulunamadı.

---

## 7. Example Outputs

### Örnek İstek
```powershell
Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:8000/api/v1/insights?dataset_id=1&use_llm=true&language=tr" | ConvertTo-Json -Depth 6
```

### Örnek Yanıt (Özet)
```json
{
  "dataset_id": 1,
  "dataset_name": "creditcard.csv",
  "language": "tr",
  "executive_summary": "Toplam 284,807 işlemde 25,162,590.01 hacim ve %0.1727 fraud oranı tespit edildi; Isolation Forest 570 istatistiksel anomali işaretledi.",
  "total_insights": 7,
  "insights": [
    {
      "title": "Fraud Rate Concentration and Severe Class Imbalance",
      "category": "Risk",
      "severity": "High",
      "summary": "Toplam 284,807 işlemin 492 tanesi (%0.1727) fraud olarak etiketlenmiştir.",
      "evidence": {
        "total_transactions": 284807,
        "normal_transactions": 284315,
        "fraud_transactions": 492,
        "fraud_rate_pct": 0.1727,
        "normal_mean_amount": 88.29,
        "fraud_mean_amount": 122.21
      },
      "interpretation": "Fraud oranı %0.1727 ile ciddi sınıf dengesizliği göstermektedir...",
      "limitations": [
        "Ciddi sınıf dengesizliği nedeniyle yalnızca Accuracy metriği yanıltıcıdır.",
        "V1-V28 özellikleri PCA ile anonimleştirildiği için fraud davranışlarının iş alanı nedeni doğrudan çıkarılamaz."
      ],
      "recommendation": "Risk izleme süreçlerinde Precision, Recall, F1-Score ve PR-AUC metrikleri kullanılmalıdır."
    }
  ],
  "ai_explanation_status": "llm_enriched",
  "provider": "gemini",
  "model": "gemini-3.5-flash-lite",
  "warnings": []
}
```

---

## 8. Limitations

1. **48 Saatlik Zaman Penceresi:** `Time` sütunu takvim tarihi içermeyen 48 saatlik göreceli saniye verisidir; haftalık, aylık veya mevsimsel finansal trend çıkarımı yapılamaz.
2. **Anonimleştirilmiş Özellikler (`V1–V28`):** PCA bileşenlerinin gerçek finansal anlamları bilinmediğinden kök neden açıklamaları iş kategorilerine bağlanamaz.
3. **Anomali ≠ Fraud:** Gözetimsiz Isolation Forest sonuçları istatistiksel aykırılıkları gösterir; doğrulanmış dolandırıcılık vakası olarak otomatik aksiyon alınmamalıdır.
4. **Üretim Modeli Sabit Tutuldu:** 4. Gün deneylerinde XGBoost en yüksek PR-AUC (`0.8718`) ve en düşük FP (`7`) değerine ulaşsa da üretim modeli otomatik değiştirilmemiştir; onay sonrası versiyonlu entegrasyon gerektirir.
5. **LLM Kota ve JSON Riski:** Harici API hız limitlerinde veya şema dışı JSON yanıtlarında sistem otomatik olarak deterministik içgörülere geri döner.

---

## 9. Testing Results

Tüm testler API anahtarı gerektirmeden (mock LLM + izole bellek içi SQLite) çalıştırıldı:

- **Komut:** `.venv\Scripts\python.exe -m pytest backend\tests\ -v`
- **Toplam Sonuç:** **`63 passed in 6.94s`** (0 hata)
- **Yeni AI Insights Testleri (`backend/tests/test_ai_insights.py` — 8 / 8 geçti):**
  - `test_financial_performance_insights_evidence_and_schema`
  - `test_anomaly_insights_preserve_fraud_vs_anomaly_separation`
  - `test_trend_insights_refuse_long_term_claims_on_48h_window`
  - `test_insufficient_evidence_and_missing_data_behaviors`
  - `test_llm_enrichment_handles_valid_json_invalid_json_and_gemini_failure`
  - `test_ml_experiment_benchmark_insight_reads_real_day4_json`
  - `test_get_insights_endpoint_deterministic_and_filtered`
  - `test_get_insights_endpoint_llm_fallback_and_validation_errors`
- **Regresyon Kontrolü:** Önceki 55 adet 2. Gün ve 3. Gün testi eksiksiz geçti.
