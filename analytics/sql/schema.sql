-- schema.sql (v2.0.0)
-- Standalone SQLite warehouse: metadata/checkpoints, scrubbed staging, dims, canonical facts, views.

CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL,
    checksum TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS source_snapshots (
    snapshot_id TEXT PRIMARY KEY,
    source_name TEXT NOT NULL,
    dataset TEXT NOT NULL,
    snapshot_date TEXT NOT NULL CHECK (length(snapshot_date) = 10),
    collected_at TEXT NOT NULL,
    ingested_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN (
        'ok', 'partial', 'stale', 'skipped', 'unavailable', 'failed', 'conflict', 'empty_true_zero'
    )),
    row_count INTEGER NOT NULL CHECK (row_count >= 0),
    file_sha256 TEXT,
    archive_path TEXT,
    granularity TEXT NOT NULL,
    timezone_contract TEXT NOT NULL DEFAULT 'UTC',
    min_event_date TEXT,
    max_event_date TEXT,
    duplicate_rows_detected INTEGER NOT NULL DEFAULT 0,
    pii_columns_dropped INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_snaps_lookup
    ON source_snapshots (dataset, snapshot_date, collected_at);

CREATE TABLE IF NOT EXISTS ingestion_checkpoints (
    dataset TEXT PRIMARY KEY,
    source_name TEXT NOT NULL,
    last_successful_collected_at TEXT,
    last_successful_snapshot_date TEXT,
    last_successful_sha256 TEXT,
    last_attempt_at TEXT NOT NULL,
    last_status TEXT NOT NULL CHECK (last_status IN (
        'ok', 'partial', 'stale', 'skipped', 'unavailable', 'failed', 'conflict', 'empty_true_zero'
    )),
    paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1)),
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    retry_not_before TEXT,
    last_error_redacted TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS ingestion_runs (
    run_id TEXT PRIMARY KEY,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    mode TEXT NOT NULL CHECK (mode IN ('incremental', 'backfill')),
    source_dir TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('running', 'ok', 'partial', 'failed', 'conflict')),
    datasets_ok INTEGER NOT NULL DEFAULT 0,
    datasets_duplicate INTEGER NOT NULL DEFAULT 0,
    datasets_skipped INTEGER NOT NULL DEFAULT 0,
    datasets_failed INTEGER NOT NULL DEFAULT 0,
    datasets_conflict INTEGER NOT NULL DEFAULT 0,
    rows_ingested INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS snapshot_prune_log (
    prune_id INTEGER PRIMARY KEY AUTOINCREMENT,
    pruned_at TEXT NOT NULL,
    snapshot_id TEXT NOT NULL,
    dataset TEXT NOT NULL,
    snapshot_date TEXT NOT NULL,
    archive_path TEXT NOT NULL,
    retention_reason TEXT NOT NULL
);

-- Scrubbed, pseudonymized staging tables (zero PII, notes, whiteboard, browser_id, contents, or billing)
CREATE TABLE IF NOT EXISTS stg_vercel_daily (
    project_id TEXT NOT NULL, day TEXT NOT NULL, visitors INTEGER, pageviews INTEGER,
    window_start TEXT NOT NULL, window_end TEXT NOT NULL, is_partial_day INTEGER NOT NULL DEFAULT 0,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (project_id, day)
);
CREATE TABLE IF NOT EXISTS stg_vercel_slices (
    project_id TEXT NOT NULL, window_end_date TEXT NOT NULL, dimension TEXT NOT NULL, slice_value TEXT NOT NULL,
    visitors INTEGER, pageviews INTEGER, event_count INTEGER,
    window_start TEXT NOT NULL, window_end TEXT NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (project_id, window_end_date, dimension, slice_value)
);
CREATE TABLE IF NOT EXISTS stg_speed_insights (
    project_id TEXT NOT NULL, day TEXT NOT NULL, metric TEXT NOT NULL, aggregation TEXT NOT NULL,
    value REAL NOT NULL CHECK (value >= 0), unit TEXT NOT NULL, window_start TEXT, window_end TEXT,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (project_id, day, metric, aggregation)
);
CREATE TABLE IF NOT EXISTS stg_vercel_deployments (
    project_id TEXT NOT NULL, uid TEXT NOT NULL, target TEXT, state TEXT, created_day TEXT NOT NULL,
    build_duration_ms REAL, source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (project_id, uid)
);
CREATE TABLE IF NOT EXISTS stg_github_repo (
    repository TEXT NOT NULL, snapshot_date TEXT NOT NULL,
    stars INTEGER NOT NULL, forks INTEGER NOT NULL, watchers INTEGER NOT NULL, open_issues INTEGER NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (repository, snapshot_date)
);
CREATE TABLE IF NOT EXISTS stg_github_traffic (
    repository TEXT NOT NULL, metric TEXT NOT NULL CHECK (metric IN ('views', 'clones')), day TEXT NOT NULL,
    count INTEGER NOT NULL CHECK (count >= 0), uniques INTEGER NOT NULL CHECK (uniques >= 0 AND uniques <= count),
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (repository, metric, day)
);
CREATE TABLE IF NOT EXISTS stg_github_rollups (
    repository TEXT NOT NULL, window_end_date TEXT NOT NULL, kind TEXT NOT NULL, bucket_value TEXT NOT NULL,
    count INTEGER NOT NULL, uniques INTEGER NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (repository, window_end_date, kind, bucket_value)
);
CREATE TABLE IF NOT EXISTS stg_github_workflows (
    repository TEXT NOT NULL, run_id TEXT NOT NULL, name TEXT NOT NULL, status TEXT, conclusion TEXT,
    created_day TEXT NOT NULL, duration_ms REAL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (repository, run_id)
);
CREATE TABLE IF NOT EXISTS stg_github_issues_prs (
    repository TEXT NOT NULL, number INTEGER NOT NULL, kind TEXT NOT NULL, state TEXT,
    created_day TEXT NOT NULL, closed_day TEXT,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (repository, number)
);
CREATE TABLE IF NOT EXISTS stg_github_releases (
    repository TEXT NOT NULL, release_id TEXT NOT NULL, tag_name TEXT, draft INTEGER NOT NULL DEFAULT 0,
    published_day TEXT, source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (repository, release_id)
);
CREATE TABLE IF NOT EXISTS stg_github_release_assets (
    repository TEXT NOT NULL, snapshot_date TEXT NOT NULL, asset_id TEXT NOT NULL, downloads INTEGER NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (repository, snapshot_date, asset_id)
);
CREATE TABLE IF NOT EXISTS stg_github_engagement (
    repository TEXT NOT NULL, kind TEXT NOT NULL, subject_key TEXT NOT NULL, action TEXT NOT NULL,
    observed_at TEXT NOT NULL, observed_day TEXT NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (repository, kind, subject_key, observed_at)
);
CREATE TABLE IF NOT EXISTS stg_github_webhooks (
    delivery_id TEXT PRIMARY KEY, repository TEXT NOT NULL, kind TEXT NOT NULL, subject_key TEXT NOT NULL,
    action TEXT NOT NULL, event_day TEXT NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stg_signups_daily (
    day TEXT PRIMARY KEY, signups INTEGER NOT NULL, referred_signups INTEGER NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stg_referral_links (
    referral_key TEXT PRIMARY KEY, owner_key TEXT NOT NULL, created_day TEXT NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stg_referral_visits_daily (
    referral_key TEXT NOT NULL, visited_day TEXT NOT NULL, unique_browsers INTEGER NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (referral_key, visited_day)
);
CREATE TABLE IF NOT EXISTS stg_referred_signups (
    account_key TEXT PRIMARY KEY, referral_key TEXT NOT NULL, signed_up_day TEXT NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stg_referral_analytics (
    snapshot_date TEXT NOT NULL, referral_key TEXT NOT NULL, unique_browsers INTEGER NOT NULL, signups INTEGER NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (snapshot_date, referral_key)
);
CREATE TABLE IF NOT EXISTS stg_profiles (
    account_key TEXT PRIMARY KEY, signup_date TEXT NOT NULL,
    has_username INTEGER NOT NULL DEFAULT 0, has_bio INTEGER NOT NULL DEFAULT 0, has_github_url INTEGER NOT NULL DEFAULT 0,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stg_user_progress (
    account_key TEXT NOT NULL, problem_id TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0, bookmarked INTEGER NOT NULL DEFAULT 0, needs_revision INTEGER NOT NULL DEFAULT 0,
    completed_day TEXT, last_revised_day TEXT,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (account_key, problem_id)
);
CREATE TABLE IF NOT EXISTS stg_sheets (
    sheet_key TEXT PRIMARY KEY, owner_key TEXT NOT NULL, status TEXT NOT NULL,
    problem_count INTEGER, published_day TEXT, created_day TEXT NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stg_share_links (
    link_key TEXT PRIMARY KEY, sheet_key TEXT NOT NULL, is_active INTEGER NOT NULL, created_day TEXT NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stg_studio_cards (
    owner_key TEXT PRIMARY KEY, published INTEGER NOT NULL, saved_day TEXT NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stg_follow_snapshots (
    snapshot_date TEXT NOT NULL, follow_kind TEXT NOT NULL CHECK (follow_kind IN ('profile', 'studio_card')),
    total_edges INTEGER NOT NULL, distinct_followers INTEGER NOT NULL, distinct_targets INTEGER NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (snapshot_date, follow_kind)
);
CREATE TABLE IF NOT EXISTS stg_supabase_aggregates (
    snapshot_date TEXT NOT NULL, table_name TEXT NOT NULL, row_count INTEGER, status TEXT NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL,
    PRIMARY KEY (snapshot_date, table_name)
);
CREATE TABLE IF NOT EXISTS stg_catalog_topics (
    topic_slug TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, problem_count INTEGER NOT NULL,
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stg_catalog_problems (
    problem_id TEXT PRIMARY KEY, title TEXT NOT NULL, difficulty TEXT NOT NULL, platform TEXT NOT NULL,
    topics_raw TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '',
    source_snapshot_id TEXT NOT NULL, collected_at TEXT NOT NULL
);

-- Dimensions & Canonical Facts
CREATE TABLE IF NOT EXISTS dim_topics (
    topic_slug TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL,
    problem_count INTEGER NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS dim_problems (
    problem_id TEXT PRIMARY KEY, title TEXT NOT NULL, difficulty TEXT NOT NULL,
    platform TEXT NOT NULL, url TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bridge_problem_topics (
    problem_id TEXT NOT NULL, topic_slug TEXT NOT NULL,
    PRIMARY KEY (problem_id, topic_slug)
);

CREATE TABLE IF NOT EXISTS fact_daily_metrics (
    source TEXT NOT NULL,
    project TEXT NOT NULL,
    date TEXT NOT NULL CHECK (length(date) = 10),
    metric TEXT NOT NULL,
    supported_slice TEXT NOT NULL,
    value REAL,
    unit TEXT NOT NULL,
    grain TEXT NOT NULL CHECK (grain IN ('day', 'window_7d', 'window_14d', 'window_28d', 'snapshot')),
    is_additive INTEGER NOT NULL CHECK (is_additive IN (0, 1)),
    is_partial_day INTEGER NOT NULL DEFAULT 0 CHECK (is_partial_day IN (0, 1)),
    window_start TEXT,
    window_end TEXT,
    coverage_status TEXT NOT NULL,
    metric_version TEXT NOT NULL,
    transform_version TEXT NOT NULL,
    source_snapshot_id TEXT,
    collected_at TEXT NOT NULL,
    ingested_at TEXT NOT NULL,
    PRIMARY KEY (source, project, date, metric, supported_slice)
);
CREATE INDEX IF NOT EXISTS idx_fact_lookup ON fact_daily_metrics (metric, date, source, supported_slice);

CREATE TABLE IF NOT EXISTS fact_learner_daily_activity (
    account_key TEXT NOT NULL, activity_date TEXT NOT NULL,
    completions INTEGER NOT NULL DEFAULT 0, revisions INTEGER NOT NULL DEFAULT 0,
    distinct_topics_completed INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (account_key, activity_date)
);
CREATE INDEX IF NOT EXISTS idx_learner_day ON fact_learner_daily_activity (activity_date, account_key);

CREATE TABLE IF NOT EXISTS fact_cohort_retention (
    cohort_type TEXT NOT NULL CHECK (cohort_type IN ('signup', 'first_activity')),
    cohort_date TEXT NOT NULL, window_days INTEGER NOT NULL, as_of_date TEXT NOT NULL,
    cohort_size INTEGER NOT NULL, is_mature INTEGER NOT NULL,
    eligible_users INTEGER NOT NULL, retained_users INTEGER, retention_rate REAL,
    cumulative_retained_users INTEGER, cumulative_retention_rate REAL,
    PRIMARY KEY (cohort_type, cohort_date, window_days)
);

-- Reporting Views
CREATE VIEW IF NOT EXISTS vw_daily_traffic AS
SELECT date, project,
       MAX(CASE WHEN metric = 'visitors' THEN value END) AS visitors,
       MAX(CASE WHEN metric = 'pageviews' THEN value END) AS pageviews,
       MAX(is_partial_day) AS is_partial_day,
       MIN(coverage_status) AS coverage_status, MAX(collected_at) AS collected_at
FROM fact_daily_metrics
WHERE source = 'vercel' AND grain = 'day' AND supported_slice = 'all'
GROUP BY date, project;

CREATE VIEW IF NOT EXISTS vw_traffic_window_slices AS
SELECT date AS window_end_date, project, metric, supported_slice, value, is_additive,
       window_start, window_end, coverage_status, collected_at
FROM fact_daily_metrics
WHERE source = 'vercel_window_28d' AND grain = 'window_28d';

CREATE VIEW IF NOT EXISTS vw_referral_funnel_daily AS
SELECT date,
       MAX(CASE WHEN metric = 'signups' THEN value END) AS signups,
       MAX(CASE WHEN metric = 'referred_signups' THEN value END) AS referred_signups,
       MAX(CASE WHEN metric = 'organic_signups' THEN value END) AS organic_signups,
       MAX(CASE WHEN metric = 'referral_unique_browsers' THEN value END) AS referral_unique_browsers,
       MAX(CASE WHEN metric = 'new_referral_links' THEN value END) AS new_referral_links,
       MAX(collected_at) AS collected_at
FROM fact_daily_metrics
WHERE source = 'referrals' AND grain = 'day' AND supported_slice = 'all'
GROUP BY date;

CREATE VIEW IF NOT EXISTS vw_daily_engagement AS
SELECT date,
       MAX(CASE WHEN metric = 'dau_completions' THEN value END) AS dau_completions,
       MAX(CASE WHEN metric = 'dau_revisions' THEN value END) AS dau_revisions,
       MAX(CASE WHEN metric = 'completions_count' THEN value END) AS completions_count,
       MAX(CASE WHEN metric = 'revisions_count' THEN value END) AS revisions_count,
       MAX(CASE WHEN metric = 'catalog_unmatched_problem_count' THEN value END) AS catalog_unmatched_problem_count,
       MAX(collected_at) AS collected_at
FROM fact_daily_metrics
WHERE source = 'product' AND grain = 'day' AND supported_slice = 'all'
GROUP BY date;
