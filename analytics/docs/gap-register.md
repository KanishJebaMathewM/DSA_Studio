# Phase 2 Gap Register & Pre-Production Checklist

Every metric in `src/dsa_analytics/catalog.py` carries exactly one Issue #200 label:

1. `available from approved data`
2. `requires more history`
3. `requires an upstream source we do not have`

## Explicit Gaps

| Area | Status | Reason |
| --- | --- | --- |
| Problem / topic opens | `requires an upstream source we do not have` | No backend open-event stream; Vercel routes are coarse 28d rollups. |
| Study sessions / Pomodoro duration | `requires an upstream source we do not have` | Runs client-side without backend telemetry. |
| Guest behavior & progress | `requires an upstream source we do not have` | Stored exclusively in browser `localStorage`. |
| Share link views / published sheet opens | `requires an upstream source we do not have` | `read_shared_sheet()` logs no view counters. |
| Arcade game activity | `requires an upstream source we do not have` | Client-side only; excluded from churn labels. |
| Live billing / MRR / refunds (#108/#109) | `requires an upstream source we do not have` | `pro_*` tables are explicitly denied pending live launch & approval. |
| Exact multi-day deduplicated unique visitors | `requires an upstream source we do not have` | Providers omit visitor IDs by privacy design. |
| Search / filter / visualizer events | `requires an upstream source we do not have` | No backend interaction telemetry exists. |
| Follow / unfollow daily delta history | `requires more history` | `profile_follows` and `studio_follows` lack `created_at`; requires daily snapshots going forward. |
| Vercel traffic > 28d / Speed Insights > 7d | `requires more history` | Rolling API windows; accumulate dated snapshots. |
| D30 cohorts, traffic forecasting & churn ML | `requires more history` | Gated until cohorts mature (`>= 30d`), traffic has `>= 28d`/`56d` complete UTC days, and churn has `>= 200` labeled active learners across a chronological split. |

## Pre-Production Verification Checklist

- [ ] Confirm target private repository and isolated export transfer mechanism with maintainers.
- [ ] Run `dsa-analytics doctor --require-salt` in the worker environment (zero Studio creds/DSNs/endpoints).
- [ ] If using a Postgres read replica, verify read-only role checks in `docs/data-contract.md` §6.
- [ ] Simulate worker disable, missing/corrupt feed, conflicting same-timestamp payload, and backfill replay; verify only analytics outputs are affected and no zeros replace missing feeds.
- [ ] Verify `git diff --name-only upstream/main` contains only `analytics/` and existing Studio checks pass untouched.
