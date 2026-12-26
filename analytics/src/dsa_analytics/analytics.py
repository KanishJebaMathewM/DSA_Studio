"""Queryable analytics: coverage, growth (DAU/WAU/MAU), 7d activation, retention, content, community, reliability."""

from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
import sqlite3
import statistics
from typing import Any

from . import METRIC_VERSION, TRANSFORM_VERSION
from .config import AnalyticsConfig
from .ingest import SPECS
from .privacy import parse_utc_date, parse_utc_timestamp, suppress_small_groups


def _period(iso_day: str, grain: str) -> str:
    if grain == "day":
        return iso_day
    if grain == "week":
        y, w, _ = date.fromisoformat(iso_day).isocalendar()
        return f"{y}-W{w:02d}"
    if grain == "month":
        return iso_day[:7]
    raise ValueError(f"Unsupported grain '{grain}'; choose day, week, or month.")


def _env(
    report: str,
    *,
    data_through: str | None,
    filters: dict[str, Any],
    sample_size: dict[str, Any],
    coverage_status: str,
    reason: str,
    rows: list[dict[str, Any]],
    notes: list[str] | None = None,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "report": report,
        "metric_version": METRIC_VERSION,
        "transform_version": TRANSFORM_VERSION,
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "data_through": data_through,
        "filters": filters,
        "sample_size": sample_size,
        "coverage_status": coverage_status,
        "reason": reason,
        "notes": notes or [],
        "rows": rows,
    }
    if extra:
        out.update(extra)
    return out


def _norm_bounds(date_from: str | None, date_to: str | None) -> tuple[str | None, str | None]:
    nf = parse_utc_date(date_from) if date_from else None
    nt = parse_utc_date(date_to) if date_to else None
    if nf and nt and nf > nt:
        raise ValueError(f"Invalid date range: from ({nf}) > to ({nt}).")
    return nf, nt


def _rows_by_day(conn: sqlite3.Connection, dataset: str) -> dict[str, int]:
    queries = {
        "vercel_analytics_traffic": "SELECT day AS d, COUNT(*) AS c FROM stg_vercel_daily GROUP BY day ORDER BY day",
        "vercel_speed_insights": "SELECT day AS d, COUNT(*) AS c FROM stg_speed_insights GROUP BY day ORDER BY day",
        "vercel_deployments": "SELECT created_day AS d, COUNT(*) AS c FROM stg_vercel_deployments GROUP BY created_day ORDER BY created_day",
        "github_traffic_views": "SELECT day AS d, COUNT(*) AS c FROM stg_github_traffic WHERE metric='views' GROUP BY day ORDER BY day",
        "github_traffic_clones": "SELECT day AS d, COUNT(*) AS c FROM stg_github_traffic WHERE metric='clones' GROUP BY day ORDER BY day",
        "github_workflows": "SELECT created_day AS d, COUNT(*) AS c FROM stg_github_workflows GROUP BY created_day ORDER BY created_day",
        "site_signup_daily": "SELECT day AS d, COUNT(*) AS c FROM stg_signups_daily GROUP BY day ORDER BY day",
        "profiles": "SELECT signup_date AS d, COUNT(*) AS c FROM stg_profiles GROUP BY signup_date ORDER BY signup_date",
        "user_progress": "SELECT completed_day AS d, COUNT(*) AS c FROM stg_user_progress WHERE completed_day IS NOT NULL GROUP BY completed_day ORDER BY completed_day",
    }
    sql = queries.get(dataset)
    return {r["d"]: int(r["c"]) for r in conn.execute(sql).fetchall() if r["d"]} if sql else {}


def build_coverage(
    conn: sqlite3.Connection,
    cfg: AnalyticsConfig,
    *,
    source_filter: str | None = None,
    as_of: str | None = None,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Per-dataset coverage report; rejects `as_of` earlier than the latest stored day."""
    ref_now = now_utc or datetime.now(timezone.utc)
    if as_of is not None:
        as_of_day = parse_utc_date(as_of)
        assert as_of_day is not None
        ref_now = datetime.fromisoformat(f"{as_of_day}T23:59:59+00:00")
    else:
        as_of_day = None

    ckpts = {r["dataset"]: dict(r) for r in conn.execute("SELECT * FROM ingestion_checkpoints").fetchall()}
    last_ok = {
        r["dataset"]: dict(r)
        for r in conn.execute(
            """
            SELECT s.* FROM source_snapshots s
            JOIN (SELECT dataset, MAX(collected_at) AS mc FROM source_snapshots WHERE status IN ('ok','empty_true_zero') GROUP BY dataset) m
              ON m.dataset = s.dataset AND m.mc = s.collected_at
            """
        ).fetchall()
    }
    last_any = {
        r["dataset"]: dict(r)
        for r in conn.execute(
            """
            SELECT s.* FROM source_snapshots s
            JOIN (SELECT dataset, MAX(collected_at) AS mc FROM source_snapshots GROUP BY dataset) m
              ON m.dataset = s.dataset AND m.mc = s.collected_at
            """
        ).fetchall()
    }

    entries: list[dict[str, Any]] = []
    max_day: str | None = None
    for name, spec in sorted(SPECS.items()):
        if source_filter and spec.source != source_filter:
            continue
        ck = ckpts.get(name)
        ok_s = last_ok.get(name)
        any_s = last_any.get(name)
        by_day = _rows_by_day(conn, name)
        d_min = min(by_day) if by_day else (ok_s["min_event_date"] if ok_s else None)
        d_max = max(by_day) if by_day else (ok_s["max_event_date"] if ok_s else None)
        if d_max and (max_day is None or d_max > max_day):
            max_day = d_max

        missing: list[str] = []
        if spec.granularity in ("day", "day_and_window_28d") and d_min and d_max:
            cur, end = date.fromisoformat(d_min), date.fromisoformat(d_max)
            if (end - cur).days <= 400:
                while cur <= end:
                    if cur.isoformat() not in by_day:
                        missing.append(cur.isoformat())
                    cur += timedelta(days=1)

        last_ts = ck["last_successful_collected_at"] if ck else None
        lag_h: float | None = None
        if last_ts:
            dt = parse_utc_timestamp(last_ts, allow_naive_utc=False)
            if dt is not None:
                lag_h = round(max(0.0, (ref_now - dt).total_seconds() / 3600.0), 2)

        last_st = ck["last_status"] if ck else "unavailable"
        paused = bool(ck["paused"]) if ck else False
        if last_st == "unavailable":
            status = "unavailable"
        elif last_st == "conflict":
            status = "conflict" if ok_s is None else "stale"
        elif last_st == "failed":
            status = "failed" if ok_s is None else "stale"
        elif last_st == "skipped" and ok_s is None:
            status = "skipped"
        elif lag_h is not None and lag_h > cfg.freshness_sla_hours:
            status = "stale"
        elif paused and ok_s is not None:
            status = "stale"
        elif last_st == "empty_true_zero":
            status = "empty_true_zero"
        elif missing:
            status = "partial"
        else:
            status = "ok"

        entries.append({
            "dataset": name,
            "source": spec.source,
            "granularity": spec.granularity,
            "coverage_status": status,
            "last_attempt_status": last_st,
            "paused": paused,
            "consecutive_failures": int(ck["consecutive_failures"]) if ck else 0,
            "last_successful_collection": last_ts,
            "freshness_lag_hours": lag_h,
            "date_min": d_min,
            "date_max": d_max,
            "row_count_latest_ok": int(ok_s["row_count"]) if ok_s else 0,
            "missing_days_count": len(missing),
            "missing_days": missing,
            "duplicate_rows_detected": int(any_s["duplicate_rows_detected"]) if any_s else 0,
            "pii_columns_dropped": int(any_s["pii_columns_dropped"]) if any_s else 0,
            "note": (ck["last_error_redacted"] if ck and ck["last_error_redacted"] else ""),
        })

    if as_of_day is not None and max_day is not None and as_of_day < max_day:
        raise ValueError(f"Coverage as_of date '{as_of_day}' is earlier than the latest stored day '{max_day}'.")

    statuses = {e["coverage_status"] for e in entries}
    if not entries or statuses == {"unavailable"}:
        overall, reason = "unavailable", "No approved snapshots ingested yet."
    elif "conflict" in statuses:
        overall, reason = "conflict", "Conflicting snapshot checksums detected; review checkpoints before resuming."
    elif "failed" in statuses or "stale" in statuses:
        overall, reason = "stale", "One or more datasets failed, are paused, or exceed freshness SLA (never zeroed)."
    elif statuses & {"partial", "skipped", "unavailable"}:
        overall, reason = "partial", "Some datasets are skipped, unavailable, or have missing days."
    else:
        overall, reason = "ok", ""

    return _env(
        "coverage",
        data_through=max_day,
        filters={"source": source_filter, "as_of": as_of_day, "freshness_sla_hours": cfg.freshness_sla_hours},
        sample_size={"datasets_total": len(entries), "datasets_ok": sum(1 for e in entries if e["coverage_status"] in ("ok", "empty_true_zero"))},
        coverage_status=overall,
        reason=reason,
        rows=entries,
    )


def _source_status(conn: sqlite3.Connection, cfg: AnalyticsConfig, datasets: tuple[str, ...]) -> tuple[str, str]:
    cov = build_coverage(conn, cfg)
    by_name = {d["dataset"]: d["coverage_status"] for d in cov["rows"]}
    sts = [by_name[d] for d in datasets if d in by_name]
    if not sts or all(s == "unavailable" for s in sts):
        return "unavailable", f"Unavailable datasets: {', '.join(datasets)}."
    if any(s in ("conflict", "failed", "stale") for s in sts):
        return "stale", f"Stale/failed/conflicted source among: {', '.join(datasets)}."
    if any(s in ("partial", "skipped", "unavailable") for s in sts):
        return "partial", f"Partial coverage across: {', '.join(datasets)}."
    return "ok", ""


def _rolling_active_counts(conn: sqlite3.Connection, as_of_day: str) -> dict[str, int | float | None]:
    """Compute exact DAU, WAU (7d), MAU (30d), and DAU/MAU stickiness from pseudonymous activity."""
    end = date.fromisoformat(as_of_day)
    w_start = (end - timedelta(days=6)).isoformat()
    m_start = (end - timedelta(days=29)).isoformat()
    dau = conn.execute("SELECT COUNT(DISTINCT account_key) FROM fact_learner_daily_activity WHERE completions > 0 AND activity_date = ?", (as_of_day,)).fetchone()[0]
    wau = conn.execute("SELECT COUNT(DISTINCT account_key) FROM fact_learner_daily_activity WHERE completions > 0 AND activity_date BETWEEN ? AND ?", (w_start, as_of_day)).fetchone()[0]
    mau = conn.execute("SELECT COUNT(DISTINCT account_key) FROM fact_learner_daily_activity WHERE completions > 0 AND activity_date BETWEEN ? AND ?", (m_start, as_of_day)).fetchone()[0]
    return {
        "as_of_date": as_of_day,
        "dau": int(dau),
        "wau_7d": int(wau),
        "mau_30d": int(mau),
        "stickiness_dau_mau": round(dau / mau, 4) if mau > 0 else None,
    }


def report_growth(
    conn: sqlite3.Connection, cfg: AnalyticsConfig, *, date_from: str, date_to: str, grain: str = "week", audience: str = "restricted"
) -> dict[str, Any]:
    nf, nt = _norm_bounds(date_from, date_to)
    assert nf and nt
    buckets: dict[str, dict[str, Any]] = defaultdict(lambda: {
        "vis": [], "pv": 0.0, "has_tr": False, "signups": 0.0, "ref": 0.0, "org": 0.0, "has_su": False,
        "comp": 0.0, "dau": [], "has_eng": False, "active_days": set(),
    })
    dates: list[str] = []

    for r in conn.execute("SELECT date, visitors, pageviews FROM vw_daily_traffic WHERE date BETWEEN ? AND ? ORDER BY date", (nf, nt)).fetchall():
        b = buckets[_period(r["date"], grain)]
        b["has_tr"] = True
        if r["visitors"] is not None:
            b["vis"].append(float(r["visitors"]))
        if r["pageviews"] is not None:
            b["pv"] += float(r["pageviews"])
        dates.append(r["date"])
    for r in conn.execute("SELECT date, signups, referred_signups, organic_signups FROM vw_referral_funnel_daily WHERE date BETWEEN ? AND ? ORDER BY date", (nf, nt)).fetchall():
        b = buckets[_period(r["date"], grain)]
        b["has_su"] = True
        b["signups"] += float(r["signups"] or 0)
        b["ref"] += float(r["referred_signups"] or 0)
        b["org"] += float(r["organic_signups"] or 0)
        dates.append(r["date"])
    for r in conn.execute("SELECT date, dau_completions, completions_count FROM vw_daily_engagement WHERE date BETWEEN ? AND ? ORDER BY date", (nf, nt)).fetchall():
        b = buckets[_period(r["date"], grain)]
        b["has_eng"] = True
        b["comp"] += float(r["completions_count"] or 0)
        if r["dau_completions"] is not None:
            b["dau"].append(float(r["dau_completions"]))
        dates.append(r["date"])

    # Exact distinct period active learners (WAU for week, MAU for month)
    period_learners: dict[str, set[str]] = defaultdict(set)
    for r in conn.execute("SELECT account_key, activity_date FROM fact_learner_daily_activity WHERE completions > 0 AND activity_date BETWEEN ? AND ?", (nf, nt)).fetchall():
        period_learners[_period(r["activity_date"], grain)].add(r["account_key"])

    rows = []
    for p in sorted(buckets):
        b = buckets[p]
        vis = b["vis"]
        daus = b["dau"]
        rows.append({
            "period": p,
            "pageviews_total": round(b["pv"], 2) if b["has_tr"] else None,
            "daily_avg_visitors": round(sum(vis) / len(vis), 2) if vis else None,
            "peak_daily_visitors": round(max(vis), 2) if vis else None,
            "signups_total": int(round(b["signups"])) if b["has_su"] else None,
            "referred_signups_total": int(round(b["ref"])) if b["has_su"] else None,
            "organic_signups_total": int(round(b["org"])) if b["has_su"] else None,
            "referral_share": round(b["ref"] / b["signups"], 4) if b["has_su"] and b["signups"] > 0 else None,
            "completions_total": int(round(b["comp"])) if b["has_eng"] else None,
            "distinct_active_learners": len(period_learners[p]) if b["has_eng"] else None,
            "daily_avg_dau": round(sum(daus) / len(daus), 2) if daus else None,
        })

    rows, suppressed, sec_risk = suppress_small_groups(
        rows, count_key="signups_total",
        value_keys=("signups_total", "referred_signups_total", "organic_signups_total", "referral_share"),
        min_group_size=cfg.min_group_size, audience=audience,
    )
    data_through = max(dates) if dates else None
    rolling = _rolling_active_counts(conn, data_through) if data_through else None
    if rolling and audience == "shared":
        for k in ("dau", "wau_7d", "mau_30d"):
            v = rolling[k]
            if isinstance(v, int) and 0 < v < cfg.min_group_size:
                rolling[k] = None
                rolling["stickiness_dau_mau"] = None

    cov_st, cov_r = _source_status(conn, cfg, ("vercel_analytics_traffic", "site_signup_daily", "user_progress"))
    if not rows:
        cov_st = "unavailable" if cov_st == "unavailable" else "empty_true_zero"
        cov_r = cov_r or f"No records between {nf} and {nt}."
    notes = ["Provider unique visitors are never summed across days or route/device slices."]
    if sec_risk:
        notes.append("Single suppressed period detected; watch for secondary differencing leaks.")
    return _env("growth", data_through=data_through, filters={"from": nf, "to": nt, "grain": grain, "audience": audience},
                sample_size={"periods": len(rows), "days_observed": len(set(dates)), "suppressed_groups": suppressed},
                coverage_status=cov_st, reason=cov_r, rows=rows, notes=notes, extra={"rolling_active": rolling})


def report_retention(
    conn: sqlite3.Connection, cfg: AnalyticsConfig, *, cohort_type: str = "signup",
    windows: tuple[int, ...] = (1, 7, 30), date_from: str | None = None, date_to: str | None = None, audience: str = "restricted",
) -> dict[str, Any]:
    nf, nt = _norm_bounds(date_from, date_to)
    ph = ",".join("?" for _ in windows)
    sql = f"SELECT * FROM fact_cohort_retention WHERE cohort_type = ? AND window_days IN ({ph})"
    params: list[Any] = [cohort_type, *windows]
    if nf:
        sql += " AND cohort_date >= ?"
        params.append(nf)
    if nt:
        sql += " AND cohort_date <= ?"
        params.append(nt)
    sql += " ORDER BY cohort_date ASC, window_days ASC"
    raw = [dict(r) for r in conn.execute(sql, params).fetchall()]
    for r in raw:
        r["is_mature"] = bool(r["is_mature"])
        for k in ("retention_rate", "cumulative_retention_rate"):
            if r[k] is not None:
                r[k] = round(float(r[k]), 4)

    summary: dict[str, dict[str, Any]] = {}
    for w in windows:
        mat = [r for r in raw if r["window_days"] == w and r["is_mature"]]
        elig = sum(int(r["eligible_users"]) for r in mat)
        ret = sum(int(r["retained_users"] or 0) for r in mat)
        cum = sum(int(r["cumulative_retained_users"] or 0) for r in mat)
        if audience == "shared" and 0 < elig < cfg.min_group_size:
            summary[f"D{w}"] = {"mature_cohorts": len(mat), "eligible_users": None, "retention_rate": None, "cumulative_retention_rate": None, "suppressed": True}
        else:
            summary[f"D{w}"] = {
                "mature_cohorts": len(mat), "eligible_users": elig,
                "retention_rate": round(ret / elig, 4) if elig else None,
                "cumulative_retention_rate": round(cum / elig, 4) if elig else None,
                "suppressed": False,
            }

    # Explicit 7-day signup activation summary (from mature D7 signup cohorts)
    activation_7d = None
    if cohort_type == "signup":
        act_rows = conn.execute("SELECT cohort_date, cohort_size, is_mature, cumulative_retained_users FROM fact_cohort_retention WHERE cohort_type='signup' AND window_days=7 AND is_mature=1").fetchall()
        elig_a = sum(int(r["cohort_size"]) for r in act_rows)
        hit_a = sum(int(r["cumulative_retained_users"] or 0) for r in act_rows)
        if audience == "shared" and 0 < elig_a < cfg.min_group_size:
            activation_7d = {"eligible_users": None, "activated_within_7d": None, "activation_rate_7d": None, "suppressed": True}
        else:
            activation_7d = {"eligible_users": elig_a, "activated_within_7d": hit_a if elig_a else None, "activation_rate_7d": round(hit_a / elig_a, 4) if elig_a else None, "suppressed": False}

    rows, suppressed, _ = suppress_small_groups(
        raw, count_key="cohort_size",
        value_keys=("cohort_size", "eligible_users", "retained_users", "retention_rate", "cumulative_retained_users", "cumulative_retention_rate"),
        min_group_size=cfg.min_group_size, audience=audience,
    )
    cov_st, cov_r = _source_status(conn, cfg, ("profiles", "user_progress"))
    if not rows:
        cov_st = "unavailable" if cov_st == "unavailable" else "empty_true_zero"
        cov_r = cov_r or f"No {cohort_type} cohorts found."
    elif all(summary[f"D{w}"]["mature_cohorts"] == 0 for w in windows):
        cov_st, cov_r = "insufficient_history", "No cohorts have matured for the requested windows."

    return _env(
        "retention", data_through=max((r["as_of_date"] for r in raw), default=None),
        filters={"cohort": cohort_type, "windows": list(windows), "from": nf, "to": nt, "audience": audience},
        sample_size={"cohort_rows": len(rows), "suppressed_groups": suppressed},
        coverage_status=cov_st, reason=cov_r, rows=rows,
        notes=["Immature cohorts report null to prevent right-censoring bias."],
        extra={"summary_by_window": summary, "signup_activation_7d": activation_7d},
    )


def report_top_content(
    conn: sqlite3.Connection, cfg: AnalyticsConfig, *, by: str = "topic", metric: str = "completions",
    grain: str = "week", date_from: str | None = None, date_to: str | None = None, limit: int = 20, audience: str = "restricted",
) -> dict[str, Any]:
    """Top content report suppressing small groups by DISTINCT LEARNERS (never event count!)."""
    nf, nt = _norm_bounds(date_from, date_to)
    if by not in ("topic", "difficulty", "platform", "problem"):
        raise ValueError("`by` must be topic, difficulty, platform, or problem.")
    if metric not in ("completions", "learners"):
        raise ValueError("`metric` must be completions or learners.")

    # Query scrubbed staging directly joined to normalized dims so multi-day `distinct_learners` is EXACT!
    join_sql = {
        "topic": ("LEFT JOIN bridge_problem_topics b ON b.problem_id = up.problem_id", "COALESCE(b.topic_slug, 'unmapped')"),
        "difficulty": ("LEFT JOIN dim_problems p ON p.problem_id = up.problem_id", "COALESCE(p.difficulty, 'Unmapped')"),
        "platform": ("LEFT JOIN dim_problems p ON p.problem_id = up.problem_id", "COALESCE(p.platform, 'Unmapped')"),
        "problem": ("", "up.problem_id"),
    }
    j_clause, key_expr = join_sql[by]
    sql = f"SELECT up.account_key, up.completed_day, {key_expr} AS slice_key FROM stg_user_progress up {j_clause} WHERE up.completed = 1 AND up.completed_day IS NOT NULL"
    params: list[Any] = []
    if nf:
        sql += " AND up.completed_day >= ?"
        params.append(nf)
    if nt:
        sql += " AND up.completed_day <= ?"
        params.append(nt)

    grouped: dict[tuple[str, str], dict[str, Any]] = defaultdict(lambda: {"events": 0, "learners": set()})
    dates: list[str] = []
    for r in conn.execute(sql, params).fetchall():
        g = grouped[(_period(r["completed_day"], grain), str(r["slice_key"]))]
        g["events"] += 1
        g["learners"].add(r["account_key"])
        dates.append(r["completed_day"])

    labels = (
        {r["topic_slug"]: r["title"] for r in conn.execute("SELECT topic_slug, title FROM dim_topics").fetchall()}
        if by == "topic"
        else {r["problem_id"]: r["title"] for r in conn.execute("SELECT problem_id, title FROM dim_problems").fetchall()}
        if by == "problem"
        else {}
    )
    all_rows = [
        {
            "period": p, "dimension": by, "key": k, "label": labels.get(k, k),
            "metric": metric,
            "value": g["events"] if metric == "completions" else len(g["learners"]),
            "distinct_learners": len(g["learners"]),
            "completions": g["events"],
        }
        for (p, k), g in grouped.items()
    ]
    all_rows.sort(key=lambda r: (r["period"], -r["value"], r["key"]))
    limited: list[dict[str, Any]] = []
    per_p: dict[str, int] = defaultdict(int)
    for r in all_rows:
        if per_p[r["period"]] < limit:
            limited.append(r)
            per_p[r["period"]] += 1

    # Critical privacy fix: ALWAYS suppress by exact `distinct_learners`, NOT event count!
    rows, suppressed, sec_risk = suppress_small_groups(
        limited, count_key="distinct_learners",
        value_keys=("value", "distinct_learners", "completions"),
        min_group_size=cfg.min_group_size, audience=audience,
    )
    cov_st, cov_r = _source_status(conn, cfg, ("user_progress", "catalog_problems"))
    if not rows:
        cov_st = "unavailable" if cov_st == "unavailable" else "empty_true_zero"
        cov_r = cov_r or "No content completions found."
    notes = ["Shared mode suppresses slices by exact distinct_learners < k (never event count)."]
    if by == "topic":
        notes.append("Multi-topic problems contribute to each topic; never sum topic rows into a site total.")
    if sec_risk:
        notes.append("Single suppressed slice detected; check for secondary differencing risk.")
    return _env("top-content", data_through=max(dates) if dates else None,
                filters={"by": by, "metric": metric, "grain": grain, "from": nf, "to": nt, "limit": limit, "audience": audience},
                sample_size={"rows": len(rows), "suppressed_groups": suppressed},
                coverage_status=cov_st, reason=cov_r, rows=rows, notes=notes)


def report_community(
    conn: sqlite3.Connection, cfg: AnalyticsConfig, *, date_from: str | None = None, date_to: str | None = None, grain: str = "week", audience: str = "restricted"
) -> dict[str, Any]:
    nf, nt = _norm_bounds(date_from, date_to)
    sql = "SELECT date, source, metric, value, grain, is_additive FROM fact_daily_metrics WHERE source IN ('github','github_webhook','community')"
    params: list[Any] = []
    if nf:
        sql += " AND date >= ?"
        params.append(nf)
    if nt:
        sql += " AND date <= ?"
        params.append(nt)
    sql += " ORDER BY date ASC"

    grouped: dict[tuple[str, str, str], list[float]] = defaultdict(list)
    meta: dict[tuple[str, str], tuple[str, int]] = {}
    dates: list[str] = []
    for r in conn.execute(sql, params).fetchall():
        if r["value"] is not None:
            grouped[(_period(r["date"], grain), r["source"], r["metric"])].append(float(r["value"]))
            meta[(r["source"], r["metric"])] = (r["grain"], int(r["is_additive"]))
            dates.append(r["date"])

    rows = [
        {"period": p, "source": s, "metric": m, "value": round(sum(vals), 2) if meta[(s, m)][1] else round(vals[-1], 2),
         "aggregation": "sum" if meta[(s, m)][1] else "latest_snapshot", "days_observed": len(vals)}
        for (p, s, m), vals in sorted(grouped.items())
    ]

    # Follower snapshot deltas sorted strictly by parsed `date.fromisoformat`!
    snap_rows = conn.execute("SELECT snapshot_date, follow_kind, total_edges FROM stg_follow_snapshots").fetchall()
    by_kind: dict[str, list[tuple[date, int]]] = defaultdict(list)
    for r in snap_rows:
        by_kind[r["follow_kind"]].append((date.fromisoformat(r["snapshot_date"]), int(r["total_edges"])))
    follow_deltas: dict[str, Any] = {}
    for kind, pts in by_kind.items():
        pts.sort(key=lambda x: x[0])
        if len(pts) >= 2:
            follow_deltas[kind] = {"from": pts[0][0].isoformat(), "to": pts[-1][0].isoformat(), "start_total": pts[0][1], "end_total": pts[-1][1], "net_delta": pts[-1][1] - pts[0][1]}
        elif pts:
            follow_deltas[kind] = {"from": pts[0][0].isoformat(), "to": pts[0][0].isoformat(), "start_total": pts[0][1], "end_total": pts[0][1], "net_delta": None, "note": "Need >=2 dated snapshots for delta."}

    cov_st, cov_r = _source_status(conn, cfg, ("github_repo", "github_traffic_views"))
    if not rows:
        cov_st = "unavailable" if cov_st == "unavailable" else "empty_true_zero"
        cov_r = cov_r or "No community/GitHub data available."
    return _env("community", data_through=max(dates) if dates else None,
                filters={"from": nf, "to": nt, "grain": grain, "audience": audience},
                sample_size={"rows": len(rows)}, coverage_status=cov_st, reason=cov_r, rows=rows,
                notes=["GitHub snapshot deltas (`github`) and webhooks (`github_webhook`) stay separated; baseline excluded."],
                extra={"follower_deltas": follow_deltas})


def report_reliability(
    conn: sqlite3.Connection, cfg: AnalyticsConfig, *, date_from: str | None = None, date_to: str | None = None, grain: str = "week", audience: str = "restricted"
) -> dict[str, Any]:
    nf, nt = _norm_bounds(date_from, date_to)
    sql = "SELECT date, source, metric, value, unit, is_additive FROM fact_daily_metrics WHERE source IN ('vercel_speed_insights','vercel_deploy','github_ci','release_marker') AND supported_slice IN ('all','env=production')"
    params: list[Any] = []
    if nf:
        sql += " AND date >= ?"
        params.append(nf)
    if nt:
        sql += " AND date <= ?"
        params.append(nt)
    sql += " ORDER BY date ASC"

    grouped: dict[tuple[str, str, str], list[float]] = defaultdict(list)
    meta: dict[tuple[str, str], tuple[str, int]] = {}
    dates: list[str] = []
    for r in conn.execute(sql, params).fetchall():
        if r["value"] is not None:
            grouped[(_period(r["date"], grain), r["source"], r["metric"])].append(float(r["value"]))
            meta[(r["source"], r["metric"])] = (r["unit"], int(r["is_additive"]))
            dates.append(r["date"])

    rows = []
    for (p, s, m), vals in sorted(grouped.items()):
        unit, is_add = meta[(s, m)]
        rows.append({
            "period": p, "source": s, "metric": m, "unit": unit,
            "value": round(sum(vals) if is_add else statistics.median(vals), 4),
            "max_daily": round(max(vals), 4),
            "aggregation": "sum" if is_add else "median_of_daily_non_additive",
            "days_observed": len(vals),
        })
    cov_st, cov_r = _source_status(conn, cfg, ("vercel_speed_insights", "github_workflows", "vercel_deployments"))
    if not rows:
        cov_st = "unavailable" if cov_st == "unavailable" else "empty_true_zero"
        cov_r = cov_r or "No reliability data available."
    return _env("reliability", data_through=max(dates) if dates else None,
                filters={"from": nf, "to": nt, "grain": grain, "audience": audience},
                sample_size={"rows": len(rows)}, coverage_status=cov_st, reason=cov_r, rows=rows,
                notes=["p75 Core Web Vitals are non-additive across days; summarizing via median & max daily p75."])
