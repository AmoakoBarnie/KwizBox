#!/usr/bin/env python3
"""Capture Phase 10 security fixtures from the Python oracle.

Run from the repository root with the project virtualenv:

    backend/venv/bin/python backend-rust/tests/fixtures/capture_admin_csv_fixtures.py

Outputs (tests/fixtures/admin/):

  csv_users.json            exact /admin/export/users body/headers
  csv_leaderboard.json      exact /admin/export/leaderboard body/headers
  csv_game_history.json     exact /admin/export/game-history body/headers
  csv_questions.json        exact /admin/export/questions body/headers
  rate_limit_429.json       exact slowapi 429 body/headers for /admin/token (5/min)

The database is rebuilt from the deterministic seed plus
`security_extras.sql` (formula payloads, CSV quoting, a session with a
leading-'+' subject), so the Rust parity test can insert the same rows and
compare byte-for-byte. The script writes only to a throwaway SQLite DB.
"""

from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
BACKEND = ROOT / "backend"
FIXTURES = Path(__file__).resolve().parent
ADMIN_FIXTURES = FIXTURES / "admin"

sys.path.insert(0, str(BACKEND))

_fd, _db_path = tempfile.mkstemp(prefix="kwizbox-security-capture-", suffix=".db")
os.close(_fd)
os.environ["DATABASE_URL"] = "sqlite:///" + Path(_db_path).as_posix()
os.environ.setdefault("ADMIN_PASSWORD", "test-only")
os.environ.setdefault("JWT_SECRET", "fixture-capture-secret")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from src.database import engine  # noqa: E402
from src.main import app  # noqa: E402
from src.models import Base  # noqa: E402


def execute_sql_file(connection, path: Path) -> None:
    # Split on ';' after stripping full-line comments; no value contains ';'.
    body = "\n".join(
        line
        for line in path.read_text().splitlines()
        if not line.strip().startswith("--")
    )
    for statement in body.split(";"):
        statement = statement.strip()
        if statement:
            connection.execute(text(statement))


def main() -> None:
    Base.metadata.create_all(bind=engine)
    with engine.begin() as connection:
        execute_sql_file(connection, ADMIN_FIXTURES / "seed.sql")
        execute_sql_file(connection, ADMIN_FIXTURES / "security_extras.sql")

    client = TestClient(app)
    login = client.post(
        "/admin/token",
        json={"username": "superadmin", "password": "admin-super-123"},
    )
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    exports = {
        "csv_users.json": "/admin/export/users",
        "csv_leaderboard.json": "/admin/export/leaderboard",
        "csv_game_history.json": "/admin/export/game-history",
        "csv_questions.json": "/admin/export/questions",
    }
    for filename, path in exports.items():
        response = client.get(path, headers=headers)
        assert response.status_code == 200, (path, response.status_code, response.text)
        fixture = {
            "status": response.status_code,
            "headers": {
                "content-type": response.headers.get("content-type"),
                "content-disposition": response.headers.get("content-disposition"),
            },
            "body": response.text,
        }
        (ADMIN_FIXTURES / filename).write_text(json.dumps(fixture, indent=2) + "\n")
        print(f"captured {filename}: {len(response.text)} bytes")

    # slowapi 429 body/headers for the 5/minute /admin/token route. Fresh
    # limiter state per process; the five successful logins below fill the
    # /admin/token bucket, so the probe (the sixth) must be throttled.
    for _ in range(4):
        warm = client.post(
            "/admin/token",
            json={"username": "superadmin", "password": "admin-super-123"},
        )
        assert warm.status_code == 200, f"warmup login failed: {warm.text}"
    probe = client.post(
        "/admin/token",
        json={"username": "superadmin", "password": "admin-super-123"},
    )
    assert probe.status_code == 429, (
        f"expected /admin/token 429 after 5/minute, got {probe.status_code}: {probe.text}"
    )
    fixture = {
        "status": probe.status_code,
        "headers": {
            "content-type": probe.headers.get("content-type"),
            "retry-after": probe.headers.get("retry-after"),
        },
        "body": probe.text,
    }
    (ADMIN_FIXTURES / "rate_limit_429.json").write_text(json.dumps(fixture, indent=2) + "\n")
    print(f"captured rate_limit_429.json: {probe.status_code} {probe.text}")


if __name__ == "__main__":
    main()