# DSA Studio Standalone Analytics Backend (Issue #200)

Isolated, offline Python + SQLite analytics worker, `dsa-analytics` CLI, safe export pipeline, weekly maintainer digest, and Phase 3 forecasting/churn evaluation scaffold.

Lives strictly inside `analytics/` with zero JS/TS files and zero edits to DSA Studio's app code, migrations, builds, or CI workflows. Ready to move into a separate private repository as-is once maintainers confirm the target repo and isolated export path.

## What Works Today (Zero Mandatory Dependencies)

- **Isolation & privacy guards:** refuses Studio credentials (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `VERCEL_TOKEN`, `RAZORPAY_*`), primary Supabase DSNs, Studio API endpoints, and in-repo store paths; drops `notes`, `whiteboard`, `email`, `browser_id`, `token_hash`, sheet contents, card snapshots, usernames, `actor`, and blocks `auth.users` / `pro_*` / `vercel_env_metadata`; HMAC-SHA256 pseudonymizes IDs; enforces `0700` dirs / `0600` files.
- **Idempotent, conflict-safe ingestion:** declarative loader covering all 29 approved DSA Studio CSV/JSON datasets (directly compatible with `scripts/sync-telemetry.mjs --dry-run` output!). Computes SHA-256 checksums and checks conflicts **inside `BEGIN IMMEDIATE`** write transactions so concurrent/conflicting payloads sharing a timestamp fail loudly instead of silently overwriting. Pauses/backs off broken feeds without zeroing prior good data.
- **Reports & metrics:** traffic (segregating `window_28d` slices from daily totals), referrals, **DAU / WAU / MAU / stickiness**, **7-day signup activation**, **D1/D7/D30 cohort retention** (right-censoring safe), content rankings (**small-group suppression counts distinct learners, not events**), public profile/follower snapshot deltas (sorted by parsed date), GitHub growth (webhooks separated from snapshot diffs; `baseline` excluded), and Speed Insights p75 / CI / release markers.
- **Exports & digest:** formula-injection-safe CSV (+ `.meta.json` sidecar), JSON with full metadata envelope, optional Parquet (`pyarrow`/`duckdb`; fails honestly with exit code `2` if absent), and Markdown weekly digest with WoW deltas + MAD baseline anomaly flags.
- **Phase 3 ML scaffolds:** separate `visitors`/`pageviews` rolling-origin backtests (same-weekday baseline vs damped additive Holt-Winters 7d) and learner churn (`churn_28d`/`churn_14d` with separate `new_user_non_activation`, chronological split + full horizon leakage gap, precision/recall/lift/Brier/AUC, skipped release on small samples).

> **Honest scope note:** No live Supabase/Vercel/GitHub fetcher runs in this package. Feed it approved local CSV/JSON snapshot directories (for example from `scripts/sync-telemetry.mjs --dry-run` or a separately provisioned read-only replica dump).

## Quick Start

```bash
cd analytics
export DSA_ANALYTICS_STORE_DIR=/tmp/dsa-analytics-demo
export DSA_ANALYTICS_PSEUDO_SALT=local-demo-salt-replace-in-prod

# Zero-dep demo using synthetic data (contains planted PII canaries to verify scrubbing)
PYTHONPATH=src python3 -m dsa_analytics seed-demo --out-dir /tmp/dsa-demo-in --days 65
PYTHONPATH=src python3 -m dsa_analytics doctor
PYTHONPATH=src python3 -m dsa_analytics ingest --source-dir /tmp/dsa-demo-in --snapshot-date 2026-12-22
PYTHONPATH=src python3 -m dsa_analytics coverage
PYTHONPATH=src python3 -m dsa_analytics catalog
PYTHONPATH=src python3 -m dsa_analytics report growth --from 2026-11-01 --to 2026-12-22 --grain week
PYTHONPATH=src python3 -m dsa_analytics report retention --cohort signup --window 1,7,30
PYTHONPATH=src python3 -m dsa_analytics report top-content --by topic --metric completions --grain week --audience shared
PYTHONPATH=src python3 -m dsa_analytics export daily_traffic --format csv --out /tmp/dsa-analytics-demo/daily_traffic.csv
PYTHONPATH=src python3 -m dsa_analytics forecast traffic --horizon 7,28
PYTHONPATH=src python3 -m dsa_analytics churn evaluate --horizon 28
PYTHONPATH=src python3 -m dsa_analytics digest --week-end 2026-12-22
```

### Real Catalog Compatibility Test (from repo root)

```bash
node --experimental-strip-types scripts/sync-telemetry.mjs --dry-run --out-dir /tmp/dsa-real-dry-run
PYTHONPATH=analytics/src DSA_ANALYTICS_STORE_DIR=/tmp/dsa-real-store DSA_ANALYTICS_PSEUDO_SALT=local-test-salt-16ch \
  python3 -m dsa_analytics ingest --source-dir /tmp/dsa-real-dry-run --snapshot-date 2026-12-22
```

### Clean-Environment Testing

Zero-dependency (stdlib `unittest`):

```bash
cd analytics
PYTHONPATH=src python3 -m unittest discover -s tests -v
```

With `pytest` (optional `[dev]` extra):

```bash
cd analytics
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/pytest -v
```

## Documentation

- [Data Contract, Source Inventory & Retention Rules](docs/data-contract.md)
- [Phase 2 Gap Register & Pre-Production Checklist](docs/gap-register.md)

## Disclosure

Developed with AI engineering assistance (code, SQL, tests, and documentation), grounded directly in DSA Studio's repository migrations and telemetry collectors.
