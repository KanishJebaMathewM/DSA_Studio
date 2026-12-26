"""Configuration and hard-stop isolation guards."""

from __future__ import annotations

from dataclasses import dataclass
import os
from pathlib import Path
import re
from typing import Mapping
from urllib.parse import urlparse


class IsolationViolationError(RuntimeError):
    """Raised when configuration violates DB, credential, endpoint, or path isolation."""


FORBIDDEN_ENV_KEYS = (
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_DB_URL",
    "VERCEL_TOKEN",
    "BLOB_READ_WRITE_TOKEN",
    "TELEMETRY_API_KEY",
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
)
FORBIDDEN_DSN_KEYS = (
    "DATABASE_URL",
    "POSTGRES_URL",
    "PG_PRIMARY_URL",
    "SUPABASE_URL",
    "SUPABASE_SERVER_URL",
    "VITE_SUPABASE_URL",
)
FORBIDDEN_HOST_SUFFIXES = (".supabase.co", ".supabase.in", "pooler.supabase.com")
FORBIDDEN_ENDPOINT_PARTS = ("/api/telemetry", "/api/billing", "/rest/v1/", "/auth/v1/")
FORBIDDEN_STORE_SEGMENTS = ("src", "supabase", "public", "scripts", ".github")
_SECRET_RE = re.compile(r"\b(sb_secret_[A-Za-z0-9_-]{8,}|vcp_[A-Za-z0-9_-]{12,}|service_role)\b", re.IGNORECASE)

MIN_SALT_LEN = 16
MIN_GROUP_SIZE = 5


def _analytics_root() -> Path:
    return Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class AnalyticsConfig:
    store_dir: Path
    pseudo_salt: str | None
    product_project: str = "dsa-studio"
    vercel_project_id: str = "prj_dsa_studio"
    github_repository: str = "KanishJebaMathewM/DSA_Studio"
    freshness_sla_hours: int = 36
    min_group_size: int = MIN_GROUP_SIZE
    backoff_base_seconds: int = 300
    backoff_max_seconds: int = 86_400
    source_endpoint: str | None = None
    read_replica_dsn: str | None = None
    approved_replica_hosts: tuple[str, ...] = ()

    @property
    def db_path(self) -> Path:
        return self.store_dir / "warehouse.sqlite3"

    @property
    def snapshots_dir(self) -> Path:
        return self.store_dir / "snapshots"

    @property
    def exports_dir(self) -> Path:
        return self.store_dir / "exports"

    @property
    def sql_dir(self) -> Path:
        return _analytics_root() / "sql"


def ensure_private_dir(path: Path) -> Path:
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    try:
        os.chmod(path, 0o700)
    except OSError:
        pass
    return path


def ensure_private_file(path: Path) -> None:
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def load_config(
    env: Mapping[str, str] | None = None,
    *,
    store_dir_override: Path | str | None = None,
) -> AnalyticsConfig:
    src = os.environ if env is None else env
    raw_store = store_dir_override or src.get("DSA_ANALYTICS_STORE_DIR")
    store_dir = Path(raw_store).expanduser().resolve() if raw_store else (Path.home() / ".local" / "share" / "dsa-analytics").resolve()
    try:
        min_group = max(MIN_GROUP_SIZE, int(src.get("DSA_ANALYTICS_MIN_GROUP_SIZE", str(MIN_GROUP_SIZE))))
        sla = max(1, int(src.get("DSA_ANALYTICS_FRESHNESS_SLA_HOURS", "36")))
    except ValueError as exc:
        raise IsolationViolationError("Numeric analytics config env var is invalid.") from exc
    approved = tuple(h.strip().lower() for h in src.get("DSA_ANALYTICS_APPROVED_REPLICA_HOSTS", "").split(",") if h.strip())
    return AnalyticsConfig(
        store_dir=store_dir,
        pseudo_salt=src.get("DSA_ANALYTICS_PSEUDO_SALT") or None,
        product_project=src.get("DSA_ANALYTICS_PRODUCT_PROJECT", "dsa-studio").strip() or "dsa-studio",
        vercel_project_id=src.get("DSA_ANALYTICS_VERCEL_PROJECT_ID", "prj_dsa_studio").strip() or "prj_dsa_studio",
        github_repository=src.get("DSA_ANALYTICS_GITHUB_REPO", "KanishJebaMathewM/DSA_Studio").strip() or "KanishJebaMathewM/DSA_Studio",
        freshness_sla_hours=sla,
        min_group_size=min_group,
        source_endpoint=src.get("DSA_ANALYTICS_SOURCE_ENDPOINT") or None,
        read_replica_dsn=src.get("DSA_ANALYTICS_READ_REPLICA_DSN") or None,
        approved_replica_hosts=approved,
    )


def _is_forbidden_host(host: str) -> bool:
    h = host.lower().rstrip(".")
    return any(h.endswith(s) or h == s.lstrip(".") for s in FORBIDDEN_HOST_SUFFIXES)


def verify_isolation(
    config: AnalyticsConfig,
    env: Mapping[str, str] | None = None,
    *,
    require_salt: bool = False,
) -> list[str]:
    src = os.environ if env is None else env
    violations: list[str] = []

    for key in FORBIDDEN_ENV_KEYS:
        if (src.get(key) or "").strip():
            violations.append(f"Forbidden Studio credential present: {key}.")
    for key in FORBIDDEN_DSN_KEYS:
        if (src.get(key) or "").strip():
            violations.append(f"Forbidden primary/app DB env var present: {key}.")
    for key, val in src.items():
        if key.startswith("DSA_ANALYTICS_") and val and _SECRET_RE.search(val):
            violations.append(f"Analytics env var {key} contains a forbidden Studio secret pattern.")

    if config.source_endpoint:
        low = config.source_endpoint.lower()
        for part in FORBIDDEN_ENDPOINT_PARTS:
            if part in low:
                violations.append(f"source_endpoint targets forbidden Studio API path '{part}'.")
        host = urlparse(config.source_endpoint).hostname or ""
        if host and _is_forbidden_host(host):
            violations.append("source_endpoint points to a Supabase production host.")

    if config.read_replica_dsn:
        host = (urlparse(config.read_replica_dsn).hostname or "").lower()
        if not host:
            violations.append("read_replica_dsn must include a valid host.")
        elif _is_forbidden_host(host) and host not in config.approved_replica_hosts:
            violations.append(f"Read-replica host '{host}' matches Supabase primary domain and is not allowlisted.")
        elif config.approved_replica_hosts and host not in config.approved_replica_hosts:
            violations.append(f"Read-replica host '{host}' is not in DSA_ANALYTICS_APPROVED_REPLICA_HOSTS.")

    parent = _analytics_root().parent
    if (parent / "supabase").is_dir() and (parent / "src").is_dir():
        resolved = config.store_dir.resolve()
        for seg in FORBIDDEN_STORE_SEGMENTS:
            cand = (parent / seg).resolve()
            if resolved == cand or cand in resolved.parents:
                violations.append(f"store_dir '{resolved}' overlaps DSA Studio directory '{cand}'.")

    if require_salt and (not config.pseudo_salt or len(config.pseudo_salt) < MIN_SALT_LEN):
        violations.append(f"DSA_ANALYTICS_PSEUDO_SALT must be set (>= {MIN_SALT_LEN} chars).")

    return violations


def assert_isolated(config: AnalyticsConfig, env: Mapping[str, str] | None = None, *, require_salt: bool = False) -> None:
    violations = verify_isolation(config, env, require_salt=require_salt)
    if violations:
        raise IsolationViolationError("Isolation check failed:\n- " + "\n- ".join(violations))
