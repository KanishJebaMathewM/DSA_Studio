"""SQLite WAL warehouse with atomic BEGIN IMMEDIATE transactions and checksummed schema init."""

from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
from pathlib import Path
import sqlite3
from typing import Iterator

from .config import AnalyticsConfig, ensure_private_dir, ensure_private_file


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def split_sql_statements(sql_text: str) -> list[str]:
    stmts: list[str] = []
    buf: list[str] = []
    for line in sql_text.splitlines():
        s = line.strip()
        if not buf and (not s or s.startswith("--")):
            continue
        buf.append(line)
        chunk = "\n".join(buf)
        if sqlite3.complete_statement(chunk):
            if chunk.strip().rstrip(";").strip():
                stmts.append(chunk)
            buf = []
    tail = "\n".join(buf).strip()
    if tail and not all(not ln.strip() or ln.strip().startswith("--") for ln in tail.splitlines()):
        stmts.append(tail)
    return stmts


@contextmanager
def write_tx(conn: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    """Acquire an exclusive SQLite write lock BEFORE checking conflicts or mutating rows."""
    conn.execute("BEGIN IMMEDIATE;")
    try:
        yield conn
        if conn.in_transaction:
            conn.execute("COMMIT;")
    except Exception:
        if conn.in_transaction:
            conn.execute("ROLLBACK;")
        raise


def open_warehouse(config: AnalyticsConfig) -> sqlite3.Connection:
    ensure_private_dir(config.store_dir)
    conn = sqlite3.connect(str(config.db_path), timeout=30.0, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    ensure_private_file(config.db_path)

    schema_path: Path = config.sql_dir / "schema.sql"
    schema_sql = schema_path.read_text(encoding="utf-8")
    checksum = hashlib.sha256(schema_sql.encode("utf-8")).hexdigest()
    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL, checksum TEXT NOT NULL)"
    )
    row = conn.execute("SELECT checksum FROM schema_migrations WHERE version = 'schema_v2'").fetchone()
    if row is None:
        with write_tx(conn):
            for stmt in split_sql_statements(schema_sql):
                conn.execute(stmt)
            conn.execute(
                "INSERT INTO schema_migrations (version, applied_at, checksum) VALUES ('schema_v2', ?, ?)",
                (utc_now_iso(), checksum),
            )
    elif row["checksum"] != checksum:
        raise RuntimeError("Schema checksum mismatch for 'schema_v2'. Use a new migration version instead of editing in place.")

    for suffix in ("-wal", "-shm"):
        side = Path(f"{config.db_path}{suffix}")
        if side.exists():
            ensure_private_file(side)
    return conn
