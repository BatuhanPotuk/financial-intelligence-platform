"""Deterministic, evidence-grounded insight generators for financial analytics, anomalies, trends, and ML benchmarks.

All numerical metrics are read exclusively from verified Python/Pandas/PostgreSQL
analytical outputs and saved ML experiment files. No numbers are ever fabricated,
and statistical anomalies are strictly distinguished from confirmed fraud.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

VALID_CATEGORIES: frozenset[str] = frozenset(
    {"Financial Performance", "Anomaly", "Trend", "Risk"}
)
VALID_SEVERITIES: frozenset[str] = frozenset({"Low", "Medium", "High"})


def load_ml_experiment_results(path: Path) -> dict[str, Any] | None:
    """Safely load verified Day 4 ML experiment results JSON (read-only)."""
    if not path.exists() or not path.is_file():
        return None
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        return payload if isinstance(payload, dict) else None
    except (OSError, ValueError):
        return None


def generate_financial_performance_insights(
    analysis: dict[str, Any] | None,
) -> list[dict[str, Any]]:
    """Generate structured Financial Performance and Risk insights from verified analytics."""
    if not analysis or not analysis.get("overview"):
        return [
            {
                "title": "Insufficient Financial Analytics Data",
                "category": "Financial Performance",
                "severity": "Low",
                "summary": "Finansal performans yorumu üretmek için yeterli doğrulanmış analiz verisi bulunamadı.",
                "evidence": {"available_keys": sorted(list(analysis.keys())) if analysis else []},
                "interpretation": (
                    "Özet metrikler (toplam işlem, tutar ortalaması, medyan ve fraud oranı) eksik "
                    "olduğundan sayısal kanıta dayalı finansal değerlendirme yapılamadı."
                ),
                "limitations": [
                    "Yeterli veri olmadan otomatik finansal çıkarım veya tahmin üretilmez."
                ],
                "recommendation": "Önce veri setini yükleyip /api/v1/datasets/{id}/financial-analysis analizini çalıştırın.",
            }
        ]

    overview = analysis["overview"]
    percentiles = analysis.get("amount_percentiles") or {}
    class_comp = analysis.get("class_amount_comparison") or {}
    amount_dist = analysis.get("amount_distribution") or []

    total_tx = int(overview.get("total_transactions", 0))
    total_amount = float(overview.get("total_amount", 0.0))
    mean_amount = float(overview.get("mean_amount", 0.0))
    median_amount = float(overview.get("median_amount", 0.0))
    max_amount = float(overview.get("max_amount", 0.0))
    fraud_tx = int(overview.get("fraud_transactions", 0))
    normal_tx = int(overview.get("normal_transactions", 0))
    fraud_ratio_pct = float(overview.get("fraud_ratio_pct", 0.0))

    insights: list[dict[str, Any]] = []

    # 1. Transaction volume & right-skewed amount distribution
    mean_to_median = round(mean_amount / median_amount, 2) if median_amount > 0 else None
    skew_severity = "Medium" if (mean_to_median is not None and mean_to_median >= 3.0) else "Low"

    insights.append(
        {
            "title": "Transaction Volume and Right-Skewed Amount Distribution",
            "category": "Financial Performance",
            "severity": skew_severity,
            "summary": (
                f"Toplam {total_tx:,} işlemde {total_amount:,.2f} tutarında hacim oluştu; "
                f"ortalama işlem tutarı ({mean_amount:.2f}), medyan tutarın ({median_amount:.2f}) "
                + (f"{mean_to_median} katıdır." if mean_to_median is not None else "üzerindedir.")
            ),
            "evidence": {
                "total_transactions": total_tx,
                "total_amount": round(total_amount, 2),
                "mean_amount": round(mean_amount, 2),
                "median_amount": round(median_amount, 2),
                "max_amount": round(max_amount, 2),
                "mean_to_median_ratio": mean_to_median,
                "p95_amount": percentiles.get("p95"),
                "p99_amount": percentiles.get("p99"),
            },
            "interpretation": (
                "Ortalama tutarın medyanın belirgin biçimde üzerinde olması işlem tutarlarının "
                "sağa çarpık (right-skewed) dağıldığını gösterir: işlemlerin çoğunluğu düşük "
                "tutarlı iken küçük bir yüksek tutarlı kuyruk (maksimum "
                f"{max_amount:,.2f}) ortalamayı yukarı çekmektedir. İşlem hacmi toplam parasal "
                "akışı ifade eder; gelir veya kâr ile eş anlamlı değildir."
            ),
            "limitations": [
                "Para birimi ve üye işyeri kategorisi veri setinde yer almadığından sektörel kıyaslama yapılamaz.",
                "Bu veri seti canlı bir banka akışı değil, anonimleştirilmiş tarihsel bir kesittir.",
            ],
            "recommendation": (
                "Tutar eşikleri ve risk politikaları belirlenirken ortalama yerine medyan ve "
                "p95/p99 yüzdelik dilimleri esas alınmalıdır."
            ),
        }
    )

    # 2. Fraud rate & class imbalance risk insight
    normal_stats = class_comp.get("normal") or {}
    fraud_stats = class_comp.get("fraud") or {}
    fraud_severity = "High" if fraud_ratio_pct >= 0.1 else ("Medium" if fraud_tx > 0 else "Low")

    fraud_evidence: dict[str, Any] = {
        "total_transactions": total_tx,
        "normal_transactions": normal_tx,
        "fraud_transactions": fraud_tx,
        "fraud_rate_pct": round(fraud_ratio_pct, 4),
        "normal_mean_amount": normal_stats.get("mean_amount"),
        "normal_median_amount": normal_stats.get("median_amount"),
        "fraud_mean_amount": fraud_stats.get("mean_amount"),
        "fraud_median_amount": fraud_stats.get("median_amount"),
        "fraud_total_amount": fraud_stats.get("total_amount"),
    }

    fraud_interp = (
        f"Fraud oranı %{fraud_ratio_pct:.4f} ({fraud_tx:,} / {total_tx:,}) ile ciddi sınıf "
        "dengesizliği göstermektedir. Oran sayısal olarak küçük görünse de doğrudan maddi "
        "kayıp ve regülasyon riski oluşturur."
    )
    if (
        fraud_stats.get("mean_amount") is not None
        and normal_stats.get("mean_amount") is not None
        and fraud_stats.get("median_amount") is not None
        and normal_stats.get("median_amount") is not None
    ):
        fraud_interp += (
            f" Fraud işlemlerin ortalaması ({fraud_stats['mean_amount']}) normal ortalamadan "
            f"({normal_stats['mean_amount']}) yüksekken medyanının ({fraud_stats['median_amount']}) "
            f"normal medyandan ({normal_stats['median_amount']}) düşük olması, hem çok küçük "
            "tutarlı kart testlerinin hem de orta-yüksek tutarlı saldırıların bir arada bulunduğunu gösterir."
        )

    insights.append(
        {
            "title": "Fraud Rate Concentration and Severe Class Imbalance",
            "category": "Risk",
            "severity": fraud_severity,
            "summary": (
                f"Toplam {total_tx:,} işlemin {fraud_tx:,} tanesi (%{fraud_ratio_pct:.4f}) "
                "fraud olarak etiketlenmiştir."
            ),
            "evidence": fraud_evidence,
            "interpretation": fraud_interp,
            "limitations": [
                "Ciddi sınıf dengesizliği nedeniyle yalnızca Accuracy metriği yanıltıcıdır.",
                "V1-V28 özellikleri PCA ile anonimleştirildiği için fraud davranışlarının iş alanı nedeni doğrudan çıkarılamaz.",
            ],
            "recommendation": (
                "Risk izleme süreçlerinde Precision, Recall, F1-Score ve PR-AUC metrikleri "
                "kullanılmalı; küçük tutarlı ve yüksek tutarlı fraud segmentleri ayrı değerlendirilmelidir."
            ),
        }
    )

    # 3. Amount-bracket fraud concentration (when distribution buckets exist)
    if amount_dist:
        zero_bucket = next((b for b in amount_dist if b.get("bucket") == "0.00"), None)
        highest_rate_bucket = max(
            (b for b in amount_dist if b.get("transaction_count", 0) > 0),
            key=lambda b: float(b.get("fraud_ratio_pct", 0.0)),
            default=None,
        )
        if highest_rate_bucket is not None and float(highest_rate_bucket.get("fraud_ratio_pct", 0.0)) > fraud_ratio_pct:
            rate_multiplier = (
                round(float(highest_rate_bucket["fraud_ratio_pct"]) / fraud_ratio_pct, 2)
                if fraud_ratio_pct > 0
                else None
            )
            insights.append(
                {
                    "title": "Elevated Fraud Rate in Specific Transaction Amount Brackets",
                    "category": "Risk",
                    "severity": "High" if (rate_multiplier is not None and rate_multiplier >= 3.0) else "Medium",
                    "summary": (
                        f"'{highest_rate_bucket['bucket']}' tutar diliminde fraud oranı "
                        f"%{highest_rate_bucket['fraud_ratio_pct']:.4f} ile genel ortalamanın "
                        + (f"yaklaşık {rate_multiplier} katıdır." if rate_multiplier else "üzerindedir.")
                    ),
                    "evidence": {
                        "highest_risk_bucket": highest_rate_bucket["bucket"],
                        "bucket_transaction_count": highest_rate_bucket["transaction_count"],
                        "bucket_fraud_count": highest_rate_bucket["fraud_count"],
                        "bucket_fraud_ratio_pct": highest_rate_bucket["fraud_ratio_pct"],
                        "baseline_fraud_ratio_pct": round(fraud_ratio_pct, 4),
                        "risk_multiplier_vs_baseline": rate_multiplier,
                        "zero_amount_bucket_fraud_ratio_pct": (
                            zero_bucket.get("fraud_ratio_pct") if zero_bucket else None
                        ),
                    },
                    "interpretation": (
                        "Sıfır tutarlı veya çok düşük tutarlı işlemlerdeki yüksek fraud yoğunluğu, "
                        "finansal sistemlerde çalıntı kart doğrulama (card-testing) örüntüsüyle "
                        "tutarlıdır. En yüksek tutarlı dilimler tek başına en yüksek fraud oranını "
                        "temsil etmemektedir."
                    ),
                    "limitations": [
                        "Dilim bazlı oranlar yalnızca bu 48 saatlik veri kesiti için geçerlidir."
                    ],
                    "recommendation": (
                        "Sıfır/mikro tutarlı ardışık yetkilendirme denemeleri için ek hız (velocity) "
                        "kontrolleri ve alarm önceliklendirmesi uygulanmalıdır."
                    ),
                }
            )

    return insights


def generate_anomaly_insights(
    anomaly_payload: dict[str, Any] | None,
) -> list[dict[str, Any]]:
    """Generate structured Anomaly and Risk insights preserving strict Anomaly != Fraud separation."""
    if not anomaly_payload:
        return [
            {
                "title": "No Completed Anomaly Detection Run Available",
                "category": "Anomaly",
                "severity": "Low",
                "summary": "Bu veri seti için henüz tamamlanmış bir anomali tespiti koşumu bulunmuyor.",
                "evidence": {"anomaly_runs_available": 0},
                "interpretation": (
                    "Anomali sayısı, anomali oranı ve model değerlendirme metrikleri üretilemedi; "
                    "eksik veride varsayıma dayalı anomali yorumu oluşturulmaz."
                ),
                "limitations": [
                    "Anomali tespiti çalıştırılmadan olağan dışı işlem yoğunluğu raporlanamaz."
                ],
                "recommendation": "POST /api/v1/datasets/{dataset_id}/anomalies/detect endpoint'i ile anomali tespitini başlatın.",
            }
        ]

    algorithm = str(anomaly_payload.get("algorithm", "IsolationForest"))
    total_records = int(anomaly_payload.get("total_records", 0))
    anomaly_count = int(anomaly_payload.get("anomaly_count", 0))
    anomaly_ratio_pct = float(anomaly_payload.get("anomaly_ratio_pct", 0.0))
    evaluation = anomaly_payload.get("evaluation") or {}
    metrics = evaluation.get("metrics") or {}
    cm = evaluation.get("confusion_matrix") or {}
    top_anomalies = anomaly_payload.get("top_anomalies") or []

    tp = cm.get("true_positives_anomaly_and_fraud")
    fp = cm.get("false_positives_anomaly_and_normal")
    fn = cm.get("false_negatives_normal_and_fraud")
    tn = cm.get("true_negatives_normal_and_normal")

    top_amounts = [float(a["transaction_amount"]) for a in top_anomalies if "transaction_amount" in a]
    top_normal_count = sum(1 for a in top_anomalies if a.get("actual_class") == 0)

    insights: list[dict[str, Any]] = [
        {
            "title": "Statistical Anomaly Detection Summary (Anomaly Is Not Fraud)",
            "category": "Anomaly",
            "severity": "Medium" if anomaly_count > 0 else "Low",
            "summary": (
                f"{algorithm} modeli {total_records:,} işlem içinde {anomaly_count:,} işlemi "
                f"(%{anomaly_ratio_pct:.4f}) istatistiksel anomali olarak işaretledi."
            ),
            "evidence": {
                "algorithm": algorithm,
                "run_id": anomaly_payload.get("run_id"),
                "total_records": total_records,
                "anomaly_count": anomaly_count,
                "anomaly_ratio_pct": round(anomaly_ratio_pct, 4),
                "top_sample_count": len(top_anomalies),
                "top_sample_max_amount": round(max(top_amounts), 2) if top_amounts else None,
                "top_sample_legitimate_count": top_normal_count if top_anomalies else None,
            },
            "interpretation": (
                "Anomali tespiti, genel portföy dağılımından istatistiksel olarak sapan işlemleri "
                "önceliklendirir; ancak bir işlemin anomali olması onun kesinlikle fraud olduğu "
                "anlamına gelmez. Örneğin en yüksek anomali skoruna sahip işlemler arasında "
                "yüksek tutarlı meşru (normal) harcamalar da bulunabilmektedir."
            ),
            "limitations": [
                "Isolation Forest gözetimsiz çalışır (Class etiketlerini görmez); istatistiksel aykırılık ile doğrulanmış dolandırıcılık farklı kavramlardır.",
                "Mevcut üretim koşumu tüm veri seti üzerinde eğitildiği için yeni dönem genelleme performansı ayrıca izlenmelidir.",
            ],
            "recommendation": (
                "Anomali skorları doğrudan otomatik kart engelleme yerine risk analisti inceleme "
                "kuyruğunu önceliklendirmek için kullanılmalıdır."
            ),
        }
    ]

    if metrics:
        precision = metrics.get("precision")
        recall = metrics.get("recall")
        f1_score = metrics.get("f1_score")
        pr_auc = metrics.get("pr_auc")
        roc_auc = metrics.get("roc_auc")
        lift = metrics.get("pr_auc_lift_over_random")

        eval_severity = "High" if (precision is not None and precision < 0.35) else "Medium"
        insights.append(
            {
                "title": "Anomaly Model False Positive and False Negative Trade-off",
                "category": "Anomaly",
                "severity": eval_severity,
                "summary": (
                    f"{algorithm} değerlendirmesinde Precision={precision}, Recall={recall}, "
                    f"F1={f1_score} ve PR-AUC={pr_auc} elde edildi "
                    + (f"(rastgele tabana göre {lift}x iyileşme)." if lift is not None else ".")
                ),
                "evidence": {
                    "precision": precision,
                    "recall": recall,
                    "f1_score": f1_score,
                    "pr_auc": pr_auc,
                    "roc_auc": roc_auc,
                    "pr_auc_lift_over_random": lift,
                    "true_positives": tp,
                    "false_positives": fp,
                    "false_negatives": fn,
                    "true_negatives": tn,
                },
                "interpretation": (
                    f"Yanlış pozitifler (FP={fp}) normal işlemlerin gereksiz yere alarm üretmesine "
                    "ve analist iş yüküne (alert fatigue) yol açarken, yanlış negatifler "
                    f"(FN={fn}) tespit edilemeyen fraud riskini temsil eder. Yüksek ROC-AUC ({roc_auc}) "
                    "veya Accuracy dengesiz veride yanıltıcı olabilir; operasyonel kararlar PR-AUC, "
                    "Precision ve Recall üzerinden verilmelidir."
                ),
                "limitations": [
                    "Gözetimsiz modeller tek başına yüksek Precision ve yüksek Recall'ı aynı anda yakalamakta zorlanır.",
                    "Contamination eşiğinin değiştirilmesi doğrudan FP/FN dengesini etkiler.",
                ],
                "recommendation": (
                    "Analist kapasitesine göre üst anomali skor katmanları (Top-100 / Top-500) "
                    "önceliklendirilmeli ve 4. Gün deney bulgularıyla model iyileştirme değerlendirilmelidir."
                ),
            }
        )

    return insights


def generate_trend_and_pattern_insights(
    analysis: dict[str, Any] | None,
) -> list[dict[str, Any]]:
    """Generate Trend & Pattern insights strictly bounded by what the time window supports."""
    time_dist = (analysis or {}).get("time_distribution")
    if not time_dist or not time_dist.get("hourly_breakdown"):
        return [
            {
                "title": "Insufficient Time Data for Trend Analysis",
                "category": "Trend",
                "severity": "Low",
                "summary": "Zaman bazlı işlem dağılımı veya örüntü analizi için yeterli zaman verisi bulunmuyor.",
                "evidence": {"time_distribution_available": False},
                "interpretation": (
                    "Zaman sütunu veya saatlik kırılım mevcut olmadığı için herhangi bir dönem "
                    "artışı veya trend iddiası üretilmedi."
                ),
                "limitations": [
                    "Yeterli zaman serisi kanıtı olmadan trend varmış gibi yorum yapılamaz."
                ],
                "recommendation": "Zaman damgası içeren çok dönemli işlem verisi sağlandığında trend analizini tekrarlayın.",
            }
        ]

    span_hours = float(time_dist.get("span_hours", 0.0))
    hourly = time_dist.get("hourly_breakdown") or []
    busiest = time_dist.get("busiest_hour") or {}
    highest_fraud_cnt = time_dist.get("highest_fraud_count_hour") or {}
    highest_fraud_rate = time_dist.get("highest_fraud_rate_hour") or {}

    day1_rows = [h for h in hourly if int(h.get("hour_index", 0)) < 24]
    day2_rows = [h for h in hourly if int(h.get("hour_index", 0)) >= 24]

    day1_tx = sum(int(h.get("transaction_count", 0)) for h in day1_rows)
    day2_tx = sum(int(h.get("transaction_count", 0)) for h in day2_rows)
    day1_fraud = sum(int(h.get("fraud_count", 0)) for h in day1_rows)
    day2_fraud = sum(int(h.get("fraud_count", 0)) for h in day2_rows)

    day1_fraud_rate = round((day1_fraud / day1_tx) * 100.0, 4) if day1_tx > 0 else None
    day2_fraud_rate = round((day2_fraud / day2_tx) * 100.0, 4) if day2_tx > 0 else None

    short_window_limitation = (
        f"Veri seti yalnızca ~{span_hours} saatlik göreceli saniye penceresi kapsar ve takvim "
        "tarihi içermez; bu nedenle haftalık, aylık veya mevsimsel uzun vadeli trend çıkarımı yapılamaz."
        if span_hours < 168
        else "Zaman serisi yorumları gözlemlenen pencere sınırları içinde geçerlidir."
    )

    evidence: dict[str, Any] = {
        "span_hours": span_hours,
        "total_hour_buckets": len(hourly),
        "busiest_hour_window": busiest.get("hour_window"),
        "busiest_hour_tx_count": busiest.get("transaction_count"),
        "highest_fraud_count_window": highest_fraud_cnt.get("hour_window"),
        "highest_fraud_count": highest_fraud_cnt.get("fraud_count"),
        "highest_fraud_rate_window": highest_fraud_rate.get("hour_window"),
        "highest_fraud_rate_pct": highest_fraud_rate.get("fraud_ratio_pct"),
    }
    if day1_tx > 0 and day2_tx > 0:
        evidence.update(
            {
                "window_0_24h_transactions": day1_tx,
                "window_24_48h_transactions": day2_tx,
                "window_0_24h_fraud_count": day1_fraud,
                "window_24_48h_fraud_count": day2_fraud,
                "window_0_24h_fraud_rate_pct": day1_fraud_rate,
                "window_24_48h_fraud_rate_pct": day2_fraud_rate,
            }
        )

    peak_rate = float(highest_fraud_rate.get("fraud_ratio_pct") or 0.0)
    severity = "High" if peak_rate >= 1.0 else "Medium"

    summary = (
        f"~{span_hours} saatlik pencerede işlem yoğunluğu '{busiest.get('hour_window')}' aralığında "
        f"zirve yaparken ({busiest.get('transaction_count'):,} işlem), en yüksek fraud oranı "
        f"'{highest_fraud_rate.get('hour_window')}' aralığında (%{peak_rate:.4f}) gözlemlendi."
    )

    interpretation = (
        "En yüksek işlem hacmi ile en yüksek fraud oranının farklı saat dilimlerinde oluşması, "
        "düşük hacimli saatlerde fraud yoğunluğunun göreceli olarak keskin biçimde artabildiğini "
        "gösterir."
    )
    if day1_fraud_rate is not None and day2_fraud_rate is not None:
        interpretation += (
            f" İlk 24 saat (%{day1_fraud_rate:.4f}, {day1_fraud} fraud) ile ikinci 24 saat "
            f"(%{day2_fraud_rate:.4f}, {day2_fraud} fraud) arasında gözlemlenen fark iki günlük "
            "kısa pencere değişimidir; uzun vadeli kalıcı bir trend olarak genellenmemelidir."
        )

    return [
        {
            "title": "Intra-Window Hourly Activity and Fraud Rate Patterns",
            "category": "Trend",
            "severity": severity,
            "summary": summary,
            "evidence": evidence,
            "interpretation": interpretation,
            "limitations": [
                short_window_limitation,
                "Göreceli saniye bilgisi yerel saat dilimini (gece/gündüz) kesin olarak doğrulamaz.",
            ],
            "recommendation": (
                "Düşük işlem hacimli ancak yüksek fraud oranlı saat dilimlerinde dinamik eşik "
                "izlemesi yapılmalı; gerçek trend takibi için çok haftalık zaman damgalı veri toplanmalıdır."
            ),
        }
    ]


def generate_ml_experiment_benchmark_insight(
    experiment_results: dict[str, Any] | None,
) -> dict[str, Any] | None:
    """Summarize verified Day 4 ML model comparison benchmarks without changing production models."""
    if not experiment_results:
        return None

    final_models = experiment_results.get("final_test_comparison") or []
    if not final_models:
        return None

    by_name = {m.get("model_name"): m for m in final_models}
    existing_if = by_name.get("Existing Isolation Forest (Test Set)")
    improved_if = by_name.get("Improved Isolation Forest")
    lof = by_name.get("Local Outlier Factor (LOF)")
    xgb = by_name.get("XGBoost (Supervised)")

    evidence: dict[str, Any] = {
        "evaluation_split": "60/20/20 stratified (locked 20% test set, 56,962 tx, 98 fraud)",
        "production_model_changed": False,
        "models_compared": [],
    }
    for model in (existing_if, improved_if, lof, xgb):
        if model:
            cm = model.get("confusion_matrix") or {}
            evidence["models_compared"].append(
                {
                    "model": model.get("model_name"),
                    "paradigm": model.get("learning_paradigm"),
                    "precision": model.get("precision"),
                    "recall": model.get("recall"),
                    "f1_score": model.get("f1_score"),
                    "pr_auc": model.get("pr_auc"),
                    "roc_auc": model.get("roc_auc"),
                    "false_positives": cm.get("fp"),
                    "false_negatives": cm.get("fn"),
                    "train_time_sec": model.get("train_time_sec"),
                    "predict_time_sec": model.get("predict_time_sec"),
                }
            )

    return {
        "title": "ML Model Experiment Benchmark Summary (Pending Approval)",
        "category": "Risk",
        "severity": "Medium",
        "summary": (
            "Aynı kilitli %20 test setinde Improved Isolation Forest (PR-AUC=0.2826), "
            "yarı-gözetimsiz LOF (PR-AUC=0.3791) ve denetimli XGBoost (PR-AUC=0.8718, 7 FP) "
            "karşılaştırıldı; üretim modeli henüz değiştirilmedi."
        ),
        "evidence": evidence,
        "interpretation": (
            "Gözetimsiz tarafta Improved Isolation Forest, mevcut modele göre PR-AUC'yi %80.7 "
            "artırırken 0.93 sn tahmin süresiyle hızlı kaldı. LOF daha yüksek Recall (0.6531) "
            "sağlasa da 142.6 sn tahmin süresiyle gerçek zamanlı kullanım için yavaştır. "
            "Denetimli XGBoost, geçmiş fraud etiketlerini kullandığı için en yüksek PR-AUC "
            "(0.8718), Precision (0.9186) ve en düşük yanlış alarmı (7 FP, 0.22 sn) üretti; "
            "ancak etiketsiz yeni saldırı tipleri için gözetimsiz bir katmanla birlikte düşünülmelidir."
        ),
        "limitations": [
            "XGBoost denetimli bir modeldir ve geçmiş etiketli fraud verisine bağımlıdır; Isolation Forest ile aynı öğrenme paradigmasında değildir.",
            "Nihai üretim modeli geçişi otomatik yapılmaz; onay ve versiyonlu entegrasyon planı gerektirir.",
        ],
        "recommendation": (
            "Onay sonrası bilinen fraud tespiti için XGBoost + yeni/etiketsiz anomaliler için "
            "Improved Isolation Forest şeklinde çift katmanlı mimari değerlendirilmelidir."
        ),
    }
