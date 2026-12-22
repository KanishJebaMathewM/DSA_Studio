# DSA Analytics — public, synthetic-only prototype

**Experimental preview for upstream issue [#200](https://github.com/KanishJebaMathewM/DSA_Studio/issues/200). Not a production service and not an approved deployment.**

This subdirectory is a standalone Python CLI prototype. It has **no network adapters**, no Supabase database connections, no Studio credentials, no application endpoint calls, and no deployment or workflow wiring. It must never be deployed as part of DSA Studio. The parent issue requires the actual analytics job, its scheduler, compute, store, credentials and exports to live in a **separate private environment**. Publishing synthetic source code here does **not** satisfy that requirement.

## Run locally

From this directory, on Python 3.10+:

```sh
python -m pip install -e '.[test,ml]'
dsa-analytics --db analytics.sqlite ingest fixtures/traffic.json
dsa-analytics --db analytics.sqlite ingest-learning fixtures/learning.json
dsa-analytics --db analytics.sqlite catalog
dsa-analytics --db analytics.sqlite coverage --as-of 2026-12-23
dsa-analytics --db analytics.sqlite report growth --from 2026-12-01 --to 2026-12-03 --grain week
dsa-analytics --db analytics.sqlite learning activation --as-of 2026-12-23
dsa-analytics --db analytics.sqlite learning retention --as-of 2026-12-23
dsa-analytics --db analytics.sqlite operations --from 2026-12-01 --to 2026-12-03
dsa-analytics --db analytics.sqlite digest --as-of 2026-12-23
dsa-analytics --db analytics.sqlite forecast visitors --horizon 7
dsa-analytics --db analytics.sqlite export daily_traffic --format csv --output traffic.csv
python -m pytest -q
```

Install optional `.[ml]` to evaluate a synthetic logistic regression inactivity model with `churn-evaluate --as-of 2026-12-23 --horizon 28`; install optional `.[parquet]` for Parquet output (not validated in the original v5 local environment). The short traffic fixture intentionally yields unavailable forecasts.

## Scope and data integrity

- Versioned synthetic traffic, learning and operational snapshots; exact field allowlists and size limits.
- SQLite daily facts, SHA-256 replay checkpoints, overlap conflict rejection and absent-versus-zero reporting.
- Weekly traffic aggregations, learning activation and D1/D7/D30 retention, engagement, content and public profile snapshots.
- Daily GitHub/CI and LCP p75 snapshots; **never** sum percentiles into period percentiles.
- Same-weekday 7/28-day forecasting with rolling-origin comparison; separate experimental 14/28-day inactivity baseline evaluation.
- CSV, JSON and optional Parquet exports; no account-level score exports.
- Synthetic samples are illustrative. A `synthetic:true` flag does **not** prove the origin of data. Never put real user records in this public repository.

## Unresolved roadmap and operational gates

Approved source manifests, provenance and completeness verification, real coverage, source permissions, isolated data feeds, scheduler, retention/deletion enforcement, private storage and identity/network isolation tests remain **unimplemented and unverified**. Some metrics are unsupported without more upstream data; models are experimental. Weekly digests combine comparable traffic periods with cumulative learning reports. No real-data accuracy or deployment approval is claimed.

This branch does not alter Studio runtime code, migrations, CI, authentication or existing deployment. The existing Phase 0 documentation lives in [PR #229](https://github.com/KanishJebaMathewM/DSA_Studio/pull/229). Please confirm with maintainers before proposing this public-source preview for upstream merge. 
