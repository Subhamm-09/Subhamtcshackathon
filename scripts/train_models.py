"""
RUSHWISE Offline ML Training & Artifact Export Pipeline.
Trains Random Forest Regressor (total & item-level), Random Forest Classifier (Rush),
Isolation Forest (Anomaly Detection), and calibrates Weighted Moving Average baseline
using strict chronological splits (no target leakage) on CPU (or GPU if available).
Exports portable JSON tree structures for 100% client-side TypeScript inference.
"""

from __future__ import annotations

import json
import math
import subprocess
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestClassifier, RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    r2_score,
)


ROOT = Path(__file__).resolve().parent.parent
DATASETS_DIR = ROOT / "Datasets"
OUT_JSON = ROOT / "src" / "data" / "model_artifacts.json"


def inspect_hardware() -> dict[str, Any]:
    """Check NVIDIA GPU, nvcc, and PyTorch CUDA availability."""
    info: dict[str, Any] = {
        "nvidia_gpu": None,
        "vram_mib": None,
        "nvcc_available": False,
        "torch_version": None,
        "torch_cuda_available": False,
        "sklearn_version": None,
        "training_device": "CPU",
        "note": "",
    }
    try:
        res = subprocess.run(
            ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if res.returncode == 0 and res.stdout.strip():
            parts = [p.strip() for p in res.stdout.strip().splitlines()[0].split(",")]
            info["nvidia_gpu"] = parts[0]
            if len(parts) > 1:
                info["vram_mib"] = parts[1]
    except Exception:
        pass

    try:
        res = subprocess.run(["nvcc", "--version"], capture_output=True, text=True, timeout=5)
        info["nvcc_available"] = res.returncode == 0
    except Exception:
        info["nvcc_available"] = False

    try:
        import torch

        info["torch_version"] = torch.__version__
        info["torch_cuda_available"] = bool(torch.cuda.is_available())
    except Exception:
        pass

    import sklearn

    info["sklearn_version"] = sklearn.__version__
    info["training_device"] = "CPU (scikit-learn RandomForest / IsolationForest)"
    if info["nvidia_gpu"] and not info["torch_cuda_available"]:
        info["note"] = (
            f"Detected {info['nvidia_gpu']} ({info['vram_mib']}), but PyTorch CUDA and nvcc "
            "are unavailable in the environment; scikit-learn models trained deterministically on CPU."
        )
    else:
        info["note"] = "Trained deterministically on CPU using scikit-learn."
    return info


def export_tree(estimator: Any) -> dict[str, Any]:
    """Serialize a scikit-learn DecisionTree into compact parallel arrays."""
    tree = estimator.tree_
    values = tree.value
    # Regressor: shape (n_nodes, 1, 1); Classifier: shape (n_nodes, 1, n_classes)
    if values.shape[2] == 1:
        val_list = [round(float(v[0][0]), 4) for v in values]
    else:
        # Store normalized class probabilities for classifier nodes
        val_list = []
        for v in values:
            row = v[0]
            s = float(row.sum())
            probs = [round(float(x / s), 4) if s > 0 else 0.0 for x in row]
            val_list.append(probs)

    return {
        "l": [int(x) for x in tree.children_left],
        "r": [int(x) for x in tree.children_right],
        "f": [int(x) for x in tree.feature],
        "t": [round(float(x), 4) for x in tree.threshold],
        "v": val_list,
    }


def export_isolation_tree(estimator: Any, max_samples: int) -> dict[str, Any]:
    """Serialize an IsolationForest ExtraTreeRegressor into compact parallel arrays."""
    tree = estimator.tree_
    return {
        "l": [int(x) for x in tree.children_left],
        "r": [int(x) for x in tree.children_right],
        "f": [int(x) for x in tree.feature],
        "t": [round(float(x), 4) for x in tree.threshold],
        "n": [int(x) for x in tree.n_node_samples],
        "max_samples": int(max_samples),
    }


def compute_event_intensity(row: pd.Series) -> int:
    """Deterministic intensity score 0..3 from calendar flags."""
    if row["is_holiday"] == 1 and row["is_festival_or_event"] == 1:
        return 3
    if row["is_festival_or_event"] == 1 or row["is_holiday"] == 1:
        return 2
    if row["is_promotion"] == 1:
        return 1
    return 0


def build_features(
    cal: pd.DataFrame, prep: pd.DataFrame, orders: pd.DataFrame
) -> tuple[pd.DataFrame, pd.DataFrame, list[str], list[str]]:
    """Build strictly leakage-free chronological features for period-level and item-level tables."""
    cal = cal.copy()
    cal["date_dt"] = pd.to_datetime(cal["date"])
    cal = cal.sort_values("date_dt").reset_index(drop=True)
    cal["event_intensity"] = cal.apply(compute_event_intensity, axis=1)

    # Channel distribution per (date, time_period, menu_item)
    ch_pivot = (
        orders.pivot_table(
            index=["date", "time_period", "menu_item"],
            columns="order_channel",
            values="quantity_ordered",
            aggfunc="sum",
            fill_value=0,
        )
        .reset_index()
    )
    for col in ["Dine-in", "Takeaway", "Delivery"]:
        if col not in ch_pivot.columns:
            ch_pivot[col] = 0

    df = prep.merge(
        cal[
            [
                "date",
                "date_dt",
                "day_of_week",
                "is_weekend",
                "is_holiday",
                "is_festival_or_event",
                "is_promotion",
                "event_intensity",
            ]
        ],
        on="date",
        how="left",
    ).merge(ch_pivot, on=["date", "time_period", "menu_item"], how="left")

    df["Dine-in"] = df["Dine-in"].fillna(0)
    df["Takeaway"] = df["Takeaway"].fillna(0)
    df["Delivery"] = df["Delivery"].fillna(0)
    df["period_code"] = (df["time_period"] == "Dinner").astype(int)
    df["is_lunch"] = (df["time_period"] == "Lunch").astype(int)
    df["is_dinner"] = (df["time_period"] == "Dinner").astype(int)
    df["dow_num"] = df["date_dt"].dt.dayofweek
    df["dom_num"] = df["date_dt"].dt.day
    df["month_num"] = df["date_dt"].dt.month

    items = sorted(df["menu_item"].unique().tolist())
    categories = sorted(df["item_category"].unique().tolist())
    item_to_idx = {it: i for i, it in enumerate(items)}
    cat_to_idx = {c: i for i, c in enumerate(categories)}
    df["item_idx"] = df["menu_item"].map(item_to_idx)
    df["cat_idx"] = df["item_category"].map(cat_to_idx)

    # Sort chronologically before any lag/rolling calculations
    df = df.sort_values(["date_dt", "period_code", "item_idx"]).reset_index(drop=True)

    # Item-level strictly-prior lags & rolling averages per (menu_item, time_period)
    df["prev_day_demand"] = 0.0
    df["same_weekday_prev_week"] = 0.0
    df["rolling_3p_avg"] = 0.0
    df["rolling_7d_avg"] = 0.0
    df["rolling_14d_avg"] = 0.0
    df["rolling_30d_avg"] = 0.0
    df["prev_comparable_period"] = 0.0
    df["item_demand_trend"] = 0.0
    df["hist_prep_7d"] = 0.0
    df["hist_unsold_7d"] = 0.0
    df["hist_wastage_rate_7d"] = 0.0
    df["avg_prep_time_hist"] = 0.0
    df["channel_dinein_share"] = 0.48
    df["channel_takeaway_share"] = 0.27
    df["channel_delivery_share"] = 0.25
    df["wma_baseline"] = 0.0

    for (_, _), grp_idx in df.groupby(["menu_item", "time_period"]).groups.items():
        sub = df.loc[grp_idx].sort_values("date_dt")
        sold = sub["quantity_sold"].astype(float).values
        prep_q = sub["quantity_prepared"].astype(float).values
        unsold = sub["unsold_quantity"].astype(float).values
        ptime = sub["preparation_time_minutes"].astype(float).values
        dine = sub["Dine-in"].astype(float).values
        take = sub["Takeaway"].astype(float).values
        deliv = sub["Delivery"].astype(float).values
        dows = sub["dow_num"].values

        n = len(sub)
        for i in range(n):
            # Strictly prior indices: 0 .. i-1
            if i == 0:
                continue
            prev_sold = sold[:i]
            prev_prep = prep_q[:i]
            prev_unsold = unsold[:i]
            prev_ptime = ptime[:i]
            prev_dows = dows[:i]

            prev_1 = prev_sold[-1]
            same_dow_mask = prev_dows == dows[i]
            same_dow_vals = prev_sold[same_dow_mask]
            same_wd_prev_wk = float(same_dow_vals[-1]) if len(same_dow_vals) > 0 else float(prev_sold.mean())
            same_wd_avg = float(same_dow_vals[-4:].mean()) if len(same_dow_vals) > 0 else float(prev_sold.mean())

            r3 = float(prev_sold[-3:].mean())
            r7 = float(prev_sold[-7:].mean())
            r14 = float(prev_sold[-14:].mean())
            r30 = float(prev_sold[-30:].mean())
            overall_avg = float(prev_sold.mean())
            trend = (r7 - r30) / max(r30, 1.0)

            hp7 = float(prev_prep[-7:].mean())
            hu7 = float(prev_unsold[-7:].mean())
            sum_p7 = float(prev_prep[-7:].sum())
            sum_u7 = float(prev_unsold[-7:].sum())
            hw_rate = sum_u7 / max(sum_p7, 1.0)
            apt = float(prev_ptime[-14:].mean())

            d_sum = float(dine[:i][-14:].sum())
            t_sum = float(take[:i][-14:].sum())
            dl_sum = float(deliv[:i][-14:].sum())
            tot_ch = max(d_sum + t_sum + dl_sum, 1.0)

            wma = 0.40 * same_wd_avg + 0.30 * r3 + 0.20 * r7 + 0.10 * overall_avg

            idx = sub.index[i]
            df.at[idx, "prev_day_demand"] = prev_1
            df.at[idx, "same_weekday_prev_week"] = same_wd_prev_wk
            df.at[idx, "rolling_3p_avg"] = r3
            df.at[idx, "rolling_7d_avg"] = r7
            df.at[idx, "rolling_14d_avg"] = r14
            df.at[idx, "rolling_30d_avg"] = r30
            df.at[idx, "prev_comparable_period"] = same_wd_avg
            df.at[idx, "item_demand_trend"] = trend
            df.at[idx, "hist_prep_7d"] = hp7
            df.at[idx, "hist_unsold_7d"] = hu7
            df.at[idx, "hist_wastage_rate_7d"] = hw_rate
            df.at[idx, "avg_prep_time_hist"] = apt
            df.at[idx, "channel_dinein_share"] = d_sum / tot_ch
            df.at[idx, "channel_takeaway_share"] = t_sum / tot_ch
            df.at[idx, "channel_delivery_share"] = dl_sum / tot_ch
            df.at[idx, "wma_baseline"] = wma

    # Period-level aggregated table
    period_df = (
        df.groupby(["date", "date_dt", "time_period", "period_code", "is_lunch", "is_dinner", "dow_num", "dom_num", "month_num", "is_weekend", "is_holiday", "is_festival_or_event", "is_promotion", "event_intensity"], as_index=False)
        .agg(
            total_sold=("quantity_sold", "sum"),
            total_prepared=("quantity_prepared", "sum"),
            total_unsold=("unsold_quantity", "sum"),
            total_shortage=("shortage_quantity", "sum"),
            dinein_qty=("Dine-in", "sum"),
            takeaway_qty=("Takeaway", "sum"),
            delivery_qty=("Delivery", "sum"),
        )
        .sort_values(["date_dt", "period_code"])
        .reset_index(drop=True)
    )

    period_df["prev_day_demand"] = 0.0
    period_df["same_weekday_prev_week"] = 0.0
    period_df["rolling_3p_avg"] = 0.0
    period_df["rolling_7d_avg"] = 0.0
    period_df["rolling_14d_avg"] = 0.0
    period_df["rolling_30d_avg"] = 0.0
    period_df["prev_comparable_period"] = 0.0
    period_df["demand_trend"] = 0.0
    period_df["hist_wastage_rate_7d"] = 0.0
    period_df["wma_baseline"] = 0.0

    for _, grp_idx in period_df.groupby("time_period").groups.items():
        sub = period_df.loc[grp_idx].sort_values("date_dt")
        sold = sub["total_sold"].astype(float).values
        prep_q = sub["total_prepared"].astype(float).values
        unsold = sub["total_unsold"].astype(float).values
        dows = sub["dow_num"].values

        for i in range(len(sub)):
            if i == 0:
                continue
            prev_sold = sold[:i]
            prev_dows = dows[:i]
            same_dow_vals = prev_sold[prev_dows == dows[i]]
            same_wd_prev_wk = float(same_dow_vals[-1]) if len(same_dow_vals) > 0 else float(prev_sold.mean())
            same_wd_avg = float(same_dow_vals[-4:].mean()) if len(same_dow_vals) > 0 else float(prev_sold.mean())
            r3 = float(prev_sold[-3:].mean())
            r7 = float(prev_sold[-7:].mean())
            r14 = float(prev_sold[-14:].mean())
            r30 = float(prev_sold[-30:].mean())
            overall_avg = float(prev_sold.mean())
            trend = (r7 - r30) / max(r30, 1.0)
            hw_rate = float(unsold[:i][-7:].sum()) / max(float(prep_q[:i][-7:].sum()), 1.0)
            wma = 0.40 * same_wd_avg + 0.30 * r3 + 0.20 * r7 + 0.10 * overall_avg

            idx = sub.index[i]
            period_df.at[idx, "prev_day_demand"] = float(prev_sold[-1])
            period_df.at[idx, "same_weekday_prev_week"] = same_wd_prev_wk
            period_df.at[idx, "rolling_3p_avg"] = r3
            period_df.at[idx, "rolling_7d_avg"] = r7
            period_df.at[idx, "rolling_14d_avg"] = r14
            period_df.at[idx, "rolling_30d_avg"] = r30
            period_df.at[idx, "prev_comparable_period"] = same_wd_avg
            period_df.at[idx, "demand_trend"] = trend
            period_df.at[idx, "hist_wastage_rate_7d"] = hw_rate
            period_df.at[idx, "wma_baseline"] = wma

    return df, period_df, items, categories


def calibrate_wma(train_df: pd.DataFrame, target_col: str) -> dict[str, Any]:
    """Grid-search optimal convex WMA weights on chronological training rows."""
    best_mae = float("inf")
    best_weights = [0.40, 0.30, 0.20, 0.10]
    y = train_df[target_col].values
    f1 = train_df["prev_comparable_period"].values
    f2 = train_df["rolling_3p_avg"].values
    f3 = train_df["rolling_7d_avg"].values
    f4 = train_df["rolling_30d_avg"].values

    for w1 in np.linspace(0.2, 0.6, 9):
        for w2 in np.linspace(0.1, 0.4, 7):
            for w3 in np.linspace(0.1, 0.3, 5):
                w4 = round(1.0 - w1 - w2 - w3, 4)
                if w4 < 0.0 or w4 > 0.35:
                    continue
                pred = w1 * f1 + w2 * f2 + w3 * f3 + w4 * f4
                mae = float(np.mean(np.abs(y - pred)))
                if mae < best_mae:
                    best_mae = mae
                    best_weights = [round(float(w1), 3), round(float(w2), 3), round(float(w3), 3), round(float(w4), 3)]
    return {"weights": best_weights, "train_mae": round(best_mae, 3)}


def regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(math.sqrt(mean_squared_error(y_true, y_pred)))
    wape = float(np.sum(np.abs(y_true - y_pred)) / max(np.sum(y_true), 1.0) * 100.0)
    r2 = float(r2_score(y_true, y_pred))
    return {
        "mae": round(mae, 3),
        "rmse": round(rmse, 3),
        "wape_pct": round(wape, 2),
        "r2": round(r2, 4),
    }


def main() -> None:
    hw = inspect_hardware()
    print("Hardware check:", json.dumps(hw, indent=2))

    cal = pd.read_csv(DATASETS_DIR / "calendar.csv")
    prep = pd.read_csv(DATASETS_DIR / "menu_preparation.csv")
    orders = pd.read_csv(DATASETS_DIR / "orders.csv")

    item_df, period_df, items, categories = build_features(cal, prep, orders)

    # Skip first 7 days of warm-up for model training so lags are populated
    unique_dates = sorted(period_df["date"].unique())
    warmup_cutoff = unique_dates[7]
    split_idx = int(len(unique_dates) * 0.80)  # 144 days train, 36 days test
    split_date = unique_dates[split_idx]

    print(f"Total dates: {len(unique_dates)} ({unique_dates[0]} to {unique_dates[-1]})")
    print(f"Warmup cutoff: {warmup_cutoff}, Chronological split date: {split_date}")

    # Split masks
    p_train = period_df[(period_df["date"] >= warmup_cutoff) & (period_df["date"] < split_date)].copy()
    p_test = period_df[period_df["date"] >= split_date].copy()

    i_train = item_df[(item_df["date"] >= warmup_cutoff) & (item_df["date"] < split_date)].copy()
    i_test = item_df[item_df["date"] >= split_date].copy()

    period_features = [
        "dow_num",
        "dom_num",
        "month_num",
        "is_weekend",
        "period_code",
        "is_holiday",
        "is_festival_or_event",
        "is_promotion",
        "event_intensity",
        "prev_day_demand",
        "same_weekday_prev_week",
        "rolling_3p_avg",
        "rolling_7d_avg",
        "rolling_14d_avg",
        "rolling_30d_avg",
        "prev_comparable_period",
        "demand_trend",
        "hist_wastage_rate_7d",
    ]

    item_features = [
        "item_idx",
        "cat_idx",
        "dow_num",
        "dom_num",
        "month_num",
        "is_weekend",
        "period_code",
        "is_holiday",
        "is_festival_or_event",
        "is_promotion",
        "event_intensity",
        "prev_day_demand",
        "same_weekday_prev_week",
        "rolling_3p_avg",
        "rolling_7d_avg",
        "rolling_14d_avg",
        "rolling_30d_avg",
        "prev_comparable_period",
        "item_demand_trend",
        "hist_prep_7d",
        "hist_unsold_7d",
        "hist_wastage_rate_7d",
        "avg_prep_time_hist",
    ]

    # 1A. Period-level Random Forest Regressor
    rf_period = RandomForestRegressor(
        n_estimators=40, max_depth=8, min_samples_leaf=3, random_state=42, n_jobs=-1
    )
    rf_period.fit(p_train[period_features], p_train["total_sold"])
    p_pred_rf = rf_period.predict(p_test[period_features])
    period_rf_metrics = regression_metrics(p_test["total_sold"].values, p_pred_rf)

    # 2. WMA Baseline (Default & Calibrated)
    wma_cal_period = calibrate_wma(p_train, "total_sold")
    w = wma_cal_period["weights"]
    p_pred_wma_cal = (
        w[0] * p_test["prev_comparable_period"].values
        + w[1] * p_test["rolling_3p_avg"].values
        + w[2] * p_test["rolling_7d_avg"].values
        + w[3] * p_test["rolling_30d_avg"].values
    )
    period_wma_metrics = regression_metrics(p_test["total_sold"].values, p_pred_wma_cal)

    # Permutation importance on validation set for Period RF
    perm_p = permutation_importance(
        rf_period, p_test[period_features], p_test["total_sold"], n_repeats=10, random_state=42
    )
    period_perm_imp = [
        {"feature": feat, "importance": round(float(imp), 4)}
        for feat, imp in sorted(
            zip(period_features, perm_p.importances_mean), key=lambda x: -x[1]
        )
    ]

    # 1B. Item-level Random Forest Regressor
    rf_item = RandomForestRegressor(
        n_estimators=45, max_depth=10, min_samples_leaf=3, random_state=42, n_jobs=-1
    )
    rf_item.fit(i_train[item_features], i_train["quantity_sold"])
    i_pred_rf = rf_item.predict(i_test[item_features])
    item_rf_metrics = regression_metrics(i_test["quantity_sold"].values, i_pred_rf)

    wma_cal_item = calibrate_wma(i_train, "quantity_sold")
    wi = wma_cal_item["weights"]
    i_pred_wma = (
        wi[0] * i_test["prev_comparable_period"].values
        + wi[1] * i_test["rolling_3p_avg"].values
        + wi[2] * i_test["rolling_7d_avg"].values
        + wi[3] * i_test["rolling_30d_avg"].values
    )
    item_wma_metrics = regression_metrics(i_test["quantity_sold"].values, i_pred_wma)

    perm_i = permutation_importance(
        rf_item, i_test[item_features], i_test["quantity_sold"], n_repeats=8, random_state=42
    )
    item_perm_imp = [
        {"feature": feat, "importance": round(float(imp), 4)}
        for feat, imp in sorted(
            zip(item_features, perm_i.importances_mean), key=lambda x: -x[1]
        )
    ]

    # 3. Rush Classification (LOW=0, NORMAL=1, HIGH=2) using training period quantiles
    thresholds: dict[str, dict[str, float]] = {}
    for period_name in ["Lunch", "Dinner"]:
        sub_vals = p_train[p_train["time_period"] == period_name]["total_sold"].values
        q25 = float(np.percentile(sub_vals, 25))
        q75 = float(np.percentile(sub_vals, 75))
        q50 = float(np.percentile(sub_vals, 50))
        q95 = float(np.percentile(sub_vals, 95))
        thresholds[period_name] = {
            "p25": round(q25, 2),
            "p50": round(q50, 2),
            "p75": round(q75, 2),
            "p95": round(q95, 2),
            "min": round(float(np.min(sub_vals)), 2),
            "max": round(float(np.max(sub_vals)), 2),
        }

    def label_rush(row: pd.Series) -> int:
        th = thresholds[row["time_period"]]
        if row["total_sold"] < th["p25"]:
            return 0  # LOW
        if row["total_sold"] > th["p75"]:
            return 2  # HIGH
        return 1  # NORMAL

    p_train["rush_label"] = p_train.apply(label_rush, axis=1)
    p_test["rush_label"] = p_test.apply(label_rush, axis=1)

    rf_rush = RandomForestClassifier(
        n_estimators=40, max_depth=8, min_samples_leaf=3, random_state=42, n_jobs=-1
    )
    rf_rush.fit(p_train[period_features], p_train["rush_label"])
    rush_pred = rf_rush.predict(p_test[period_features])
    rush_acc = round(float(accuracy_score(p_test["rush_label"], rush_pred)), 4)
    rush_f1 = round(float(f1_score(p_test["rush_label"], rush_pred, average="macro")), 4)

    # 4. Empirical residual intervals per (menu_item, time_period) on validation split
    i_test = i_test.copy()
    i_test["rf_pred"] = i_pred_rf
    i_test["residual"] = i_test["quantity_sold"] - i_test["rf_pred"]
    item_residuals: dict[str, dict[str, float]] = {}
    for (it_name, per_name), grp in i_test.groupby(["menu_item", "time_period"]):
        res_vals = grp["residual"].values
        item_residuals[f"{it_name}__{per_name}"] = {
            "p10": round(float(np.percentile(res_vals, 10)), 2),
            "p25": round(float(np.percentile(res_vals, 25)), 2),
            "p50": round(float(np.percentile(res_vals, 50)), 2),
            "p75": round(float(np.percentile(res_vals, 75)), 2),
            "p90": round(float(np.percentile(res_vals, 90)), 2),
            "std": round(float(np.std(res_vals)), 2),
            "mae": round(float(np.mean(np.abs(res_vals))), 2),
        }

    # Period residuals
    p_test_res = p_test["total_sold"].values - p_pred_rf
    period_residuals = {}
    for per_name in ["Lunch", "Dinner"]:
        mask = (p_test["time_period"] == per_name).values
        rv = p_test_res[mask]
        period_residuals[per_name] = {
            "p10": round(float(np.percentile(rv, 10)), 2),
            "p90": round(float(np.percentile(rv, 90)), 2),
            "std": round(float(np.std(rv)), 2),
        }

    # 5. Isolation Forest Anomaly Detector on period-level demand & context
    iso_features = [
        "is_weekend",
        "period_code",
        "is_holiday",
        "is_festival_or_event",
        "is_promotion",
        "prev_comparable_period",
        "rolling_7d_avg",
        "total_sold",
    ]
    iso_forest = IsolationForest(
        n_estimators=40, max_samples=min(128, len(p_train)), contamination=0.06, random_state=42
    )
    iso_forest.fit(p_train[iso_features])
    iso_scores_test = iso_forest.decision_function(p_test[iso_features])
    iso_preds_test = iso_forest.predict(p_test[iso_features])

    print("Period RF Metrics:", period_rf_metrics)
    print("Period WMA Metrics:", period_wma_metrics)
    print("Item RF Metrics:", item_rf_metrics)
    print("Item WMA Metrics:", item_wma_metrics)
    print(f"Rush Classifier Acc: {rush_acc}, Macro F1: {rush_f1}")
    print("Isolation Forest anomalies in test:", int((iso_preds_test == -1).sum()), "/", len(p_test))

    artifact = {
        "meta": {
            "version": "1.0.0",
            "trained_at": "2026-11-27",
            "dataset_start": unique_dates[0],
            "dataset_end": unique_dates[-1],
            "warmup_cutoff": warmup_cutoff,
            "chronological_split_date": split_date,
            "train_days": int(split_idx),
            "test_days": int(len(unique_dates) - split_idx),
            "train_rows_item": int(len(i_train)),
            "test_rows_item": int(len(i_test)),
            "hardware": hw,
        },
        "encodings": {
            "items": items,
            "categories": categories,
            "rush_classes": ["LOW", "NORMAL", "HIGH"],
        },
        "thresholds": thresholds,
        "metrics": {
            "period_rf": period_rf_metrics,
            "period_wma": period_wma_metrics,
            "item_rf": item_rf_metrics,
            "item_wma": item_wma_metrics,
            "rush_classifier": {"accuracy": rush_acc, "macro_f1": rush_f1},
        },
        "wma_calibration": {
            "period": wma_cal_period,
            "item": wma_cal_item,
        },
        "explainability": {
            "period_permutation_importance": period_perm_imp,
            "item_permutation_importance": item_perm_imp,
            "period_rf_impurity_importance": [
                {"feature": f, "importance": round(float(v), 4)}
                for f, v in sorted(zip(period_features, rf_period.feature_importances_), key=lambda x: -x[1])
            ],
            "item_rf_impurity_importance": [
                {"feature": f, "importance": round(float(v), 4)}
                for f, v in sorted(zip(item_features, rf_item.feature_importances_), key=lambda x: -x[1])
            ],
        },
        "residuals": {
            "period": period_residuals,
            "item": item_residuals,
        },
        "models": {
            "period_rf": {
                "features": period_features,
                "trees": [export_tree(e) for e in rf_period.estimators_],
            },
            "item_rf": {
                "features": item_features,
                "trees": [export_tree(e) for e in rf_item.estimators_],
            },
            "rush_rf": {
                "features": period_features,
                "classes": ["LOW", "NORMAL", "HIGH"],
                "trees": [export_tree(e) for e in rf_rush.estimators_],
            },
            "isolation_forest": {
                "features": iso_features,
                "offset": round(float(iso_forest.offset_), 6),
                "max_samples": int(iso_forest._max_samples),
                "trees": [
                    export_isolation_tree(e, iso_forest._max_samples)
                    for e in iso_forest.estimators_
                ],
            },
        },
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(artifact, separators=(",", ":")), encoding="utf-8")
    size_kb = OUT_JSON.stat().st_size / 1024.0
    print(f"Exported portable ML artifact to {OUT_JSON} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
