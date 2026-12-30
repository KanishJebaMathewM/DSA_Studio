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

The `ml` extra is only for fixture-based pipeline evaluation. Evaluate the synthetic logistic regression inactivity model with `churn-evaluate --as-of 2026-12-23 --horizon 28`; install optional `.[parquet]` for Parquet output (optional; requires separate local verification). The short traffic fixture intentionally yields unavailable forecasts.

## Scope and data integrity

- Versioned synthetic traffic, learning and operational snapshots; exact field allowlists and size limits.
- Learning snapshots are complete cumulative replacements with a fixed `from` date and a strictly advancing `through` date. Validate before writing, then commit the latest payload and its cutoff/digest together. Exact replays of any accepted version are no-ops; different content at the same cutoff, unseen older cutoffs or a changed window start are rejected. The latest accepted fixture is the only reportable snapshot; historical digests are retained for replay detection, not historical reporting. This local policy does not implement the approved private-transfer revision contract.
- SQLite daily facts, SHA-256 replay checkpoints, overlap conflict rejection and absent-versus-zero reporting.
- Weekly traffic aggregations, learning activation and D1/D7/D30 retention, engagement, content and public profile snapshots. Top-content counts require at least five distinct synthetic learners per topic; the inactivity heuristic describes previously active learners only.
- Daily GitHub/CI and LCP p75 snapshots; **never** sum percentiles into period percentiles.
- Same-weekday 7/28-day forecasting with rolling-origin comparison; separate experimental 14/28-day inactivity baseline evaluation.
- CSV, JSON and optional Parquet exports; no account-level score exports.
- Synthetic samples are illustrative. A `synthetic:true` flag does **not** prove the origin of data. Never put real user records in this public repository.

## Unresolved roadmap and operational gates

Approved source manifests, provenance and completeness verification, real coverage, source permissions, isolated data feeds, scheduler, retention/deletion enforcement, private storage and identity/network isolation tests remain **unimplemented and unverified**. Some metrics are unsupported without more upstream data; models are experimental. Weekly digests combine comparable traffic periods with cumulative learning reports. No real-data accuracy or deployment approval is claimed.

This branch does not alter Studio runtime code, migrations, CI, authentication or existing deployment. The existing Phase 0 documentation lives in [PR #229](https://github.com/KanishJebaMathewM/DSA_Studio/pull/229). This prototype is scoped to synthetic fixture execution only. [#293](https://github.com/KanishJebaMathewM/DSA_Studio/issues/293) tracks approved private collection and [#294](https://github.com/KanishJebaMathewM/DSA_Studio/issues/294) tracks measured offline baselines; neither is implemented here. The roadmap #200 stays open.
