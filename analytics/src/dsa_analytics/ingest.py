"""Declarative ingestion engine with transactional SHA-256 conflict detection & snapshot retention."""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
import csv
import hashlib
import json
import os
from pathlib import Path
import sqlite3
from typing import Any, Callable, Mapping
import uuid

from . import METRIC_VERSION, TRANSFORM_VERSION
from .config import AnalyticsConfig, assert_isolated, ensure_private_dir, ensure_private_file
from .db import split_sql_statements, utc_now_iso, write_tx
from .privacy import assert_dataset_allowed, parse_utc_date, parse_utc_timestamp, pseudonymize, redact_secrets, scrub_row


class SnapshotConflictError(RuntimeError):
    """Raised when the same (dataset, snapshot_date, collected_at) carries a different SHA-256."""


def _i(v: Any, d: int | None = None) -> int | None:
    if v in (None, ""):
        return d
    return (1 if v else 0) if isinstance(v, bool) else int(float(str(v).strip()))


def _f(v: Any, d: float | None = None) -> float | None:
    return d if v in (None, "") else float(str(v).strip())


def _b(v: Any) -> int:
    if isinstance(v, (bool, int, float)):
        return int(bool(v))
    return 1 if str(v or "").strip().lower() in ("true", "t", "1", "yes", "y") else 0


def _iso(v: Any) -> str | None:
    dt = parse_utc_timestamp(v, allow_naive_utc=False)
    return dt.replace(microsecond=0).isoformat() if dt else None


def _day(v: Any) -> str | None:
    return parse_utc_date(v)


def _s(v: Any, d: str = "") -> str:
    return d if v is None else str(v).strip()


@dataclass(frozen=True)
class Spec:
    source: str
    granularity: str
    date_field: str | None = None
    dedup_keys: tuple[str, ...] = ()
    expected_window_days: int | None = None


SPECS: dict[str, Spec] = {
    "vercel_analytics_traffic": Spec("vercel", "day_and_window_28d", "value", ("window_start", "window_end", "dimension", "value"), 28),
    "vercel_analytics_countries": Spec("vercel", "window_28d", "window_end", ("window_start", "window_end", "dimension", "value"), 28),
    "vercel_analytics_events": Spec("vercel", "window_28d", "window_end", ("window_start", "window_end", "dimension", "value"), 28),
    "vercel_speed_insights": Spec("vercel_speed_insights", "day", "bucket_start", ("bucket_start", "metric", "aggregation"), 7),
    "vercel_deployments": Spec("vercel_deploy", "event", "created_at", ("uid",)),
    "github_repo": Spec("github", "snapshot", "updated_at", ("full_name",)),
    "github_traffic_views": Spec("github", "day", "day", ("day",), 14),
    "github_traffic_clones": Spec("github", "day", "day", ("day",), 14),
    "github_traffic_referrers": Spec("github", "window_14d", None, ("referrer",), 14),
    "github_traffic_paths": Spec("github", "window_14d", None, ("path",), 14),
    "github_workflows": Spec("github_ci", "event", "created_at", ("id",)),
    "github_issues_prs": Spec("github", "event", "created_at", ("number",)),
    "github_releases": Spec("release_marker", "event", "published_at", ("id",)),
    "github_release_assets": Spec("github", "snapshot", None, ("id",)),
    "github_engagement_events": Spec("github", "event", "observed_at", ("kind", "subject_id", "observed_at")),
    "github_webhook_events": Spec("github_webhook", "event", "received_at", ("delivery_id",)),
    "site_signup_daily": Spec("referrals", "day", "day", ("day",)),
    "referral_links": Spec("referrals", "event", "created_at", ("code",)),
    "referral_visits_daily": Spec("referrals", "day", "visited_day", ("code", "visited_day")),
    "referral_visits": Spec("referrals", "event", "visited_at", ("code", "browser_id")),
    "referred_signups": Spec("referrals", "event", "signed_up_at", ("user_id",)),
    "referral_analytics": Spec("referrals", "snapshot", None, ("code",)),
    "profiles": Spec("product", "snapshot", "created_at", ("id",)),
    "user_progress": Spec("product", "snapshot", "completed_at", ("user_id", "problem_id")),
    "sheets": Spec("community", "snapshot", "created_at", ("id",)),
    "sheet_share_links": Spec("community", "snapshot", "created_at", ("id",)),
    "studio_cards": Spec("community", "snapshot", "saved_at", ("owner_id",)),
    "profile_follows": Spec("community", "snapshot", None, ("follower", "target")),
    "studio_follows": Spec("community", "snapshot", None, ("follower", "target")),
    "supabase_aggregates": Spec("supabase", "snapshot", "checked_at", ("table_name",)),
    "catalog_topics": Spec("catalog", "snapshot", None, ("slug",)),
    "catalog_problems": Spec("catalog", "snapshot", None, ("id",)),
}


def _upsert_rows(conn: sqlite3.Connection, table: str, cols: tuple[str, ...], pk_cols: tuple[str, ...], values: list[tuple[Any, ...]], *, force: bool) -> int:
    if not values:
        return 0
    placeholders = ",".join("?" for _ in cols)
    updates = ",".join(f"{c}=excluded.{c}" for c in cols if c not in pk_cols)
    guard = "" if force else f" WHERE excluded.collected_at >= {table}.collected_at"
    sql = (
        f"INSERT INTO {table} ({','.join(cols)}) VALUES ({placeholders}) "
        f"ON CONFLICT ({','.join(pk_cols)}) DO UPDATE SET {updates}{guard}"
    )
    conn.executemany(sql, values)
    return len(values)


def _derive_sheet_count(row: Mapping[str, Any]) -> int | None:
    if row.get("problem_count") not in (None, ""):
        return _i(row["problem_count"])
    pub = row.get("published_content")
    if isinstance(pub, str) and pub.strip().startswith("{"):
        try:
            pub = json.loads(pub)
        except json.JSONDecodeError:
            return None
    if isinstance(pub, dict) and isinstance(pub.get("problemIds"), list):
        return len(pub["problemIds"])
    return None


def _sanitize_rows(dataset: str, raw_rows: list[dict[str, Any]], salt: str) -> tuple[list[dict[str, Any]], int]:
    """Strip PII/free text and HMAC-hash identifiers BEFORE archival or staging."""
    dropped_names: set[str] = set()
    clean_rows: list[dict[str, Any]] = []

    if dataset == "referral_visits":
        # Aggregate immediately in memory so browser_id NEVER hits disk or SQLite.
        agg: Counter[tuple[str, str]] = Counter()
        for raw in raw_rows:
            rkey = pseudonymize(raw["code"], salt, namespace="referral") if raw.get("code") else None
            d = _day(raw.get("visited_at"))
            if rkey and d:
                agg[(rkey, d)] += 1
            dropped_names.add("browser_id")
        return [{"referral_key": k, "visited_day": d, "unique_browsers": c} for (k, d), c in sorted(agg.items())], len(dropped_names)

    for raw in raw_rows:
        pcount = _derive_sheet_count(raw) if dataset == "sheets" else None
        has_u = int(bool(_s(raw.get("username")))) if dataset == "profiles" else 0
        has_b = int(bool(_s(raw.get("bio")))) if dataset == "profiles" else 0
        has_g = int(bool(_s(raw.get("github_url")))) if dataset == "profiles" else 0

        clean, dropped = scrub_row(dataset, raw)
        dropped_names.update(dropped)

        if dataset == "sheets":
            clean["problem_count"] = pcount
            if clean.get("id"):
                clean["sheet_key"] = pseudonymize(clean.pop("id"), salt, namespace="sheet")
            if clean.get("owner_id"):
                clean["owner_key"] = pseudonymize(clean.pop("owner_id"), salt, namespace="account")
        elif dataset == "profiles":
            clean.update({"has_username": has_u, "has_bio": has_b, "has_github_url": has_g})
            if clean.get("id"):
                clean["account_key"] = pseudonymize(clean.pop("id"), salt, namespace="account")
        elif dataset == "user_progress" and clean.get("user_id"):
            clean["account_key"] = pseudonymize(clean.pop("user_id"), salt, namespace="account")
        elif dataset == "referral_links":
            if clean.get("code"):
                clean["referral_key"] = pseudonymize(clean.pop("code"), salt, namespace="referral")
            if clean.get("owner_id"):
                clean["owner_key"] = pseudonymize(clean.pop("owner_id"), salt, namespace="account")
        elif dataset == "referral_visits_daily" and clean.get("code"):
            clean["referral_key"] = pseudonymize(clean.pop("code"), salt, namespace="referral")
        elif dataset == "referred_signups":
            if clean.get("user_id"):
                clean["account_key"] = pseudonymize(clean.pop("user_id"), salt, namespace="account")
            if clean.get("code"):
                clean["referral_key"] = pseudonymize(clean.pop("code"), salt, namespace="referral")
        elif dataset == "referral_analytics":
            if clean.get("code"):
                clean["referral_key"] = pseudonymize(clean.pop("code"), salt, namespace="referral")
            if "owner_id" in clean:
                clean.pop("owner_id", None)
                dropped_names.add("owner_id")
        elif dataset == "sheet_share_links":
            if clean.get("id"):
                clean["link_key"] = pseudonymize(clean.pop("id"), salt, namespace="link")
            if clean.get("sheet_id"):
                clean["sheet_key"] = pseudonymize(clean.pop("sheet_id"), salt, namespace="sheet")
        elif dataset == "studio_cards":
            if clean.get("owner_id"):
                clean["owner_key"] = pseudonymize(clean.pop("owner_id"), salt, namespace="account")
            if "slug" in clean:
                clean.pop("slug", None)
                dropped_names.add("slug")
        elif dataset in ("profile_follows", "studio_follows"):
            if clean.get("follower"):
                clean["follower_key"] = pseudonymize(clean.pop("follower"), salt, namespace="account")
            if clean.get("target"):
                clean["target_key"] = pseudonymize(clean.pop("target"), salt, namespace="account")
        elif dataset in ("github_engagement_events", "github_webhook_events") and clean.get("subject_id"):
            clean["subject_key"] = pseudonymize(clean.pop("subject_id"), salt, namespace="github")

        clean_rows.append(clean)
    return clean_rows, len(dropped_names)


def _stage_dataset(
    conn: sqlite3.Connection,
    cfg: AnalyticsConfig,
    dataset: str,
    rows: list[dict[str, Any]],
    sid: str,
    snap_date: str,
    col_at: str,
    *,
    force: bool,
) -> int:
    """Declarative staging dispatcher covering all 29 datasets."""
    col_date = _day(col_at) or snap_date
    meta = (sid, col_at)

    # Special multi-table / aggregate datasets
    if dataset == "vercel_analytics_traffic":
        daily, slices = [], []
        for r in rows:
            dim = _s(r.get("dimension"))
            ws = _iso(r.get("window_start")) or f"{col_date}T00:00:00+00:00"
            we = _iso(r.get("window_end")) or col_at
            wed = _day(we) or col_date
            if dim == "day":
                d = _day(r.get("value"))
                if d:
                    daily.append((cfg.vercel_project_id, d, _i(r.get("visitors")), _i(r.get("pageviews")), ws, we, 1 if d == wed else 0, *meta))
            elif dim in ("route", "referrerHostname", "deviceType", "browserName", "osName"):
                slices.append((cfg.vercel_project_id, wed, dim, _s(r.get("value"), "Others") or "Others", _i(r.get("visitors")), _i(r.get("pageviews")), None, ws, we, *meta))
        n1 = _upsert_rows(conn, "stg_vercel_daily", ("project_id", "day", "visitors", "pageviews", "window_start", "window_end", "is_partial_day", "source_snapshot_id", "collected_at"), ("project_id", "day"), daily, force=force)
        n2 = _upsert_rows(conn, "stg_vercel_slices", ("project_id", "window_end_date", "dimension", "slice_value", "visitors", "pageviews", "event_count", "window_start", "window_end", "source_snapshot_id", "collected_at"), ("project_id", "window_end_date", "dimension", "slice_value"), slices, force=force)
        return n1 + n2

    if dataset in ("profile_follows", "studio_follows"):
        kind = "profile" if dataset == "profile_follows" else "studio_card"
        edges = {(r["follower_key"], r["target_key"]) for r in rows if r.get("follower_key") and r.get("target_key")}
        return _upsert_rows(
            conn, "stg_follow_snapshots",
            ("snapshot_date", "follow_kind", "total_edges", "distinct_followers", "distinct_targets", "source_snapshot_id", "collected_at"),
            ("snapshot_date", "follow_kind"),
            [(snap_date, kind, len(edges), len({a for a, _ in edges}), len({b for _, b in edges}), *meta)],
            force=force,
        )

    # Declarative mapping: dataset -> (table, cols, pk_cols, row_builder)
    builders: dict[str, tuple[str, tuple[str, ...], tuple[str, ...], Callable[[dict[str, Any]], tuple[Any, ...] | None]]] = {
        "vercel_analytics_countries": (
            "stg_vercel_slices",
            ("project_id", "window_end_date", "dimension", "slice_value", "visitors", "pageviews", "event_count", "window_start", "window_end", "source_snapshot_id", "collected_at"),
            ("project_id", "window_end_date", "dimension", "slice_value"),
            lambda r: (cfg.vercel_project_id, _day(r.get("window_end")) or col_date, "country", _s(r.get("value"), "Others") or "Others", _i(r.get("visitors")), _i(r.get("pageviews")), _i(r.get("event_count")), _iso(r.get("window_start")) or f"{col_date}T00:00:00+00:00", _iso(r.get("window_end")) or col_at, *meta),
        ),
        "vercel_analytics_events": (
            "stg_vercel_slices",
            ("project_id", "window_end_date", "dimension", "slice_value", "visitors", "pageviews", "event_count", "window_start", "window_end", "source_snapshot_id", "collected_at"),
            ("project_id", "window_end_date", "dimension", "slice_value"),
            lambda r: (cfg.vercel_project_id, _day(r.get("window_end")) or col_date, "eventName", _s(r.get("value"), "Others") or "Others", _i(r.get("visitors")), _i(r.get("pageviews")), _i(r.get("event_count")), _iso(r.get("window_start")) or f"{col_date}T00:00:00+00:00", _iso(r.get("window_end")) or col_at, *meta),
        ),
        "vercel_speed_insights": (
            "stg_speed_insights",
            ("project_id", "day", "metric", "aggregation", "value", "unit", "window_start", "window_end", "source_snapshot_id", "collected_at"),
            ("project_id", "day", "metric", "aggregation"),
            lambda r: (cfg.vercel_project_id, _day(r.get("bucket_start")), _s(r.get("metric")), _s(r.get("aggregation"), "p75"), _f(r.get("value")), _s(r.get("unit"), "ms"), _iso(r.get("window_start")), _iso(r.get("window_end")), *meta) if _day(r.get("bucket_start")) and _f(r.get("value")) is not None else None,
        ),
        "vercel_deployments": (
            "stg_vercel_deployments",
            ("project_id", "uid", "target", "state", "created_day", "build_duration_ms", "source_snapshot_id", "collected_at"),
            ("project_id", "uid"),
            lambda r: (_s(r.get("project_id"), cfg.vercel_project_id) or cfg.vercel_project_id, _s(r.get("uid")), _s(r.get("target")), _s(r.get("state")), _day(r.get("created_at")), _f(r.get("build_duration_ms")), *meta) if _s(r.get("uid")) and _day(r.get("created_at")) else None,
        ),
        "github_repo": (
            "stg_github_repo",
            ("repository", "snapshot_date", "stars", "forks", "watchers", "open_issues", "source_snapshot_id", "collected_at"),
            ("repository", "snapshot_date"),
            lambda r: (_s(r.get("full_name"), cfg.github_repository) or cfg.github_repository, snap_date, _i(r.get("stars"), 0), _i(r.get("forks"), 0), _i(r.get("watchers"), 0), _i(r.get("open_issues"), 0), *meta),
        ),
        "github_traffic_views": (
            "stg_github_traffic",
            ("repository", "metric", "day", "count", "uniques", "source_snapshot_id", "collected_at"),
            ("repository", "metric", "day"),
            lambda r: (cfg.github_repository, "views", _day(r.get("day")), _i(r.get("count"), 0), min(_i(r.get("count"), 0) or 0, _i(r.get("uniques"), 0) or 0), *meta) if _day(r.get("day")) else None,
        ),
        "github_traffic_clones": (
            "stg_github_traffic",
            ("repository", "metric", "day", "count", "uniques", "source_snapshot_id", "collected_at"),
            ("repository", "metric", "day"),
            lambda r: (cfg.github_repository, "clones", _day(r.get("day")), _i(r.get("count"), 0), min(_i(r.get("count"), 0) or 0, _i(r.get("uniques"), 0) or 0), *meta) if _day(r.get("day")) else None,
        ),
        "github_traffic_referrers": (
            "stg_github_rollups",
            ("repository", "window_end_date", "kind", "bucket_value", "count", "uniques", "source_snapshot_id", "collected_at"),
            ("repository", "window_end_date", "kind", "bucket_value"),
            lambda r: (cfg.github_repository, snap_date, "referrer", _s(r.get("referrer")), _i(r.get("count"), 0), min(_i(r.get("count"), 0) or 0, _i(r.get("uniques"), 0) or 0), *meta) if _s(r.get("referrer")) else None,
        ),
        "github_traffic_paths": (
            "stg_github_rollups",
            ("repository", "window_end_date", "kind", "bucket_value", "count", "uniques", "source_snapshot_id", "collected_at"),
            ("repository", "window_end_date", "kind", "bucket_value"),
            lambda r: (cfg.github_repository, snap_date, "path", _s(r.get("path")), _i(r.get("count"), 0), min(_i(r.get("count"), 0) or 0, _i(r.get("uniques"), 0) or 0), *meta) if _s(r.get("path")) else None,
        ),
        "github_workflows": (
            "stg_github_workflows",
            ("repository", "run_id", "name", "status", "conclusion", "created_day", "duration_ms", "source_snapshot_id", "collected_at"),
            ("repository", "run_id"),
            lambda r: (cfg.github_repository, _s(r.get("id")), _s(r.get("name"), "unknown"), _s(r.get("status")), _s(r.get("conclusion")), _day(r.get("created_at")), _f(r.get("duration_ms")), *meta) if _s(r.get("id")) and _day(r.get("created_at")) else None,
        ),
        "github_issues_prs": (
            "stg_github_issues_prs",
            ("repository", "number", "kind", "state", "created_day", "closed_day", "source_snapshot_id", "collected_at"),
            ("repository", "number"),
            lambda r: (cfg.github_repository, _i(r.get("number")), _s(r.get("kind"), "issue"), _s(r.get("state"), "open"), _day(r.get("created_at")), _day(r.get("closed_at")), *meta) if _i(r.get("number")) is not None and _day(r.get("created_at")) else None,
        ),
        "github_releases": (
            "stg_github_releases",
            ("repository", "release_id", "tag_name", "draft", "published_day", "source_snapshot_id", "collected_at"),
            ("repository", "release_id"),
            lambda r: (cfg.github_repository, _s(r.get("id")), _s(r.get("tag_name")), _b(r.get("draft")), _day(r.get("published_at")), *meta) if _s(r.get("id")) else None,
        ),
        "github_release_assets": (
            "stg_github_release_assets",
            ("repository", "snapshot_date", "asset_id", "downloads", "source_snapshot_id", "collected_at"),
            ("repository", "snapshot_date", "asset_id"),
            lambda r: (cfg.github_repository, snap_date, _s(r.get("id")), _i(r.get("downloads"), 0), *meta) if _s(r.get("id")) else None,
        ),
        "github_engagement_events": (
            "stg_github_engagement",
            ("repository", "kind", "subject_key", "action", "observed_at", "observed_day", "source_snapshot_id", "collected_at"),
            ("repository", "kind", "subject_key", "observed_at"),
            lambda r: (_s(r.get("repository"), cfg.github_repository), _s(r.get("kind"), "star"), _s(r.get("subject_key")), _s(r.get("action"), "baseline"), _iso(r.get("observed_at")), _day(r.get("observed_at")), *meta) if _s(r.get("subject_key")) and _iso(r.get("observed_at")) else None,
        ),
        "github_webhook_events": (
            "stg_github_webhooks",
            ("delivery_id", "repository", "kind", "subject_key", "action", "event_day", "source_snapshot_id", "collected_at"),
            ("delivery_id",),
            lambda r: (_s(r.get("delivery_id")), _s(r.get("repository"), cfg.github_repository), _s(r.get("kind"), "star"), _s(r.get("subject_key")), _s(r.get("action"), "created"), _day(r.get("received_at")) or col_date, *meta) if _s(r.get("delivery_id")) and _s(r.get("subject_key")) else None,
        ),
        "site_signup_daily": (
            "stg_signups_daily",
            ("day", "signups", "referred_signups", "source_snapshot_id", "collected_at"),
            ("day",),
            lambda r: (_day(r.get("day")), _i(r.get("signups"), 0), min(_i(r.get("signups"), 0) or 0, _i(r.get("referred_signups"), 0) or 0), *meta) if _day(r.get("day")) else None,
        ),
        "referral_links": (
            "stg_referral_links",
            ("referral_key", "owner_key", "created_day", "source_snapshot_id", "collected_at"),
            ("referral_key",),
            lambda r: (_s(r.get("referral_key")), _s(r.get("owner_key")), _day(r.get("created_at")), *meta) if _s(r.get("referral_key")) and _s(r.get("owner_key")) and _day(r.get("created_at")) else None,
        ),
        "referral_visits_daily": (
            "stg_referral_visits_daily",
            ("referral_key", "visited_day", "unique_browsers", "source_snapshot_id", "collected_at"),
            ("referral_key", "visited_day"),
            lambda r: (_s(r.get("referral_key")), _day(r.get("visited_day")), _i(r.get("unique_browsers"), 0), *meta) if _s(r.get("referral_key")) and _day(r.get("visited_day")) else None,
        ),
        "referral_visits": (
            "stg_referral_visits_daily",
            ("referral_key", "visited_day", "unique_browsers", "source_snapshot_id", "collected_at"),
            ("referral_key", "visited_day"),
            lambda r: (_s(r.get("referral_key")), _day(r.get("visited_day")), _i(r.get("unique_browsers"), 0), *meta) if _s(r.get("referral_key")) and _day(r.get("visited_day")) else None,
        ),
        "referred_signups": (
            "stg_referred_signups",
            ("account_key", "referral_key", "signed_up_day", "source_snapshot_id", "collected_at"),
            ("account_key",),
            lambda r: (_s(r.get("account_key")), _s(r.get("referral_key")), _day(r.get("signed_up_at")), *meta) if _s(r.get("account_key")) and _s(r.get("referral_key")) and _day(r.get("signed_up_at")) else None,
        ),
        "referral_analytics": (
            "stg_referral_analytics",
            ("snapshot_date", "referral_key", "unique_browsers", "signups", "source_snapshot_id", "collected_at"),
            ("snapshot_date", "referral_key"),
            lambda r: (snap_date, _s(r.get("referral_key")), _i(r.get("unique_browsers"), 0), _i(r.get("signups"), 0), *meta) if _s(r.get("referral_key")) else None,
        ),
        "profiles": (
            "stg_profiles",
            ("account_key", "signup_date", "has_username", "has_bio", "has_github_url", "source_snapshot_id", "collected_at"),
            ("account_key",),
            lambda r: (_s(r.get("account_key")), _day(r.get("created_at")), _b(r.get("has_username")), _b(r.get("has_bio")), _b(r.get("has_github_url")), *meta) if _s(r.get("account_key")) and _day(r.get("created_at")) else None,
        ),
        "user_progress": (
            "stg_user_progress",
            ("account_key", "problem_id", "completed", "bookmarked", "needs_revision", "completed_day", "last_revised_day", "source_snapshot_id", "collected_at"),
            ("account_key", "problem_id"),
            lambda r: (_s(r.get("account_key")), _s(r.get("problem_id")), _b(r.get("completed")), _b(r.get("bookmarked")), _b(r.get("needs_revision")), _day(r.get("completed_at")), _day(r.get("last_revised_at")), *meta) if _s(r.get("account_key")) and _s(r.get("problem_id")) else None,
        ),
        "sheets": (
            "stg_sheets",
            ("sheet_key", "owner_key", "status", "problem_count", "published_day", "created_day", "source_snapshot_id", "collected_at"),
            ("sheet_key",),
            lambda r: (_s(r.get("sheet_key")), _s(r.get("owner_key")), _s(r.get("status"), "draft") if _s(r.get("status")) in ("draft", "published") else "draft", _i(r.get("problem_count")), _day(r.get("published_at")), _day(r.get("created_at")), *meta) if _s(r.get("sheet_key")) and _s(r.get("owner_key")) and _day(r.get("created_at")) else None,
        ),
        "sheet_share_links": (
            "stg_share_links",
            ("link_key", "sheet_key", "is_active", "created_day", "source_snapshot_id", "collected_at"),
            ("link_key",),
            lambda r: (_s(r.get("link_key")), _s(r.get("sheet_key")), 1 if not _iso(r.get("revoked_at")) and (not _iso(r.get("expires_at")) or (_iso(r.get("expires_at")) or "") > col_at) else 0, _day(r.get("created_at")), *meta) if _s(r.get("link_key")) and _s(r.get("sheet_key")) and _day(r.get("created_at")) else None,
        ),
        "studio_cards": (
            "stg_studio_cards",
            ("owner_key", "published", "saved_day", "source_snapshot_id", "collected_at"),
            ("owner_key",),
            lambda r: (_s(r.get("owner_key")), _b(r.get("published")), _day(r.get("saved_at")), *meta) if _s(r.get("owner_key")) and _day(r.get("saved_at")) else None,
        ),
        "supabase_aggregates": (
            "stg_supabase_aggregates",
            ("snapshot_date", "table_name", "row_count", "status", "source_snapshot_id", "collected_at"),
            ("snapshot_date", "table_name"),
            lambda r: (snap_date, _s(r.get("table_name")), _i(r.get("row_count")), _s(r.get("status"), "ok"), *meta) if _s(r.get("table_name")) else None,
        ),
        "catalog_topics": (
            "stg_catalog_topics",
            ("topic_slug", "title", "category", "problem_count", "source_snapshot_id", "collected_at"),
            ("topic_slug",),
            lambda r: (_s(r.get("slug") or r.get("id")), _s(r.get("title")), _s(r.get("category"), "standard"), _i(r.get("problem_count"), 0), *meta) if _s(r.get("slug") or r.get("id")) else None,
        ),
        "catalog_problems": (
            "stg_catalog_problems",
            ("problem_id", "title", "difficulty", "platform", "topics_raw", "url", "source_snapshot_id", "collected_at"),
            ("problem_id",),
            lambda r: (_s(r.get("id")), _s(r.get("title")), _s(r.get("difficulty"), "Unverified"), _s(r.get("platform"), "Unknown"), _s(r.get("topics")), _s(r.get("url")), *meta) if _s(r.get("id")) else None,
        ),
    }
    table, cols, pk, builder = builders[dataset]
    vals = [t for r in rows if (t := builder(r)) is not None]
    return _upsert_rows(conn, table, cols, pk, vals, force=force)


def _read_rows(path: Path) -> list[dict[str, Any]]:
    if path.suffix.lower() == ".csv":
        with path.open("r", encoding="utf-8", newline="") as fh:
            reader = csv.DictReader(fh)
            return [{k: ("" if v is None else v) for k, v in row.items() if k is not None} for row in reader] if reader.fieldnames else []
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, dict) and isinstance(data.get("rows"), list):
        data = data["rows"]
    if not isinstance(data, list) or not all(isinstance(x, dict) for x in data):
        raise ValueError(f"Expected JSON array of objects in {path.name}.")
    return list(data)


def _write_archive(cfg: AnalyticsConfig, dataset: str, snap_date: str, sid: str, rows: list[dict[str, Any]]) -> tuple[Path, str]:
    payload = ("\n".join(json.dumps(r, sort_keys=True, ensure_ascii=True) for r in rows) + ("\n" if rows else "")).encode("utf-8")
    target = ensure_private_dir(cfg.snapshots_dir / dataset / snap_date) / f"{sid}.jsonl"
    fd = os.open(str(target), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, payload)
    finally:
        os.close(fd)
    ensure_private_file(target)
    return target, hashlib.sha256(payload).hexdigest()


def _run_transforms(conn: sqlite3.Connection, cfg: AnalyticsConfig, *, col_at: str, snap_date: str, force: bool) -> None:
    """Rebuild bridge_problem_topics and execute versioned transforms.sql."""
    prog = conn.execute(
        "SELECT snapshot_id, collected_at FROM source_snapshots WHERE dataset='user_progress' AND status IN ('ok','empty_true_zero') ORDER BY collected_at DESC LIMIT 1"
    ).fetchone()
    params = {
        "metric_version": METRIC_VERSION,
        "transform_version": TRANSFORM_VERSION,
        "product_project": cfg.product_project,
        "collected_date": snap_date,
        "as_of_date": snap_date,
        "ingested_at": utc_now_iso(),
        "progress_snapshot_id": str(prog["snapshot_id"]) if prog else "none",
        "progress_collected_at": str(prog["collected_at"]) if prog else col_at,
    }
    sql_text = (cfg.sql_dir / "transforms.sql").read_text(encoding="utf-8")
    if force:
        sql_text = sql_text.replace("WHERE excluded.collected_at >= fact_daily_metrics.collected_at", "WHERE 1 = 1")
        sql_text = sql_text.replace("WHERE excluded.updated_at >= dim_topics.updated_at", "WHERE 1 = 1")
        sql_text = sql_text.replace("WHERE excluded.updated_at >= dim_problems.updated_at", "WHERE 1 = 1")

    with write_tx(conn):
        conn.execute("DELETE FROM bridge_problem_topics;")
        pairs = sorted({
            (r["problem_id"], slug.strip())
            for r in conn.execute("SELECT problem_id, topics_raw FROM stg_catalog_problems").fetchall()
            for slug in str(r["topics_raw"] or "").split(";") if slug.strip()
        })
        if pairs:
            conn.executemany("INSERT INTO bridge_problem_topics (problem_id, topic_slug) VALUES (?, ?)", pairs)
        for stmt in split_sql_statements(sql_text):
            conn.execute(stmt, params)


def _update_checkpoint(
    conn: sqlite3.Connection, cfg: AnalyticsConfig, *, dataset: str, source: str,
    status: str, col_at: str, snap_date: str, sha: str | None, note: str, now_dt: datetime,
) -> None:
    attempt = now_dt.replace(microsecond=0).isoformat()
    safe_note = redact_secrets(note, (cfg.pseudo_salt,))
    if status in ("ok", "empty_true_zero"):
        conn.execute(
            """
            INSERT INTO ingestion_checkpoints
                (dataset, source_name, last_successful_collected_at, last_successful_snapshot_date,
                 last_successful_sha256, last_attempt_at, last_status, paused, consecutive_failures, retry_not_before, last_error_redacted)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, '')
            ON CONFLICT (dataset) DO UPDATE SET
                last_successful_collected_at = CASE WHEN ingestion_checkpoints.last_successful_collected_at IS NULL OR excluded.last_successful_collected_at >= ingestion_checkpoints.last_successful_collected_at THEN excluded.last_successful_collected_at ELSE ingestion_checkpoints.last_successful_collected_at END,
                last_successful_snapshot_date = CASE WHEN ingestion_checkpoints.last_successful_snapshot_date IS NULL OR excluded.last_successful_snapshot_date >= ingestion_checkpoints.last_successful_snapshot_date THEN excluded.last_successful_snapshot_date ELSE ingestion_checkpoints.last_successful_snapshot_date END,
                last_successful_sha256 = COALESCE(excluded.last_successful_sha256, ingestion_checkpoints.last_successful_sha256),
                last_attempt_at = excluded.last_attempt_at, last_status = excluded.last_status,
                paused = 0, consecutive_failures = 0, retry_not_before = NULL, last_error_redacted = ''
            """,
            (dataset, source, col_at, snap_date, sha, attempt, status),
        )
    elif status in ("failed", "conflict"):
        prev = conn.execute("SELECT consecutive_failures FROM ingestion_checkpoints WHERE dataset=?", (dataset,)).fetchone()
        fails = (int(prev["consecutive_failures"]) if prev else 0) + 1
        delay = min(cfg.backoff_max_seconds, cfg.backoff_base_seconds * (2 ** (fails - 1)))
        retry = (now_dt + timedelta(seconds=delay)).replace(microsecond=0).isoformat()
        conn.execute(
            """
            INSERT INTO ingestion_checkpoints
                (dataset, source_name, last_attempt_at, last_status, paused, consecutive_failures, retry_not_before, last_error_redacted)
            VALUES (?, ?, ?, ?, 1, ?, ?, ?)
            ON CONFLICT (dataset) DO UPDATE SET
                last_attempt_at = excluded.last_attempt_at, last_status = excluded.last_status,
                paused = 1, consecutive_failures = excluded.consecutive_failures,
                retry_not_before = excluded.retry_not_before, last_error_redacted = excluded.last_error_redacted
            """,
            (dataset, source, attempt, status, fails, retry, safe_note),
        )
    else:
        conn.execute(
            """
            INSERT INTO ingestion_checkpoints
                (dataset, source_name, last_attempt_at, last_status, paused, consecutive_failures, last_error_redacted)
            VALUES (?, ?, ?, ?, 0, 0, ?)
            ON CONFLICT (dataset) DO UPDATE SET
                last_attempt_at = excluded.last_attempt_at, last_status = excluded.last_status,
                last_error_redacted = excluded.last_error_redacted
            """,
            (dataset, source, attempt, status, safe_note),
        )


def ingest_directory(
    conn: sqlite3.Connection,
    cfg: AnalyticsConfig,
    source_dir: Path,
    *,
    env: Mapping[str, str] | None = None,
    snapshot_date: str | None = None,
    datasets_filter: set[str] | None = None,
    mode: str = "incremental",
    force: bool = False,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Ingest approved CSV/JSON export directory with transactional SHA-256 conflict detection."""
    assert_isolated(cfg, env, require_salt=True)
    assert cfg.pseudo_salt is not None
    if not source_dir.is_dir():
        raise FileNotFoundError(f"Approved export directory not found: {source_dir}")

    ref_now = now_utc or datetime.now(timezone.utc)
    default_col = ref_now.replace(microsecond=0).isoformat()
    snap_date = _day(snapshot_date) if snapshot_date else ref_now.date().isoformat()
    assert snap_date is not None

    manifest_path = source_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    m_map = {e["dataset"]: e for e in manifest.get("datasets", []) if isinstance(e, dict) and isinstance(e.get("dataset"), str)}
    m_gen = _iso(manifest.get("generatedAt")) or default_col

    targets = sorted(datasets_filter) if datasets_filter else list(SPECS.keys())
    for name in targets:
        assert_dataset_allowed(name)

    run_id = f"run_{uuid.uuid4().hex[:12]}"
    with write_tx(conn):
        conn.execute(
            "INSERT INTO ingestion_runs (run_id, started_at, mode, source_dir, status) VALUES (?, ?, ?, ?, 'running')",
            (run_id, default_col, mode, str(source_dir.resolve())),
        )

    counts = Counter()
    outcomes: list[dict[str, Any]] = []
    max_col = default_col

    for name in targets:
        spec = SPECS.get(name)
        if spec is None:
            counts["failed"] += 1
            outcomes.append({"dataset": name, "status": "failed", "note": "Unregistered dataset."})
            continue
        m_entry = m_map.get(name, {})
        m_status = _s(m_entry.get("status")).lower()
        col_at = _iso(m_entry.get("updatedAt")) or m_gen
        max_col = max(max_col, col_at)

        if m_status == "skipped":
            counts["skipped"] += 1
            with write_tx(conn):
                _update_checkpoint(conn, cfg, dataset=name, source=spec.source, status="skipped", col_at=col_at, snap_date=snap_date, sha=None, note=_s(m_entry.get("note"), "Skipped upstream."), now_dt=ref_now)
            outcomes.append({"dataset": name, "status": "skipped", "rows": 0})
            continue
        if m_status in ("error", "failed"):
            counts["failed"] += 1
            note = redact_secrets(_s(m_entry.get("note"), "Upstream reported error."), (cfg.pseudo_salt,))
            with write_tx(conn):
                _update_checkpoint(conn, cfg, dataset=name, source=spec.source, status="failed", col_at=col_at, snap_date=snap_date, sha=None, note=note, now_dt=ref_now)
            outcomes.append({"dataset": name, "status": "failed", "rows": 0, "note": note})
            continue

        cands = [source_dir / f"{name}.json", source_dir / f"{name}.csv"]
        if isinstance(m_entry.get("fileName"), str) and m_entry["fileName"]:
            cands.insert(0, source_dir / Path(m_entry["fileName"]).name)
        path = next((p for p in cands if p.is_file()), None)
        if path is None:
            st = "failed" if m_status == "ok" else "unavailable"
            counts["failed" if st == "failed" else "skipped"] += 1
            with write_tx(conn):
                _update_checkpoint(conn, cfg, dataset=name, source=spec.source, status=st, col_at=col_at, snap_date=snap_date, sha=None, note="Export file missing.", now_dt=ref_now)
            outcomes.append({"dataset": name, "status": st, "rows": 0})
            continue

        try:
            raw_rows = _read_rows(path)
            dup_rows = 0
            if spec.dedup_keys:
                seen: set[tuple[str, ...]] = set()
                for r in raw_rows:
                    k = tuple(_s(r.get(dk)) for dk in spec.dedup_keys)
                    dup_rows += int(k in seen)
                    seen.add(k)
            clean_rows, pii_dropped = _sanitize_rows(name, raw_rows, cfg.pseudo_salt)
            dates = [
                d for r in raw_rows
                if spec.date_field and (name != "vercel_analytics_traffic" or r.get("dimension") == "day")
                and r.get(spec.date_field) not in (None, "")
                and (d := _day(r.get(spec.date_field)))
            ]
            payload_bytes = ("\n".join(json.dumps(r, sort_keys=True, ensure_ascii=True) for r in clean_rows) + ("\n" if clean_rows else "")).encode("utf-8")
            sha = hashlib.sha256(payload_bytes).hexdigest()
            sid = f"snap_{name}_{hashlib.sha256(f'{run_id}:{name}:{snap_date}:{col_at}'.encode()).hexdigest()[:12]}"
            status = "ok" if clean_rows else "empty_true_zero"

            # Acquire EXCLUSIVE write lock BEFORE checking SHA-256 conflicts!
            with write_tx(conn):
                existing = conn.execute(
                    """
                    SELECT snapshot_id, file_sha256 FROM source_snapshots
                    WHERE dataset = ? AND snapshot_date = ? AND collected_at = ?
                      AND status IN ('ok', 'empty_true_zero')
                    ORDER BY ingested_at DESC LIMIT 1
                    """,
                    (name, snap_date, col_at),
                ).fetchone()
                if existing is not None and not force:
                    if existing["file_sha256"] == sha:
                        counts["duplicate"] += 1
                        outcomes.append({"dataset": name, "status": "duplicate_skipped", "rows": 0, "sha256": sha})
                        continue
                    note = f"Conflicting SHA-256 for ({name}, {snap_date}, {col_at}): existing={existing['file_sha256'][:12]} incoming={sha[:12]}."
                    conn.execute(
                        "INSERT INTO source_snapshots (snapshot_id, source_name, dataset, snapshot_date, collected_at, ingested_at, status, row_count, file_sha256, granularity, note) VALUES (?, ?, ?, ?, ?, ?, 'conflict', ?, ?, ?, ?)",
                        (sid, spec.source, name, snap_date, col_at, utc_now_iso(), len(clean_rows), sha, spec.granularity, note),
                    )
                    _update_checkpoint(conn, cfg, dataset=name, source=spec.source, status="conflict", col_at=col_at, snap_date=snap_date, sha=None, note=note, now_dt=ref_now)
                    counts["conflict"] += 1
                    outcomes.append({"dataset": name, "status": "conflict", "rows": 0, "note": note})
                    continue

                archive_path, _ = _write_archive(cfg, name, snap_date, sid, clean_rows)
                conn.execute(
                    """
                    INSERT INTO source_snapshots
                        (snapshot_id, source_name, dataset, snapshot_date, collected_at, ingested_at, status, row_count,
                         file_sha256, archive_path, granularity, min_event_date, max_event_date, duplicate_rows_detected, pii_columns_dropped, note)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (sid, spec.source, name, snap_date, col_at, utc_now_iso(), status, len(clean_rows), sha, str(archive_path), spec.granularity, min(dates) if dates else None, max(dates) if dates else None, dup_rows, pii_dropped, redact_secrets(_s(m_entry.get("note")))),
                )
                staged = _stage_dataset(conn, cfg, name, clean_rows, sid, snap_date, col_at, force=force)
                _update_checkpoint(conn, cfg, dataset=name, source=spec.source, status=status, col_at=col_at, snap_date=snap_date, sha=sha, note="", now_dt=ref_now)
            counts["ok"] += 1
            counts["rows"] += staged
            outcomes.append({"dataset": name, "status": status, "rows": staged, "duplicates_detected": dup_rows, "pii_columns_dropped": pii_dropped, "sha256": sha})
        except Exception as exc:
            counts["failed"] += 1
            err = redact_secrets(str(exc), (cfg.pseudo_salt,))
            with write_tx(conn):
                _update_checkpoint(conn, cfg, dataset=name, source=spec.source, status="failed", col_at=col_at, snap_date=snap_date, sha=None, note=err, now_dt=ref_now)
            outcomes.append({"dataset": name, "status": "failed", "rows": 0, "note": err})

    if counts["ok"] > 0:
        _run_transforms(conn, cfg, col_at=max_col, snap_date=snap_date, force=force)

    if counts["conflict"] > 0 and counts["ok"] == 0:
        run_status = "conflict"
    elif counts["failed"] > 0 and counts["ok"] == 0:
        run_status = "failed"
    elif counts["failed"] > 0 or counts["conflict"] > 0:
        run_status = "partial"
    else:
        run_status = "ok"

    with write_tx(conn):
        conn.execute(
            """
            UPDATE ingestion_runs SET finished_at=?, status=?, datasets_ok=?, datasets_duplicate=?,
                datasets_skipped=?, datasets_failed=?, datasets_conflict=?, rows_ingested=?
            WHERE run_id=?
            """,
            (utc_now_iso(), run_status, counts["ok"], counts["duplicate"], counts["skipped"], counts["failed"], counts["conflict"], counts["rows"], run_id),
        )
    return {"run_id": run_id, "mode": mode, "status": run_status, "snapshot_date": snap_date, **dict(counts), "datasets": outcomes}


def classify_retention(snap_date_str: str, *, today: date) -> tuple[bool, str]:
    age = (today - date.fromisoformat(snap_date_str)).days
    if age <= 35:
        return True, f"hot_{age}d"
    if age <= 180:
        return (True, "warm_sunday_anchor") if date.fromisoformat(snap_date_str).weekday() == 6 else (False, f"warm_non_anchor_{age}d")
    if age <= 365:
        return (True, "cold_monthly_anchor") if date.fromisoformat(snap_date_str).day == 1 else (False, f"cold_non_anchor_{age}d")
    return False, f"expired_{age}d"


def prune_snapshots(conn: sqlite3.Connection, *, today: date | None = None, dry_run: bool = True) -> dict[str, Any]:
    ref = today or datetime.now(timezone.utc).date()
    rows = conn.execute("SELECT snapshot_id, dataset, snapshot_date, archive_path FROM source_snapshots WHERE archive_path IS NOT NULL ORDER BY snapshot_date ASC").fetchall()
    cold_seen: set[tuple[str, str]] = set()
    kept, pruned = 0, []
    for r in rows:
        keep, reason = classify_retention(r["snapshot_date"], today=ref)
        age = (ref - date.fromisoformat(r["snapshot_date"])).days
        mk = (r["dataset"], r["snapshot_date"][:7])
        if not keep and 180 < age <= 365 and mk not in cold_seen:
            keep, reason = True, "cold_earliest_month_fallback"
        if 180 < age <= 365:
            cold_seen.add(mk)
        if keep:
            kept += 1
            continue
        p = Path(r["archive_path"])
        if not dry_run:
            if p.exists():
                p.unlink()
            with write_tx(conn):
                conn.execute("UPDATE source_snapshots SET archive_path = NULL WHERE snapshot_id = ?", (r["snapshot_id"],))
                conn.execute(
                    "INSERT INTO snapshot_prune_log (pruned_at, snapshot_id, dataset, snapshot_date, archive_path, retention_reason) VALUES (?, ?, ?, ?, ?, ?)",
                    (utc_now_iso(), r["snapshot_id"], r["dataset"], r["snapshot_date"], str(p), reason),
                )
        pruned.append({"snapshot_id": r["snapshot_id"], "dataset": r["dataset"], "snapshot_date": r["snapshot_date"], "reason": reason, "dry_run": dry_run})
    return {"as_of_date": ref.isoformat(), "dry_run": dry_run, "kept_count": kept, "pruned_count": len(pruned), "pruned": pruned}
