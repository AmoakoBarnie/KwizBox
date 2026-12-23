#!/usr/bin/env python3
"""Compare the shared Python/Rust contracts against disposable SQLite data.

The Python backend is a historical oracle, not the current gameplay contract.
Rust submissions use the actual server-issued attempt and original pack order;
we do not restore unsafe legacy submission behavior to make parity pass.

Run from any directory after installing backend/requirements-dev.txt into
backend/venv and building the Rust debug server. KWIZBOX_PYTHON and
KWIZBOX_RUST_BIN can select other local executables.
"""
from __future__ import annotations

import contextlib
from datetime import datetime, timedelta, timezone
from http.cookies import SimpleCookie
import json
import os
import re
import secrets
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SEED_SQL = ROOT / "backend-rust/tests/fixtures/admin/seed.sql"
DEMO_QUESTIONS_SQL = """
INSERT INTO questions (id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a, option_b, option_c, option_d, answer_index, explanation, question_type, image_url, is_active, times_answered, times_correct) VALUES
(1009, 'B6', 'Science', 'Simple Machines', NULL, 'Forces and Energy', 'Easy', 'A lever is a simple machine that can make it easier to lift a load.', 'True', 'False', '', '', 0, 'A lever is one of the simple machines. A see-saw and a crowbar are everyday levers.', 'true_false', NULL, 1, 0, 0),
(1010, 'B6', 'Science', 'Simple Machines', NULL, 'Forces and Energy', 'Easy', 'Which playground equipment works like the bar balanced on a support in this diagram?', 'Seesaw', 'Slide', 'Climbing rope', 'Ladder', 0, 'A seesaw is a lever. Its bar turns about a fixed support called the fulcrum.', 'image_mcq', '/media/questions/lever.svg', 1, 0, 0),
(1011, 'B4', 'Computing', 'Computer hardware', NULL, 'Introduction to computing', 'Easy', 'Look at the labelled diagram. Which part is used to type letters and numbers?', 'Monitor', 'Keyboard', 'Mouse', 'System unit', 1, 'The keyboard is the input device used to type letters, numbers and symbols.', 'image_mcq', '/media/questions/computer-parts.svg', 1, 0, 0);
"""

CREDENTIALS = json.loads((ROOT / "backend-rust/tests/fixtures/admin/credentials.json").read_text())
PYTHON_PY = Path(os.environ.get("KWIZBOX_PYTHON", ROOT / "backend/venv/bin/python")).absolute()
# Kept for the separate benchmark harness, which imports these entry points.
PYTHON_UVICORN = PYTHON_PY.parent / "uvicorn"
RUST_BIN = Path(os.environ.get("KWIZBOX_RUST_BIN", ROOT / "backend-rust/target/debug/kwizbox-backend")).absolute()
JWT_SECRET = secrets.token_hex(32)
MANIFEST_PATH = ROOT / "backend/curriculum/output/nacca_manifest.json"
BASES = ("http://127.0.0.1:8098", "http://127.0.0.1:8099")


def require(condition, message):
    if not condition:
        raise AssertionError(message)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        raise AssertionError(f"Unexpected redirect from fixture server: HTTP {code}")


OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())


def request(url, method="GET", token=None, body=None):
    target = urllib.parse.urlsplit(url)
    require(target.scheme == "http" and target.hostname == "127.0.0.1"
            and target.port and not target.username and not target.password,
            "Differential HTTP requests must target a loopback fixture server")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    if body is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        response = OPENER.open(req, timeout=5)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, response.headers, response.read()


def http_raw(url: str, method: str = "GET", token: str | None = None):
    status, _, raw = request(url, method, token)
    return status, raw.decode(errors="replace")


def http(url: str, method: str = "GET", token: str | None = None, body: dict | None = None):
    status, _, raw = request(url, method, token, body)
    try:
        return status, json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        return status, raw.decode(errors="replace")


def first_diff(a, b, path="root"):
    """Identify a value/type difference, including keys added by either server."""
    if type(a) is not type(b):
        # JSON numbers may serialize as 1 or 1.0, but booleans must never be
        # accepted as numeric values merely because Python's True == 1.
        if type(a) in (int, float) and type(b) in (int, float) and a == b:
            return None
        return f"{path}: {type(a).__name__} vs {type(b).__name__}"
    if isinstance(a, dict):
        for key in a:
            if key not in b:
                return f"{path}.{key}: missing in rust"
        for key in b:
            if key not in a:
                return f"{path}.{key}: unexpected in rust"
        for key in a:
            found = first_diff(a[key], b[key], f"{path}.{key}")
            if found:
                return found
        return None
    if isinstance(a, list):
        if len(a) != len(b):
            return f"{path}: len {len(a)} vs {len(b)}"
        for index, (x, y) in enumerate(zip(a, b)):
            found = first_diff(x, y, f"{path}[{index}]")
            if found:
                return found
        return None
    if a != b:
        return f"{path}: {a!r} vs {b!r}"
    return None


def require_success(response, label):
    status, body = response
    require(status == 200, f"{label}: expected HTTP 200, got {status}")
    return body


def require_equal(left, right, label):
    difference = first_diff(left, right)
    require(difference is None, f"{label}: {difference}")


def python_init(db_path: Path) -> None:
    env = dict(os.environ, DATABASE_URL=f"sqlite:///{db_path}", JWT_SECRET=JWT_SECRET)
    subprocess.run(
        [str(PYTHON_PY), "-c", "from backend.src.database import init_db; init_db()"],
        check=True, env=env, cwd=ROOT, timeout=30,
    )


def demo_content(database, first_id):
    return database.execute(
        "SELECT class_level, subject, topic, sub_topic, strand, difficulty, question, "
        "option_a, option_b, option_c, option_d, answer_index, explanation, question_type, image_url "
        "FROM questions WHERE id BETWEEN ? AND ? ORDER BY question",
        (first_id, first_id + 2),
    ).fetchall()


def seed(db_path, fixture_time, *, remove_python_demo=False):
    with sqlite3.connect(db_path) as database:
        if remove_python_demo:
            # Python checks demo stems again at startup. A stale SQL copy can
            # cause it to add an extra question after both fixtures are seeded.
            original_demos = demo_content(database, 1)
            database.execute("DELETE FROM questions WHERE id IN (1, 2, 3)")
            database.commit()
        database.executescript(SEED_SQL.read_text())
        database.executescript(DEMO_QUESTIONS_SQL)
        if remove_python_demo:
            require(original_demos == demo_content(database, 1009),
                    "DEMO_QUESTIONS_SQL differs from Python demo_questions()")
        database.execute(
            "UPDATE users SET last_played = CASE WHEN id IN (1,3,5,7) "
            "THEN ? ELSE ? END WHERE last_played IS NOT NULL",
            ((fixture_time - timedelta(hours=1)).strftime("%Y-%m-%d %H:%M:%S.%f"),
             (fixture_time - timedelta(days=3)).strftime("%Y-%m-%d %H:%M:%S.%f")),
        )
        require(database.execute("PRAGMA foreign_key_check").fetchall() == [],
                "Differential fixtures contain invalid foreign keys")


def user_login(base: str, nickname: str, password: str) -> str:
    status, headers, raw = request(
        f"{base}/auth/login", "POST", body={"nickname": nickname, "password": password}
    )
    body = require_success((status, json.loads(raw)), "user login")
    require(isinstance(body, dict) and body.get("user", {}).get("nickname") == nickname,
            "User login did not return the fixture account")
    require("access_token" not in body and "token" not in body,
            "User login must not expose its JWT in JSON")
    cookie = SimpleCookie()
    for value in headers.get_all("Set-Cookie", []):
        cookie.load(value)
    require("kwizbox_access" in cookie, "User login did not issue the session cookie")
    session = cookie["kwizbox_access"]
    require(session["httponly"] and session["secure"] and session["samesite"].lower() == "strict",
            "User session cookie is missing security attributes")
    # The application also supports bearer credentials. Reading a Secure cookie
    # here avoids pretending CookieJar would send it over plain fixture HTTP.
    return session.value


def login(base: str, username: str, password: str) -> str:
    body = require_success(http(
        f"{base}/admin/token", "POST", body={"username": username, "password": password}
    ), "admin login")
    require(isinstance(body, dict) and isinstance(body.get("access_token"), str)
            and body["access_token"], "Admin login did not return a token")
    return body["access_token"]


def stop_process(process):
    if process.poll() is None:
        process.terminate()
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=5)


def start_process(cleanup, log_path, command, env, cwd):
    log = cleanup.enter_context(log_path.open("w"))
    process = subprocess.Popen(command, env=env, cwd=cwd, stdout=log, stderr=subprocess.STDOUT)
    # Register immediately, including when the second process fails to start.
    cleanup.callback(stop_process, process)
    return process


def wait_ready(processes):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        require(all(process.poll() is None for process in processes),
                "A fixture backend exited before becoming ready")
        try:
            healthy = all(http(f"{base}/health") ==
                          (200, {"status": "ok", "service": "KwizBox"}) for base in BASES)
            ready = http(f"{BASES[1]}/ready") == (200, {"status": "ready", "service": "KwizBox"})
            if healthy and ready:
                return
        except (OSError, urllib.error.URLError):
            pass
        time.sleep(0.1)
    raise AssertionError("Fixture servers did not return the expected health/readiness payloads")


def validated_pack(pack, expected_ids):
    require(isinstance(pack, list) and len(pack) == len(expected_ids),
            "Pack is empty or has the wrong number of fixture questions")
    require(all(isinstance(question, dict) and isinstance(question.get("id"), int)
                for question in pack), "Pack contains malformed questions")
    ids = [question["id"] for question in pack]
    require(len(ids) == len(set(ids)) and set(ids) == set(expected_ids),
            "Pack returned duplicate or unexpected question IDs")
    require(all("answer_index" not in question and "explanation" not in question for question in pack),
            "Online pack exposes its answer key")
    return sorted(pack, key=lambda question: question["id"])


def pack_and_submit(base, token, database_path, *, rust):
    # These fixture filters select exactly one question in both engines.
    # Scoring includes an order-sensitive streak multiplier: never sort Rust's
    # issued order just to compare randomized multi-question submissions.
    selection = {"class_level": "B4", "subject": "Mathematics", "difficulty": "Easy"}
    status, headers, raw = request(f"{base}/quiz/pack", "POST", token, {**selection, "count": 1})
    pack = require_success((status, json.loads(raw)), "scored pack")
    validated_pack(pack, [1001])
    payload = {
        **selection,
        "question_ids": [question["id"] for question in pack],
        "answers": [{"question_id": question["id"], "selected_index": 0, "seconds_taken": 5}
                    for question in pack],
        "duration_seconds": 5,
    }
    if rust:
        # This is an intentional security difference from the historical oracle.
        require(http(f"{base}/quiz/submit", "POST", token, payload)[0] == 400,
                "Rust accepted a legacy unbound submission")
        attempt = headers.get("X-Quiz-Attempt-Id", "")
        require(re.fullmatch(r"[0-9a-f]{64}", attempt), "Rust pack did not issue an attempt")
        payload["attempt_id"] = attempt
    result = require_success(http(f"{base}/quiz/submit", "POST", token, payload), "quiz submit")
    require(isinstance(result, dict), "Submission did not return graded feedback")
    for key, expected in {"total": 1, "correct": 1, "accuracy": 1, "score": 15,
                          "best_streak": 1, "lifetime_score": 515}.items():
        require(result.get(key) == expected, f"Submission has an incorrect {key}")
    with sqlite3.connect(database_path) as database:
        totals = database.execute(
            "SELECT lifetime_score,total_questions,total_correct FROM users WHERE id=1"
        ).fetchone()
        require(totals == (515, 101, 81), "Submission did not persist exactly one fixture credit")
    # Only generated identity differs; every grading/feedback field remains compared.
    return {key: value for key, value in result.items() if key != "session_id"}


def compare_contracts(py_db, rust_db):
    admins = [login(base, "superadmin", CREDENTIALS["admins"]["superadmin"]) for base in BASES]
    users = [user_login(base, "alice", CREDENTIALS["users"]["alice"]) for base in BASES]
    manifest = json.loads(MANIFEST_PATH.read_text())
    require(len(manifest.get("subjects", [])) == 13, "Repository curriculum manifest is incomplete")
    checks = 0

    def passed(label):
        nonlocal checks
        checks += 1
        print(f"PASS {label}", flush=True)

    cases = [
        ("GET", "/curriculum/manifest", [None, None], None),
        ("GET", "/curriculum/topics", [None, None], None),
        ("GET", "/admin/settings", admins, None),
        ("GET", "/admin/dashboard", admins, None),
        ("GET", "/admin/school-codes", admins, None),
        ("GET", "/auth/me", users, None),
        # Unbound checks remain an explicit challenge/practice compatibility API.
        ("POST", "/quiz/check", [None, None], {"question_id": 1001, "selected_index": 0}),
        ("POST", "/quiz/check", [None, None], {"question_id": 1001, "selected_index": 1}),
        ("POST", "/quiz/pack", users, {"class_level": "B4", "subject": "Mathematics", "count": 12}),
    ]
    for method, path, tokens, payload in cases:
        bodies = [require_success(http(f"{base}{path}", method, token, payload), f"{base} {path}")
                  for base, token in zip(BASES, tokens)]
        for body in bodies:
            if path == "/curriculum/manifest":
                require_equal(body, manifest, "Curriculum manifest must match the shipped artifact")
            elif path == "/curriculum/topics":
                require(isinstance(body, dict) and body.get("Mathematics", {}).get("B4", {}).get("Fractions")
                        == ["Equivalent"], "Curriculum topics are missing populated fixture content")
            elif path == "/admin/dashboard":
                require(isinstance(body, dict) and body.get("active_players") == 3
                        and body.get("total_questions") == 11, "Dashboard fixture counts are incorrect")
            elif path == "/auth/me":
                require(isinstance(body, dict) and body.get("nickname") == "alice", "Unexpected /auth/me user")
            elif path == "/quiz/check":
                require(isinstance(body, dict) and body.get("correct_index") == 0
                        and body.get("is_correct") is (payload["selected_index"] == 0),
                        "Answer check did not grade the known fixture")
        if path == "/quiz/pack":
            bodies = [validated_pack(body, [1001, 1002]) for body in bodies]
        require_equal(*bodies, f"{method} {path}")
        passed(f"{method} {path} (HTTP 200, shared contract)")

    # Retained HS256 sessions must cross the runtime/library boundary in both
    # directions. Compare identity/permissions, never print or compare raw JWTs.
    for base, foreign_user, foreign_admin in zip(BASES, reversed(users), reversed(admins)):
        identity = require_success(http(f"{base}/auth/me", token=foreign_user), "cross-runtime user JWT")
        require(identity.get("id") == 1 and identity.get("nickname") == "alice",
                "A foreign-runtime user token resolved to the wrong fixture account")
        settings = require_success(http(f"{base}/admin/settings", token=foreign_admin), "cross-runtime admin JWT")
        require(settings.get("maintenance_mode") == "false", "Foreign-runtime admin token lost its permissions")
    passed("Python/Rust HS256 user and admin tokens accepted in both directions")

    csv = [require_success(http_raw(f"{base}/admin/export/users", token=token), "users CSV export")
           for base, token in zip(BASES, admins)]
    require(all("alice" in body and len(body.splitlines()) >= 7 for body in csv),
            "Users CSV export is missing fixture records")
    require_equal(*csv, "GET /admin/export/users")
    passed("GET /admin/export/users (HTTP 200, full CSV)")

    py_result = pack_and_submit(BASES[0], users[0], py_db, rust=False)
    rust_result = pack_and_submit(BASES[1], users[1], rust_db, rust=True)
    require_equal(py_result, rust_result, "POST /quiz/submit")
    passed("POST /quiz/submit (bound Rust attempt, known score and persisted totals)")

    updates = [require_success(http(f"{base}/admin/settings/maintenance_mode", "PUT", token,
                                   {"value": "true"}), "settings update")
               for base, token in zip(BASES, admins)]
    require_equal(*updates, "PUT /admin/settings/maintenance_mode")
    require(updates[0] == {"detail": "ok", "key": "maintenance_mode", "value": "true"},
            "Settings update did not confirm the expected value")
    for base, token in zip(BASES, admins):
        settings = require_success(http(f"{base}/admin/settings", token=token), "settings readback")
        require(settings.get("maintenance_mode") == "true", "Settings write was not persisted")
    passed("PUT /admin/settings/maintenance_mode (HTTP 200 and readback)")

    audits = [require_success(http(f"{base}/admin/audit", token=token), "audit read")
              for base, token in zip(BASES, admins)]
    for audit in audits:
        require(isinstance(audit, list) and audit, "Audit endpoint returned no entries")
        require(any(row.get("action") == "settings.update" and row.get("target") == "setting:maintenance_mode"
                    and row.get("detail") == "true" for row in audit), "Settings update is missing from the audit")
    projected = [[{key: row.get(key) for key in ("action", "target", "detail")} for row in audit]
                 for audit in audits]
    require_equal(*projected, "GET /admin/audit")
    passed("GET /admin/audit (HTTP 200, action/target/detail)")
    print(f"\n{checks}/{checks} shared-contract checks passed; Rust attempt protection verified.")
    return 0


def exercise(work, cleanup):
    py_db, rust_db = work / "python.db", work / "rust.db"
    py_db.touch()
    rust_db.touch()
    fixture_time = datetime.now(timezone.utc)
    python_init(py_db)
    seed(py_db, fixture_time, remove_python_demo=True)
    common = dict(os.environ, JWT_SECRET=JWT_SECRET, CURRICULUM_MANIFEST_PATH=str(MANIFEST_PATH), TZ="UTC")
    rust_process = start_process(
        cleanup, work / "rust.log", [str(RUST_BIN)],
        dict(common, DATABASE_URL=f"sqlite:///{rust_db}", PORT="8099", ENABLE_FOREIGN_KEYS="true"),
        ROOT / "backend-rust",
    )
    python_process = start_process(
        cleanup, work / "python.log",
        [str(PYTHON_PY), "-m", "uvicorn", "backend.src.main:app", "--host", "127.0.0.1", "--port", "8098"],
        dict(common, DATABASE_URL=f"sqlite:///{py_db}", ADMIN_USERNAME="superadmin",
             ADMIN_PASSWORD=CREDENTIALS["admins"]["superadmin"]), ROOT,
    )
    wait_ready([rust_process, python_process])
    seed(rust_db, fixture_time)
    return compare_contracts(py_db, rust_db)


def main() -> int:
    for executable in (PYTHON_PY, RUST_BIN):
        if not executable.is_file():
            print(f"Missing {executable}; install the Python environment and build the Rust server first.")
            return 2
    try:
        # Refuse to test an unrelated service already on either fixture port.
        with contextlib.ExitStack() as probes:
            for port in (8098, 8099):
                probe = probes.enter_context(socket.socket())
                probe.bind(("127.0.0.1", port))
        with tempfile.TemporaryDirectory(prefix="kwizdiff-") as directory:
            work = Path(directory)
            try:
                with contextlib.ExitStack() as cleanup:
                    return exercise(work, cleanup)
            except (AssertionError, OSError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
                print(f"FAIL differential harness: {error}", file=sys.stderr)
                # ExitStack has stopped both processes before collecting bounded logs.
                for name in ("python", "rust"):
                    log = work / f"{name}.log"
                    if log.exists():
                        print(f"{name} fixture log (last 40 lines):", file=sys.stderr)
                        print("\n".join(log.read_text(errors="replace").splitlines()[-40:]), file=sys.stderr)
                return 1
    except OSError as error:
        print(f"Fixture port preflight failed: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
