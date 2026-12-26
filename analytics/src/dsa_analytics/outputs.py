"""Safe exporters (CSV, JSON, optional Parquet) and weekly maintainer Markdown digest."""

from __future__ import annotations

import csv
from datetime import date, datetime, timedelta, timezone
import importlib.util
import io
import json
import os
from pathlib import Path
import sqlite3
import statistics
from typing import Any

from . import METRIC_VERSION, TRANSFORM_VERSION
from .analytics import build_coverage, report_reliability, report_top_content
from .config import AnalyticsConfig, ensure_private_dir, ensure_private_file
from .privacy import neutralize_csv_cell, parse_utc_date, suppress_small_groups


class ParquetUnavailableError(RuntimeError):
    """Raised when Parquet export is requested without pyarrow or duckdb installed."""


def _write_private(path: Path, data: bytes) -> None:
    ensure_private_dir(path.parent)
    fd = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, data)
    finally:
        os.close(fd)
    ensure_private_file(path)


def _fetch_export_rows(
    conn: sqlite3.Connection, cfg: AnalyticsConfig, dataset: str,
    date_from: str | None, date_to: str | None, audience: str,
) -> tuple[list[dict[str, Any]], int, bool, str | None]:
    nf = parse_utc_date(date_from) if date_from else None
    nt = parse_utc_date(date_to) if date_to else None

    if dataset == "content_usage_daily":
        # Export with exact distinct learners so shared suppression NEVER relies on event count.
        sql = """
            SELECT up.completed_day AS date, COALESCE(b.topic_slug, 'unmapped') AS topic_slug,
                   COUNT(*) AS completions, COUNT(DISTINCT up.account_key) AS distinct_learners
            FROM stg_user_progress up
            LEFT JOIN bridge_problem_topics b ON b.problem_id = up.problem_id
            WHERE up.completed = 1 AND up.completed_day IS NOT NULL
        """
        params: list[Any] = []
        if nf:
            sql += " AND up.completed_day >= ?"
            params.append(nf)
        if nt:
            sql += " AND up.completed_day <= ?"
            params.append(nt)
        sql += " GROUP BY up.completed_day, COALESCE(b.topic_slug, 'unmapped') ORDER BY date, topic_slug"
        raw = [dict(r) for r in conn.execute(sql, params).fetchall()]
        rows, sup, risk = suppress_small_groups(raw, count_key="distinct_learners", value_keys=("completions", "distinct_learners"), min_group_size=cfg.min_group_size, audience=audience)
        return rows, sup, risk, max((r["date"] for r in rows), default=None)

    if dataset == "traffic_window_slices":
        # Pair window_visitors & window_pageviews per slice so tiny visitor slices suppress pageviews too!
        sql = "SELECT window_end_date, project, supported_slice, metric, value, window_start, window_end FROM vw_traffic_window_slices"
        clauses, params = [], []
        if nf:
            clauses.append("window_end_date >= ?")
            params.append(nf)
        if nt:
            clauses.append("window_end_date <= ?")
            params.append(nt)
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        paired: dict[tuple[str, str, str], dict[str, Any]] = {}
        for r in conn.execute(sql, params).fetchall():
            k = (r["window_end_date"], r["project"], r["supported_slice"])
            entry = paired.setdefault(k, {
                "window_end_date": r["window_end_date"], "project": r["project"], "supported_slice": r["supported_slice"],
                "visitors": None, "pageviews": None, "custom_events": None, "is_additive": 0,
                "window_start": r["window_start"], "window_end": r["window_end"],
            })
            if r["metric"] == "window_visitors":
                entry["visitors"] = r["value"]
            elif r["metric"] == "window_pageviews":
                entry["pageviews"] = r["value"]
            elif r["metric"] == "window_custom_events":
                entry["custom_events"] = r["value"]
        raw = [paired[k] for k in sorted(paired)]
        rows, sup, risk = suppress_small_groups(raw, count_key="visitors", value_keys=("visitors", "pageviews"), min_group_size=cfg.min_group_size, audience=audience)
        return rows, sup, risk, max((r["window_end_date"] for r in rows), default=None)

    table_map: dict[str, tuple[str, str, str | None, tuple[str, ...]]] = {
        "daily_traffic": ("vw_daily_traffic", "date", None, ()),
        "referral_funnel_daily": ("vw_referral_funnel_daily", "date", "signups", ("signups", "referred_signups", "organic_signups")),
        "daily_engagement": ("vw_daily_engagement", "date", "dau_completions", ("dau_completions", "dau_revisions")),
        "cohort_retention": ("fact_cohort_retention", "cohort_date", "cohort_size", ("cohort_size", "eligible_users", "retained_users", "retention_rate", "cumulative_retained_users", "cumulative_retention_rate")),
        "fact_daily_metrics": ("fact_daily_metrics", "date", None, ()),
    }
    if dataset not in table_map:
        raise ValueError(f"Unknown dataset '{dataset}'. Options: {', '.join(sorted([*table_map, 'content_usage_daily', 'traffic_window_slices']))}.")
    tbl, dcol, ck, vks = table_map[dataset]
    sql = f"SELECT * FROM {tbl}"
    clauses, params = [], []
    if nf:
        clauses.append(f"{dcol} >= ?")
        params.append(nf)
    if nt:
        clauses.append(f"{dcol} <= ?")
        params.append(nt)
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    sql += f" ORDER BY {dcol} ASC"
    raw = [dict(r) for r in conn.execute(sql, params).fetchall()]
    rows, sup, risk = suppress_small_groups(raw, count_key=ck, value_keys=vks, min_group_size=cfg.min_group_size, audience=audience) if ck else (raw, 0, False)
    return rows, sup, risk, max((str(r[dcol]) for r in rows if r.get(dcol)), default=None)


def export_dataset(
    conn: sqlite3.Connection, cfg: AnalyticsConfig, dataset: str, *, fmt: str,
    out_path: Path, date_from: str | None = None, date_to: str | None = None, audience: str = "restricted",
) -> dict[str, Any]:
    nf = fmt.strip().lower()
    if nf not in ("csv", "json", "parquet"):
        raise ValueError(f"Unsupported format '{fmt}'. Choose csv, json, or parquet.")
    rows, sup, risk, data_through = _fetch_export_rows(conn, cfg, dataset, date_from, date_to, audience)
    meta: dict[str, Any] = {
        "dataset": dataset, "format": nf, "metric_version": METRIC_VERSION, "transform_version": TRANSFORM_VERSION,
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "data_through": data_through, "filters": {"from": date_from, "to": date_to, "audience": audience},
        "sample_size": {"rows": len(rows), "suppressed_groups": sup},
        "coverage_status": "ok" if rows else "unavailable",
        "reason": "" if rows else f"No rows available for '{dataset}'.",
        "warnings": ["Single suppressed slice detected; check secondary differencing risk."] if risk else [],
        "output_path": str(out_path.resolve()),
    }

    if nf == "json":
        _write_private(out_path, json.dumps({**meta, "rows": rows}, indent=2).encode("utf-8"))
        return meta

    if nf == "csv":
        cols = list(rows[0].keys()) if rows else []
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=cols, lineterminator="\n")
        if cols:
            writer.writeheader()
            for r in rows:
                writer.writerow({c: neutralize_csv_cell(r.get(c)) for c in cols})
        _write_private(out_path, buf.getvalue().encode("utf-8"))
        meta_path = out_path.with_suffix(out_path.suffix + ".meta.json")
        _write_private(meta_path, json.dumps(meta, indent=2).encode("utf-8"))
        meta["metadata_path"] = str(meta_path.resolve())
        return meta

    if importlib.util.find_spec("pyarrow") is not None:
        import pyarrow as pa  # type: ignore[import-not-found]
        import pyarrow.parquet as pq  # type: ignore[import-not-found]

        ensure_private_dir(out_path.parent)
        pq.write_table(pa.Table.from_pylist(rows) if rows else pa.table({}), str(out_path))
        ensure_private_file(out_path)
    elif importlib.util.find_spec("duckdb") is not None and rows:
        import duckdb  # type: ignore[import-not-found]

        tmp = out_path.with_suffix(".tmp.jsonl")
        _write_private(tmp, ("\n".join(json.dumps(r) for r in rows) + "\n").encode("utf-8"))
        try:
            dconn = duckdb.connect()
            dconn.execute(f"COPY (SELECT * FROM read_json_auto('{str(tmp).replace(chr(39), chr(39)*2)}')) TO '{str(out_path).replace(chr(39), chr(39)*2)}' (FORMAT PARQUET)")
            dconn.close()
            ensure_private_file(out_path)
        finally:
            if tmp.exists():
                tmp.unlink()
    else:
        raise ParquetUnavailableError("Parquet export requires optional 'pyarrow' (pip install -e '.[parquet]') or 'duckdb'. Use csv or json without extras.")

    meta_path = out_path.with_suffix(out_path.suffix + ".meta.json")
    _write_private(meta_path, json.dumps(meta, indent=2).encode("utf-8"))
    meta["metadata_path"] = str(meta_path.resolve())
    return meta


def _window_totals(conn: sqlite3.Connection, start: str, end: str) -> dict[str, float | None]:
    tr = conn.execute("SELECT AVG(visitors) AS avg_vis, SUM(pageviews) AS pv FROM vw_daily_traffic WHERE date BETWEEN ? AND ? AND is_partial_day=0", (start, end)).fetchone()
    ref = conn.execute("SELECT SUM(signups) AS su, SUM(referred_signups) AS rf FROM vw_referral_funnel_daily WHERE date BETWEEN ? AND ?", (start, end)).fetchone()
    eng = conn.execute("SELECT AVG(dau_completions) AS dau, SUM(completions_count) AS comp FROM vw_daily_engagement WHERE date BETWEEN ? AND ?", (start, end)).fetchone()
    wau = conn.execute("SELECT COUNT(DISTINCT account_key) FROM fact_learner_daily_activity WHERE completions > 0 AND activity_date BETWEEN ? AND ?", (start, end)).fetchone()[0]
    su = float(ref["su"]) if ref and ref["su"] is not None else None
    rf = float(ref["rf"]) if ref and ref["rf"] is not None else None
    return {
        "pageviews": float(tr["pv"]) if tr and tr["pv"] is not None else None,
        "daily_avg_visitors": round(float(tr["avg_vis"]), 2) if tr and tr["avg_vis"] is not None else None,
        "signups": su,
        "referred_signups": rf,
        "referral_share": (rf / su) if su and su > 0 and rf is not None else None,
        "completions": float(eng["comp"]) if eng and eng["comp"] is not None else None,
        "wau": float(wau) if eng and eng["comp"] is not None else None,
    }


def build_weekly_digest(
    conn: sqlite3.Connection, cfg: AnalyticsConfig, *, week_end: str, audience: str = "shared", out_path: Path | None = None
) -> dict[str, Any]:
    end_d = date.fromisoformat(parse_utc_date(week_end) or week_end)
    start_d = end_d - timedelta(days=6)
    prev_end, prev_start = start_d - timedelta(days=1), start_d - timedelta(days=7)

    cur = _window_totals(conn, start_d.isoformat(), end_d.isoformat())
    prev = _window_totals(conn, prev_start.isoformat(), prev_end.isoformat())
    trailing = [_window_totals(conn, (start_d - timedelta(days=7 * i)).isoformat(), (start_d - timedelta(days=1 + 7 * (i - 1))).isoformat()) for i in range(1, 5)]

    anomalies: list[dict[str, Any]] = []
    for metric in ("pageviews", "daily_avg_visitors", "signups", "completions"):
        cv = cur.get(metric)
        hist = [w[metric] for w in trailing if w.get(metric) is not None]
        if cv is None or len(hist) < 3:
            continue
        med = statistics.median(hist)
        mad = statistics.median([abs(x - med) for x in hist])
        if mad == 0 and med > 0 and abs(cv - med) / med >= 0.40:
            anomalies.append({"metric": metric, "severity": "warn", "current": round(cv, 2), "baseline_median": round(med, 2), "robust_z": "flat_baseline"})
        elif mad > 0:
            rz = 0.6745 * (cv - med) / mad
            if abs(rz) >= 2.5:
                anomalies.append({"metric": metric, "severity": "high" if abs(rz) >= 4.0 else "warn", "current": round(cv, 2), "baseline_median": round(med, 2), "robust_z": round(rz, 2)})

    def fmt(v: float | None, pct: bool = False) -> str:
        if v is None:
            return "n/a"
        return f"{v * 100:.1f}%" if pct else (f"{v:.2f}" if isinstance(v, float) and not v.is_integer() else f"{int(round(v))}")

    def dlt(c: float | None, p: float | None, pct: bool = False) -> str:
        if c is None or p is None:
            return "n/a"
        return f"{(c - p) * 100:+.1f} pp" if pct else f"{c - p:+.1f}" + (f" ({(c - p) / abs(p) * 100:+.1f}%)" if p != 0 else "")

    labels = [
        ("pageviews", "Pageviews (complete days)", False),
        ("daily_avg_visitors", "Daily Avg Visitors (non-additive)", False),
        ("signups", "New Signups", False),
        ("referred_signups", "Referred Signups", False),
        ("referral_share", "Referral Share", True),
        ("completions", "Problem Completions", False),
        ("wau", "Weekly Active Learners (WAU)", False),
    ]
    cov = build_coverage(conn, cfg)
    lines = [
        "# DSA Studio Weekly Analytics Digest",
        "",
        f"- **Period:** {start_d} to {end_d} (UTC) | **Prior:** {prev_start} to {prev_end}",
        f"- **Metric Version:** {METRIC_VERSION} | **Data Through:** {cov['data_through'] or 'unavailable'}",
        f"- **Coverage:** `{cov['coverage_status']}`" + (f" — {cov['reason']}" if cov["reason"] else ""),
        f"- **Audience:** `{audience}`",
        "",
        "| Metric | Current | Prior | Delta |",
        "| --- | ---: | ---: | ---: |",
    ]
    for key, label, is_pct in labels:
        cv = cur[key]
        if audience == "shared" and key in ("signups", "referred_signups", "wau") and cv is not None and 0 < cv < cfg.min_group_size:
            lines.append(f"| {label} | <{cfg.min_group_size} (suppressed) | {fmt(prev[key], is_pct)} | suppressed |")
        else:
            lines.append(f"| {label} | {fmt(cv, is_pct)} | {fmt(prev[key], is_pct)} | {dlt(cv, prev[key], is_pct)} |")

    lines.extend(["", "## Anomaly Flags (vs Trailing 4 Weeks)", ""])
    lines.extend([f"- **[{a['severity']}] {a['metric']}:** {a['current']} vs median {a['baseline_median']} (z={a['robust_z']})" for a in anomalies] or ["- None flagged (or insufficient trailing history)."])

    topics = report_top_content(conn, cfg, by="topic", metric="completions", grain="month", date_from=start_d.isoformat(), date_to=end_d.isoformat(), limit=5, audience=audience)
    lines.extend(["", "## Top Topics", ""])
    lines.extend([f"- **{t['label']}** (`{t['key']}`): {'suppressed (<' + str(cfg.min_group_size) + ' learners)' if t.get('suppressed') else t['value']}" for t in topics["rows"]] or ["- No topic completions."])

    rel = report_reliability(conn, cfg, date_from=start_d.isoformat(), date_to=end_d.isoformat(), grain="month", audience=audience)
    lines.extend(["", "## Reliability Snapshot", ""])
    lines.extend([f"- **{r['metric']}** (`{r['source']}`): {r['value']} {r['unit']} ({r['aggregation']})" for r in rel["rows"][:6]] or ["- No reliability rows."])

    lines.extend([
        "", "## Explicit Gaps", "",
        "- Missing upstream sources: problem opens, study sessions, guest behavior, share link views, arcade activity, live billing (#108/#109).",
    ])
    md = "\n".join(lines) + "\n"
    if out_path is not None:
        _write_private(out_path, md.encode("utf-8"))
    return {"week_start": start_d.isoformat(), "week_end": end_d.isoformat(), "coverage_status": cov["coverage_status"], "anomalies": anomalies, "markdown": md, "output_path": str(out_path.resolve()) if out_path else None}
