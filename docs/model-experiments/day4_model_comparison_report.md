# 4. Gün — Makine Öğrenmesi Model Geliştirme ve Karşılaştırma Raporu

**Proje:** AI-Powered Financial Intelligence Platform  
**Veri Seti:** Credit Card Fraud Detection (`creditcard.csv` — 284.807 işlem, 492 fraud, %0.1727 fraud oranı)  
**Deney Ortamı:** Google Colab (`Python 3.13.18`, `Linux x86_64`, `2 vCPU`, `12.67 GB RAM`, `CPU runtime`, `scikit-learn 1.6.1`, `xgboost 3.4.1`, `pandas 2.2.3`, `numpy 2.4.6`)  
**Veri Ayrımı (Sıfır Sızıntı):** Stratified 60% Train (`170.883` işlem / `295` fraud) | 20% Validation (`56.962` işlem / `99` fraud) | 20% Kilitli Test (`56.962` işlem / `98` fraud), `random_state=42`. Tüm ölçekleyiciler (`RobustScaler`) **yalnızca Train setinde** fit edilmiştir.

> **Not — Colab MCP Durumu:** Yerel Windows/Chrome ortamında `colab-mcp` WebSocket köprüsü zaman aşımına uğrayarak `false` döndüğünden, aynı deneyler sıfır gizli anahtarlı [day4_model_comparison.ipynb](day4_model_comparison.ipynb) üzerinden doğrudan **Google Colab PRO + Google Drive** ortamında çalıştırılmış ve tüm sonuçlar gerçek deney çıktılarından derlenmiştir. Mevcut 1. Gün PostgreSQL `anomaly_runs` kayıtlarına ve backend koduna dokunulmamıştır.

---

## 1. Model Karşılaştırma Tablosu (Kilitli %20 Stratified Test Seti — 56.962 İşlem, 98 Fraud)

| Model | Öğrenme Paradigması | Precision | Recall | F1-Score | PR-AUC | ROC-AUC | TP | FP | FN | TN | Eğitim (s) | Tahmin (s) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Existing Isolation Forest (Test Set)** | Gözetimsiz (Unsupervised) | 0.2586 | 0.3061 | 0.2804 | 0.1564 | 0.9539 | 30 | 86 | 68 | 56,778 | 2.663 | 1.285 |
| **Improved Isolation Forest** | Gözetimsiz (Unsupervised) | 0.3000 | 0.3673 | 0.3303 | 0.2826 | 0.9598 | 36 | 84 | 62 | 56,780 | **2.408** | 0.926 |
| **Local Outlier Factor (LOF)** | Yarı-Gözetimsiz (`normal-only`, `novelty=True`) | 0.4129 | 0.6531 | 0.5059 | 0.3791 | 0.9565 | 64 | 91 | 34 | 56,773 | 216.126 | 142.579 |
| **Random Forest (Supervised)** | Denetimli (Supervised) | 0.8283 | **0.8367** | 0.8325 | 0.8301 | 0.9642 | **82** | 17 | **16** | 56,847 | 206.256 | 0.529 |
| **XGBoost (Supervised)** | Denetimli (Supervised) | **0.9186** | 0.8061 | **0.8587** | **0.8718** | **0.9783** | 79 | **7** | 19 | **56,857** | 12.829 | **0.224** |

### Tarihsel 1. Gün Referansı (PostgreSQL `anomaly_runs` — Tüm 284.807 Satır, Korundu)
- **Existing Isolation Forest (Full Dataset, `n_estimators=200`, `contamination=0.002`, `include_time=False`):**
  `Precision=0.2386` | `Recall=0.2764` | `F1=0.2561` | `PR-AUC=0.1475` | `ROC-AUC=0.9506` | `Anomaly count=570`.
- **Neden Accuracy ile model seçilmedi?** Test setindeki işlemlerin **%99.828**'i normaldir. Hiçbir işlem için alarm üretmeyen sahte bir model dahi `%99.83` Accuracy alırken `0.00` Recall verir. Bu nedenle temel karar metriklerimiz **PR-AUC, Precision, Recall ve F1-Score** olmuştur.

---

## 2. Görselleştirmeler

> Tüm 6 grafik Colab Hücre 7 gerçek çıktılarından `docs/model-experiments/figures/` altına kalıcı olarak kaydedilmiştir (ham deney kayıtları: [experiment_results.json](experiment_results.json) ve [model_comparison.csv](model_comparison.csv)):

1. **Precision / Recall / F1 / PR-AUC Karşılaştırması:** ![Precision Recall Comparison](figures/precision_recall_comparison.png)
2. **Precision-Recall Eğrileri (PR Curves):** ![PR Curves](figures/pr_curves.png)
3. **ROC Eğrileri (ROC Curves):** ![ROC Curves](figures/roc_curves.png)
4. **Confusion Matrix Izgarası:** ![Confusion Matrices](figures/confusion_matrices.png)
5. **Eğitim ve Tahmin Süreleri:** ![Training and Inference Times](figures/training_and_inference_times.png)
6. **Isolation Forest Parametre ve Özellik Analizi:** ![Isolation Forest Param Study](figures/isolation_forest_param_study.png)

---

## 3. Deney Parametreleri ve Seçim Bulguları (Validation Seti Üzerinde)

### A. Isolation Forest (Gözetimsiz — Aşamalı İyileştirme)
- **A1 — Özellik Seti:** `F3_log_amount_cyc_time` (`V1–V28` + `RobustScaler(log1p(Amount))` + döngüsel saat `sin/cos(Time % 86400)`) Validation PR-AUC'yi yükselterek seçildi (`Val PR-AUC = 0.1400`). `log1p(Amount)`, normal ama aşırı yüksek tutarlı işlemlerin ağaç kesimlerini domine etmesini önemli ölçüde azalttı.
- **A2 — `n_estimators`:** `100, 200, 300, 500` taramasında `100` ağaç en iyi Validation PR-AUC'yi (`0.1599`) en düşük eğitim süresiyle (`2.41s`) verdi.
- **A3 — `max_samples`:** Varsayılan `"auto"` (`256` örnek) yerine **`max_samples=0.05`** (~8.544 örnek/ağaç) kullanıldığında Validation PR-AUC **`0.1599 → 0.2000`** sıçraması yaptı; Test Setinde ise **`0.1564 → 0.2826`** artış sağladı.
- **A4 — `contamination` ve Eşik Etkisi:** `contamination=0.002` Validation F1'de (`0.2949`) en dengeli sonucu verdi; sürekli skor eşiği optimizasyonu (`threshold=-0.007184`) Validation F1'i `0.3304`'e kadar taşıdı.

### B. Local Outlier Factor — LOF (`novelty=True`)
- **Kritik Bulgular:**
  - **Tamamen etiketsiz (`unlabeled_train`):** `k=20/35/50` için `Val PR-AUC = 0.0025 – 0.0031` (rastgeleye yakın!). Nedeni: eğitim setinde birbirine yakın kümelenen fraud örnekleri birbirinin en yakın komşusu olarak yerel yoğunluk anomalisini maskeliyor.
  - **Yalnızca normal işlemlerle eğitim (`normal_only_semi_supervised`, `k=50`, `contamination=0.0015`):** `Val PR-AUC = 0.3183`, Test Setinde **`PR-AUC = 0.3791`**, **`F1 = 0.5059`**, **`Recall = 0.6531` (`64/98` fraud)**, `Precision@100 = 0.54`.
  - **Operasyonel Sınırlama:** 170k × 29D kesin k-NN nedeniyle tek eğitim **216.1 sn**, 56.962 işlem tahmini **142.6 sn** sürdü (Isolation Forest'tan **154×**, XGBoost'tan **636×** daha yavaş).

### C. XGBoost (Denetimli Öğrenme)
- Özellikler: `F2_log_amount` (`V1–V28` + `RobustScaler(log1p(Amount))`), `tree_method="hist"`, `eval_metric="aucpr"`, `early_stopping_rounds=30`.
- **`scale_pos_weight` Bulgusu:** Teorik oran olan `scale_pos_weight=578.26` (Trials 1–3) azınlık sınıfını aşırı ağırlıklandırarak olasılık kalibrasyonunu bozdu (`Val PR-AUC = 0.7155–0.7225`). `sqrt(578.26) ≈ 24.05` (Trial 5) `Val PR-AUC = 0.8025`'e çıkardı. En yüksek sonuç **`scale_pos_weight=1.0` + Validation üzerinde eşik optimizasyonu (`threshold=0.4655`)** ile elde edildi (Trial 4: `max_depth=6`, `learning_rate=0.05`, `subsample=0.8`, `colsample_bytree=0.8`, `min_child_weight=5`, `best_iteration=222`, `Val PR-AUC = 0.8302` → **Test `PR-AUC = 0.8718`**).

### D. Ek Model — Random Forest (Denetimli Kıyaslama)
- `n_estimators=200`, `max_depth=14`, `class_weight="balanced_subsample"`, Validation eşiği `0.3493`.
- Test Setinde en yüksek Recall'ı (**`0.8367`**, `82/98` fraud) yakaladı; ancak XGBoost'a kıyasla **2.4× daha fazla Yanlış Pozitif (`FP=17` vs `7`)**, daha düşük PR-AUC (`0.8301` vs `0.8718`) ve **16× daha uzun eğitim süresi (`206.3s` vs `12.8s`)** gerektirdi.

---

## 4. En İyi Modelin Seçimi ve Denetimli vs. Gözetimsiz Ayrımı

Tek bir "her şeye uyan" model yerine, finansal risk yönetiminin doğası gereği **iki farklı paradigmanın kazananları ayrı değerlendirilmelidir**:

1. **Genel & Bilinen Fraud Tespiti Kazananı (Denetimli): `XGBoost (Trial 4)`**
   - En yüksek **PR-AUC (`0.8718`)**, en yüksek **Precision (`0.9186`)**, en yüksek **F1 (`0.8587`)**, en yüksek **ROC-AUC (`0.9783`)**, en düşük Yanlış Pozitif (**yalnızca `7` FP / 56.864 normal işlem**) ve **en hızlı tahmin süresi (`0.224 sn`)**.
   - **Önemli Fark:** XGBoost geçmiş etiketli fraud verisine (`Class=0/1`) bağımlıdır; geçmişte hiç görülmemiş yepyeni saldırı desenlerinde (zero-day fraud) tek başına kör nokta bırakabilir.
2. **Gözetimsiz Anomali Tespiti Kazananı: `Improved Isolation Forest`**
   - Etiket gerektirmeyen saf gözetimsiz modeller arasında PR-AUC'yi **`+80.7%`** artırarak `0.2826`'ya çıkardı; yalnızca **`2.41 sn`** eğitim ve **`0.93 sn`** tahmin süresiyle gerçek zamanlı/API kullanımına tam uygundur.
   - **Neden LOF seçilmedi?** Yarı-gözetimsiz LOF daha yüksek PR-AUC (`0.3791`) verse de: (a) temiz etiketli `normal-only` eğitim seti gerektiriyor (etiketsizde `0.003` PR-AUC ile çöküyor) ve (b) `142.6 sn` tahmin süresi gerçek zamanlı servis veya sık batch taramaları için pratik değil.

---

## 5. Mevcut Modele Göre Performans Farkı (Aynı %20 Test Seti Üzerinde)

| Karşılaştırma | Precision Farkı | Recall Farkı | F1 Farkı | PR-AUC Farkı | FP Değişimi | Tahmin Süresi |
|---|---:|---:|---:|---:|---:|---:|
| **Improved IF vs. Existing IF** *(Gözetimsiz → Gözetimsiz)* | `+0.0414` (+16.0%) | `+0.0612` (+20.0%) | `+0.0499` (+17.8%) | **`+0.1262` (+80.7%)** | `86 → 84` (-2) | `1.29s → 0.93s` (**%28 daha hızlı**) |
| **XGBoost vs. Existing IF** *(Gözetimsiz → Denetimli)* | **`+0.6600` (+255%)** | **`+0.5000` (+163%)** | **`+0.5783` (+206%)** | **`+0.7154` (+457%)** | **`86 → 7` (-91.9% alarm gürültüsü!)** | `1.29s → 0.22s` (**5.7× daha hızlı**) |

---

## 6. Veri Setinin Sınırlılıkları

1. **`V1–V28` PCA Anonimliği:** Özelliklerin gerçek finansal anlamları gizlidir; yanlış pozitiflerin kök neden analizinde alan/işyeri kategorisi yorumu yapılamaz.
2. **Aşırı Sınıf Dengesizliği (%0.1727):** 56.962 test işleminde yalnızca **98 fraud** vardır; tek bir fraud tahminindeki değişim Recall'ı ~%1 oynatır.
3. **48 Saatlik Göreceli Zaman (`Time`):** Takvim tarihi, hafta içi/sonu veya mevsimsellik yoktur; döngüsel saat özelliği yalnızca 2 günlük kısa pencereden çıkarılmıştır.
4. **Tekrar Eden Kayıtlar (`1.081` satır):** Ham veri setinde birebir aynı satırlar mevcuttur; üretimde gerçek zamanlı idempotency ve işlem ID kontrolü gereklidir.
5. **Varlık Kimlikleri Eksik:** Kart hamili ID, üye işyeri ID, ülke veya cihaz bilgisi olmadığı için kullanıcı bazlı geçmiş harcama profili çıkarılamamaktadır.

---

## 7. Yanlış Pozitif (FP) ve Yanlış Negatif (FN) Analizi

| Model | FP Sayısı | FP Ort. / Medyan / Max Tutar | FN Sayısı | FN Ort. / Medyan / Max Tutar | Temel Hata Deseni |
|---|---:|---|---:|---|---|
| **Existing IF** | 86 | `$2,029.86` / `$597.41` / `$12,910.93` | 68 | `$89.27` / `$5.20` / `$802.52` | Yüksek tutarlı normal işlemleri alarm olarak işaretliyor; düşük tutarlı (`$5.20` medyan) sessiz fraud'ları kaçırıyor. |
| **Improved IF** | 84 | `$1,532.10` / `$200.57` / `$12,910.93` | 62 | `$119.37` / `$5.20` / `$1,809.68` | `log1p(Amount)` sayesinde FP medyan tutarı **%66 düştü** (`$597 → $201`), 6 ek fraud yakalandı; ancak düşük tutarlı fraud hâlâ gözetimsizde zor. |
| **LOF (`k=50`)** | 91 | `$664.90` / `$19.36` / `$12,910.93` | 34 | `$159.33` / `$2.85` / `$1,809.68` | Çok daha fazla düşük/orta tutarlı fraud yakaladı (`TP=64`), ancak yüksek tutarlı aykırı normallerde 91 FP üretti. |
| **XGBoost** | **7** | **`$26.11` / `$1.00` / `$89.99`** | 19 | `$103.14` / `$3.22` / `$635.10` | Yüksek tutarlı normal işlemleri **sıfır hatayla** ayırdı (FP max yalnızca `$89.99`!). Kaçan 19 FN'nin medyanı `$3.22` (normal harcamalara çok benzeyen küçük tutarlı fraud'lar). |
| **Random Forest** | 17 | `$60.75` / `$89.99` / `$89.99` | **16** | `$126.42` / `$4.14` / `$635.10` | XGBoost'tan 3 fazla fraud yakaladı, ancak `$89.99` bandında 10 ek yanlış alarm üretti. |

**Operasyonel Çıkarım:** Fraud analist ekibi için **alarm yorgunluğu (alert fatigue)** kritik bir maliyettir. Existing IF'te 100 alarmın ~74'ü yanlış alarm iken, XGBoost'ta **86 alarmın 79'u gerçek fraud** (`%91.86` Precision) ve yalnızca **7'si** yanlış alarmdır. Eğer kurum yüksek tutarlı kaçan fraud'ları azaltmak isterse XGBoost eşiği `0.4655` yerine Validation eğrisi üzerinden `0.30` bandına çekilerek Recall artırılabilir.

---

## 8. Production Entegrasyon Önerisi (Onay Bekliyor — Henüz Kod Değiştirilmedi)

Mevcut backend mimarisini, FastAPI endpoint sözleşmelerini, 55 testi ve PostgreSQL `anomaly_runs` geçmişini **hiç bozmadan** aşamalı ve versiyonlu bir **Çift Katmanlı Hibrit Skorlama** entegrasyonu öneriyorum:

1. **Mevcut Isolation Forest Korunur + Geriye Dönük Uyumlu İyileştirme (`v2`):**
   - [detector.py](../../backend/app/anomaly_detection/detector.py) içindeki mevcut `IsolationForestConfig` varsayılanları veya eski `anomaly_runs` kayıtları silinmez.
   - `feature_mode` (`"F1_baseline"` | `"F3_log_amount_cyc_time"`) ve `max_samples` (`"auto"` | `0.05`) parametreleri opsiyonel alanlar olarak eklenir; `POST /api/v1/datasets/{dataset_id}/anomalies/detect` üzerinden kullanıcı ister `v1` (mevcut) ister `v2` (iyileştirilmiş) çalıştırabilir.
2. **Yeni Denetimli Fraud Skorlama Modülü (`XGBoost`, ayrı sorumluluk):**
   - `backend/app/anomaly_detection/supervised_xgb.py` (veya `backend/app/fraud_scoring/`) eklenir; `XGBoost` yalnızca etiketli veri olduğunda (60/20/20 sızıntısız eğitim + validation eşik seçimi ile) eğitilir, artifact + scaler + metadata versiyonlu olarak `data/models/xgb_v1/` altında saklanır (`.gitignore` korumalı).
   - Sonuçlar mevcut `anomaly_runs` tablosuna `algorithm="XGBoost_Supervised_v1"` olarak kaydedilir — böylece mevcut `/anomalies/runs`, `/anomalies`, `/anomalies/evaluation` ve 3. Gün `/assistant/query` endpoint'leri **kırılmadan** yeni modeli de raporlayabilir!
3. **Çift Katmanlı Risk Karar Mekanizması:**
   - **Birincil Katman (`XGBoost`):** Yüksek doğruluklu bilinen fraud tespiti (`fraud_probability >= 0.4655`).
   - **İkincil Katman (`Improved Isolation Forest`):** Etiketli geçmişte yer almayan sıfır-gün (novelty) anomalileri yakalamak için gözetimsiz risk sinyali (*Anomali ≠ Fraud* ayrımı korunur).
4. **3. Gün Asistan Entegrasyonu:** `/api/v1/assistant/query` soruları geldiğinde `anomaly_service` en son koşumun algoritmasını (`IsolationForest` veya `XGBoost_Supervised_v1`) ve denetimli/gözetimsiz farkını LLM prompt'una şeffaf biçimde iletir.
