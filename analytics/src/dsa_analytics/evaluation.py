"""Phase 3 evaluation scaffolds: traffic forecasting & learner churn (strict temporal gating)."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
import math
import sqlite3
from typing import Any

from . import METRIC_VERSION, TRANSFORM_VERSION
from .privacy import parse_utc_date


MIN_DAYS = {7: 28, 28: 56}
MIN_CHURN_SAMPLES = 200
MIN_VAL_PER_CLASS = 20
FEATURES = ("recency_days", "completions_7d", "completions_28d", "active_days_28d", "revisions_28d", "distinct_topics_28d", "tenure_days")


def _quantile(vals: list[float], q: float) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    pos = q * (len(s) - 1)
    lo, hi = int(math.floor(pos)), int(math.ceil(pos))
    return s[lo] if lo == hi else s[lo] + (pos - lo) * (s[hi] - s[lo])


def _baseline_weekday(dates: list[str], vals: list[float], horizon: int, lookback_weeks: int = 4) -> list[float]:
    by_wd: dict[int, list[float]] = {w: [] for w in range(7)}
    for d, v in zip(dates, vals):
        by_wd[date.fromisoformat(d).weekday()].append(v)
    fallback = _quantile(vals, 0.5)
    last_d = date.fromisoformat(dates[-1])
    return [max(0.0, _quantile(by_wd[(last_d + timedelta(days=h)).weekday()][-lookback_weeks:], 0.5) if by_wd[(last_d + timedelta(days=h)).weekday()] else fallback) for h in range(1, horizon + 1)]


def _holt_winters_7d(vals: list[float], horizon: int, alpha: float = 0.25, beta: float = 0.05, gamma: float = 0.20, phi: float = 0.90) -> list[float]:
    p = 7
    if len(vals) < p * 2:
        return [max(0.0, vals[-1])] * horizon
    w1, w2 = sum(vals[:p]) / p, sum(vals[p : p * 2]) / p
    level, trend = w1, (w2 - w1) / p
    seasonal = [vals[i] - w1 for i in range(p)]
    for t, y in enumerate(vals):
        idx = t % p
        ps = seasonal[idx]
        nl = alpha * (y - ps) + (1 - alpha) * (level + phi * trend)
        trend = beta * (nl - level) + (1 - beta) * phi * trend
        seasonal[idx] = gamma * (y - nl) + (1 - gamma) * ps
        level = nl
    preds, damp = [], 0.0
    for h in range(1, horizon + 1):
        damp += phi ** h
        preds.append(max(0.0, level + damp * trend + seasonal[(len(vals) + h - 1) % p]))
    return preds


def _eval_errors(actual: list[float], pred: list[float]) -> dict[str, float | None]:
    ae = [abs(a - p) for a, p in zip(actual, pred)]
    denom = sum(abs(a) for a in actual)
    nz = [(a, p) for a, p in zip(actual, pred) if a >= 5.0]
    return {
        "mae": round(sum(ae) / len(ae), 3) if ae else None,
        "wape": round(sum(ae) / denom, 4) if denom > 0 else None,
        "mape_nonzero": round(sum(abs(a - p) / a for a, p in nz) / len(nz), 4) if nz else None,
    }


def forecast_traffic(conn: sqlite3.Connection, *, horizons: tuple[int, ...] = (7, 28), as_of_date: str | None = None) -> dict[str, Any]:
    cutoff = parse_utc_date(as_of_date) if as_of_date else None
    sql = "SELECT date, visitors, pageviews FROM vw_daily_traffic WHERE is_partial_day = 0"
    params: list[Any] = []
    if cutoff:
        sql += " AND date <= ?"
        params.append(cutoff)
    rows = conn.execute(sql + " ORDER BY date ASC", params).fetchall()

    results = []
    for metric in ("visitors", "pageviews"):
        ds = [r["date"] for r in rows if r[metric] is not None]
        vs = [float(r[metric]) for r in rows if r[metric] is not None]
        for h in horizons:
            req = MIN_DAYS.get(h, max(28, h * 2))
            if len(ds) < req:
                results.append({"metric": metric, "horizon_days": h, "eligibility_status": "insufficient_history",
                                "training_cutoff": ds[-1] if ds else None, "model_selected": "none",
                                "reason": f"Need >= {req} complete UTC days; found {len(ds)}.", "forecast": []})
                continue
            min_tr = max(14, req - h)
            step = max(1, min(7, (len(ds) - min_tr - h) // 3 if len(ds) > min_tr + h else 1))
            origins = []
            idx = len(ds) - h
            while idx >= min_tr and len(origins) < 4:
                origins.append(idx)
                idx -= step
            origins.sort()
            if len(origins) < 2:
                results.append({"metric": metric, "horizon_days": h, "eligibility_status": "insufficient_history",
                                "training_cutoff": ds[-1], "model_selected": "none", "reason": "Need >= 2 backtest folds.", "forecast": []})
                continue
            act_all, b_all, hw_all, b_res, hw_res, wins = [], [], [], [], [], 0
            for o in origins:
                act = vs[o : o + h]
                bp = _baseline_weekday(ds[:o], vs[:o], h)
                hp = _holt_winters_7d(vs[:o], h)
                act_all.extend(act)
                b_all.extend(bp)
                hw_all.extend(hp)
                b_res.extend(a - p for a, p in zip(act, bp))
                hw_res.extend(a - p for a, p in zip(act, hp))
                wins += int(sum(abs(a - p) for a, p in zip(act, hp)) < sum(abs(a - p) for a, p in zip(act, bp)))
            bm, hm = _eval_errors(act_all, b_all), _eval_errors(act_all, hw_all)
            promote = hm["mae"] is not None and bm["mae"] is not None and hm["mae"] < bm["mae"] and (wins / len(origins)) >= 0.60
            selected = "holt_winters_additive_7d" if promote else "same_weekday_baseline"
            preds = _holt_winters_7d(vs, h) if promote else _baseline_weekday(ds, vs, h)
            resids = hw_res if promote else b_res
            q10, q90, q025, q975 = _quantile(resids, 0.10), _quantile(resids, 0.90), _quantile(resids, 0.025), _quantile(resids, 0.975)
            last_dt = date.fromisoformat(ds[-1])
            results.append({
                "metric": metric, "horizon_days": h, "eligibility_status": "ok",
                "training_cutoff": ds[-1], "backtest_folds": len(origins), "model_selected": selected,
                "reason": f"Candidate won {wins}/{len(origins)} folds (MAE {hm['mae']} vs baseline {bm['mae']}).",
                "model_comparison": {"same_weekday_baseline": bm, "holt_winters_additive_7d": hm, "candidate_fold_win_rate": round(wins / len(origins), 3)},
                "forecast": [{
                    "date": (last_dt + timedelta(days=i)).isoformat(), "point": round(max(0.0, pt), 2),
                    "pi80_lower": round(max(0.0, pt + q10), 2), "pi80_upper": round(max(0.0, pt + q90), 2),
                    "pi95_lower": round(max(0.0, pt + q025), 2), "pi95_upper": round(max(0.0, pt + q975), 2),
                } for i, pt in enumerate(preds, start=1)],
            })

    ok_flags = [r["eligibility_status"] == "ok" for r in results]
    cov_st = "unavailable" if not rows else ("ok" if all(ok_flags) else ("partial" if any(ok_flags) else "insufficient_history"))
    return {
        "report": "forecast-traffic", "metric_version": METRIC_VERSION, "transform_version": TRANSFORM_VERSION,
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "data_through": rows[-1]["date"] if rows else None,
        "filters": {"horizons": list(horizons), "as_of": cutoff, "excludes_partial_days": True},
        "sample_size": {"complete_days": len(rows)},
        "coverage_status": cov_st, "reason": "" if cov_st == "ok" else "Insufficient complete UTC traffic history for one or more horizons.",
        "forecasts": results,
    }


def _sigmoid(z: float) -> float:
    return 1.0 if z >= 35 else (0.0 if z <= -35 else 1.0 / (1.0 + math.exp(-z)))


def _fit_logreg(xs: list[list[float]], ys: list[int], l2: float = 1.0, lr: float = 0.2, epochs: int = 250) -> tuple[list[float], list[float], list[float], float]:
    n, d = len(xs), len(xs[0])
    means = [sum(r[j] for r in xs) / n for j in range(d)]
    stds = [math.sqrt(sum((r[j] - means[j]) ** 2 for r in xs) / n) or 1.0 for j in range(d)]
    scaled = [[(r[j] - means[j]) / stds[j] for j in range(d)] for r in xs]
    w, b = [0.0] * d, 0.0
    for _ in range(epochs):
        gw, gb = [0.0] * d, 0.0
        for row, y in zip(scaled, ys):
            diff = _sigmoid(b + sum(wi * xi for wi, xi in zip(w, row))) - y
            for j in range(d):
                gw[j] += diff * row[j]
            gb += diff
        for j in range(d):
            w[j] -= lr * (gw[j] / n + (l2 / n) * w[j])
        b -= lr * (gb / n)
    return means, stds, w, b


def _clf_metrics(y_true: list[int], probs: list[float], threshold: float = 0.5) -> dict[str, float | None]:
    if not y_true:
        return {"roc_auc": None, "brier_score": None, "precision": None, "recall": None, "lift": None}
    pos = [p for y, p in zip(y_true, probs) if y == 1]
    neg = [p for y, p in zip(y_true, probs) if y == 0]
    auc = (sum((1.0 if ps > ns else (0.5 if ps == ns else 0.0)) for ps in pos for ns in neg) / (len(pos) * len(neg))) if pos and neg else None
    brier = sum((y - p) ** 2 for y, p in zip(y_true, probs)) / len(y_true)
    tp = sum(1 for y, p in zip(y_true, probs) if y == 1 and p >= threshold)
    fp = sum(1 for y, p in zip(y_true, probs) if y == 0 and p >= threshold)
    fn = sum(1 for y, p in zip(y_true, probs) if y == 1 and p < threshold)
    prec = tp / (tp + fp) if (tp + fp) > 0 else None
    rec = tp / (tp + fn) if (tp + fn) > 0 else None
    base_rate = sum(y_true) / len(y_true)
    lift = (prec / base_rate) if prec is not None and base_rate > 0 else None
    return {
        "roc_auc": round(auc, 4) if auc is not None else None,
        "brier_score": round(brier, 4),
        "precision": round(prec, 4) if prec is not None else None,
        "recall": round(rec, 4) if rec is not None else None,
        "lift": round(lift, 3) if lift is not None else None,
    }


def _churn_snapshot(profiles: dict[str, date], activity: dict[str, list[tuple[date, int, int, int]]], snap: date, horizon: int) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    lb_start, r7_start, label_end = snap - timedelta(days=27), snap - timedelta(days=6), snap + timedelta(days=horizon)
    samples, new_tot, never_act = [], 0, 0
    for acct, su in profiles.items():
        if su > snap:
            continue
        evs = activity.get(acct, [])
        past = [e for e in evs if e[0] <= snap and e[1] > 0]
        if not past:
            if (snap - su).days >= 7:
                new_tot += 1
                never_act += 1
            continue
        if (snap - su).days >= 7:
            new_tot += 1
        lb = [e for e in evs if lb_start <= e[0] <= snap]
        lbc = [e for e in lb if e[1] > 0]
        if not lbc:
            continue
        last_d = max(e[0] for e in past)
        future_active = any(snap < e[0] <= label_end and e[1] > 0 for e in evs)
        samples.append({
            "features": [
                float((snap - last_d).days),
                float(sum(e[1] for e in evs if r7_start <= e[0] <= snap)),
                float(sum(e[1] for e in lbc)),
                float(len({e[0] for e in lbc})),
                float(sum(e[2] for e in lb)),
                float(max((e[3] for e in lbc), default=0)),
                float(max(0, (snap - su).days)),
            ],
            "label": 0 if future_active else 1,
        })
    return samples, {"snapshot_date": snap.isoformat(), "signed_up_ge_7d_ago": new_tot, "never_activated": never_act,
                     "non_activation_rate": round(never_act / new_tot, 4) if new_tot else None}


def evaluate_churn(
    conn: sqlite3.Connection, *, horizon_days: int = 28, as_of_date: str | None = None,
    min_samples: int = MIN_CHURN_SAMPLES, min_val_per_class: int = MIN_VAL_PER_CLASS,
) -> dict[str, Any]:
    """Chronological churn eval (28d primary / 14d variant) with separate non-activation & leakage gap."""
    if horizon_days not in (14, 28):
        raise ValueError("Churn horizon must be 28 or 14.")
    profiles = {r["account_key"]: date.fromisoformat(r["signup_date"]) for r in conn.execute("SELECT account_key, signup_date FROM stg_profiles").fetchall()}
    activity: dict[str, list[tuple[date, int, int, int]]] = {}
    all_d = list(profiles.values())
    for r in conn.execute("SELECT account_key, activity_date, completions, revisions, distinct_topics_completed FROM fact_learner_daily_activity ORDER BY activity_date").fetchall():
        dt = date.fromisoformat(r["activity_date"])
        all_d.append(dt)
        activity.setdefault(r["account_key"], []).append((dt, int(r["completions"]), int(r["revisions"]), int(r["distinct_topics_completed"])))

    if not profiles or not all_d:
        return {"report": "churn-evaluate", "metric_version": METRIC_VERSION, "coverage_status": "unavailable", "release_decision": "skipped", "reason": "No profiles or activity available.", "sample_size": {"total_labeled": 0}, "new_user_non_activation": None, "models": {}}

    end_dt = date.fromisoformat(parse_utc_date(as_of_date) or as_of_date) if as_of_date else max(all_d)
    val_cut = end_dt - timedelta(days=horizon_days)
    tr_cut = val_cut - timedelta(days=horizon_days)
    val_s, non_act = _churn_snapshot(profiles, activity, val_cut, horizon_days)
    tr_s = _churn_snapshot(profiles, activity, tr_cut, horizon_days)[0] if tr_cut >= min(all_d) + timedelta(days=7) else []

    tot = len(tr_s) + len(val_s)
    vp, vn = sum(s["label"] for s in val_s), len(val_s) - sum(s["label"] for s in val_s)
    tp, tn = sum(s["label"] for s in tr_s), len(tr_s) - sum(s["label"] for s in tr_s)
    base = {
        "report": "churn-evaluate", "metric_version": METRIC_VERSION, "transform_version": TRANSFORM_VERSION,
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(), "data_through": end_dt.isoformat(),
        "filters": {"horizon_days": horizon_days, "train_cutoff": tr_cut.isoformat(), "val_cutoff": val_cut.isoformat(), "leakage_gap_days": horizon_days, "features": list(FEATURES)},
        "sample_size": {"total_labeled": tot, "train_rows": len(tr_s), "val_rows": len(val_s), "val_pos": vp, "val_neg": vn},
        "new_user_non_activation": non_act,
    }
    if tot < min_samples or vp < min_val_per_class or vn < min_val_per_class or tp == 0 or tn == 0:
        return {**base, "coverage_status": "insufficient_history", "release_decision": "skipped",
                "reason": f"Sample too small (total={tot}/{min_samples}, val_pos={vp}/{min_val_per_class}, val_neg={vn}/{min_val_per_class}, train_pos={tp}, train_neg={tn}).",
                "models": {"recency_rule": {"status": "skipped"}, "logistic_regression_l2": {"status": "skipped"}, "boosted_trees": {"status": "gated", "reason": "Requires >= 1000 rows & [ml] extra."}}}

    x_tr, y_tr = [s["features"] for s in tr_s], [s["label"] for s in tr_s]
    x_va, y_va = [s["features"] for s in val_s], [s["label"] for s in val_s]
    rec_probs = [min(1.0, r[0] / 28.0) for r in x_va]
    means, stds, w, b = _fit_logreg(x_tr, y_tr)
    lr_probs = [_sigmoid(b + sum(wi * ((xi - mi) / si) for wi, xi, mi, si in zip(w, r, means, stds))) for r in x_va]

    rm, lm = _clf_metrics(y_va, rec_probs), _clf_metrics(y_va, lr_probs)
    promote = (lm["roc_auc"] or 0) > (rm["roc_auc"] or 0) + 0.02 and (lm["brier_score"] or 9) <= (rm["brier_score"] or 9)
    return {
        **base, "coverage_status": "ok",
        "release_decision": "candidate_logistic_regression_l2" if promote else "keep_recency_rule",
        "reason": f"LR AUC={lm['roc_auc']} Brier={lm['brier_score']} vs recency AUC={rm['roc_auc']} Brier={rm['brier_score']} (gap={horizon_days}d).",
        "models": {
            "recency_rule": {"status": "evaluated", **rm},
            "logistic_regression_l2": {"status": "evaluated", **lm, "coefficients": {k: round(v, 4) for k, v in zip(FEATURES, w)}},
            "boosted_trees": {"status": "eligible_if_ml_installed" if tot >= 1000 else "gated", "reason": "Requires >= 1000 rows & [ml] extra."},
        },
    }
