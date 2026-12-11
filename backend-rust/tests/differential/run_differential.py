#!/usr/bin/env python3
"""Phase 12: differential harness — Python oracle vs Rust backend.

Runs both apps against identically seeded SQLite DBs and compares a set of
deterministic endpoints (curriculum, admin settings/dashboard/school-codes,
auth me). Timestamps/ids that are inherently per-app are normalised.

Usage:  python3 tests/differential/run_differential.py
"""
from __future__ import annotations

import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SEED_SQL = ROOT / "backend-rust/tests/fixtures/admin/seed.sql"
DEMO_QUESTIONS_SQL = """
INSERT INTO questions (id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a, option_b, option_c, option_d, answer_index, explanation, question_type, image_url, is_active, times_answered, times_correct) VALUES
(1009, 'B4', 'Science', 'Forces and machines', NULL, 'Diversity of matter', 'Easy', 'A lever is a simple machine that can make it easier to lift a load.', 'True', 'False', '', '', 0, 'A lever is one of the simple machines. A see-saw and a crowbar are everyday levers.', 'true_false', NULL, 1, 0, 0),
(1010, 'B4', 'Science', 'Forces and machines', NULL, 'Forces and energy', 'Easy', 'Look at the diagram. Which simple machine is shown?', 'Lever', 'Pulley', 'Inclined plane', 'Wheel and axle', 0, 'The diagram shows a lever: a rigid bar that turns on a fulcrum to lift a load.', 'image_mcq', '/media/questions/lever.svg', 1, 0, 0),
(1011, 'B4', 'Computing', 'Computer hardware', NULL, 'Introduction to computing', 'Easy', 'Look at the labelled diagram. Which part is used to type letters and numbers?', 'Monitor', 'Keyboard', 'Mouse', 'CPU (system unit)', 1, 'The keyboard is the input device used to type letters, numbers and symbols.', 'image_mcq', '/media/questions/keyboard.svg', 1, 0, 0);
"""
CREDENTIALS = json.loads((ROOT / "backend-rust/tests/fixtures/admin/credentials.json").read_text())
PYTHON_UVICORN = ROOT / "backend/venv/bin/uvicorn"
PYTHON_PY = ROOT / "backend/venv/bin/python"
RUST_BIN = ROOT / "backend-rust/target/debug/kwizbox-backend"
JWT_SECRET = "differential-secret"

PASS = "\033[32mPASS\033[0m"
FAIL = "\033[31mFAIL\033[0m"


def seed_db(db_path: Path) -> None:
    """Create the schema (via the app) and load the canonical admin seed."""
    conn = sqlite3.connect(db_path)
    try:
        # Schema: run both engines' schema builders on their own DB, then seed.
        pass
    finally:
        conn.close()


def python_init(db_path: Path) -> None:
    env = dict(os.environ, DATABASE_URL=f"sqlite:///{db_path}", JWT_SECRET=JWT_SECRET)
    code = (
        "import sys; sys.path.insert(0, %r);\n"
        "from backend.src.database import init_db;\n"
        "init_db();\n"
        % str(ROOT)
    )
    subprocess.run([str(PYTHON_PY), "-c", code], check=True, env=env, cwd=ROOT)


def rust_init(db_path: Path) -> None:
    """Ask the Rust binary to create the schema, then stop it (no listening)."""
    env = dict(
        os.environ,
        DATABASE_URL=f"sqlite:///{db_path}",
        JWT_SECRET=JWT_SECRET,
        BIND_ADDR="127.0.0.1:0",
    )
    # The binary binds and serves; start it, wait for health, seed, stop is
    # awkward — instead run a one-shot schema check via the test harness path:
    # the binary refuses to exit. Use the migration runner through a tiny Rust
    # test? Simpler: start it, wait for /health, then kill after seeding.
    proc = subprocess.Popen(
        [str(RUST_BIN)],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        # Wait for the listener (it binds 127.0.0.1:0, so read the port from
        # the log; fall back to a fixed port via BIND_ADDR below).
        pass
    finally:
        proc.terminate()
        proc.wait(timeout=5)


def http_raw(url: str, method: str = "GET", token: str | None = None):
    req = urllib.request.Request(url, method=method)
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, resp.read().decode()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode(errors="replace")


def first_diff(a, b, path="root"):
    """Return the first JSON path where a and b differ, or None."""
    if type(a) is not type(b):
        return f"{path}: {type(a).__name__} vs {type(b).__name__}"
    if isinstance(a, dict):
        for key in a:
            if key not in b:
                return f"{path}.{key}: missing in rust"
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


def http(url: str, method: str = "GET", token: str | None = None, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read() or b"null")
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            return exc.code, json.loads(raw or b"null")
        except Exception:
            return exc.code, raw.decode(errors="replace")


def user_login(base: str, nickname: str, password: str) -> str:
    """Log in as a seeded user and return the JWT from the response body/cookie."""
    import http.cookiejar
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    data = json.dumps({"nickname": nickname, "password": password}).encode()
    req = urllib.request.Request(f"{base}/auth/login", data=data, method="POST")
    req.add_header("Content-Type", "application/json")
    with opener.open(req, timeout=5) as resp:
        body = json.loads(resp.read() or b"null")
    token = body.get("access_token") or body.get("token")
    if not token:
        for cookie in jar:
            if cookie.name == "kwizbox_access":
                token = cookie.value
                break
    if not token:
        raise RuntimeError(f"user login failed: {body}")
    return token


def login(base: str, username: str, password: str) -> str:
    status, body = http(
        f"{base}/admin/token",
        "POST",
        body={"username": username, "password": password},
    )
    if status != 200:
        raise RuntimeError(f"admin login failed for {username}: {status} {body}")
    return body["access_token"]


def main() -> int:
    if not PYTHON_UVICORN.exists():
        print(f"missing {PYTHON_UVICORN}")
        return 2
    if not RUST_BIN.exists():
        print(f"missing {RUST_BIN} (run cargo build --bin kwizbox-backend first)")
        return 2

    work = Path(tempfile.mkdtemp(prefix="kwizdiff-"))
    py_db = work / "python.db"
    rust_db = work / "rust.db"
    py_db.touch()
    rust_db.touch()

    # Schema + seed for both. The Python schema includes the demo seed only via
    # init_db's demo questions; the admin seed provides the canonical fixture.
    python_init(py_db)
    conn = sqlite3.connect(py_db)
    # init_db inserts three demo placeholders with ids 1-3; the canonical seed
    # carries its own copies (1009-1011), so drop the placeholders to keep both
    # engines on the identical question set.
    conn.execute("DELETE FROM questions WHERE id IN (1, 2, 3)")
    conn.commit()
    conn.executescript(SEED_SQL.read_text())
    conn.executescript(DEMO_QUESTIONS_SQL)
    conn.commit()
    conn.close()

    # Rust: start with the DB, let ensure_schema create/verify, seed, keep running.
    rust_env = dict(
        os.environ,
        DATABASE_URL=f"sqlite:///{rust_db}",
        JWT_SECRET=JWT_SECRET,
        PORT="8099",
    )
    rust_proc = subprocess.Popen(
        [str(RUST_BIN)],
        env=rust_env,
        cwd=ROOT / "backend-rust",
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    py_env = dict(
        os.environ,
        DATABASE_URL=f"sqlite:///{py_db}",
        JWT_SECRET=JWT_SECRET,
        ADMIN_PASSWORD=CREDENTIALS["admins"]["superadmin"],
    )
    py_proc = subprocess.Popen(
        [str(PYTHON_UVICORN), "backend.src.main:app", "--host", "127.0.0.1", "--port", "8098"],
        env=py_env,
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        # Wait for both.
        for _ in range(100):
            try:
                http("http://127.0.0.1:8098/health")
                http("http://127.0.0.1:8099/health")
                break
            except Exception:
                time.sleep(0.1)
        else:
            print("apps did not become ready")
            return 2

        # Seed the Rust DB after it has created the schema.
        conn = sqlite3.connect(rust_db)
        conn.executescript(SEED_SQL.read_text())
        conn.executescript(DEMO_QUESTIONS_SQL)
        conn.commit()
        conn.close()

        py_token = login("http://127.0.0.1:8098", "superadmin", CREDENTIALS["admins"]["superadmin"])
        rust_token = login("http://127.0.0.1:8099", "superadmin", CREDENTIALS["admins"]["superadmin"])
        py_user = user_login("http://127.0.0.1:8098", "alice", CREDENTIALS["users"]["alice"])
        rust_user = user_login("http://127.0.0.1:8099", "alice", CREDENTIALS["users"]["alice"])

        def pack_and_submit(base: str, token: str):
            status, pack = http(
                f"{base}/quiz/pack",
                "POST",
                token,
                {"class_level": "B4", "subject": "Mathematics", "count": 12},
            )
            if status != 200:
                raise RuntimeError(f"pack failed: {status} {pack}")
            qids = [q["id"] for q in pack]
            answers = [
                {"question_id": qid, "selected_index": 0, "seconds_taken": 5}
                for qid in qids
            ]
            status, result = http(
                f"{base}/quiz/submit",
                "POST",
                token,
                {
                    "class_level": "B4",
                    "subject": "Mathematics",
                    "question_ids": qids,
                    "answers": answers,
                    "duration_seconds": 60,
                },
            )
            if status != 200:
                raise RuntimeError(f"submit failed: {status} {result}")
            return pack, result

        def normalise_submit(result: dict) -> dict:
            # Drop per-app session ids/timestamps; compare the graded content.
            out = {k: v for k, v in result.items() if k not in ("session_id", "started_at", "ended_at", "created_at")}
            if isinstance(out.get("results"), list):
                out["results"] = [
                    {k: v for k, v in r.items() if k not in ("question", "options")}
                    for r in out["results"]
                ]
            return out

        check_bodies = [
            {"question_id": 1001, "selected_index": 0},
            {"question_id": 1001, "selected_index": 1},
        ]
        check_bodies = [
            {"question_id": 1001, "selected_index": 0},
            {"question_id": 1001, "selected_index": 1},
        ]
        cases = [
            ("GET", "/curriculum/manifest", None, None, None),
            ("GET", "/curriculum/topics", None, None, None),
            ("GET", "/admin/settings", py_token, rust_token, None),
            ("GET", "/admin/dashboard", py_token, rust_token, None),
            ("GET", "/admin/school-codes", py_token, rust_token, None),
            ("GET", "/auth/me", py_user, rust_user, None),
            ("POST", "/quiz/check", None, None, check_bodies[0]),
            ("POST", "/quiz/check", None, None, check_bodies[1]),
            ("POST", "/quiz/pack", py_user, rust_user,
             {"class_level": "B4", "subject": "Mathematics", "count": 12}),
        ]
        failures = 0
        for method, path, py_token_, rust_token_, body in cases:
            p_status, p_body = http(
                f"http://127.0.0.1:8098{path}", method, py_token_ or None, body
            )
            r_status, r_body = http(
                f"http://127.0.0.1:8099{path}", method, rust_token_ or None, body
            )
            ok = p_status == r_status and p_body == r_body
            print(f"{'PASS' if ok else FAIL} {method} {path} (python {p_status}, rust {r_status})")
            if not ok:
                failures += 1
                print("  diff:", first_diff(p_body, r_body))
                print("  python:", json.dumps(p_body, sort_keys=True)[:400])
                print("  rust:  ", json.dumps(r_body, sort_keys=True)[:400])

        # Stateful checks after the read-only comparisons: pack/submit (grading,
        # normalised ids/timestamps), a settings update + audit, and the CSV
        # export. These mutate the DB, so they must run after dashboard/auth/me.
        py_csv = http_raw("http://127.0.0.1:8098/admin/export/users", "GET", py_token)
        rust_csv = http_raw("http://127.0.0.1:8099/admin/export/users", "GET", rust_token)
        if py_csv != rust_csv:
            failures += 1
            print(f"{FAIL} GET /admin/export/users")
            print("  diff:", first_diff(py_csv, rust_csv, "csv"))
        py_pack, py_submit = pack_and_submit("http://127.0.0.1:8098", py_user)
        rust_pack, rust_submit = pack_and_submit("http://127.0.0.1:8099", rust_user)
        # The pack order is priority/randomised; compare the question set, not
        # the order (the submission grading is order-independent).
        py_ids = sorted(q["id"] for q in py_pack)
        rust_ids = sorted(q["id"] for q in rust_pack)
        if py_ids != rust_ids:
            failures += 1
            print(f"{FAIL} POST /quiz/pack")
            print("  diff:", first_diff(py_ids, rust_ids, "pack"))
        if normalise_submit(py_submit) != normalise_submit(rust_submit):
            failures += 1
            print(f"{FAIL} POST /quiz/submit")
            print("  diff:", first_diff(normalise_submit(py_submit), normalise_submit(rust_submit), "submit"))
        http("http://127.0.0.1:8098/admin/settings/maintenance_mode", "PUT", py_token,
             {"value": "true"})
        http("http://127.0.0.1:8099/admin/settings/maintenance_mode", "PUT", rust_token,
             {"value": "true"})
        py_audit = http("http://127.0.0.1:8098/admin/audit", "GET", py_token)[1]
        rust_audit = http("http://127.0.0.1:8099/admin/audit", "GET", rust_token)[1]
        py_audit_n = [{k: r.get(k) for k in ("action", "target", "detail")} for r in py_audit]
        rust_audit_n = [{k: r.get(k) for k in ("action", "target", "detail")} for r in rust_audit]
        if py_audit_n != rust_audit_n:
            failures += 1
            print(f"{FAIL} GET /admin/audit (action/target/detail)")
            print("  diff:", first_diff(py_audit_n, rust_audit_n, "audit"))
        print(f"\n{len(cases) + 4 - failures}/{len(cases) + 4} matched")
        return 1 if failures else 0
    finally:
        py_proc.terminate()
        rust_proc.terminate()
        py_proc.wait(timeout=5)
        rust_proc.wait(timeout=5)
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())