#!/usr/bin/env python3
"""Smoke-test a built Rust image using only disposable, local Docker data.

    docker build -f backend-rust/Dockerfile -t kwizbox-rust:ci .
    python3 scripts/verify_rust_image.py --image kwizbox-rust:ci

Requires Python 3.11+ and a local Docker Engine. No Python packages, production
URL, database path, credentials or Fly access are accepted. The fixture is a
populated legacy schema, without SQLx migration history or quiz_attempts; the
image must upgrade it in place. A separate empty volume verifies schema setup,
not question-bank or administrator provisioning. This is an HTTP/container
check, not a browser test. The separate browser CI job verifies rendered UI.
"""

import argparse
from contextlib import closing, contextmanager
import csv
import html
from http.cookies import SimpleCookie
import io
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid


REPOSITORY = Path(__file__).resolve().parents[1]
ORIGIN = "http://127.0.0.1"
DATABASE_URL = "sqlite:////data/trivia.db"
HELPER = "/app/kwizbox-db-maintenance"
ADMIN_FIXTURE = REPOSITORY / "backend-rust/tests/fixtures/admin"
ADMIN_PATHS = ("/admin/settings", "/admin/dashboard", "/admin/audit", "/admin/export/users")


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def docker(*arguments, check=True, timeout=60):
    # Do not inherit a caller's remote Docker host or production context.
    environment = os.environ.copy()
    for key in ("DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"):
        environment.pop(key, None)
    result = subprocess.run(
        ["docker", "--context", "default", *arguments],
        env=environment,
        text=True,
        capture_output=True,
        timeout=timeout,
        check=False,
    )
    if check and result.returncode:
        raise RuntimeError(f"Docker {arguments[0]} failed: {result.stderr[-4000:]}")
    return result


def read_database(path):
    # All callers pass paths created by this test. Read only, including WAL.
    return closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=10))


def snapshot(path):
    with read_database(path) as database:
        tables = [row[0] for row in database.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        )]
        return {
            table: sorted(database.execute(f'SELECT * FROM "{table}"').fetchall(), key=repr)
            for table in tables
        }


def create_legacy_fixture(path):
    schema = (REPOSITORY / "backend-rust/migrations/0001_initial_sqlite_schema.sql").read_text()
    # Reuse the canonical synthetic bcrypt fixture without requiring a host
    # password-hashing package or copying its unrelated users/questions.
    with closing(sqlite3.connect(":memory:")) as fixture:
        fixture.executescript(schema)
        fixture.executescript((ADMIN_FIXTURE / "seed.sql").read_text())
        admin = fixture.execute("""SELECT id,username,full_name,password_hash,role,
            is_active,last_login,created_at,created_by FROM admin_users
            WHERE username='superadmin'""").fetchone()
    require(admin is not None, "Missing canonical synthetic superadmin fixture")
    with sqlite3.connect(path) as database:
        database.executescript(schema)
        database.execute("PRAGMA foreign_keys=ON")
        database.execute("""INSERT INTO admin_users
            (id,username,full_name,password_hash,role,is_active,last_login,created_at,created_by)
            VALUES (?,?,?,?,?,?,?,?,?)""", admin)
        database.execute("""INSERT INTO users
            (id,nickname,class_level,is_guest,is_active,lifetime_score,total_questions,
             total_correct,current_streak,longest_streak,created_at)
            VALUES (41,'Legacy image fixture','B4',0,1,25,3,2,1,2,'2026-01-02 03:04:05')""")
        database.execute("""INSERT INTO quiz_sessions
            (id,user_id,class_level,subject,total,correct,score,accuracy,status,created_at)
            VALUES (91,41,'B4','Mathematics',3,2,25,0.6667,'completed','2026-01-02 03:04:05')""")
        database.execute("""INSERT INTO subject_progress
            (user_id,class_level,subject,questions_answered,correct)
            VALUES (41,'B4','Mathematics',3,2)""")
        database.execute("""INSERT INTO topic_progress
            (user_id,class_level,subject,topic,questions_answered,correct,mastery_score,mastered)
            VALUES (41,'B4','Mathematics','Numbers',3,2,0.6667,0)""")
        database.execute("INSERT INTO system_settings (key,value) VALUES (?,?)",
                         ("image_fixture_sentinel", "preserve this legacy value"))
        for question_id in range(1, 13):
            database.execute("""INSERT INTO questions
                (id,class_level,subject,topic,strand,difficulty,question,option_a,
                 option_b,option_c,option_d,answer_index,explanation,is_active,
                 question_type,times_answered,times_correct)
                VALUES (?,'B4','Mathematics','Numbers','Number','Easy',?,
                        'Correct answer','Second choice','Third choice','Fourth choice',
                        0,'Disposable image verification fixture.',1,'mcq',7,4)""",
                             (question_id, f"Isolated image question {question_id}"))
        require(database.execute("PRAGMA foreign_key_check").fetchall() == [],
                "The test fixture must begin with valid foreign keys")
    original = snapshot(path)
    require(len(original) == 13 and "quiz_attempts" not in original,
            "Expected the original 13-table schema with no attempts or migration ledger")
    return original


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        raise AssertionError(f"Unexpected redirect from local test: HTTP {code}")


class LocalApi:
    def __init__(self, base):
        require(re.fullmatch(r"http://127\.0\.0\.1:\d+", base), "Only a loopback URL is allowed")
        self.base = base
        self.cookie = ""
        # Never send these synthetic requests through an inherited HTTP proxy.
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())

    def request(self, path, payload=None, expected=200, timeout=10, *, token=None):
        require(path.startswith("/") and not path.startswith("//"), "Expected a local path")
        headers = {"Origin": ORIGIN}
        if self.cookie:
            headers["Cookie"] = self.cookie
        if token is not None:
            headers["Authorization"] = f"Bearer {token}"
        data = None
        if payload is not None:
            data = json.dumps(payload, separators=(",", ":")).encode()
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(self.base + path, data=data, headers=headers)
        try:
            response = self.opener.open(request, timeout=timeout)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            body = response.read()
            status = response.status
            result_headers = {name.lower(): value for name, value in response.headers.items()}
        # An unexpected successful auth response may contain a token. Never
        # include response bodies or outgoing credentials in failure output.
        require(status == expected, f"{path}: expected {expected}, got {status}")
        return result_headers, body

    def json(self, path, payload=None, expected=200, *, token=None):
        headers, body = self.request(path, payload, expected, token=token)
        require("application/json" in headers.get("content-type", ""), f"{path}: expected JSON")
        return headers, json.loads(body)


def wait_for_health(api, container):
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        try:
            _, body = api.request("/health", timeout=2)
            require(json.loads(body) == {"status": "ok", "service": "KwizBox"},
                    "Unexpected health response")
            return
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            running = docker("inspect", "--format", "{{.State.Running}}", container).stdout.strip()
            require(running == "true", "Image process exited before becoming healthy")
            time.sleep(0.25)
    raise AssertionError("Image did not become healthy within 45 seconds")


def verify_migration(path, original):
    migrated = snapshot(path)
    require(set(migrated) == set(original) | {"quiz_attempts", "challenge_question_versions",
            "reward_transactions", "user_question_correct", "user_missions",
            "user_question_missed", "mission_question_progress", "user_active_days",
            "user_achievements", "user_cosmetics", "user_theme_selection", "duel_chat_blocks",
            "question_reports", "user_avatar_style", "duel_progress"},
            "Legacy startup must add only the gameplay, reward, avatar, chat and report tables, without a synthetic SQLx baseline")
    require(all(migrated[table] == rows for table, rows in original.items()),
            "Additive startup migration changed existing fixture rows")
    require(migrated["quiz_attempts"] == [], "Startup must not create gameplay attempts")
    require(migrated["challenge_question_versions"] == [], "An unversioned legacy code must not be marked reviewed")
    require(migrated["reward_transactions"] == [], "Startup must not create reward transactions")
    require(migrated["user_question_correct"] == [], "Startup must not create distinct-correct rows")
    require(migrated["user_missions"] == [], "Startup must not create missions")
    require(migrated["user_question_missed"] == [], "Startup must not create missed-question rows")
    require(migrated["mission_question_progress"] == [], "Startup must not create mission progress")
    require(migrated["user_active_days"] == [], "Startup must not create active-day rows")
    require(migrated["user_achievements"] == [], "Startup must not create trophies")
    require(migrated["user_cosmetics"] == [], "Startup must not create cosmetics")
    require(migrated["question_reports"] == [], "Startup must not create reports")
    require(migrated["duel_progress"] == [], "Startup must not create duel progress")
    require(migrated["duel_chat_blocks"] == [], "Startup must not create blocks")
    require(migrated["user_avatar_style"] == [], "Startup must not create avatar selections")
    require(migrated["user_theme_selection"] == [], "Startup must not create theme selections")
    with read_database(path) as database:
        indexes = {row[1] for row in database.execute("PRAGMA index_list(quiz_attempts)")}
        require({"ix_quiz_attempts_user_id", "ix_quiz_attempts_expires_at"} <= indexes,
                "Attempt indexes were not installed")
        require(database.execute("PRAGMA foreign_key_check").fetchall() == [],
                "Migration introduced invalid foreign keys")
    print("PASS legacy startup migration preserves original rows and adds gameplay tables", flush=True)


def verify_security_headers(headers, path):
    require("frame-ancestors 'none'" in headers.get("content-security-policy", ""),
            f"{path}: missing CSP frame protection")
    for name, expected in (
        ("x-content-type-options", "nosniff"),
        ("x-frame-options", "DENY"),
        ("referrer-policy", "strict-origin-when-cross-origin"),
        ("cross-origin-opener-policy", "same-origin"),
    ):
        require(headers.get(name) == expected, f"{path}: unexpected {name}")
    require("max-age=31536000" in headers.get("strict-transport-security", ""),
            f"{path}: missing HSTS")
    require(bool(headers.get("permissions-policy")), f"{path}: missing Permissions-Policy")


def verify_pwa(api, dist):
    headers, body = api.request("/manifest.webmanifest")
    require(body == (dist / "manifest.webmanifest").read_bytes(),
            "PWA manifest differs from the emitted build")
    require("application/manifest+json" in headers.get("content-type", ""),
            "PWA manifest was served with the wrong media type")
    manifest = json.loads(body)
    require(manifest.get("name") == "KwizBox" and manifest.get("start_url") == "/"
            and manifest.get("scope") == "/" and manifest.get("id") == "/"
            and manifest.get("display") == "standalone", "Unexpected PWA manifest")
    icons = manifest.get("icons")
    require(isinstance(icons, list) and bool(icons), "PWA manifest must include install icons")
    for icon in icons:
        path = icon.get("src", "")
        require(path.startswith("/") and not path.startswith("//") and ":" not in path
                and ".." not in Path(path).parts, "PWA icon must be a public local asset")
        icon_headers, icon_body = api.request(path)
        require(icon_body == (dist / path.lstrip("/")).read_bytes()
                and icon_headers.get("content-type", "").startswith("image/"),
                "PWA icon is missing, transformed or not an image")
        verify_security_headers(icon_headers, path)
    require("no-store" in headers.get("cache-control", ""), "PWA manifest must revalidate")
    verify_security_headers(headers, "/manifest.webmanifest")

    headers, body = api.request("/sw.js")
    require(body == (dist / "sw.js").read_bytes(), "Worker differs from the emitted build")
    require("javascript" in headers.get("content-type", ""), "Worker needs JavaScript MIME")
    source = body.decode()
    require("kwizbox-shell-v1-" in source and all(
        re.search(r"addEventListener\(\s*['\"]" + event + r"['\"]", source)
        for event in ("install", "activate", "fetch")
    ), "Worker must implement the versioned offline shell, not the retired no-op")
    require("no-store" in headers.get("cache-control", ""), "Worker must revalidate")
    require(headers.get("service-worker-allowed") == "/", "Worker has unexpected scope")
    require("set-cookie" not in headers, "Public worker must not issue account credentials")
    verify_security_headers(headers, "/sw.js")


def verify_frontend(api, dist):
    first_html = None
    emitted_index = (dist / "index.html").read_bytes()
    for path in ("/", "/quiz?class_level=B4&subject=Mathematics", "/admin", "/profile",
                 "/quiz?offline=true&topic=Numbers&v=legacy", "/index.html"):
        headers, body = api.request(path)
        document = body.decode()
        require(body == emitted_index, f"{path}: SPA HTML must match emitted index bytes")
        require("text/html" in headers.get("content-type", ""), f"{path}: expected SPA HTML")
        require('id="root"' in document and "KwizBox" in document, f"{path}: missing built SPA")
        require("no-store" in headers.get("cache-control", ""), f"{path}: missing cache policy")
        verify_security_headers(headers, path)
        csp = headers.get("content-security-policy", "")
        scripts = [script for attributes, script in re.findall(
            r"<script\b([^>]*)>(.*?)</script\s*>", document, re.IGNORECASE | re.DOTALL
        ) if "src=" not in attributes and script.strip()]
        require(not scripts, f"{path}: unexpected inline script in the public app shell")
        script_policy = next((part for part in csp.split(";")
                              if part.strip().startswith("script-src ")), "")
        require(script_policy.strip() == "script-src 'self' 'unsafe-eval'",
                f"{path}: script CSP changed or retains the worker-removal exception")
        require("worker-src 'self' blob:" in csp, f"{path}: missing worker CSP")
        require("set-cookie" not in headers, f"{path}: public shell must not issue credentials")
        if first_html is None:
            first_html = document
    assets = {html.unescape(url) for url in re.findall(r'(?:src|href)="([^"]+)"', first_html)
              if urllib.parse.urlsplit(url).path.startswith("/assets/")
              and urllib.parse.urlsplit(url).path.endswith((".js", ".css"))}
    require(any(urllib.parse.urlsplit(url).path.endswith(".js") for url in assets),
            "Built index has no JavaScript asset")
    require(any(urllib.parse.urlsplit(url).path.endswith(".css") for url in assets),
            "Built index has no CSS asset")
    for asset in assets:
        url = urllib.parse.urlsplit(asset)
        require(not url.query and not url.fragment, f"Built assets must have stable URLs: {asset}")
        headers, body = api.request(asset)
        expected = "javascript" if urllib.parse.urlsplit(asset).path.endswith(".js") else "text/css"
        require(expected in headers.get("content-type", "") and body
                and body == (dist / url.path.lstrip("/")).read_bytes(),
                f"Built asset missing or served as HTML: {asset}")
        verify_security_headers(headers, asset)
    _, manifest = api.json("/curriculum/manifest")
    expected_manifest = json.loads((REPOSITORY / "backend/curriculum/output/nacca_manifest.json").read_text())
    require(manifest == expected_manifest and manifest.get("subjects"),
            "Image is missing the current curriculum manifest")
    media_path = "/media/questions/body-organs.svg"
    headers, media = api.request(media_path)
    require("image/svg+xml" in headers.get("content-type", "")
            and media == (REPOSITORY / "backend/static/questions/body-organs.svg").read_bytes(),
            "Image diagram is missing, changed, or served as HTML")
    verify_security_headers(headers, media_path)
    verify_pwa(api, dist)
    for path in ("/api/ci-not-a-route", "/quiz/ci-not-a-route", "/admin/ci-not-a-route",
                 "/auth/ci-not-a-route", "/ws/ci-not-a-route", "/%61pi/ci-not-a-route",
                 "/assets/ci-missing.js", "/workbox-ci-missing.js"):
        headers, missing = api.json(path, expected=404)
        require(missing == {"detail": "Not Found"}, f"{path}: API miss fell through to the SPA")
        verify_security_headers(headers, path)
    headers, _ = api.json("/health")
    verify_security_headers(headers, "/health")
    print("PASS exact built SPA/assets, offline worker/CSP, diagram, manifests and secured API 404s",
          flush=True)


def verify_admin(api):
    for path in ADMIN_PATHS:
        api.json(path, expected=401)
    credentials = json.loads((ADMIN_FIXTURE / "credentials.json").read_text())
    api.json("/admin/token", {"username": "superadmin", "password": "incorrect-test-password"},
             expected=401)
    _, session = api.json("/admin/token", {
        "username": "superadmin", "password": credentials["admins"]["superadmin"],
    })
    token = session.get("access_token")
    require(isinstance(token, str) and bool(token)
            and session.get("token_type") == "bearer"
            and session.get("role") == "super_admin"
            and session.get("username") == "superadmin", "Invalid admin login contract")
    _, settings = api.json("/admin/settings", token=token)
    require(settings.get("image_fixture_sentinel") == "preserve this legacy value"
            and settings.get("maintenance_mode") == "false", "Admin settings lost legacy data")
    _, dashboard = api.json("/admin/dashboard", token=token)
    require(all(dashboard.get(key) == value for key, value in {
        "registered_users": 1, "total_questions": 12, "active_questions": 12, "games_played": 1,
    }.items()), "Admin dashboard does not describe the isolated legacy fixture")
    headers, body = api.request("/admin/export/users", token=token)
    require("text/csv" in headers.get("content-type", "")
            and "users.csv" in headers.get("content-disposition", ""), "Missing admin CSV export")
    reader = csv.DictReader(io.StringIO(body.decode("utf-8-sig")))
    require(reader.fieldnames == ["id", "nickname", "class", "school_code", "registered",
                                 "last_active", "score", "questions", "correct"],
            "Unexpected admin export columns")
    rows = list(reader)
    require(len(rows) == 1 and rows[0]["id"] == "41"
            and rows[0]["nickname"] == "Legacy image fixture"
            and rows[0]["score"] == "25", "Admin export lost the legacy account")
    _, audit = api.json("/admin/audit", token=token)
    require(isinstance(audit, list) and any(
        entry.get("action") == "export.users" and entry.get("admin_username") == "superadmin"
        for entry in audit
    ), "Successful admin export did not produce an audit event")
    print("PASS synthetic admin login, settings/dashboard/export/audit and unauthorized rejection", flush=True)


def verify_quiz(api, path):
    api.json("/auth/me", expected=401)
    headers, registered = api.json("/auth/register", {
        "nickname": "Isolated image learner", "password": "image-test-password-only-123",
        "class_level": "B4",
    })
    require("access_token" not in registered and "token" not in registered,
            "Player registration must not expose its JWT in the response body")
    cookie = SimpleCookie()
    cookie.load(headers.get("set-cookie", ""))
    require("kwizbox_access" in cookie, "Registration did not issue a session cookie")
    session = cookie["kwizbox_access"]
    require(session["httponly"] and session["secure"] and session["max-age"] == "2592000"
            and session["samesite"].lower() == "strict" and session["path"] == "/",
            "Image cookie flags/default lifetime do not match the runtime contract")
    # An HTTP client supplies the test cookie explicitly; browser behavior is
    # exercised by frontend/tests/e2e-rust-gameplay.mjs, not this Docker smoke.
    api.cookie = f"kwizbox_access={session.value}"
    user_id = registered["user"]["id"]
    _, profile = api.json("/auth/me")
    require(profile["id"] == user_id and profile["nickname"] == "Isolated image learner",
            "Player cookie alone did not authenticate its account")
    for admin_path in ADMIN_PATHS:
        api.json(admin_path, expected=401)
    api.json("/admin/settings", expected=401, token=session.value)
    headers, questions = api.json("/quiz/pack", {
        "class_level": "B4", "subject": "Mathematics", "count": 3,
    })
    require(isinstance(questions, list) and len(questions) == 3, "Pack must remain a JSON array")
    attempt = headers.get("x-quiz-attempt-id", "")
    require(re.fullmatch(r"[a-f0-9]{64}", attempt), "Image did not issue an attempt capability")
    require("x-quiz-attempt-id" in headers.get("access-control-expose-headers", ""),
            "CORS does not expose the attempt header")
    question_ids = [question["id"] for question in questions]
    require(len(set(question_ids)) == 3, "Pack contains duplicate questions")
    require(all("answer_index" not in question for question in questions), "Pack exposes its answer key")
    _, feedback = api.json("/quiz/check", {
        "attempt_id": attempt, "question_id": question_ids[0], "selected_index": 0,
    })
    require(feedback["is_correct"], "Issued attempt could not check its own question")
    payload = {
        "attempt_id": attempt, "class_level": "B4", "subject": "Mathematics",
        "question_ids": question_ids,
        "answers": [{"question_id": question_id, "selected_index": 0, "seconds_taken": 2.0}
                    for question_id in question_ids],
        "duration_seconds": 6, "daily": False,
    }
    _, saved = api.json("/quiz/submit", payload)
    require(saved["correct"] == 3 and saved["total"] == 3 and saved["score"] > 0,
            "Image failed to score the fixture quiz")
    require(saved["session_id"] == int(headers["x-session-id"]), "Result used a different session")
    committed = snapshot(path)
    _, retried = api.json("/quiz/submit", payload)
    require(retried == saved and snapshot(path) == committed, "Retry changed its result or credited twice")
    changed = {**payload, "duration_seconds": 7}
    api.json("/quiz/submit", changed, expected=409)
    require(snapshot(path) == committed, "Changed replay mutated persisted data")
    _, profile = api.json("/auth/me")
    require(profile["total_questions"] == 3 and profile["lifetime_score"] == saved["score"],
            "Profile totals do not reflect exactly one quiz")
    with read_database(path) as database:
        sessions = database.execute(
            "SELECT total,correct,score,status FROM quiz_sessions WHERE user_id=?", (user_id,)
        ).fetchall()
        require(sessions == [(3, 3, saved["score"], "completed")], "Expected one completed session")
        require(database.execute("SELECT COUNT(*) FROM quiz_attempts WHERE completed_at IS NOT NULL")
                .fetchone()[0] == 1, "Expected one completed attempt")
        for question_id, answered, correct in database.execute(
                "SELECT id,times_answered,times_correct FROM questions"):
            increment = int(question_id in question_ids)
            require((answered, correct) == (7 + increment, 4 + increment),
                    "Question usage was not credited exactly once")
    print("PASS real issued quiz, bound check, identical retry, changed-replay rejection and one credit", flush=True)
    return payload, saved, committed


def verify_maintenance(container, directory, committed):
    backup = directory / "image-backup.db"
    restored = directory / "image-restored.db"
    docker("exec", container, HELPER, "backup", DATABASE_URL, "/data/image-backup.db")
    result = docker("exec", container, HELPER, "verify", "sqlite:////data/image-backup.db")
    require("integrity: ok" in result.stdout and "foreign_key_check violations: 0" in result.stdout,
            "Backup helper did not verify integrity and foreign keys")
    docker("exec", container, HELPER, "restore", "/data/image-backup.db", "/data/image-restored.db")
    result = docker("exec", container, HELPER, "verify", "sqlite:////data/image-restored.db")
    require("integrity: ok" in result.stdout and "foreign_key_check violations: 0" in result.stdout,
            "Restored helper output did not verify integrity and foreign keys")
    require(snapshot(backup) == committed and snapshot(restored) == committed,
            "Image helper backup/restore lost fixture or completed gameplay rows")
    refused = docker("exec", container, HELPER, "restore", "/data/image-backup.db",
                     "/data/image-restored.db", check=False)
    require(refused.returncode != 0 and snapshot(restored) == committed,
            "Restore must refuse to overwrite an existing destination")
    print("PASS runtime helper backup, verify, restore and overwrite refusal on isolated paths", flush=True)


@contextmanager
def running_image(image, directory):
    # Keep the unique name before create: a timed-out create may still have
    # succeeded in Docker. Cleanup must also cover that uncertain outcome.
    name = f"kwizbox-image-verify-{uuid.uuid4().hex}"
    try:
        container = docker(
            "create", "--pull=never", "--name", name,
            "--label", "kwizbox.disposable-image-test=true",
            "--publish", "127.0.0.1::8080",
            "--mount", f"type=bind,src={directory},dst=/data",
            "--env", f"JWT_SECRET={secrets.token_hex(32)}",
            "--env", f"DATABASE_URL={DATABASE_URL}",
            "--env", "ENABLE_FOREIGN_KEYS=true",
            "--env", f"ALLOWED_ORIGINS={ORIGIN}",
            "--env", "RUST_LOG=warn", image,
        ).stdout.strip()
        require(re.fullmatch(r"[a-f0-9]{64}", container), "Docker did not return a container ID")
        docker("start", container)
        address = docker("port", container, "8080/tcp").stdout.strip()
        require(re.fullmatch(r"127\.0\.0\.1:\d+", address), "Image port was not bound to loopback")
        api = LocalApi(f"http://{address}")
        wait_for_health(api, container)
        _, ready = api.json("/ready")
        require(ready == {"status": "ready", "service": "KwizBox"}, "Image database is not ready")
        yield container, api
    except BaseException:
        try:
            logs = docker("logs", "--tail", "100", name, check=False, timeout=10)
            print((logs.stdout + logs.stderr)[-8000:], flush=True)
        except (OSError, subprocess.SubprocessError):
            print("Could not retrieve disposable image logs", file=sys.stderr)
        raise
    finally:
        primary_failure = sys.exc_info()[1]
        try:
            removed = docker("rm", "--force", "--volumes", name, check=False, timeout=30)
            absent = "No such container" in removed.stderr or "No such object" in removed.stderr
            require(removed.returncode == 0 or absent, "Could not remove disposable image container")
        except (AssertionError, OSError, subprocess.SubprocessError):
            if primary_failure is None:
                raise
            # Preserve the original test failure while making incomplete
            # cleanup visible. This path never hides a successful test result.
            print(f"Cleanup failed for disposable container {name}", file=sys.stderr)


def verify_fresh_migrations(connection):
    # SQLx records the numeric prefix. Parallel features can leave gaps in the
    # sequence, so compare with every migration in this checkout, in order.
    migrations = REPOSITORY / "backend-rust/migrations"
    versions = sorted(int(path.stem.split("_", 1)[0]) for path in migrations.glob("*.sql"))
    require(versions and len(set(versions)) == len(versions), "Invalid source migration list")
    installed = connection.execute(
        "SELECT version,success FROM _sqlx_migrations ORDER BY version"
    ).fetchall()
    require(installed == [(version, 1) for version in versions], "Fresh migrations are incomplete")


def verify_empty_volume(image, directory, legacy_tables):
    require(not any(directory.iterdir()), "Empty-volume test must start without a database")
    with running_image(image, directory) as (_, api):
        database = directory / "trivia.db"
        rows = snapshot(database)
        application_tables = set(legacy_tables) | {"quiz_attempts", "challenge_question_versions",
            "reward_transactions", "user_question_correct", "user_missions",
            "user_question_missed", "mission_question_progress", "user_active_days",
            "user_achievements", "user_cosmetics", "user_theme_selection", "duel_chat_blocks",
            "question_reports", "user_avatar_style", "duel_progress"}
        require(set(rows) == application_tables | {"_sqlx_migrations"},
                "Fresh image startup did not install the current complete schema")
        require(all(not rows[table] for table in application_tables),
                "Schema-only startup unexpectedly created application data")
        with read_database(database) as connection:
            require(connection.execute("PRAGMA integrity_check").fetchall() == [("ok",)],
                    "Fresh database failed its integrity check")
            require(connection.execute("PRAGMA foreign_key_check").fetchall() == [],
                    "Fresh schema contains invalid foreign keys")
            verify_fresh_migrations(connection)
        _, ready = api.json("/ready")
        require(ready == {"status": "ready", "service": "KwizBox"},
                "Empty schema is not ready")
    print("PASS empty-volume schema/readiness: zero questions/admins; content bootstrap is not certified",
          flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", required=True, help="Already-built local Docker image reference")
    arguments = parser.parse_args()
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:/@-]*", arguments.image), "Invalid image reference")
    require(shutil.which("docker"), "Docker is required; this script cannot verify the image without it")
    context = json.loads(docker("context", "inspect", "default").stdout)[0]
    endpoint = context["Endpoints"]["docker"]["Host"]
    require(endpoint.startswith(("unix://", "npipe://")), "Remote Docker endpoints are not allowed")
    image = json.loads(docker("image", "inspect", arguments.image).stdout)[0]["Id"]
    print(f"Testing locally built image {image}", flush=True)
    with tempfile.TemporaryDirectory(prefix="kwizbox-image-verify-") as temporary:
        directory = Path(temporary).resolve()
        legacy_directory = directory / "legacy"
        legacy_directory.mkdir()
        database = legacy_directory / "trivia.db"
        original = create_legacy_fixture(database)
        with running_image(image, legacy_directory) as (container, api):
            verify_migration(database, original)
            # Compare HTTP bytes against this image's emitted public build,
            # rather than accepting a fake worker or only matching MIME types.
            emitted_dist = directory / "emitted-dist"
            docker("cp", f"{container}:/app/frontend/dist", str(emitted_dist))
            verify_frontend(api, emitted_dist)
            verify_admin(api)
            payload, saved, committed = verify_quiz(api, database)
            verify_maintenance(container, legacy_directory, committed)
            docker("restart", "--time", "5", container)
            address = docker("port", container, "8080/tcp").stdout.strip()
            restarted_api = LocalApi(f"http://{address}")
            restarted_api.cookie = api.cookie
            wait_for_health(restarted_api, container)
            _, retried = restarted_api.json("/quiz/submit", payload)
            require(retried == saved and snapshot(database) == committed,
                    "Completed retry or database rows changed after image restart")
            print("PASS restart preserves the completed result and once-only credit", flush=True)
        fresh_directory = directory / "fresh"
        fresh_directory.mkdir()
        verify_empty_volume(image, fresh_directory, original)
    print("PASS all isolated Rust image checks", flush=True)


if __name__ == "__main__":
    main()
