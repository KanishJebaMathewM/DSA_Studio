# Data Contract, Source Inventory & Retention Rules (Phase 0)

Grounded directly in DSA Studio's `supabase/migrations/*.sql` and `src/lib/telemetry/*.ts`.

## 1. Canonical Fact Schema (`fact_daily_metrics`)

Primary key: **`(source, project, date, metric, supported_slice)`**

- All dates normalized to ISO **UTC** (`YYYY-MM-DD`); naive timestamps rejected unless column contract is explicitly UTC date (`day`).
- Upserts overwrite only when `excluded.collected_at >= existing.collected_at` (unless `--force`).
- Missing, skipped, partial, stale, conflicted, and failed sources are **never** coerced to `0`. Only a valid 0-row export yields `empty_true_zero`.
- **Snapshot conflict rule:** inside `BEGIN IMMEDIATE`, if `(dataset, snapshot_date, collected_at)` already exists with the *same* SHA-256 checksum, ingest is skipped as `duplicate_skipped`; if it exists with a *different* SHA-256 checksum (and not `--force`), ingest fails with `status = 'conflict'` and preserves prior healthy data.

## 2. Non-Additivity & Double-Counting Guardrails

- **Provider uniques (`visitors`, `repo_unique_viewers`, `repo_unique_cloners`):** kept at original grain. `vercel_analytics_traffic` non-`day` slices (`route`, `referrerHostname`, `deviceType`, `browserName`, `osName`, `country`) live under `source = 'vercel_window_28d'`, `grain = 'window_28d'`, `is_additive = 0` — never summed into daily site totals.
- **Core Web Vitals & durations (`*_p75`):** period summaries report median & max of daily p75 values, never sums.
- **Multi-topic catalog joins:** `catalog_problems.topics` (`;`-delimited) normalizes into `bridge_problem_topics`. Topic slices carry `is_additive = 0` so multi-topic problems cannot inflate site totals.
- **GitHub stars & forks:** snapshot diffs (`source = 'github'`, excluding `action = 'baseline'`) are segregated from live webhooks (`source = 'github_webhook'`).
- **Follow counts:** `profile_follows` and `studio_follows` lack `created_at` upstream; net deltas are derived by diffing dated snapshots sorted via `date.fromisoformat`.

## 3. Source Inventory

| Group | Datasets | Privacy & Key Caveats |
| --- | --- | --- |
| **Vercel** | `vercel_analytics_traffic`, `vercel_analytics_countries`, `vercel_analytics_events`, `vercel_speed_insights`, `vercel_deployments` | Rolling 28d traffic (top 100 + `Others`, incl. partial current UTC day) and 7d Speed Insights (Hobby limit). Drops `creator_username` and preview `url`. |
| **GitHub** | `github_repo`, `github_traffic_views`, `github_traffic_clones`, `github_traffic_referrers`, `github_traffic_paths`, `github_workflows`, `github_issues_prs`, `github_releases`, `github_release_assets`, `github_engagement_events`, `github_webhook_events` | Rolling 14d traffic retained locally. Drops `actor`, `author`, `login`, issue/PR free-text `title`, `html_url`; pseudonymizes `subject_id`. |
| **Product & Referrals** | `profiles`, `user_progress`, `site_signup_daily`, `referral_links`, `referral_visits_daily`, `referral_visits`, `referred_signups`, `referral_analytics`, `sheets`, `sheet_share_links`, `studio_cards`, `profile_follows`, `studio_follows`, `supabase_aggregates` | Immediately strips `notes`, `whiteboard`, `email`, `browser_id` (aggregates `referral_visits` in memory before staging/archival!), `token_hash`, sheet `title`/`description`/`tags`/`draft_content`/`published_content`, card `snapshot`/`slug`, `username`, `display_name`, `bio`, `avatar_url`, `github_url`. HMAC-hashes UUIDs into `acct_`/`ref_`/`sheet_`/`link_`/`gh_`. |
| **Catalog** | `catalog_topics`, `catalog_problems` | Public curated metadata only. |
| **Denied** | `auth.users`, `pro_subscriptions`, `pro_billing_events`, `pro_payments`, `pro_payment_adjustments`, `progress_operations`, `vercel_env_metadata` | Hard-blocked by `privacy.assert_dataset_allowed()`. |

## 4. Privacy & Small-Group Suppression (`--audience shared`)

- Threshold: `k = 5` (minimum enforced `>= 5`).
- **`top-content` suppresses by `distinct_learners`, NOT event count** — 1 learner completing 10 problems in a topic is suppressed (`distinct_learners = 1 < 5`).
- `traffic_window_slices` suppresses both `visitors` and `pageviews` whenever a slice's `visitors < 5`.
- Cohort/retention/referral reports suppress counts and rates when group size `0 < n < k`, and flag secondary-differencing risk if exactly one row in a result set is suppressed.
- Local store directory is `0700`; SQLite DB, SHA-256 snapshot archives, and exports are `0600`.

## 5. Dated Snapshot Retention Policy

| Tier | Age | Rule |
| --- | --- | --- |
| Hot | 0–35 days | Keep all daily sanitized snapshots. |
| Warm | 36–180 days | Keep Sunday UTC anchors. |
| Cold | 181–365 days | Keep 1st-of-month (or earliest available) anchor per month. |
| Expired | > 365 days | Prunable via `dsa-analytics snapshots prune --apply` (canonical `fact_daily_metrics` retained). |

## 6. Future Read-Replica Verification SQL (When Approved)

```sql
SHOW default_transaction_read_only;                                       -- must be: on
SELECT pg_is_in_recovery();                                               -- must be: true
SELECT has_table_privilege(current_user, 'public.user_progress', 'INSERT'); -- false
SELECT has_table_privilege(current_user, 'public.profiles', 'UPDATE');      -- false
SELECT has_table_privilege(current_user, 'auth.users', 'SELECT');           -- false
```
