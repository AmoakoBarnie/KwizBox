#!/usr/bin/env python3
"""Smoke-test a built Rust image using only disposable, local Docker data.

    docker build -f backend-rust/Dockerfile -t kwizbox-rust:ci .
    python3 scripts/verify_rust_image.py --image kwizbox-rust:ci

Requires Python 3.11+ and a local Docker Engine. No Python packages, production
URL, database path, credentials or Fly access are accepted. The fixture is a
populated legacy schema, without SQLx migration history or quiz_attempts; the
image must upgrade it in place. This is an HTTP/container check, not a browser
test. The separate browser CI job verifies rendered UI behavior.
"""

import argparse
import base64
from contextlib import closing
import hashlib
import html
from http.cookies import SimpleCookie
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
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
    with sqlite3.connect(path) as database:
        database.executescript(schema)
        database.execute("PRAGMA foreign_keys=ON")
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

    def request(self, path, payload=None, expected=200, timeout=10):
        require(path.startswith("/") and not path.startswith("//"), "Expected a local path")
        headers = {"Origin": ORIGIN}
        if self.cookie:
            headers["Cookie"] = self.cookie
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
        require(status == expected, f"{path}: expected {expected}, got {status}: {body[:400]!r}")
        return result_headers, body

    def json(self, path, payload=None, expected=200):
        headers, body = self.request(path, payload, expected)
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
    require(set(migrated) == set(original) | {"quiz_attempts"},
            "Legacy startup must add only quiz_attempts, without a synthetic SQLx baseline")
    require(all(migrated[table] == rows for table, rows in original.items()),
            "Additive startup migration changed existing fixture rows")
    require(migrated["quiz_attempts"] == [], "Startup must not create gameplay attempts")
    with read_database(path) as database:
        indexes = {row[1] for row in database.execute("PRAGMA index_list(quiz_attempts)")}
        require({"ix_quiz_attempts_user_id", "ix_quiz_attempts_expires_at"} <= indexes,
                "Attempt indexes were not installed")
        require(database.execute("PRAGMA foreign_key_check").fetchall() == [],
                "Migration introduced invalid foreign keys")
    print("PASS legacy startup migration preserves all original rows and adds attempts", flush=True)


def verify_frontend(api):
    first_html = None
    for path in ("/", "/quiz?class_level=B4&subject=Mathematics", "/admin", "/profile"):
        headers, body = api.request(path)
        document = body.decode()
        require("text/html" in headers.get("content-type", ""), f"{path}: expected SPA HTML")
        require('id="root"' in document and "KwizBox" in document, f"{path}: missing built SPA")
        require("no-store" in headers.get("cache-control", ""), f"{path}: missing cache policy")
        csp = headers.get("content-security-policy", "")
        require("frame-ancestors 'none'" in csp, f"{path}: missing CSP")
        require(headers.get("x-content-type-options") == "nosniff", f"{path}: missing nosniff")
        scripts = [script for attributes, script in re.findall(
            r"<script\b([^>]*)>(.*?)</script\s*>", document, re.IGNORECASE | re.DOTALL
        ) if "src=" not in attributes and "navigator.serviceWorker" in script]
        require(len(scripts) == 1, f"{path}: missing or duplicated recovery script")
        digest = base64.b64encode(hashlib.sha256(scripts[0].encode()).digest()).decode()
        script_policy = next((part for part in csp.split(";")
                              if part.strip().startswith("script-src ")), "")
        require(f"'sha256-{digest}'" in script_policy, f"{path}: recovery CSP hash mismatch")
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
        headers, body = api.request(asset)
        expected = "javascript" if urllib.parse.urlsplit(asset).path.endswith(".js") else "text/css"
        require(expected in headers.get("content-type", "") and body,
                f"Built asset missing or served as HTML: {asset}")
        require("content-security-policy" in headers, f"Asset missing CSP: {asset}")
    _, manifest = api.json("/curriculum/manifest")
    expected_manifest = json.loads((REPOSITORY / "backend/curriculum/output/nacca_manifest.json").read_text())
    require(manifest == expected_manifest and manifest.get("subjects"),
            "Image is missing the current curriculum manifest")
    print("PASS built SPA routes, JS/CSS assets, recovery CSP hash and curriculum manifest", flush=True)


def verify_quiz(api, path):
    headers, registered = api.json("/auth/register", {
        "nickname": "Isolated image learner", "password": "image-test-password-only-123",
        "class_level": "B4",
    })
    cookie = SimpleCookie()
    cookie.load(headers.get("set-cookie", ""))
    require("kwizbox_access" in cookie, "Registration did not issue a session cookie")
    session = cookie["kwizbox_access"]
    require(session["httponly"] and session["secure"] and session["max-age"] == "2592000",
            "Image cookie flags/default lifetime do not match the runtime contract")
    # An HTTP client supplies the test cookie explicitly; browser behavior is
    # exercised by frontend/tests/e2e-rust-gameplay.mjs, not this Docker smoke.
    api.cookie = f"kwizbox_access={session.value}"
    user_id = registered["user"]["id"]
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
    container = None
    with tempfile.TemporaryDirectory(prefix="kwizbox-image-verify-") as temporary:
        directory = Path(temporary).resolve()
        database = directory / "trivia.db"
        original = create_legacy_fixture(database)
        try:
            container = docker(
                "create", "--pull=never", "--name", f"kwizbox-image-verify-{uuid.uuid4().hex}",
                "--label", "kwizbox.disposable-image-test=true",
                "--publish", "127.0.0.1::8080",
                "--mount", f"type=bind,src={directory},dst=/data",
                "--env", "JWT_SECRET=isolated-docker-image-verification-key",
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
            require(ready["status"] == "ready", "Image database is not ready")
            verify_migration(database, original)
            verify_frontend(api)
            payload, saved, committed = verify_quiz(api, database)
            verify_maintenance(container, directory, committed)
            docker("restart", "--time", "5", container)
            address = docker("port", container, "8080/tcp").stdout.strip()
            restarted_api = LocalApi(f"http://{address}")
            restarted_api.cookie = api.cookie
            wait_for_health(restarted_api, container)
            _, retried = restarted_api.json("/quiz/submit", payload)
            require(retried == saved and snapshot(database) == committed,
                    "Completed retry or database rows changed after image restart")
            print("PASS restart preserves the completed result and once-only credit", flush=True)
            print("PASS all isolated Rust image checks", flush=True)
        except Exception:
            if container:
                logs = docker("logs", "--tail", "100", container, check=False)
                print((logs.stdout + logs.stderr)[-8000:], flush=True)
            raise
        finally:
            if container:
                removed = docker("rm", "--force", "--volumes", container, check=False)
                require(removed.returncode == 0, f"Could not remove disposable container {container}")


if __name__ == "__main__":
    main()
