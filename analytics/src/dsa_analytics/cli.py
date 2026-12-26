"""Command-line interface for `dsa-analytics`."""

from __future__ import annotations

import argparse
import importlib.util
import json
from pathlib import Path
import sys
from typing import Any, Sequence

from .analytics import build_coverage, report_community, report_growth, report_reliability, report_retention, report_top_content
from .catalog import list_catalog
from .config import IsolationViolationError, load_config, verify_isolation
from .db import open_warehouse
from .evaluation import evaluate_churn, forecast_traffic
from .fixtures import generate_demo_export
from .ingest import ingest_directory, prune_snapshots
from .outputs import ParquetUnavailableError, build_weekly_digest, export_dataset


def _table(rows: Sequence[dict[str, Any]], cols: Sequence[str] | None = None) -> str:
    if not rows:
        return "(no rows)"
    cs = list(cols) if cols else list(rows[0].keys())
    widths = {c: max([len(c), *(len("" if r.get(c) is None else str(r.get(c))) for r in rows)]) for c in cs}
    out = [" | ".join(c.ljust(widths[c]) for c in cs), "-+-".join("-" * widths[c] for c in cs)]
    out.extend(" | ".join(("" if r.get(c) is None else str(r.get(c))).ljust(widths[c]) for c in cs) for r in rows)
    return "\n".join(out)


def _emit(payload: dict[str, Any], fmt: str, *, cols: Sequence[str] | None = None) -> None:
    if fmt == "json":
        print(json.dumps(payload, indent=2))
        return
    print(f"# {payload.get('report')} (metric_version={payload.get('metric_version')}) | data_through={payload.get('data_through')} | status={payload.get('coverage_status')}")
    if payload.get("reason"):
        print(f"reason: {payload['reason']}")
    print(_table(payload.get("rows", []), cols))
    for note in payload.get("notes", []):
        print(f"note: {note}")


def _ints(raw: str) -> tuple[int, ...]:
    vals = [int(p.strip()) for p in raw.split(",") if p.strip()]
    if not vals or any(v <= 0 for v in vals):
        raise ValueError("Expected comma-separated positive integers.")
    return tuple(vals)


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="dsa-analytics", description="Standalone analytics worker & CLI for DSA Studio (#200).")
    p.add_argument("--store-dir")
    sub = p.add_subparsers(dest="cmd", required=True)

    pc = sub.add_parser("catalog", help="Show metric catalog and Phase 2 gap labels.")
    pc.add_argument("--status")
    pc.add_argument("--domain")
    pc.add_argument("--format", choices=("table", "json"), default="table")

    pd = sub.add_parser("doctor", help="Check isolation, salt, store path, and optional Parquet engines.")
    pd.add_argument("--require-salt", action="store_true")

    pi = sub.add_parser("ingest", help="Ingest approved isolated CSV/JSON export directory.")
    pi.add_argument("--source-dir", required=True)
    pi.add_argument("--snapshot-date")
    pi.add_argument("--datasets")
    pi.add_argument("--backfill", action="store_true")
    pi.add_argument("--force", action="store_true")

    pv = sub.add_parser("coverage", help="Per-dataset freshness, missing-day, and conflict audit.")
    pv.add_argument("--source")
    pv.add_argument("--as-of")
    pv.add_argument("--format", choices=("table", "json"), default="table")

    pr = sub.add_parser("report", help="Run queryable analytics reports.")
    rs = pr.add_subparsers(dest="rep", required=True)

    pg = rs.add_parser("growth")
    pg.add_argument("--from", dest="date_from", required=True)
    pg.add_argument("--to", dest="date_to", required=True)
    pg.add_argument("--grain", choices=("day", "week", "month"), default="week")
    pg.add_argument("--audience", choices=("restricted", "shared"), default="restricted")
    pg.add_argument("--format", choices=("table", "json"), default="table")

    prt = rs.add_parser("retention")
    prt.add_argument("--cohort", choices=("signup", "first_activity"), default="signup")
    prt.add_argument("--window", default="1,7,30")
    prt.add_argument("--from", dest="date_from")
    prt.add_argument("--to", dest="date_to")
    prt.add_argument("--audience", choices=("restricted", "shared"), default="restricted")
    prt.add_argument("--format", choices=("table", "json"), default="table")

    ptc = rs.add_parser("top-content")
    ptc.add_argument("--by", choices=("topic", "difficulty", "platform", "problem"), default="topic")
    ptc.add_argument("--metric", choices=("completions", "learners"), default="completions")
    ptc.add_argument("--grain", choices=("day", "week", "month"), default="week")
    ptc.add_argument("--from", dest="date_from")
    ptc.add_argument("--to", dest="date_to")
    ptc.add_argument("--limit", type=int, default=20)
    ptc.add_argument("--audience", choices=("restricted", "shared"), default="restricted")
    ptc.add_argument("--format", choices=("table", "json"), default="table")

    for name in ("community", "reliability"):
        pe = rs.add_parser(name)
        pe.add_argument("--from", dest="date_from")
        pe.add_argument("--to", dest="date_to")
        pe.add_argument("--grain", choices=("day", "week", "month"), default="week")
        pe.add_argument("--audience", choices=("restricted", "shared"), default="restricted")
        pe.add_argument("--format", choices=("table", "json"), default="table")

    px = sub.add_parser("export", help="Export CSV, JSON, or optional Parquet.")
    px.add_argument("dataset")
    px.add_argument("--format", dest="fmt", choices=("csv", "json", "parquet"), required=True)
    px.add_argument("--out")
    px.add_argument("--from", dest="date_from")
    px.add_argument("--to", dest="date_to")
    px.add_argument("--audience", choices=("restricted", "shared"), default="restricted")

    pf = sub.add_parser("forecast", help="Phase 3 traffic forecasting scaffold.")
    pf.add_subparsers(dest="fc_target", required=True).add_parser("traffic").add_argument("--horizon", default="7,28")
    pf.add_argument("--as-of", dest="as_of_date")

    pch = sub.add_parser("churn", help="Phase 3 learner churn evaluation scaffold.")
    chp = pch.add_subparsers(dest="ch_cmd", required=True).add_parser("evaluate")
    chp.add_argument("--horizon", type=int, choices=(14, 28), default=28)
    chp.add_argument("--as-of", dest="as_of_date")

    pdg = sub.add_parser("digest", help="Weekly maintainer Markdown digest.")
    pdg.add_argument("--week-end", required=True)
    pdg.add_argument("--audience", choices=("restricted", "shared"), default="shared")
    pdg.add_argument("--out")

    psn = sub.add_parser("snapshots", help="List or prune archived raw snapshots.")
    ss = psn.add_subparsers(dest="sn_cmd", required=True)
    ss.add_parser("list")
    ss.add_parser("prune").add_argument("--apply", action="store_true")

    psd = sub.add_parser("seed-demo", help="Generate synthetic privacy-safe demo export dir.")
    psd.add_argument("--out-dir", required=True)
    psd.add_argument("--end-date", default="2026-12-22")
    psd.add_argument("--days", type=int, default=65)
    return p


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        cfg = load_config(store_dir_override=args.store_dir)
    except IsolationViolationError as exc:
        print(str(exc), file=sys.stderr)
        return 2

    if args.cmd == "catalog":
        items = list_catalog(status=args.status, domain=args.domain)
        print(json.dumps({"count": len(items), "metrics": items}, indent=2) if args.format == "json" else _table(items, ("name", "domain", "source", "grain", "is_additive", "status")))
        return 0

    if args.cmd == "doctor":
        violations = verify_isolation(cfg, require_salt=args.require_salt)
        info = {
            "status": "ok" if not violations else "violation",
            "store_dir": str(cfg.store_dir),
            "db_exists": cfg.db_path.exists(),
            "salt_configured": bool(cfg.pseudo_salt and len(cfg.pseudo_salt) >= 16),
            "parquet_engine": "pyarrow" if importlib.util.find_spec("pyarrow") else ("duckdb" if importlib.util.find_spec("duckdb") else "none (install .[parquet])"),
            "violations": violations,
        }
        print(json.dumps(info, indent=2))
        return 0 if not violations else 2

    if args.cmd == "seed-demo":
        out = generate_demo_export(Path(args.out_dir), end_date=args.end_date, days=args.days)
        print(json.dumps({"status": "ok", "out_dir": str(out.resolve())}, indent=2))
        return 0

    conn = open_warehouse(cfg)
    try:
        if args.cmd == "ingest":
            ds = {d.strip() for d in args.datasets.split(",") if d.strip()} if args.datasets else None
            res = ingest_directory(conn, cfg, Path(args.source_dir), snapshot_date=args.snapshot_date, datasets_filter=ds, mode="backfill" if args.backfill else "incremental", force=args.force)
            print(json.dumps(res, indent=2))
            return 0 if res["status"] in ("ok", "partial") else 1
        if args.cmd == "coverage":
            _emit(build_coverage(conn, cfg, source_filter=args.source, as_of=args.as_of), args.format, cols=("dataset", "source", "coverage_status", "date_min", "date_max", "row_count_latest_ok", "missing_days_count", "freshness_lag_hours"))
            return 0
        if args.cmd == "report":
            if args.rep == "growth":
                _emit(report_growth(conn, cfg, date_from=args.date_from, date_to=args.date_to, grain=args.grain, audience=args.audience), args.format)
            elif args.rep == "retention":
                _emit(report_retention(conn, cfg, cohort_type=args.cohort, windows=_ints(args.window), date_from=args.date_from, date_to=args.date_to, audience=args.audience), args.format)
            elif args.rep == "top-content":
                _emit(report_top_content(conn, cfg, by=args.by, metric=args.metric, grain=args.grain, date_from=args.date_from, date_to=args.date_to, limit=args.limit, audience=args.audience), args.format)
            elif args.rep == "community":
                _emit(report_community(conn, cfg, date_from=args.date_from, date_to=args.date_to, grain=args.grain, audience=args.audience), args.format)
            else:
                _emit(report_reliability(conn, cfg, date_from=args.date_from, date_to=args.date_to, grain=args.grain, audience=args.audience), args.format)
            return 0
        if args.cmd == "export":
            out_path = Path(args.out) if args.out else (cfg.exports_dir / f"{args.dataset}.{args.fmt}")
            print(json.dumps(export_dataset(conn, cfg, args.dataset, fmt=args.fmt, out_path=out_path, date_from=args.date_from, date_to=args.date_to, audience=args.audience), indent=2))
            return 0
        if args.cmd == "forecast":
            print(json.dumps(forecast_traffic(conn, horizons=_ints(args.horizon), as_of_date=args.as_of_date), indent=2))
            return 0
        if args.cmd == "churn":
            print(json.dumps(evaluate_churn(conn, horizon_days=args.horizon, as_of_date=args.as_of_date), indent=2))
            return 0
        if args.cmd == "digest":
            dig = build_weekly_digest(conn, cfg, week_end=args.week_end, audience=args.audience, out_path=Path(args.out) if args.out else None)
            print(json.dumps({"status": "ok", "output_path": dig["output_path"], "anomalies": len(dig["anomalies"])}, indent=2) if args.out else dig["markdown"])
            return 0
        if args.cmd == "snapshots":
            if args.sn_cmd == "list":
                rows = [dict(r) for r in conn.execute("SELECT snapshot_id, dataset, snapshot_date, status, row_count, file_sha256 FROM source_snapshots ORDER BY snapshot_date DESC").fetchall()]
                print(json.dumps({"count": len(rows), "snapshots": rows}, indent=2))
            else:
                print(json.dumps(prune_snapshots(conn, dry_run=not args.apply), indent=2))
            return 0
        return 1
    except (IsolationViolationError, ParquetUnavailableError) as exc:
        print(json.dumps({"error": type(exc).__name__, "message": str(exc)}, indent=2), file=sys.stderr)
        return 2
    except (FileNotFoundError, ValueError) as exc:
        print(json.dumps({"error": type(exc).__name__, "message": str(exc)}, indent=2), file=sys.stderr)
        return 1
    finally:
        conn.close()
