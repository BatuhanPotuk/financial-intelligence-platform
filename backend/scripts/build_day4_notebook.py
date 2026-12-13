"""Generator script to build a clean, valid Jupyter notebook for Day 4 Colab PRO experiments."""

from __future__ import annotations

import json
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
OUT_PATH = PROJECT_ROOT / "docs" / "model-experiments" / "day4_model_comparison.ipynb"


def md_cell(source: str) -> dict:
    return {
        "cell_type": "markdown",
        "metadata": {},
        "source": [line + "\n" for line in source.strip().splitlines()],
    }


def code_cell(source: str) -> dict:
    return {
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": [line + "\n" for line in source.strip().splitlines()],
    }


CELLS = [
    md_cell(
        """# DAY 4 — Machine Learning Model Development & Comparison (Colab PRO)

**Project:** AI-Powered Financial Intelligence Platform  
**Goal:** Improve Isolation Forest, benchmark Local Outlier Factor (`novelty=True`), XGBoost (supervised), and Random Forest (supervised) on an **identical locked 20% stratified test set** with **zero data leakage**.

### Day 1 Reference Baseline (Preserved Untouched in PostgreSQL — Full Dataset)
| Metric | Day 1 Reference (`n_estimators=200`, `contamination=0.002`, `include_time=False`) |
|---|---:|
| Precision | 0.2386 |
| Recall | 0.2764 |
| F1-score | 0.2561 |
| PR-AUC | 0.1475 |
| ROC-AUC | 0.9506 |
| Anomaly Count | 570 |

> **Security Note:** This notebook contains zero API keys, zero database passwords, and zero secrets. Upload `creditcard.csv` to your Google Drive at `MyDrive/financial-intelligence/creditcard.csv` before running Cell 2.
"""
    ),
    code_cell(
        """# ==============================================================================
# CELL 1: Runtime & Hardware Verification (CPU, GPU, RAM, Python, Libraries)
# ==============================================================================
import os
import platform
import shutil
import subprocess
import sys

import matplotlib
import numpy as np
import pandas as pd
import sklearn

try:
    import xgboost as xgb
except ImportError:
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", "xgboost"])
    import xgboost as xgb

try:
    import psutil
    total_ram_gb = round(psutil.virtual_memory().total / (1024 ** 3), 2)
    avail_ram_gb = round(psutil.virtual_memory().available / (1024 ** 3), 2)
except Exception:
    total_ram_gb, avail_ram_gb = None, None

gpu_info = "None (CPU runtime)"
HAS_GPU = False
if shutil.which("nvidia-smi"):
    res = subprocess.run(
        ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"],
        capture_output=True,
        text=True,
    )
    if res.returncode == 0 and res.stdout.strip():
        gpu_info = res.stdout.strip()
        HAS_GPU = True

RUNTIME_INFO = {
    "python_version": platform.python_version(),
    "platform": platform.platform(),
    "cpu_count": os.cpu_count(),
    "total_ram_gb": total_ram_gb,
    "available_ram_gb": avail_ram_gb,
    "gpu": gpu_info,
    "has_gpu": HAS_GPU,
    "numpy_version": np.__version__,
    "pandas_version": pd.__version__,
    "sklearn_version": sklearn.__version__,
    "xgboost_version": xgb.__version__,
    "matplotlib_version": matplotlib.__version__,
}

print("=" * 72)
print("COLAB RUNTIME ENVIRONMENT")
print("=" * 72)
for k, v in RUNTIME_INFO.items():
    print(f"  {k:<20}: {v}")
print("=" * 72)
"""
    ),
    code_cell(
        """# ==============================================================================
# CELL 2: Mount Google Drive, Load creditcard.csv, and Build 60/20/20 Split
# ==============================================================================
import json
import time
from pathlib import Path

from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import RobustScaler

# Mount Google Drive for persistent dataset reading & output storage
try:
    from google.colab import drive
    drive.mount("/content/drive", force_remount=False)
    IN_COLAB = True
except ImportError:
    IN_COLAB = False

CANDIDATE_PATHS = [
    Path("/content/drive/MyDrive/financial-intelligence/creditcard.csv"),
    Path("/content/drive/MyDrive/creditcard.csv"),
    Path("/content/creditcard.csv"),
    Path("data/raw/creditcard.csv"),
]

DATA_PATH = next((p for p in CANDIDATE_PATHS if p.exists()), None)
if DATA_PATH is None:
    raise FileNotFoundError(
        "creditcard.csv not found! Please upload creditcard.csv to "
        "Google Drive at 'MyDrive/financial-intelligence/creditcard.csv' and re-run this cell."
    )

OUTPUT_DIR = (
    Path("/content/drive/MyDrive/financial-intelligence/day4_outputs")
    if IN_COLAB
    else Path("docs/model-experiments")
)
FIGURES_DIR = OUTPUT_DIR / "figures"
FIGURES_DIR.mkdir(parents=True, exist_ok=True)

print(f"[OK] Dataset loaded from : {DATA_PATH}")
print(f"[OK] Persistent outputs  : {OUTPUT_DIR}")

df = pd.read_csv(DATA_PATH)
PCA_COLS = [f"V{i}" for i in range(1, 29)]
assert set(["Time", *PCA_COLS, "Amount", "Class"]).issubset(df.columns)

RANDOM_STATE = 42
y_all = df["Class"].astype(np.int64).to_numpy()

# Zero-leakage 60 / 20 / 20 Stratified Split
# Step 1: Lock 20% Test Set (NEVER touched during preprocessing or tuning)
idx_all = np.arange(len(df))
idx_trainval, idx_test = train_test_split(
    idx_all, test_size=0.20, stratify=y_all, random_state=RANDOM_STATE
)
# Step 2: Split remaining 80% into 60% Train and 20% Validation (0.25 of 80% = 20%)
idx_train, idx_val = train_test_split(
    idx_trainval,
    test_size=0.25,
    stratify=y_all[idx_trainval],
    random_state=RANDOM_STATE,
)

df_train = df.iloc[idx_train].reset_index(drop=True)
df_val = df.iloc[idx_val].reset_index(drop=True)
df_test = df.iloc[idx_test].reset_index(drop=True)

y_train = df_train["Class"].to_numpy(dtype=np.int64)
y_val = df_val["Class"].to_numpy(dtype=np.int64)
y_test = df_test["Class"].to_numpy(dtype=np.int64)

SPLIT_SUMMARY = {
    "total_rows": int(len(df)),
    "total_fraud": int(y_all.sum()),
    "fraud_rate_pct": round(float(y_all.mean() * 100), 4),
    "duplicate_rows_total": int(df.duplicated().sum()),
    "train_rows": int(len(df_train)),
    "train_fraud": int(y_train.sum()),
    "val_rows": int(len(df_val)),
    "val_fraud": int(y_val.sum()),
    "test_rows": int(len(df_test)),
    "test_fraud": int(y_test.sum()),
    "random_state": RANDOM_STATE,
}
print(json.dumps(SPLIT_SUMMARY, indent=2))


def build_feature_matrices(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    test_df: pd.DataFrame,
    mode: str = "F1_baseline",
) -> tuple[np.ndarray, np.ndarray, np.ndarray, list[str]]:
    \"\"\"Fit scalers STRICTLY on train_df only (zero leakage into val/test).\"\"\"
    def _raw_parts(part: pd.DataFrame) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        pca = part[PCA_COLS].to_numpy(dtype=np.float64)
        amt = part[["Amount"]].to_numpy(dtype=np.float64)
        t_sec = part["Time"].to_numpy(dtype=np.float64)
        return pca, amt, t_sec

    tr_pca, tr_amt, tr_t = _raw_parts(train_df)
    va_pca, va_amt, va_t = _raw_parts(val_df)
    te_pca, te_amt, te_t = _raw_parts(test_df)

    scaler = RobustScaler()
    if mode == "F1_baseline":
        tr_a = scaler.fit_transform(tr_amt)
        va_a = scaler.transform(va_amt)
        te_a = scaler.transform(te_amt)
        return (
            np.hstack([tr_pca, tr_a]),
            np.hstack([va_pca, va_a]),
            np.hstack([te_pca, te_a]),
            [*PCA_COLS, "RobustScaled_Amount"],
        )
    if mode == "F2_log_amount":
        tr_a = scaler.fit_transform(np.log1p(tr_amt))
        va_a = scaler.transform(np.log1p(va_amt))
        te_a = scaler.transform(np.log1p(te_amt))
        return (
            np.hstack([tr_pca, tr_a]),
            np.hstack([va_pca, va_a]),
            np.hstack([te_pca, te_a]),
            [*PCA_COLS, "RobustScaled_Log1p_Amount"],
        )
    if mode == "F3_log_amount_cyc_time":
        tr_a = scaler.fit_transform(np.log1p(tr_amt))
        va_a = scaler.transform(np.log1p(va_amt))
        te_a = scaler.transform(np.log1p(te_amt))

        def _cyc(t_arr: np.ndarray) -> np.ndarray:
            angle = 2.0 * np.pi * ((t_arr % 86400.0) / 86400.0)
            return np.column_stack([np.sin(angle), np.cos(angle)])

        return (
            np.hstack([tr_pca, tr_a, _cyc(tr_t)]),
            np.hstack([va_pca, va_a, _cyc(va_t)]),
            np.hstack([te_pca, te_a, _cyc(te_t)]),
            [*PCA_COLS, "RobustScaled_Log1p_Amount", "Hour_Sin", "Hour_Cos"],
        )
    raise ValueError(f"Unknown feature mode: {mode}")


def compute_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    scores: np.ndarray,
    *,
    train_time_sec: float,
    predict_time_sec: float,
    model_name: str,
    learning_paradigm: str,
    threshold_used: float | None = None,
) -> dict:
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    precision = float(precision_score(y_true, y_pred, zero_division=0))
    recall = float(recall_score(y_true, y_pred, zero_division=0))
    f1 = float(f1_score(y_true, y_pred, zero_division=0))
    pr_auc = float(average_precision_score(y_true, scores))
    roc_auc = float(roc_auc_score(y_true, scores))
    acc = float(accuracy_score(y_true, y_pred))

    order = np.argsort(scores)[::-1]
    sorted_y = y_true[order]
    p_at_100 = float(sorted_y[:100].sum() / 100.0)
    p_at_500 = float(sorted_y[:500].sum() / 500.0)

    return {
        "model_name": model_name,
        "learning_paradigm": learning_paradigm,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1_score": round(f1, 4),
        "pr_auc": round(pr_auc, 4),
        "roc_auc": round(roc_auc, 4),
        "accuracy_ref_only": round(acc, 4),
        "precision_at_100": round(p_at_100, 4),
        "precision_at_500": round(p_at_500, 4),
        "flagged_count": int(y_pred.sum()),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "train_time_sec": round(float(train_time_sec), 3),
        "predict_time_sec": round(float(predict_time_sec), 3),
        "threshold_used": round(float(threshold_used), 6) if threshold_used is not None else None,
    }


def find_best_f1_threshold(y_true: np.ndarray, scores: np.ndarray) -> tuple[float, float]:
    precisions, recalls, thresholds = precision_recall_curve(y_true, scores)
    f1s = (2 * precisions[:-1] * recalls[:-1]) / np.maximum(precisions[:-1] + recalls[:-1], 1e-12)
    best_idx = int(np.argmax(f1s))
    return float(thresholds[best_idx]), float(f1s[best_idx])


# Precompute feature views once (all scalers fit STRICTLY on Train)
FEATURES = {
    mode: build_feature_matrices(df_train, df_val, df_test, mode=mode)
    for mode in ("F1_baseline", "F2_log_amount", "F3_log_amount_cyc_time")
}
print("[OK] Feature matrices prepared cleanly (zero leakage).")
"""
    ),
    code_cell(
        """# ==============================================================================
# CELL 3: Experiment A — Existing Isolation Forest Baseline & Controlled Tuning
# ==============================================================================
from sklearn.ensemble import IsolationForest

# Store curves & test predictions for final comparison & FP/FN analysis
FINAL_TEST_RESULTS = []
TEST_CURVE_DATA = {}
TEST_PREDICTIONS = {}
IF_PARAM_LOG = {
    "feature_study": [],
    "n_estimators_study": [],
    "max_samples_study": [],
    "contamination_study": [],
}

# --- A0: Existing Day 1 Isolation Forest config evaluated on shared 20% Test Set ---
X_tr_f1, X_va_f1, X_te_f1, _ = FEATURES["F1_baseline"]
t0 = time.perf_counter()
if_baseline = IsolationForest(
    n_estimators=200, max_samples="auto", contamination=0.002, random_state=RANDOM_STATE, n_jobs=-1
)
if_baseline.fit(X_tr_f1)
tr_time = time.perf_counter() - t0

t1 = time.perf_counter()
te_pred_base = (if_baseline.predict(X_te_f1) == -1).astype(np.int64)
te_scores_base = -if_baseline.decision_function(X_te_f1)
pr_time = time.perf_counter() - t1

res_if_base = compute_metrics(
    y_test, te_pred_base, te_scores_base,
    train_time_sec=tr_time, predict_time_sec=pr_time,
    model_name="Existing Isolation Forest (Test Set)",
    learning_paradigm="Unsupervised",
)
res_if_base["params"] = {"feature_mode": "F1_baseline", "n_estimators": 200, "max_samples": "auto", "contamination": 0.002}
FINAL_TEST_RESULTS.append(res_if_base)
TEST_CURVE_DATA[res_if_base["model_name"]] = te_scores_base
TEST_PREDICTIONS[res_if_base["model_name"]] = te_pred_base
print("[A0] Existing IF on Test Set:", res_if_base["precision"], res_if_base["recall"], res_if_base["f1_score"], "PR-AUC:", res_if_base["pr_auc"])

# --- A1: Feature Set Study on Validation ---
for mode in ("F1_baseline", "F2_log_amount", "F3_log_amount_cyc_time"):
    X_tr, X_va, _, _ = FEATURES[mode]
    t0 = time.perf_counter()
    m = IsolationForest(n_estimators=200, max_samples="auto", contamination=0.002, random_state=RANDOM_STATE, n_jobs=-1)
    m.fit(X_tr)
    fit_s = time.perf_counter() - t0
    va_pred = (m.predict(X_va) == -1).astype(np.int64)
    va_scores = -m.decision_function(X_va)
    IF_PARAM_LOG["feature_study"].append({
        "feature_mode": mode,
        "val_precision": round(float(precision_score(y_val, va_pred, zero_division=0)), 4),
        "val_recall": round(float(recall_score(y_val, va_pred, zero_division=0)), 4),
        "val_f1": round(float(f1_score(y_val, va_pred, zero_division=0)), 4),
        "val_pr_auc": round(float(average_precision_score(y_val, va_scores)), 4),
        "val_roc_auc": round(float(roc_auc_score(y_val, va_scores)), 4),
        "train_time_sec": round(fit_s, 3),
    })

best_feat_row = max(IF_PARAM_LOG["feature_study"], key=lambda r: r["val_pr_auc"])
BEST_IF_FEATURE_MODE = best_feat_row["feature_mode"]
X_tr_if, X_va_if, X_te_if, _ = FEATURES[BEST_IF_FEATURE_MODE]
print(f"[A1] Best IF Feature Mode on Validation: {BEST_IF_FEATURE_MODE} (Val PR-AUC={best_feat_row['val_pr_auc']})")

# --- A2: n_estimators Study on Validation ---
for n_est in (100, 200, 300, 500):
    t0 = time.perf_counter()
    m = IsolationForest(n_estimators=n_est, max_samples="auto", contamination=0.002, random_state=RANDOM_STATE, n_jobs=-1)
    m.fit(X_tr_if)
    fit_s = time.perf_counter() - t0
    va_pred = (m.predict(X_va_if) == -1).astype(np.int64)
    va_scores = -m.decision_function(X_va_if)
    IF_PARAM_LOG["n_estimators_study"].append({
        "n_estimators": n_est,
        "val_f1": round(float(f1_score(y_val, va_pred, zero_division=0)), 4),
        "val_pr_auc": round(float(average_precision_score(y_val, va_scores)), 4),
        "train_time_sec": round(fit_s, 3),
    })

best_nest_row = max(IF_PARAM_LOG["n_estimators_study"], key=lambda r: r["val_pr_auc"])
BEST_N_EST = best_nest_row["n_estimators"]
print(f"[A2] Best n_estimators on Validation: {BEST_N_EST} (Val PR-AUC={best_nest_row['val_pr_auc']})")

# --- A3: max_samples Study on Validation ---
for ms in ("auto", 512, 1024, 2048, 0.05):
    t0 = time.perf_counter()
    m = IsolationForest(n_estimators=BEST_N_EST, max_samples=ms, contamination=0.002, random_state=RANDOM_STATE, n_jobs=-1)
    m.fit(X_tr_if)
    fit_s = time.perf_counter() - t0
    va_pred = (m.predict(X_va_if) == -1).astype(np.int64)
    va_scores = -m.decision_function(X_va_if)
    IF_PARAM_LOG["max_samples_study"].append({
        "max_samples": str(ms),
        "max_samples_raw": ms,
        "val_f1": round(float(f1_score(y_val, va_pred, zero_division=0)), 4),
        "val_pr_auc": round(float(average_precision_score(y_val, va_scores)), 4),
        "train_time_sec": round(fit_s, 3),
    })

best_ms_row = max(IF_PARAM_LOG["max_samples_study"], key=lambda r: r["val_pr_auc"])
BEST_MAX_SAMPLES = best_ms_row["max_samples_raw"]
print(f"[A3] Best max_samples on Validation: {BEST_MAX_SAMPLES} (Val PR-AUC={best_ms_row['val_pr_auc']})")

# --- A4: contamination Study on Validation ---
for cont in (0.001, 0.0015, 0.002, 0.003, 0.005):
    t0 = time.perf_counter()
    m = IsolationForest(n_estimators=BEST_N_EST, max_samples=BEST_MAX_SAMPLES, contamination=cont, random_state=RANDOM_STATE, n_jobs=-1)
    m.fit(X_tr_if)
    fit_s = time.perf_counter() - t0
    va_pred = (m.predict(X_va_if) == -1).astype(np.int64)
    va_scores = -m.decision_function(X_va_if)
    IF_PARAM_LOG["contamination_study"].append({
        "contamination": cont,
        "val_precision": round(float(precision_score(y_val, va_pred, zero_division=0)), 4),
        "val_recall": round(float(recall_score(y_val, va_pred, zero_division=0)), 4),
        "val_f1": round(float(f1_score(y_val, va_pred, zero_division=0)), 4),
        "val_pr_auc": round(float(average_precision_score(y_val, va_scores)), 4),
        "train_time_sec": round(fit_s, 3),
    })

best_cont_row = max(IF_PARAM_LOG["contamination_study"], key=lambda r: r["val_f1"])
BEST_CONTAMINATION = best_cont_row["contamination"]
print(f"[A4] Best contamination on Validation: {BEST_CONTAMINATION} (Val F1={best_cont_row['val_f1']}, PR-AUC={best_cont_row['val_pr_auc']})")

# --- Final Improved Isolation Forest evaluated ONCE on locked 20% Test Set ---
t0 = time.perf_counter()
if_improved = IsolationForest(
    n_estimators=BEST_N_EST,
    max_samples=BEST_MAX_SAMPLES,
    contamination=BEST_CONTAMINATION,
    random_state=RANDOM_STATE,
    n_jobs=-1,
)
if_improved.fit(X_tr_if)
tr_time = time.perf_counter() - t0

# Also compute score-threshold tuned F1 on validation for threshold sensitivity analysis
va_scores_imp = -if_improved.decision_function(X_va_if)
if_val_best_thr, if_val_best_f1 = find_best_f1_threshold(y_val, va_scores_imp)

t1 = time.perf_counter()
te_pred_imp = (if_improved.predict(X_te_if) == -1).astype(np.int64)
te_scores_imp = -if_improved.decision_function(X_te_if)
pr_time = time.perf_counter() - t1

res_if_imp = compute_metrics(
    y_test, te_pred_imp, te_scores_imp,
    train_time_sec=tr_time, predict_time_sec=pr_time,
    model_name="Improved Isolation Forest",
    learning_paradigm="Unsupervised",
)
res_if_imp["params"] = {
    "feature_mode": BEST_IF_FEATURE_MODE,
    "n_estimators": BEST_N_EST,
    "max_samples": str(BEST_MAX_SAMPLES),
    "contamination": BEST_CONTAMINATION,
    "val_optimal_score_threshold": round(if_val_best_thr, 6),
    "val_optimal_threshold_f1": round(if_val_best_f1, 4),
}
FINAL_TEST_RESULTS.append(res_if_imp)
TEST_CURVE_DATA[res_if_imp["model_name"]] = te_scores_imp
TEST_PREDICTIONS[res_if_imp["model_name"]] = te_pred_imp
print("[FINAL] Improved IF on Test Set:", json.dumps(res_if_imp, indent=2))
"""
    ),
    code_cell(
        """# ==============================================================================
# CELL 4: Experiment B — Local Outlier Factor (LOF, novelty=True, Fast Subsample Fit)
# ==============================================================================
# NOTE:
# 1. In scikit-learn, LOF with novelty=False cannot score unseen validation/test data;
#    novelty=True is strictly required for leakage-free out-of-sample evaluation.
# 2. Exact k-NN in 29D scales ~O(N^2). Fitting on a reproducible 40,000-row subset
#    of X_train cuts runtime ~18x (~1 min total) while STILL scoring 100% of the
#    locked 56,962-row Test Set identically to all other models.
from sklearn.neighbors import LocalOutlierFactor

X_tr_lof, X_va_lof, X_te_lof, _ = FEATURES[BEST_IF_FEATURE_MODE]

rng = np.random.default_rng(RANDOM_STATE)
LOF_TRAIN_SAMPLE_SIZE = min(40_000, len(X_tr_lof))

unlabeled_idx = rng.choice(len(X_tr_lof), size=LOF_TRAIN_SAMPLE_SIZE, replace=False)
X_tr_lof_unlabeled = X_tr_lof[unlabeled_idx]

normal_pool = X_tr_lof[y_train == 0]
normal_idx = rng.choice(len(normal_pool), size=min(LOF_TRAIN_SAMPLE_SIZE, len(normal_pool)), replace=False)
X_tr_lof_normal = normal_pool[normal_idx]

LOF_TUNING_LOG = []
print(f"[LOF] Using reproducible {LOF_TRAIN_SAMPLE_SIZE:,}-row train subsample (scoring full Val & full Test).")

for fit_mode, X_fit in (("unlabeled_train", X_tr_lof_unlabeled), ("normal_only_semi_supervised", X_tr_lof_normal)):
    for n_neighbors in (20, 35, 50):
        t0 = time.perf_counter()
        lof = LocalOutlierFactor(
            n_neighbors=n_neighbors,
            contamination=0.002,
            novelty=True,
            leaf_size=50,
            n_jobs=-1,
        )
        lof.fit(X_fit)
        fit_s = time.perf_counter() - t0

        t1 = time.perf_counter()
        va_raw_scores = -lof.score_samples(X_va_lof)
        pred_s = time.perf_counter() - t1

        # Reuse precomputed training scores (-negative_outlier_factor_) for zero-leakage quantiles
        tr_scores = -lof.negative_outlier_factor_
        for cont in (0.0015, 0.002, 0.003):
            thr = float(np.quantile(tr_scores, 1.0 - cont))
            va_pred = (va_raw_scores >= thr).astype(np.int64)
            LOF_TUNING_LOG.append({
                "fit_mode": fit_mode,
                "train_sample_size": int(len(X_fit)),
                "n_neighbors": n_neighbors,
                "contamination": cont,
                "val_precision": round(float(precision_score(y_val, va_pred, zero_division=0)), 4),
                "val_recall": round(float(recall_score(y_val, va_pred, zero_division=0)), 4),
                "val_f1": round(float(f1_score(y_val, va_pred, zero_division=0)), 4),
                "val_pr_auc": round(float(average_precision_score(y_val, va_raw_scores)), 4),
                "val_roc_auc": round(float(roc_auc_score(y_val, va_raw_scores)), 4),
                "train_time_sec": round(fit_s, 3),
                "val_predict_time_sec": round(pred_s, 3),
            })
        print(f"[LOF] mode={fit_mode}, k={n_neighbors} done in {fit_s:.1f}s + val {pred_s:.1f}s (val PR-AUC={LOF_TUNING_LOG[-1]['val_pr_auc']})")

best_lof_cfg = max(LOF_TUNING_LOG, key=lambda r: (r["val_pr_auc"], r["val_f1"]))
print("[LOF] Best Validation Config:", best_lof_cfg)

X_fit_best = X_tr_lof_unlabeled if best_lof_cfg["fit_mode"] == "unlabeled_train" else X_tr_lof_normal
t0 = time.perf_counter()
lof_final = LocalOutlierFactor(
    n_neighbors=best_lof_cfg["n_neighbors"],
    contamination=best_lof_cfg["contamination"],
    novelty=True,
    leaf_size=50,
    n_jobs=-1,
)
lof_final.fit(X_fit_best)
tr_time = time.perf_counter() - t0

t1 = time.perf_counter()
te_pred_lof = (lof_final.predict(X_te_lof) == -1).astype(np.int64)
te_scores_lof = -lof_final.decision_function(X_te_lof)
pr_time = time.perf_counter() - t1

paradigm_label = (
    "Unsupervised (novelty=True)"
    if best_lof_cfg["fit_mode"] == "unlabeled_train"
    else "Semi-Supervised (normal-only, novelty=True)"
)
res_lof = compute_metrics(
    y_test, te_pred_lof, te_scores_lof,
    train_time_sec=tr_time, predict_time_sec=pr_time,
    model_name="Local Outlier Factor (LOF)",
    learning_paradigm=paradigm_label,
)
res_lof["params"] = {
    "feature_mode": BEST_IF_FEATURE_MODE,
    "fit_mode": best_lof_cfg["fit_mode"],
    "train_sample_size": int(len(X_fit_best)),
    "n_neighbors": best_lof_cfg["n_neighbors"],
    "contamination": best_lof_cfg["contamination"],
    "novelty": True,
}
FINAL_TEST_RESULTS.append(res_lof)
TEST_CURVE_DATA[res_lof["model_name"]] = te_scores_lof
TEST_PREDICTIONS[res_lof["model_name"]] = te_pred_lof
print("[FINAL] LOF on Test Set:", json.dumps(res_lof, indent=2))
"""
    ),
    code_cell(
        """# ==============================================================================
# CELL 5: Experiment C (XGBoost Supervised) & Experiment D (Random Forest)
# ==============================================================================
# IMPORTANT DISTINCTION:
# XGBoost & Random Forest are SUPERVISED classifiers trained on labeled fraud cases (Class=0/1).
# Unlike Isolation Forest & LOF, they require historical fraud labels and cannot detect
# completely unlabeled anomaly patterns without prior supervision.
from sklearn.ensemble import RandomForestClassifier

X_tr_sup, X_va_sup, X_te_sup, _ = FEATURES["F2_log_amount"]
scale_pos_weight = float((y_train == 0).sum() / max((y_train == 1).sum(), 1))
xgb_device = "cuda" if HAS_GPU else "cpu"
print(f"[XGB] scale_pos_weight={scale_pos_weight:.2f}, device={xgb_device}")

XGB_CANDIDATES = [
    {"max_depth": 4, "learning_rate": 0.05, "subsample": 0.8, "colsample_bytree": 0.8, "min_child_weight": 1, "scale_pos_weight": scale_pos_weight},
    {"max_depth": 6, "learning_rate": 0.05, "subsample": 0.8, "colsample_bytree": 0.8, "min_child_weight": 1, "scale_pos_weight": scale_pos_weight},
    {"max_depth": 4, "learning_rate": 0.10, "subsample": 0.8, "colsample_bytree": 0.8, "min_child_weight": 5, "scale_pos_weight": scale_pos_weight},
    {"max_depth": 6, "learning_rate": 0.05, "subsample": 0.8, "colsample_bytree": 0.8, "min_child_weight": 5, "scale_pos_weight": 1.0},
    {"max_depth": 5, "learning_rate": 0.05, "subsample": 0.9, "colsample_bytree": 0.8, "min_child_weight": 3, "scale_pos_weight": np.sqrt(scale_pos_weight)},
]

XGB_TUNING_LOG = []
best_xgb_model = None
best_xgb_val_prauc = -1.0
best_xgb_params = None
best_xgb_train_time = 0.0

for idx, params in enumerate(XGB_CANDIDATES, start=1):
    t0 = time.perf_counter()
    clf = xgb.XGBClassifier(
        n_estimators=600,
        eval_metric="aucpr",
        tree_method="hist",
        device=xgb_device,
        early_stopping_rounds=30,
        random_state=RANDOM_STATE,
        n_jobs=-1,
        **params,
    )
    clf.fit(X_tr_sup, y_train, eval_set=[(X_va_sup, y_val)], verbose=False)
    fit_s = time.perf_counter() - t0

    va_proba = clf.predict_proba(X_va_sup)[:, 1]
    val_pr_auc = float(average_precision_score(y_val, va_proba))
    val_thr, val_best_f1 = find_best_f1_threshold(y_val, va_proba)

    entry = {
        "trial": idx,
        **{k: round(float(v), 3) if isinstance(v, (float, np.floating)) else v for k, v in params.items()},
        "best_iteration": int(getattr(clf, "best_iteration", 600)),
        "val_pr_auc": round(val_pr_auc, 4),
        "val_best_f1": round(val_best_f1, 4),
        "val_best_threshold": round(val_thr, 4),
        "train_time_sec": round(fit_s, 3),
    }
    XGB_TUNING_LOG.append(entry)
    print(f"[XGB Trial {idx}] Val PR-AUC={val_pr_auc:.4f}, Val Best F1={val_best_f1:.4f} (thr={val_thr:.3f}), time={fit_s:.2f}s")

    if val_pr_auc > best_xgb_val_prauc:
        best_xgb_val_prauc = val_pr_auc
        best_xgb_model = clf
        best_xgb_params = entry
        best_xgb_train_time = fit_s

# Evaluate winning XGBoost ONCE on locked 20% Test Set using Validation-selected threshold
xgb_threshold = float(best_xgb_params["val_best_threshold"])
t1 = time.perf_counter()
te_proba_xgb = best_xgb_model.predict_proba(X_te_sup)[:, 1]
te_pred_xgb = (te_proba_xgb >= xgb_threshold).astype(np.int64)
pr_time = time.perf_counter() - t1

res_xgb = compute_metrics(
    y_test, te_pred_xgb, te_proba_xgb,
    train_time_sec=best_xgb_train_time, predict_time_sec=pr_time,
    model_name="XGBoost (Supervised)",
    learning_paradigm="Supervised",
    threshold_used=xgb_threshold,
)
res_xgb["params"] = best_xgb_params
FINAL_TEST_RESULTS.append(res_xgb)
TEST_CURVE_DATA[res_xgb["model_name"]] = te_proba_xgb
TEST_PREDICTIONS[res_xgb["model_name"]] = te_pred_xgb
print("[FINAL] XGBoost on Test Set:", json.dumps(res_xgb, indent=2))

# --- Experiment D (Optional Extra Model): Random Forest (Supervised) ---
t0 = time.perf_counter()
rf = RandomForestClassifier(
    n_estimators=200,
    max_depth=14,
    class_weight="balanced_subsample",
    random_state=RANDOM_STATE,
    n_jobs=-1,
)
rf.fit(X_tr_sup, y_train)
rf_train_time = time.perf_counter() - t0

va_proba_rf = rf.predict_proba(X_va_sup)[:, 1]
rf_thr, rf_val_f1 = find_best_f1_threshold(y_val, va_proba_rf)

t1 = time.perf_counter()
te_proba_rf = rf.predict_proba(X_te_sup)[:, 1]
te_pred_rf = (te_proba_rf >= rf_thr).astype(np.int64)
rf_pred_time = time.perf_counter() - t1

res_rf = compute_metrics(
    y_test, te_pred_rf, te_proba_rf,
    train_time_sec=rf_train_time, predict_time_sec=rf_pred_time,
    model_name="Random Forest (Supervised)",
    learning_paradigm="Supervised",
    threshold_used=rf_thr,
)
res_rf["params"] = {
    "n_estimators": 200,
    "max_depth": 14,
    "class_weight": "balanced_subsample",
    "val_best_threshold": round(rf_thr, 4),
    "val_best_f1": round(rf_val_f1, 4),
}
FINAL_TEST_RESULTS.append(res_rf)
TEST_CURVE_DATA[res_rf["model_name"]] = te_proba_rf
TEST_PREDICTIONS[res_rf["model_name"]] = te_pred_rf
print("[FINAL] Random Forest on Test Set:", json.dumps(res_rf, indent=2))
"""
    ),
    code_cell(
        """# ==============================================================================
# CELL 6: Comparison Table, Threshold Analysis & False Positive / False Negative Audit
# ==============================================================================
comparison_df = pd.DataFrame([
    {
        "Model": r["model_name"],
        "Paradigm": r["learning_paradigm"],
        "Precision": r["precision"],
        "Recall": r["recall"],
        "F1": r["f1_score"],
        "PR-AUC": r["pr_auc"],
        "ROC-AUC": r["roc_auc"],
        "TP": r["confusion_matrix"]["tp"],
        "FP": r["confusion_matrix"]["fp"],
        "FN": r["confusion_matrix"]["fn"],
        "TN": r["confusion_matrix"]["tn"],
        "Train Time (s)": r["train_time_sec"],
        "Predict Time (s)": r["predict_time_sec"],
    }
    for r in FINAL_TEST_RESULTS
])

print("=" * 110)
print("FINAL MODEL COMPARISON ON IDENTICAL LOCKED 20% STRATIFIED TEST SET (56,962 tx, 99 fraud)")
print("=" * 110)
print(comparison_df.to_string(index=False))

# False Positive & False Negative Amount Profile Analysis
ERROR_ANALYSIS = {}
test_amounts = df_test["Amount"].to_numpy(dtype=np.float64)
for name, y_pred in TEST_PREDICTIONS.items():
    fp_mask = (y_pred == 1) & (y_test == 0)
    fn_mask = (y_pred == 0) & (y_test == 1)
    tp_mask = (y_pred == 1) & (y_test == 1)

    def _amt_stats(mask: np.ndarray) -> dict:
        vals = test_amounts[mask]
        if len(vals) == 0:
            return {"count": 0, "mean_amount": 0.0, "median_amount": 0.0, "max_amount": 0.0, "zero_amount_count": 0}
        return {
            "count": int(len(vals)),
            "mean_amount": round(float(np.mean(vals)), 2),
            "median_amount": round(float(np.median(vals)), 2),
            "max_amount": round(float(np.max(vals)), 2),
            "zero_amount_count": int(np.sum(vals == 0.0)),
        }

    ERROR_ANALYSIS[name] = {
        "true_positives": _amt_stats(tp_mask),
        "false_positives": _amt_stats(fp_mask),
        "false_negatives": _amt_stats(fn_mask),
    }

print("\\n--- FP / FN Monetary Profile Summary ---")
print(json.dumps(ERROR_ANALYSIS, indent=2))
"""
    ),
    code_cell(
        """# ==============================================================================
# CELL 7: Generate All 6 Required Charts (Saved Permanently to Drive)
# ==============================================================================
import matplotlib.pyplot as plt

plt.rcParams["figure.dpi"] = 140
plt.rcParams["axes.grid"] = True
plt.rcParams["grid.alpha"] = 0.25

models = [r["model_name"] for r in FINAL_TEST_RESULTS]
short_labels = [m.replace(" (Test Set)", "\\n(Baseline)").replace(" (Supervised)", "\\n(Supervised)") for m in models]

# 1. Precision / Recall / F1 / PR-AUC Comparison
fig, ax = plt.subplots(figsize=(11, 5.5))
x = np.arange(len(models))
w = 0.2
for offset, metric_key, label in [
    (-1.5 * w, "precision", "Precision"),
    (-0.5 * w, "recall", "Recall"),
    (0.5 * w, "f1_score", "F1-Score"),
    (1.5 * w, "pr_auc", "PR-AUC"),
]:
    vals = [r[metric_key] for r in FINAL_TEST_RESULTS]
    bars = ax.bar(x + offset, vals, width=w, label=label)
    for b, v in zip(bars, vals):
        ax.text(b.get_x() + b.get_width() / 2, v + 0.015, f"{v:.3f}", ha="center", va="bottom", fontsize=7.5)

ax.set_xticks(x)
ax.set_xticklabels(short_labels, fontsize=9)
ax.set_ylim(0, 1.08)
ax.set_ylabel("Score (0.0 - 1.0)")
ax.set_title("Model Performance Comparison on Locked 20% Test Set (Precision, Recall, F1, PR-AUC)")
ax.legend(loc="upper left")
plt.tight_layout()
fig.savefig(FIGURES_DIR / "precision_recall_comparison.png", bbox_inches="tight")
plt.show()

# 2. Precision-Recall Curves
fig, ax = plt.subplots(figsize=(8.5, 6))
for r in FINAL_TEST_RESULTS:
    name = r["model_name"]
    p, rec, _ = precision_recall_curve(y_test, TEST_CURVE_DATA[name])
    ax.plot(rec, p, linewidth=2, label=f"{name} (PR-AUC = {r['pr_auc']:.4f})")
baseline_rate = float(y_test.mean())
ax.axhline(baseline_rate, linestyle="--", color="gray", label=f"Random Baseline ({baseline_rate:.4f})")
ax.set_xlabel("Recall (Fraud Capture Rate)")
ax.set_ylabel("Precision")
ax.set_title("Precision-Recall Curves — Imbalanced Fraud Detection (Test Set)")
ax.set_xlim(0, 1.0)
ax.set_ylim(0, 1.05)
ax.legend(loc="lower left", fontsize=8.5)
plt.tight_layout()
fig.savefig(FIGURES_DIR / "pr_curves.png", bbox_inches="tight")
plt.show()

# 3. ROC Curves
fig, ax = plt.subplots(figsize=(8.5, 6))
for r in FINAL_TEST_RESULTS:
    name = r["model_name"]
    fpr, tpr, _ = roc_curve(y_test, TEST_CURVE_DATA[name])
    ax.plot(fpr, tpr, linewidth=2, label=f"{name} (ROC-AUC = {r['roc_auc']:.4f})")
ax.plot([0, 1], [0, 1], linestyle="--", color="gray", label="Random Classifier (0.5000)")
ax.set_xlabel("False Positive Rate")
ax.set_ylabel("True Positive Rate (Recall)")
ax.set_title("ROC Curves — All Candidate Models (Test Set)")
ax.legend(loc="lower right", fontsize=8.5)
plt.tight_layout()
fig.savefig(FIGURES_DIR / "roc_curves.png", bbox_inches="tight")
plt.show()

# 4. Confusion Matrices Grid
n_models = len(FINAL_TEST_RESULTS)
cols = 3
rows = (n_models + cols - 1) // cols
fig, axes = plt.subplots(rows, cols, figsize=(13, 4.2 * rows))
axes = np.atleast_1d(axes).ravel()
for i, r in enumerate(FINAL_TEST_RESULTS):
    cm = r["confusion_matrix"]
    mat = np.array([[cm["tn"], cm["fp"]], [cm["fn"], cm["tp"]]])
    axes[i].imshow(mat, cmap="Blues")
    axes[i].set_title(r["model_name"], fontsize=9.5)
    axes[i].set_xticks([0, 1])
    axes[i].set_xticklabels(["Pred Normal", "Pred Alert"])
    axes[i].set_yticks([0, 1])
    axes[i].set_yticklabels(["Actual Normal", "Actual Fraud"])
    for r_i in range(2):
        for c_i in range(2):
            axes[i].text(c_i, r_i, f"{mat[r_i, c_i]:,}", ha="center", va="center", color="black", fontweight="bold")
for j in range(n_models, len(axes)):
    axes[j].axis("off")
fig.suptitle("Confusion Matrices on Locked 20% Test Set", fontsize=12, y=1.02)
plt.tight_layout()
fig.savefig(FIGURES_DIR / "confusion_matrices.png", bbox_inches="tight")
plt.show()

# 5. Training & Prediction Times
fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4.8))
tr_times = [r["train_time_sec"] for r in FINAL_TEST_RESULTS]
pr_times = [r["predict_time_sec"] for r in FINAL_TEST_RESULTS]
ax1.barh(short_labels, tr_times, color="#2563eb")
ax1.set_xlabel("Training Time (seconds)")
ax1.set_title("Model Training Time Comparison")
for i, v in enumerate(tr_times):
    ax1.text(v + max(tr_times) * 0.015, i, f"{v:.2f}s", va="center", fontsize=8.5)

ax2.barh(short_labels, pr_times, color="#0d9488")
ax2.set_xlabel("Test Prediction Time (seconds, 56,962 tx)")
ax2.set_title("Model Inference Time Comparison")
for i, v in enumerate(pr_times):
    ax2.text(v + max(pr_times) * 0.015, i, f"{v:.2f}s", va="center", fontsize=8.5)
plt.tight_layout()
fig.savefig(FIGURES_DIR / "training_and_inference_times.png", bbox_inches="tight")
plt.show()

# 6. Isolation Forest Parameter & Feature Study (4-Panel)
fig, axes = plt.subplots(2, 2, figsize=(12, 8.5))

feat_df = pd.DataFrame(IF_PARAM_LOG["feature_study"])
axes[0, 0].bar(feat_df["feature_mode"], feat_df["val_pr_auc"], color="#1d4ed8", alpha=0.85, label="PR-AUC")
axes[0, 0].plot(feat_df["feature_mode"], feat_df["val_f1"], color="#dc2626", marker="o", linewidth=2, label="F1")
axes[0, 0].set_title("A1: Feature Set Effect (Validation)")
axes[0, 0].set_ylabel("Score")
axes[0, 0].tick_params(axis="x", rotation=12)
axes[0, 0].legend()

nest_df = pd.DataFrame(IF_PARAM_LOG["n_estimators_study"])
axes[0, 1].plot(nest_df["n_estimators"], nest_df["val_pr_auc"], marker="o", label="PR-AUC")
axes[0, 1].plot(nest_df["n_estimators"], nest_df["val_f1"], marker="s", label="F1")
axes[0, 1].set_title("A2: n_estimators Effect (Validation)")
axes[0, 1].set_xlabel("n_estimators")
axes[0, 1].set_ylabel("Score")
axes[0, 1].legend()

ms_df = pd.DataFrame(IF_PARAM_LOG["max_samples_study"])
axes[1, 0].plot(ms_df["max_samples"], ms_df["val_pr_auc"], marker="o", label="PR-AUC")
axes[1, 0].plot(ms_df["max_samples"], ms_df["val_f1"], marker="s", label="F1")
axes[1, 0].set_title("A3: max_samples Effect (Validation)")
axes[1, 0].set_xlabel("max_samples")
axes[1, 0].set_ylabel("Score")
axes[1, 0].legend()

cont_df = pd.DataFrame(IF_PARAM_LOG["contamination_study"])
axes[1, 1].plot(cont_df["contamination"], cont_df["val_precision"], marker="^", label="Precision")
axes[1, 1].plot(cont_df["contamination"], cont_df["val_recall"], marker="v", label="Recall")
axes[1, 1].plot(cont_df["contamination"], cont_df["val_f1"], marker="o", linewidth=2, label="F1")
axes[1, 1].set_title("A4: contamination Trade-off (Validation)")
axes[1, 1].set_xlabel("contamination")
axes[1, 1].set_ylabel("Score")
axes[1, 1].legend()

fig.suptitle("Isolation Forest Controlled Parameter & Feature Study (Validation Set)", fontsize=13)
plt.tight_layout()
fig.savefig(FIGURES_DIR / "isolation_forest_param_study.png", bbox_inches="tight")
plt.show()

print("[OK] All 6 PNG charts saved to:", FIGURES_DIR)
"""
    ),
    code_cell(
        """# ==============================================================================
# CELL 8: Export Reproducible Results (JSON + CSV + ZIP Download)
# ==============================================================================
import zipfile

full_payload = {
    "runtime_info": RUNTIME_INFO,
    "split_summary": SPLIT_SUMMARY,
    "day1_reference_full_dataset": {
        "precision": 0.2386,
        "recall": 0.2764,
        "f1_score": 0.2561,
        "pr_auc": 0.1475,
        "roc_auc": 0.9506,
        "anomaly_count": 570,
        "note": "Day 1 full-dataset transductive baseline preserved untouched in PostgreSQL.",
    },
    "isolation_forest_tuning_log": IF_PARAM_LOG,
    "lof_tuning_log": LOF_TUNING_LOG,
    "xgboost_tuning_log": XGB_TUNING_LOG,
    "final_test_comparison": FINAL_TEST_RESULTS,
    "error_analysis_fp_fn": ERROR_ANALYSIS,
}

json_path = OUTPUT_DIR / "experiment_results.json"
csv_path = OUTPUT_DIR / "model_comparison.csv"

json_path.write_text(json.dumps(full_payload, indent=2), encoding="utf-8")
comparison_df.to_csv(csv_path, index=False)

zip_path = OUTPUT_DIR / "day4_outputs.zip"
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
    zf.write(json_path, arcname="experiment_results.json")
    zf.write(csv_path, arcname="model_comparison.csv")
    for png in sorted(FIGURES_DIR.glob("*.png")):
        zf.write(png, arcname=f"figures/{png.name}")

print(f"[OK] Saved JSON : {json_path}")
print(f"[OK] Saved CSV  : {csv_path}")
print(f"[OK] Saved ZIP  : {zip_path}")

if IN_COLAB:
    from google.colab import files
    files.download(str(zip_path))
"""
    ),
]


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    notebook = {
        "nbformat": 4,
        "nbformat_minor": 5,
        "metadata": {
            "kernelspec": {
                "display_name": "Python 3",
                "language": "python",
                "name": "python3",
            },
            "language_info": {
                "name": "python",
                "version": "3.11",
            },
            "colab": {
                "provenance": [],
                "gpuType": "T4",
            },
        },
        "cells": CELLS,
    }
    OUT_PATH.write_text(json.dumps(notebook, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Created notebook: {OUT_PATH} ({len(CELLS)} cells)")


if __name__ == "__main__":
    main()
