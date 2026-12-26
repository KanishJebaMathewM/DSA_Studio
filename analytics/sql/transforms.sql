-- transforms.sql (transform_version: 2.0.0)
-- Versioned, idempotent SQL transformations populating dims and canonical daily facts.

-- 1. Catalog Dimensions
INSERT INTO dim_topics (topic_slug, title, category, problem_count, updated_at)
SELECT topic_slug, title, category, problem_count, collected_at FROM stg_catalog_topics WHERE 1 = 1
ON CONFLICT (topic_slug) DO UPDATE SET
    title = excluded.title, category = excluded.category,
    problem_count = excluded.problem_count, updated_at = excluded.updated_at
WHERE excluded.updated_at >= dim_topics.updated_at;

INSERT INTO dim_problems (problem_id, title, difficulty, platform, url, updated_at)
SELECT problem_id, title, difficulty, platform, url, collected_at FROM stg_catalog_problems WHERE 1 = 1
ON CONFLICT (problem_id) DO UPDATE SET
    title = excluded.title, difficulty = excluded.difficulty,
    platform = excluded.platform, url = excluded.url, updated_at = excluded.updated_at
WHERE excluded.updated_at >= dim_problems.updated_at;

-- 2. Vercel Daily Traffic & Segregated 28d Slices (non-additive uniques!)
INSERT INTO fact_daily_metrics
    (source, project, date, metric, supported_slice, value, unit, grain, is_additive, is_partial_day,
     window_start, window_end, coverage_status, metric_version, transform_version, source_snapshot_id, collected_at, ingested_at)
SELECT 'vercel', project_id, day, 'visitors', 'all', visitors, 'users', 'day', 0, is_partial_day,
       window_start, window_end, CASE WHEN is_partial_day = 1 THEN 'partial' ELSE 'ok' END,
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_vercel_daily WHERE visitors IS NOT NULL
UNION ALL
SELECT 'vercel', project_id, day, 'pageviews', 'all', pageviews, 'count', 'day', 1, is_partial_day,
       window_start, window_end, CASE WHEN is_partial_day = 1 THEN 'partial' ELSE 'ok' END,
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_vercel_daily WHERE pageviews IS NOT NULL
UNION ALL
SELECT 'vercel_window_28d', project_id, window_end_date, 'window_visitors', dimension || '=' || slice_value,
       visitors, 'users', 'window_28d', 0, 0, window_start, window_end, 'ok',
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_vercel_slices WHERE dimension <> 'eventName' AND visitors IS NOT NULL
UNION ALL
SELECT 'vercel_window_28d', project_id, window_end_date, 'window_pageviews', dimension || '=' || slice_value,
       pageviews, 'count', 'window_28d', 0, 0, window_start, window_end, 'ok',
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_vercel_slices WHERE dimension <> 'eventName' AND pageviews IS NOT NULL
UNION ALL
SELECT 'vercel_window_28d', project_id, window_end_date, 'window_custom_events', dimension || '=' || slice_value,
       event_count, 'count', 'window_28d', 0, 0, window_start, window_end, 'ok',
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_vercel_slices WHERE dimension = 'eventName' AND event_count IS NOT NULL
ON CONFLICT (source, project, date, metric, supported_slice) DO UPDATE SET
    value = excluded.value, is_partial_day = excluded.is_partial_day,
    window_start = excluded.window_start, window_end = excluded.window_end,
    coverage_status = excluded.coverage_status, source_snapshot_id = excluded.source_snapshot_id,
    collected_at = excluded.collected_at, ingested_at = excluded.ingested_at
WHERE excluded.collected_at >= fact_daily_metrics.collected_at;

-- 3. Referrals & Daily Signups (zero browser_id)
INSERT INTO fact_daily_metrics
    (source, project, date, metric, supported_slice, value, unit, grain, is_additive, is_partial_day,
     coverage_status, metric_version, transform_version, source_snapshot_id, collected_at, ingested_at)
SELECT 'referrals', :product_project, day, 'signups', 'all', signups, 'users', 'day', 1,
       CASE WHEN day = :collected_date THEN 1 ELSE 0 END,
       CASE WHEN day = :collected_date THEN 'partial' ELSE 'ok' END,
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_signups_daily WHERE 1 = 1
UNION ALL
SELECT 'referrals', :product_project, day, 'referred_signups', 'all', referred_signups, 'users', 'day', 1,
       CASE WHEN day = :collected_date THEN 1 ELSE 0 END,
       CASE WHEN day = :collected_date THEN 'partial' ELSE 'ok' END,
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_signups_daily WHERE 1 = 1
UNION ALL
SELECT 'referrals', :product_project, day, 'organic_signups', 'all', (signups - referred_signups), 'users', 'day', 1,
       CASE WHEN day = :collected_date THEN 1 ELSE 0 END,
       CASE WHEN day = :collected_date THEN 'partial' ELSE 'ok' END,
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_signups_daily WHERE 1 = 1
UNION ALL
SELECT 'referrals', :product_project, visited_day, 'referral_unique_browsers', 'all', SUM(unique_browsers), 'count', 'day', 0,
       0, 'ok', :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_referral_visits_daily GROUP BY visited_day
UNION ALL
SELECT 'referrals', :product_project, created_day, 'new_referral_links', 'all', COUNT(*), 'count', 'day', 1,
       0, 'ok', :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_referral_links GROUP BY created_day
ON CONFLICT (source, project, date, metric, supported_slice) DO UPDATE SET
    value = excluded.value, is_partial_day = excluded.is_partial_day,
    coverage_status = excluded.coverage_status, source_snapshot_id = excluded.source_snapshot_id,
    collected_at = excluded.collected_at, ingested_at = excluded.ingested_at
WHERE excluded.collected_at >= fact_daily_metrics.collected_at;

-- 4. Learner Daily Activity, Engagement, and D1/D7/D30 Cohort Retention
DELETE FROM fact_learner_daily_activity;

WITH all_events AS (
    SELECT account_key, completed_day AS activity_date, problem_id, 1 AS is_comp, 0 AS is_rev
    FROM stg_user_progress WHERE completed = 1 AND completed_day IS NOT NULL
    UNION ALL
    SELECT account_key, last_revised_day AS activity_date, problem_id, 0 AS is_comp, 1 AS is_rev
    FROM stg_user_progress WHERE last_revised_day IS NOT NULL
)
INSERT INTO fact_learner_daily_activity (account_key, activity_date, completions, revisions, distinct_topics_completed)
SELECT ae.account_key, ae.activity_date, SUM(ae.is_comp), SUM(ae.is_rev),
       COUNT(DISTINCT CASE WHEN ae.is_comp = 1 THEN bpt.topic_slug END)
FROM all_events ae
LEFT JOIN bridge_problem_topics bpt ON bpt.problem_id = ae.problem_id
GROUP BY ae.account_key, ae.activity_date;

INSERT INTO fact_daily_metrics
    (source, project, date, metric, supported_slice, value, unit, grain, is_additive, is_partial_day,
     coverage_status, metric_version, transform_version, source_snapshot_id, collected_at, ingested_at)
SELECT 'product', :product_project, activity_date, 'dau_completions', 'all',
       COUNT(DISTINCT CASE WHEN completions > 0 THEN account_key END), 'users', 'day', 0,
       CASE WHEN activity_date = :collected_date THEN 1 ELSE 0 END,
       CASE WHEN activity_date = :collected_date THEN 'partial' ELSE 'ok' END,
       :metric_version, :transform_version, :progress_snapshot_id, :progress_collected_at, :ingested_at
FROM fact_learner_daily_activity GROUP BY activity_date
UNION ALL
SELECT 'product', :product_project, activity_date, 'dau_revisions', 'all',
       COUNT(DISTINCT CASE WHEN revisions > 0 THEN account_key END), 'users', 'day', 0,
       0, 'ok', :metric_version, :transform_version, :progress_snapshot_id, :progress_collected_at, :ingested_at
FROM fact_learner_daily_activity GROUP BY activity_date
UNION ALL
SELECT 'product', :product_project, activity_date, 'completions_count', 'all', SUM(completions), 'count', 'day', 1,
       CASE WHEN activity_date = :collected_date THEN 1 ELSE 0 END,
       CASE WHEN activity_date = :collected_date THEN 'partial' ELSE 'ok' END,
       :metric_version, :transform_version, :progress_snapshot_id, :progress_collected_at, :ingested_at
FROM fact_learner_daily_activity GROUP BY activity_date
UNION ALL
SELECT 'product', :product_project, activity_date, 'revisions_count', 'all', SUM(revisions), 'count', 'day', 1,
       0, 'ok', :metric_version, :transform_version, :progress_snapshot_id, :progress_collected_at, :ingested_at
FROM fact_learner_daily_activity GROUP BY activity_date
UNION ALL
SELECT 'product', :product_project, up.completed_day, 'catalog_unmatched_problem_count', 'all', COUNT(*), 'count', 'day', 1,
       0, 'ok', :metric_version, :transform_version, MAX(up.source_snapshot_id), MAX(up.collected_at), :ingested_at
FROM stg_user_progress up LEFT JOIN dim_problems p ON p.problem_id = up.problem_id
WHERE up.completed = 1 AND up.completed_day IS NOT NULL AND p.problem_id IS NULL
GROUP BY up.completed_day
ON CONFLICT (source, project, date, metric, supported_slice) DO UPDATE SET
    value = excluded.value, is_partial_day = excluded.is_partial_day,
    coverage_status = excluded.coverage_status, source_snapshot_id = excluded.source_snapshot_id,
    collected_at = excluded.collected_at, ingested_at = excluded.ingested_at
WHERE excluded.collected_at >= fact_daily_metrics.collected_at;

DELETE FROM fact_cohort_retention;

WITH windows(window_days) AS (VALUES (1), (7), (30)),
cohorts AS (
    SELECT 'signup' AS cohort_type, account_key, signup_date AS cohort_date FROM stg_profiles
    UNION ALL
    SELECT 'first_activity' AS cohort_type, account_key, MIN(activity_date) AS cohort_date
    FROM fact_learner_daily_activity WHERE completions > 0 GROUP BY account_key
)
INSERT INTO fact_cohort_retention (
    cohort_type, cohort_date, window_days, as_of_date, cohort_size, is_mature,
    eligible_users, retained_users, retention_rate, cumulative_retained_users, cumulative_retention_rate
)
SELECT c.cohort_type, c.cohort_date, w.window_days, :as_of_date, COUNT(*),
       CASE WHEN date(c.cohort_date, '+' || w.window_days || ' days') <= :as_of_date THEN 1 ELSE 0 END,
       CASE WHEN date(c.cohort_date, '+' || w.window_days || ' days') <= :as_of_date THEN COUNT(*) ELSE 0 END,
       CASE WHEN date(c.cohort_date, '+' || w.window_days || ' days') <= :as_of_date THEN SUM(CASE WHEN EXISTS (
           SELECT 1 FROM fact_learner_daily_activity a
           WHERE a.account_key = c.account_key AND a.completions > 0
             AND a.activity_date = date(c.cohort_date, '+' || w.window_days || ' days')
       ) THEN 1 ELSE 0 END) ELSE NULL END,
       CASE WHEN date(c.cohort_date, '+' || w.window_days || ' days') <= :as_of_date THEN CAST(SUM(CASE WHEN EXISTS (
           SELECT 1 FROM fact_learner_daily_activity a
           WHERE a.account_key = c.account_key AND a.completions > 0
             AND a.activity_date = date(c.cohort_date, '+' || w.window_days || ' days')
       ) THEN 1 ELSE 0 END) AS REAL) / COUNT(*) ELSE NULL END,
       CASE WHEN date(c.cohort_date, '+' || w.window_days || ' days') <= :as_of_date THEN SUM(CASE WHEN EXISTS (
           SELECT 1 FROM fact_learner_daily_activity a
           WHERE a.account_key = c.account_key AND a.completions > 0
             AND a.activity_date > c.cohort_date
             AND a.activity_date <= date(c.cohort_date, '+' || w.window_days || ' days')
       ) THEN 1 ELSE 0 END) ELSE NULL END,
       CASE WHEN date(c.cohort_date, '+' || w.window_days || ' days') <= :as_of_date THEN CAST(SUM(CASE WHEN EXISTS (
           SELECT 1 FROM fact_learner_daily_activity a
           WHERE a.account_key = c.account_key AND a.completions > 0
             AND a.activity_date > c.cohort_date
             AND a.activity_date <= date(c.cohort_date, '+' || w.window_days || ' days')
       ) THEN 1 ELSE 0 END) AS REAL) / COUNT(*) ELSE NULL END
FROM cohorts c CROSS JOIN windows w
GROUP BY c.cohort_type, c.cohort_date, w.window_days;

-- 5. Content Usage (topic/difficulty/platform/problem — distinct learners stored for k-anonymity!)
INSERT INTO fact_daily_metrics
    (source, project, date, metric, supported_slice, value, unit, grain, is_additive, is_partial_day,
     coverage_status, metric_version, transform_version, source_snapshot_id, collected_at, ingested_at)
SELECT 'content', :product_project, up.completed_day, 'completions_count',
       'topic=' || COALESCE(bpt.topic_slug, 'unmapped'), COUNT(*), 'count', 'day', 0, 0, 'ok',
       :metric_version, :transform_version, MAX(up.source_snapshot_id), MAX(up.collected_at), :ingested_at
FROM stg_user_progress up LEFT JOIN bridge_problem_topics bpt ON bpt.problem_id = up.problem_id
WHERE up.completed = 1 AND up.completed_day IS NOT NULL GROUP BY up.completed_day, COALESCE(bpt.topic_slug, 'unmapped')
UNION ALL
SELECT 'content', :product_project, up.completed_day, 'active_learners',
       'topic=' || COALESCE(bpt.topic_slug, 'unmapped'), COUNT(DISTINCT up.account_key), 'users', 'day', 0, 0, 'ok',
       :metric_version, :transform_version, MAX(up.source_snapshot_id), MAX(up.collected_at), :ingested_at
FROM stg_user_progress up LEFT JOIN bridge_problem_topics bpt ON bpt.problem_id = up.problem_id
WHERE up.completed = 1 AND up.completed_day IS NOT NULL GROUP BY up.completed_day, COALESCE(bpt.topic_slug, 'unmapped')
UNION ALL
SELECT 'content', :product_project, up.completed_day, 'completions_count',
       'difficulty=' || COALESCE(p.difficulty, 'Unmapped'), COUNT(*), 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(up.source_snapshot_id), MAX(up.collected_at), :ingested_at
FROM stg_user_progress up LEFT JOIN dim_problems p ON p.problem_id = up.problem_id
WHERE up.completed = 1 AND up.completed_day IS NOT NULL GROUP BY up.completed_day, COALESCE(p.difficulty, 'Unmapped')
UNION ALL
SELECT 'content', :product_project, up.completed_day, 'active_learners',
       'difficulty=' || COALESCE(p.difficulty, 'Unmapped'), COUNT(DISTINCT up.account_key), 'users', 'day', 0, 0, 'ok',
       :metric_version, :transform_version, MAX(up.source_snapshot_id), MAX(up.collected_at), :ingested_at
FROM stg_user_progress up LEFT JOIN dim_problems p ON p.problem_id = up.problem_id
WHERE up.completed = 1 AND up.completed_day IS NOT NULL GROUP BY up.completed_day, COALESCE(p.difficulty, 'Unmapped')
UNION ALL
SELECT 'content', :product_project, up.completed_day, 'completions_count',
       'platform=' || COALESCE(p.platform, 'Unmapped'), COUNT(*), 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(up.source_snapshot_id), MAX(up.collected_at), :ingested_at
FROM stg_user_progress up LEFT JOIN dim_problems p ON p.problem_id = up.problem_id
WHERE up.completed = 1 AND up.completed_day IS NOT NULL GROUP BY up.completed_day, COALESCE(p.platform, 'Unmapped')
UNION ALL
SELECT 'content', :product_project, up.completed_day, 'active_learners',
       'platform=' || COALESCE(p.platform, 'Unmapped'), COUNT(DISTINCT up.account_key), 'users', 'day', 0, 0, 'ok',
       :metric_version, :transform_version, MAX(up.source_snapshot_id), MAX(up.collected_at), :ingested_at
FROM stg_user_progress up LEFT JOIN dim_problems p ON p.problem_id = up.problem_id
WHERE up.completed = 1 AND up.completed_day IS NOT NULL GROUP BY up.completed_day, COALESCE(p.platform, 'Unmapped')
UNION ALL
SELECT 'content', :product_project, up.completed_day, 'completions_count',
       'problem=' || up.problem_id, COUNT(*), 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(up.source_snapshot_id), MAX(up.collected_at), :ingested_at
FROM stg_user_progress up WHERE up.completed = 1 AND up.completed_day IS NOT NULL GROUP BY up.completed_day, up.problem_id
UNION ALL
SELECT 'content', :product_project, up.completed_day, 'active_learners',
       'problem=' || up.problem_id, COUNT(DISTINCT up.account_key), 'users', 'day', 0, 0, 'ok',
       :metric_version, :transform_version, MAX(up.source_snapshot_id), MAX(up.collected_at), :ingested_at
FROM stg_user_progress up WHERE up.completed = 1 AND up.completed_day IS NOT NULL GROUP BY up.completed_day, up.problem_id
ON CONFLICT (source, project, date, metric, supported_slice) DO UPDATE SET
    value = excluded.value, source_snapshot_id = excluded.source_snapshot_id,
    collected_at = excluded.collected_at, ingested_at = excluded.ingested_at
WHERE excluded.collected_at >= fact_daily_metrics.collected_at;

-- 6. Community & GitHub Growth (baseline excluded; webhooks segregated)
INSERT INTO fact_daily_metrics
    (source, project, date, metric, supported_slice, value, unit, grain, is_additive, is_partial_day,
     coverage_status, metric_version, transform_version, source_snapshot_id, collected_at, ingested_at)
SELECT 'community', :product_project, signup_date, 'new_profiles', 'all', COUNT(*), 'users', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_profiles GROUP BY signup_date
UNION ALL
SELECT 'community', :product_project, snapshot_date,
       CASE WHEN follow_kind = 'profile' THEN 'profile_follows_total' ELSE 'studio_card_follows_total' END,
       'all', total_edges, 'count', 'snapshot', 0, 0, 'ok',
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_follow_snapshots WHERE 1 = 1
UNION ALL
SELECT 'community', :product_project, published_day, 'sheets_published', 'all', COUNT(*), 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_sheets WHERE status = 'published' AND published_day IS NOT NULL GROUP BY published_day
UNION ALL
SELECT 'community', :product_project, created_day, 'sheet_share_links_created', 'all', COUNT(*), 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_share_links GROUP BY created_day
UNION ALL
SELECT 'github', repository, snapshot_date, 'github_stars', 'all', stars, 'count', 'snapshot', 0, 0, 'ok',
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_github_repo WHERE 1 = 1
UNION ALL
SELECT 'github', repository, snapshot_date, 'github_forks', 'all', forks, 'count', 'snapshot', 0, 0, 'ok',
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_github_repo WHERE 1 = 1
UNION ALL
SELECT 'github', repository, day, CASE WHEN metric = 'views' THEN 'repo_views' ELSE 'repo_clones' END,
       'all', count, 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_github_traffic WHERE 1 = 1
UNION ALL
SELECT 'github', repository, day, CASE WHEN metric = 'views' THEN 'repo_unique_viewers' ELSE 'repo_unique_cloners' END,
       'all', uniques, 'users', 'day', 0, 0, 'ok',
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_github_traffic WHERE 1 = 1
UNION ALL
SELECT 'github', repository, observed_day, kind || '_snapshot_' || action, 'all', COUNT(*), 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_github_engagement WHERE action IN ('added', 'removed') GROUP BY repository, observed_day, kind, action
UNION ALL
SELECT 'github_webhook', repository, event_day, kind || '_webhook_' || action, 'all', COUNT(*), 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_github_webhooks GROUP BY repository, event_day, kind, action
UNION ALL
SELECT 'github', repository, created_day, kind || 's_opened', 'all', COUNT(*), 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_github_issues_prs GROUP BY repository, created_day, kind
UNION ALL
SELECT 'github', repository, closed_day, kind || 's_closed', 'all', COUNT(*), 'count', 'day', 1, 0, 'ok',
       :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_github_issues_prs WHERE closed_day IS NOT NULL GROUP BY repository, closed_day, kind
UNION ALL
SELECT 'github', repository, snapshot_date, 'release_asset_downloads_total', 'all', SUM(downloads), 'downloads', 'snapshot', 0, 0, 'ok',
       :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_github_release_assets GROUP BY repository, snapshot_date
ON CONFLICT (source, project, date, metric, supported_slice) DO UPDATE SET
    value = excluded.value, source_snapshot_id = excluded.source_snapshot_id,
    collected_at = excluded.collected_at, ingested_at = excluded.ingested_at
WHERE excluded.collected_at >= fact_daily_metrics.collected_at;

-- 7. Reliability & Release Impact (p75 Core Web Vitals, deploy/CI failures, release markers)
INSERT INTO fact_daily_metrics
    (source, project, date, metric, supported_slice, value, unit, grain, is_additive, is_partial_day,
     window_start, window_end, coverage_status, metric_version, transform_version, source_snapshot_id, collected_at, ingested_at)
SELECT 'vercel_speed_insights', project_id, day, replace(metric, 'vercel.speed_insights.', '') || '_p75',
       'env=production', value, unit, 'day', 0, 0, window_start, window_end, 'ok',
       :metric_version, :transform_version, source_snapshot_id, collected_at, :ingested_at
FROM stg_speed_insights WHERE 1 = 1
UNION ALL
SELECT 'vercel_deploy', project_id, created_day, 'deployments_total', 'all', COUNT(*), 'count', 'day', 1, 0,
       NULL, NULL, 'ok', :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_vercel_deployments GROUP BY project_id, created_day
UNION ALL
SELECT 'vercel_deploy', project_id, created_day, 'deployments_failed', 'all',
       SUM(CASE WHEN upper(state) = 'ERROR' THEN 1 ELSE 0 END), 'count', 'day', 1, 0,
       NULL, NULL, 'ok', :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_vercel_deployments GROUP BY project_id, created_day
UNION ALL
SELECT 'github_ci', repository, created_day, 'workflow_runs_total', 'all', COUNT(*), 'count', 'day', 1, 0,
       NULL, NULL, 'ok', :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_github_workflows GROUP BY repository, created_day
UNION ALL
SELECT 'github_ci', repository, created_day, 'workflow_failure_rate', 'all',
       CASE WHEN SUM(CASE WHEN lower(status) = 'completed' THEN 1 ELSE 0 END) > 0
            THEN CAST(SUM(CASE WHEN lower(conclusion) IN ('failure', 'timed_out', 'startup_failure') THEN 1 ELSE 0 END) AS REAL)
                 / SUM(CASE WHEN lower(status) = 'completed' THEN 1 ELSE 0 END)
            ELSE NULL END,
       'ratio', 'day', 0, 0, NULL, NULL, 'ok',
       :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_github_workflows GROUP BY repository, created_day
UNION ALL
SELECT 'release_marker', repository, published_day, 'github_releases_published', 'all', COUNT(*), 'count', 'day', 1, 0,
       NULL, NULL, 'ok', :metric_version, :transform_version, MAX(source_snapshot_id), MAX(collected_at), :ingested_at
FROM stg_github_releases WHERE draft = 0 AND published_day IS NOT NULL GROUP BY repository, published_day
ON CONFLICT (source, project, date, metric, supported_slice) DO UPDATE SET
    value = excluded.value, window_start = excluded.window_start, window_end = excluded.window_end,
    source_snapshot_id = excluded.source_snapshot_id, collected_at = excluded.collected_at, ingested_at = excluded.ingested_at
WHERE excluded.collected_at >= fact_daily_metrics.collected_at;
