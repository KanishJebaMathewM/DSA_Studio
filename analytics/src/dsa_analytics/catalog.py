"""Metric catalog (v2.0.0) with exact Issue #200 Phase 2 gap labels."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Literal

from . import METRIC_VERSION

GapStatus = Literal[
    "available from approved data",
    "requires more history",
    "requires an upstream source we do not have",
]


@dataclass(frozen=True)
class MetricDef:
    name: str
    domain: str
    source: str
    grain: str
    is_additive: bool
    status: GapStatus
    note: str = ""
    metric_version: str = METRIC_VERSION


METRICS: tuple[MetricDef, ...] = (
    MetricDef("visitors", "traffic", "vercel", "day", False, "available from approved data", "Never sum daily uniques into multi-day uniques."),
    MetricDef("pageviews", "traffic", "vercel", "day", True, "available from approved data", "Partial UTC day excluded from forecasting."),
    MetricDef("window_visitors", "traffic", "vercel_window_28d", "window_28d", False, "available from approved data", "Never sum route/device/country uniques into site total."),
    MetricDef("window_pageviews", "traffic", "vercel_window_28d", "window_28d", False, "available from approved data", "Rolling 28d capped at 100 groups + Others."),
    MetricDef("vercel_traffic_gt_28d", "traffic", "vercel", "day", False, "requires more history", "Requires accumulating daily snapshots past 28d window."),
    MetricDef("exact_multiday_unique_visitors", "traffic", "none", "week", False, "requires an upstream source we do not have", "No visitor IDs emitted upstream."),
    MetricDef("signups", "referrals", "referrals", "day", True, "available from approved data"),
    MetricDef("referred_signups", "referrals", "referrals", "day", True, "available from approved data", "30d last-touch attribution; no browser_id."),
    MetricDef("organic_signups", "referrals", "referrals", "day", True, "available from approved data"),
    MetricDef("referral_unique_browsers", "referrals", "referrals", "day", False, "available from approved data", "Aggregated pre-staging; browser_id discarded."),
    MetricDef("signup_activation_7d", "engagement", "product", "cohort", False, "available from approved data", "Share of mature signup cohort with >=1 completion in 7d."),
    MetricDef("dau_completions", "engagement", "product", "day", False, "available from approved data"),
    MetricDef("wau_completions", "engagement", "product", "week", False, "available from approved data", "Rolling 7d distinct signed-in learners."),
    MetricDef("mau_completions", "engagement", "product", "month", False, "available from approved data", "Rolling 30d distinct signed-in learners."),
    MetricDef("stickiness_dau_mau", "engagement", "product", "day", False, "available from approved data", "DAU / rolling 30d MAU."),
    MetricDef("completions_count", "engagement", "product", "day", True, "available from approved data", "Excludes notes & whiteboard."),
    MetricDef("retention_d1", "retention", "product", "cohort", False, "available from approved data"),
    MetricDef("retention_d7", "retention", "product", "cohort", False, "available from approved data"),
    MetricDef("retention_d30", "retention", "product", "cohort", False, "requires more history", "Null for cohorts <30d old."),
    MetricDef("content_completions_by_topic", "content", "content", "day", False, "available from approved data", "Multi-topic join; shared mode suppresses by distinct learners."),
    MetricDef("catalog_unmatched_problem_count", "content", "product", "day", True, "available from approved data", "Completed IDs absent from dim_problems."),
    MetricDef("new_profiles", "community", "community", "day", True, "available from approved data", "PII columns dropped."),
    MetricDef("sheets_published", "community", "community", "day", True, "available from approved data", "Titles/descriptions/contents dropped."),
    MetricDef("sheet_share_links_created", "community", "community", "day", True, "available from approved data", "token_hash dropped."),
    MetricDef("profile_follows_daily_delta", "community", "community", "day", True, "requires more history", "Upstream lacks created_at; diff dated snapshots."),
    MetricDef("github_stars", "github", "github", "snapshot", False, "available from approved data"),
    MetricDef("repo_views", "github", "github", "day", True, "available from approved data", "14d rolling API retained locally."),
    MetricDef("star_snapshot_added", "github", "github", "day", True, "available from approved data", "Excludes baseline; separate from webhooks."),
    MetricDef("star_webhook_created", "github_webhook", "github_webhook", "day", True, "available from approved data", "Kept separate from snapshot diffs."),
    MetricDef("lcp_ms_p75", "reliability", "vercel_speed_insights", "day", False, "available from approved data", "7d Hobby window; non-additive p75."),
    MetricDef("speed_insights_gt_7d", "reliability", "vercel_speed_insights", "day", False, "requires more history", "Accumulate daily snapshots past 7d Hobby limit."),
    MetricDef("workflow_failure_rate", "reliability", "github_ci", "day", False, "available from approved data"),
    MetricDef("deployments_failed", "reliability", "vercel_deploy", "day", True, "available from approved data"),
    MetricDef("problem_opens", "content", "none", "day", True, "requires an upstream source we do not have", "No backend open-event telemetry."),
    MetricDef("study_sessions", "engagement", "none", "day", True, "requires an upstream source we do not have", "Focus timer is client-side only."),
    MetricDef("guest_behavior", "engagement", "none", "day", False, "requires an upstream source we do not have", "Guest progress lives in localStorage."),
    MetricDef("share_link_views", "community", "none", "day", True, "requires an upstream source we do not have", "read_shared_sheet() logs no views."),
    MetricDef("arcade_activity", "engagement", "none", "day", True, "requires an upstream source we do not have", "Client-side only; excluded from churn."),
    MetricDef("live_billing_mrr", "billing", "none", "day", False, "requires an upstream source we do not have", "pro_* billing tables blocked (#108/#109)."),
    MetricDef("traffic_forecast_ml", "ml", "vercel", "day", False, "requires more history", "Requires >=28d (7d) / >=56d (28d) complete UTC days."),
    MetricDef("learner_churn_model", "ml", "product", "cohort", False, "requires more history", "Requires >=200 labeled active learners & temporal split."),
)


def list_catalog(*, status: str | None = None, domain: str | None = None) -> list[dict[str, object]]:
    items = METRICS
    if status:
        items = tuple(m for m in items if m.status.lower() == status.strip().lower())
    if domain:
        items = tuple(m for m in items if m.domain.lower() == domain.strip().lower())
    return [asdict(m) for m in items]
