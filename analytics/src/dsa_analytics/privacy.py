"""Privacy guards: HMAC pseudonymization, PII/secret scrubbing, strict UTC dates, k-anonymity."""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import hmac
import re
from typing import Any, Mapping, Sequence


DENYLISTED_TABLES = frozenset({
    "auth.users", "users", "pro_subscriptions", "pro_billing_events",
    "pro_payments", "pro_payment_adjustments", "progress_operations", "vercel_env_metadata",
})

DENYLISTED_COLUMNS = frozenset({
    "notes", "whiteboard", "draft_content", "published_content", "snapshot",
    "email", "email_redacted", "browser_id", "token_hash", "raw_token", "p_token",
    "username", "display_name", "avatar_url", "bio", "github_url", "creator_username",
    "actor", "author", "login", "checkout_url", "provider_customer_id", "provider_id",
    "payment_id", "adjustment_id", "payload", "raw_payload", "ip", "ip_address", "user_agent",
})

TABLE_DENYLISTED_COLUMNS: dict[str, frozenset[str]] = {
    "sheets": frozenset({"title", "description", "tags"}),
    "github_issues_prs": frozenset({"title", "body", "html_url"}),
    "github_releases": frozenset({"name", "body", "html_url"}),
    "github_workflows": frozenset({"html_url"}),
    "vercel_deployments": frozenset({"url"}),
}

_TOKEN_PATTERNS = (
    re.compile(r"vcp_[A-Za-z0-9_-]{16,}"),
    re.compile(r"ghp_[A-Za-z0-9]{16,}"),
    re.compile(r"github_pat_[A-Za-z0-9_]{20,}"),
    re.compile(r"gho_[A-Za-z0-9]{16,}"),
    re.compile(r"sbp_[A-Za-z0-9]{16,}"),
    re.compile(r"sb_secret_[A-Za-z0-9_-]{12,}"),
    re.compile(r"vercel_blob_rw_[A-Za-z0-9_-]{16,}"),
    re.compile(r"rzp_(?:test|live)_[A-Za-z0-9]{8,}"),
    re.compile(r"Bearer\s+[A-Za-z0-9._\-]{16,}", re.IGNORECASE),
    re.compile(r"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}"),
    re.compile(r"postgres(?:ql)?://[^\s'\"<>]+", re.IGNORECASE),
    re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
)
_CSV_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
_PREFIXES = {"account": "acct", "referral": "ref", "sheet": "sheet", "link": "link", "github": "gh"}


def assert_dataset_allowed(dataset: str) -> None:
    if dataset.strip().lower() in DENYLISTED_TABLES:
        raise ValueError(f"Dataset '{dataset}' is blocked by privacy policy (auth, billing, or env metadata).")


def pseudonymize(raw_id: str | int, salt: str, *, namespace: str = "account") -> str:
    if len(salt) < 16:
        raise ValueError("Pseudonymization salt must be at least 16 characters.")
    norm = str(raw_id).strip().lower()
    if not norm:
        raise ValueError("Cannot pseudonymize an empty identifier.")
    digest = hmac.new(salt.encode(), f"{namespace}:{norm}".encode(), hashlib.sha256).hexdigest()[:24]
    return f"{_PREFIXES.get(namespace, namespace[:6])}_{digest}"


def redact_secrets(text: str, extra_secrets: Sequence[str | None] = ()) -> str:
    out = str(text or "")
    for secret in extra_secrets:
        if secret and len(secret) >= 6:
            out = out.replace(secret, "[REDACTED]")
    for pat in _TOKEN_PATTERNS:
        out = pat.sub("[REDACTED]", out)
    return out


def neutralize_csv_cell(value: Any) -> Any:
    if value is None:
        return ""
    if isinstance(value, str) and value.startswith(_CSV_PREFIXES):
        return "'" + value
    return value


def scrub_row(dataset: str, row: Mapping[str, Any]) -> tuple[dict[str, Any], list[str]]:
    blocked = TABLE_DENYLISTED_COLUMNS.get(dataset, frozenset())
    clean: dict[str, Any] = {}
    dropped: list[str] = []
    for k, v in row.items():
        low = k.strip().lower()
        if low in DENYLISTED_COLUMNS or low in blocked:
            dropped.append(k)
        else:
            clean[k] = v
    return clean, dropped


def parse_utc_timestamp(value: Any, *, allow_naive_utc: bool = False) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        sec = float(value) / 1000.0 if float(value) > 1e12 else float(value)
        return datetime.fromtimestamp(sec, tz=timezone.utc)
    if isinstance(value, str):
        raw = value.strip()
        if not raw:
            return None
        if raw.endswith("Z"):
            raw = raw[:-1] + "+00:00"
        dt = datetime.fromisoformat(raw)
        if dt.tzinfo is None:
            if not allow_naive_utc:
                raise ValueError(f"Naive timestamp rejected under UTC contract: '{value}'.")
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    raise ValueError(f"Unsupported timestamp type: {type(value).__name__}.")


def parse_utc_date(value: Any) -> str | None:
    if value is None or value == "":
        return None
    if isinstance(value, str):
        raw = value.strip()
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw):
            datetime.strptime(raw, "%Y-%m-%d")
            return raw
    dt = parse_utc_timestamp(value, allow_naive_utc=False)
    return dt.date().isoformat() if dt else None


def suppress_small_groups(
    rows: Sequence[dict[str, Any]],
    *,
    count_key: str,
    value_keys: Sequence[str],
    min_group_size: int = 5,
    audience: str = "restricted",
) -> tuple[list[dict[str, Any]], int, bool]:
    """Suppress rows where 0 < row[count_key] < min_group_size in shared outputs."""
    if audience == "restricted":
        return [dict(r) for r in rows], 0, False
    out: list[dict[str, Any]] = []
    suppressed = 0
    for row in rows:
        item = dict(row)
        cnt = item.get(count_key)
        if isinstance(cnt, (int, float)) and 0 < cnt < min_group_size:
            for k in value_keys:
                if k in item:
                    item[k] = None
            item["suppressed"] = True
            item["suppression_reason"] = f"small_group_lt_{min_group_size}"
            suppressed += 1
        else:
            item["suppressed"] = False
        out.append(item)
    return out, suppressed, (suppressed == 1 and len(out) > 1)
