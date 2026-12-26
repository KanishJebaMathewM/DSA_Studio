"""Synthetic, privacy-safe export fixture generator (with deliberate PII canaries)."""

from __future__ import annotations

import csv
from datetime import date, timedelta
import json
import math
from pathlib import Path
from typing import Any


def _csv(path: Path, cols: list[str], rows: list[dict[str, Any]]) -> None:
    with path.open("w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)


def generate_demo_export(out_dir: Path, *, end_date: str = "2026-12-22", days: int = 65) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    end_d = date.fromisoformat(end_date)
    start_d = end_d - timedelta(days=days - 1)
    col_at = f"{end_date}T12:00:00+00:00"
    ws = f"{start_d.isoformat()}T00:00:00+00:00"

    traffic = []
    for i in range(days):
        d = start_d + timedelta(days=i)
        wf = 1.25 if d.weekday() in (1, 2, 3) else (0.75 if d.weekday() >= 5 else 1.0)
        vis = max(10, int(round((100 + i * 1.3) * wf + 6 * math.sin(i * 0.5))))
        traffic.append({"window_start": ws, "window_end": col_at, "dimension": "day", "value": f"{d.isoformat()}T00:00:00.000Z", "pageviews": int(round(vis * 3.1)), "visitors": vis, "event_count": ""})
    for route, v, pv in [("/", 2800, 5200), ("/practice", 2200, 6800), ("/tiny-page", 3, 25)]:
        traffic.append({"window_start": ws, "window_end": col_at, "dimension": "route", "value": route, "pageviews": pv, "visitors": v, "event_count": ""})
    _csv(out_dir / "vercel_analytics_traffic.csv", ["window_start", "window_end", "dimension", "value", "pageviews", "visitors", "event_count"], traffic)

    _csv(out_dir / "vercel_speed_insights.csv", ["bucket_start", "window_start", "window_end", "metric", "aggregation", "value", "unit"], [
        {"bucket_start": f"{(end_d - timedelta(days=6 - i)).isoformat()}T00:00:00.000Z", "window_start": ws, "window_end": col_at,
         "metric": m, "aggregation": "p75", "value": v, "unit": u}
        for i in range(7) for m, v, u in [("vercel.speed_insights.lcp_ms", 1650 + i * 15, "ms"), ("vercel.speed_insights.cls", 0.04, "score")]
    ])
    _csv(out_dir / "vercel_deployments.csv", ["uid", "project_id", "target", "state", "url", "creator_username", "created_at", "build_duration_ms"], [
        {"uid": f"dpl_{i}", "project_id": "prj_dsa_studio", "target": "production", "state": "ERROR" if i == 2 else "READY", "url": "https://x.vercel.app", "creator_username": "canary_dev", "created_at": f"{(end_d - timedelta(days=i)).isoformat()}T10:00:00Z", "build_duration_ms": 80000 + i * 3000}
        for i in range(7)
    ])
    _csv(out_dir / "github_repo.csv", ["full_name", "stars", "forks", "watchers", "open_issues", "updated_at"], [
        {"full_name": "KanishJebaMathewM/DSA_Studio", "stars": 150, "forks": 44, "watchers": 12, "open_issues": 18, "updated_at": col_at}
    ])
    _csv(out_dir / "github_traffic_views.csv", ["day", "count", "uniques"], [
        {"day": (end_d - timedelta(days=13 - i)).isoformat(), "count": 200 + i * 8, "uniques": 90 + i * 3} for i in range(14)
    ])
    _csv(out_dir / "github_workflows.csv", ["id", "name", "status", "conclusion", "actor", "html_url", "created_at", "duration_ms"], [
        {"id": 900 + i, "name": "CI", "status": "completed", "conclusion": "failure" if i % 5 == 0 else "success", "actor": "canary_actor", "html_url": "https://github.com/x", "created_at": f"{(end_d - timedelta(days=i // 2)).isoformat()}T09:00:00Z", "duration_ms": 120000}
        for i in range(10)
    ])
    _csv(out_dir / "site_signup_daily.csv", ["day", "signups", "referred_signups"], [
        {"day": (start_d + timedelta(days=i)).isoformat(), "signups": 8 + (i % 5), "referred_signups": i % 3} for i in range(days)
    ])
    _csv(out_dir / "catalog_topics.csv", ["id", "slug", "title", "category", "problem_count"], [
        {"id": "graphs", "slug": "graphs", "title": "Graphs", "category": "multi-part", "problem_count": 2},
        {"id": "dp", "slug": "dp", "title": "Dynamic Programming", "category": "multi-part", "problem_count": 2},
        {"id": "niche", "slug": "niche", "title": "Niche Topic", "category": "standard", "problem_count": 1},
    ])
    _csv(out_dir / "catalog_problems.csv", ["id", "title", "difficulty", "platform", "topics", "url"], [
        {"id": "number-of-islands", "title": "Number of Islands", "difficulty": "Medium", "platform": "LeetCode", "topics": "graphs", "url": "https://leetcode.com/problems/number-of-islands/"},
        {"id": "course-schedule", "title": "Course Schedule", "difficulty": "Medium", "platform": "LeetCode", "topics": "graphs;dp", "url": "https://leetcode.com/problems/course-schedule/"},
        {"id": "niche-prob", "title": "Niche Problem", "difficulty": "Hard", "platform": "CSES", "topics": "niche", "url": "https://cses.fi/problemset/"},
    ])
    profiles, progress = [], []
    for u in range(20):
        uid = f"00000000-0000-4000-8000-{u:012d}"
        c_dt = end_d - timedelta(days=40 - (u % 8) * 3)
        profiles.append({"id": uid, "created_at": f"{c_dt.isoformat()}T08:00:00Z", "email": f"canary{u}@example.invalid", "username": f"user_{u}", "bio": "PRIVATE_BIO_CANARY"})
        for p_idx, off in enumerate((0, 1, 7, 30)):
            dt = c_dt + timedelta(days=off)
            if dt <= end_d and (u + p_idx) % 2 == 0:
                progress.append({"user_id": uid, "problem_id": "course-schedule" if p_idx % 2 == 0 else "number-of-islands", "completed": True,
                                 "completed_at": f"{dt.isoformat()}T15:00:00Z", "notes": "SECRET_NOTE_CANARY", "whiteboard": "[{\"secret\":\"WB_CANARY\"}]"})
    # One learner solves niche-prob 8 times on different days -> tests distinct_learners suppression!
    for k in range(8):
        progress.append({"user_id": "00000000-0000-4000-8000-000000000000", "problem_id": f"niche-prob-{k}" if k else "niche-prob", "completed": True, "completed_at": f"{(end_d - timedelta(days=k)).isoformat()}T12:00:00Z", "notes": "SECRET_NOTE_CANARY"})
    (out_dir / "profiles.json").write_text(json.dumps(profiles, indent=2), encoding="utf-8")
    (out_dir / "user_progress.json").write_text(json.dumps(progress, indent=2), encoding="utf-8")
    (out_dir / "manifest.json").write_text(json.dumps({
        "generatedAt": col_at,
        "datasets": [
            {"dataset": "vercel_analytics_traffic", "status": "ok", "fileName": "vercel_analytics_traffic.csv", "updatedAt": col_at},
            {"dataset": "vercel_analytics_events", "status": "skipped", "note": "Requires Pro plan"},
            {"dataset": "vercel_speed_insights", "status": "ok", "fileName": "vercel_speed_insights.csv", "updatedAt": col_at},
            {"dataset": "vercel_deployments", "status": "ok", "fileName": "vercel_deployments.csv", "updatedAt": col_at},
            {"dataset": "github_repo", "status": "ok", "fileName": "github_repo.csv", "updatedAt": col_at},
            {"dataset": "github_traffic_views", "status": "ok", "fileName": "github_traffic_views.csv", "updatedAt": col_at},
            {"dataset": "github_workflows", "status": "ok", "fileName": "github_workflows.csv", "updatedAt": col_at},
            {"dataset": "site_signup_daily", "status": "ok", "fileName": "site_signup_daily.csv", "updatedAt": col_at},
            {"dataset": "catalog_topics", "status": "ok", "fileName": "catalog_topics.csv", "updatedAt": col_at},
            {"dataset": "catalog_problems", "status": "ok", "fileName": "catalog_problems.csv", "updatedAt": col_at},
            {"dataset": "profiles", "status": "ok", "fileName": "profiles.json", "updatedAt": col_at},
            {"dataset": "user_progress", "status": "ok", "fileName": "user_progress.json", "updatedAt": col_at},
        ],
    }, indent=2), encoding="utf-8")
    return out_dir
