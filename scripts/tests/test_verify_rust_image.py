"""Failure-path checks for the disposable image verifier; no Docker required."""

from contextlib import redirect_stderr, redirect_stdout
import importlib.util
import io
import json
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import unittest
from unittest.mock import MagicMock, patch


SPEC = importlib.util.spec_from_file_location(
    "verify_rust_image", Path(__file__).resolve().parents[1] / "verify_rust_image.py"
)
verifier = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(verifier)


class ImageVerifierTests(unittest.TestCase):
    @staticmethod
    def pwa_fixture(directory):
        dist = Path(directory)
        manifest = {
            "name": "KwizBox", "id": "/", "start_url": "/", "scope": "/",
            "display": "standalone", "icons": [{"src": "/favicon.svg", "sizes": "any"}],
        }
        (dist / "manifest.webmanifest").write_text(json.dumps(manifest))
        (dist / "sw.js").write_text(
            "const CACHE='kwizbox-shell-v1-fixture';\n"
            "self.addEventListener('install', () => {});\n"
            "self.addEventListener('activate', () => {});\n"
            "self.addEventListener('fetch', () => {});\n"
        )
        (dist / "favicon.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"/>')
        security = {
            "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-eval'; "
                                       "worker-src 'self' blob:; frame-ancestors 'none'",
            "x-content-type-options": "nosniff", "x-frame-options": "DENY",
            "referrer-policy": "strict-origin-when-cross-origin",
            "cross-origin-opener-policy": "same-origin",
            "strict-transport-security": "max-age=31536000; includeSubDomains",
            "permissions-policy": "geolocation=(), microphone=(), camera=()",
            "cache-control": "no-store",
        }
        responses = {
            "/manifest.webmanifest": ({**security, "content-type": "application/manifest+json"},
                                      (dist / "manifest.webmanifest").read_bytes()),
            "/sw.js": ({**security, "content-type": "application/javascript; charset=utf-8",
                        "service-worker-allowed": "/"}, (dist / "sw.js").read_bytes()),
            "/favicon.svg": ({**security, "content-type": "image/svg+xml"},
                             (dist / "favicon.svg").read_bytes()),
        }
        api = MagicMock()
        api.request.side_effect = lambda path: responses[path]
        return dist, api, responses

    def test_pwa_gate_checks_exact_emitted_worker_manifest_and_icons(self):
        with tempfile.TemporaryDirectory() as directory:
            dist, api, _ = self.pwa_fixture(directory)
            verifier.verify_pwa(api, dist)
            self.assertEqual([call.args[0] for call in api.request.call_args_list],
                             ["/manifest.webmanifest", "/favicon.svg", "/sw.js"])

    def test_pwa_gate_rejects_transformed_and_retired_workers(self):
        for broken in ("transformed", "retired", "scope", "cache", "mime", "cookie"):
            with self.subTest(broken=broken), tempfile.TemporaryDirectory() as directory:
                dist, api, responses = self.pwa_fixture(directory)
                headers, body = responses["/sw.js"]
                if broken == "transformed":
                    body += b"/* injected */"
                elif broken == "retired":
                    body = b"self.addEventListener('fetch', e => e.respondWith(fetch(e.request)))"
                    (dist / "sw.js").write_bytes(body)
                elif broken == "scope":
                    headers["service-worker-allowed"] = "/assets/"
                elif broken == "cache":
                    headers["cache-control"] = "public, max-age=31536000, immutable"
                elif broken == "mime":
                    headers["content-type"] = "text/html"
                else:
                    headers["set-cookie"] = "kwizbox_access=fixture"
                responses["/sw.js"] = headers, body
                with self.assertRaises(AssertionError):
                    verifier.verify_pwa(api, dist)

    def test_pwa_gate_rejects_incomplete_or_external_install_metadata(self):
        for broken in ("icons", "scope", "external_icon", "manifest_bytes"):
            with self.subTest(broken=broken), tempfile.TemporaryDirectory() as directory:
                dist, api, responses = self.pwa_fixture(directory)
                headers, body = responses["/manifest.webmanifest"]
                manifest = json.loads(body)
                if broken == "icons":
                    del manifest["icons"]
                elif broken == "scope":
                    manifest["scope"] = "/admin/"
                elif broken == "external_icon":
                    manifest["icons"] = [{"src": "https://example.invalid/icon.svg"}]
                else:
                    manifest["name"] = "Unexpected replacement"
                body = json.dumps(manifest).encode()
                if broken != "manifest_bytes":
                    (dist / "manifest.webmanifest").write_bytes(body)
                responses["/manifest.webmanifest"] = headers, body
                with self.assertRaises(AssertionError):
                    verifier.verify_pwa(api, dist)

    def test_frontend_gate_rejects_injected_html_and_relaxed_script_csp(self):
        for broken in ("injected_html", "inline_script", "relaxed_csp"):
            with self.subTest(broken=broken), tempfile.TemporaryDirectory() as directory:
                dist, api, responses = self.pwa_fixture(directory)
                document = b'<html><head><title>KwizBox</title></head><body><div id="root"></div></body></html>'
                (dist / "index.html").write_bytes(document)
                headers = {**responses["/sw.js"][0], "content-type": "text/html; charset=utf-8"}
                if broken in ("injected_html", "inline_script"):
                    document = document.replace(b"<head>", b"<head><script>navigator.serviceWorker.getRegistrations()</script>")
                    if broken == "inline_script":
                        (dist / "index.html").write_bytes(document)
                else:
                    headers["content-security-policy"] = headers["content-security-policy"].replace(
                        "script-src 'self' 'unsafe-eval'", "script-src 'self' 'unsafe-inline'")
                api.request.side_effect = None
                api.request.return_value = headers, document
                with self.assertRaises(AssertionError):
                    verifier.verify_frontend(api, dist)
                self.assertEqual(api.request.call_count, 1)

    def test_synthetic_admin_survives_additive_migration(self):
        with tempfile.TemporaryDirectory() as temporary:
            database = Path(temporary) / "trivia.db"
            original = verifier.create_legacy_fixture(database)
            self.assertEqual(len(original), 13)
            self.assertEqual(len(original["admin_users"]), 1)
            self.assertEqual(original["admin_users"][0][1], "superadmin")
            self.assertEqual(len(original["users"]), 1)
            self.assertEqual(len(original["questions"]), 12)
            with sqlite3.connect(database) as connection:
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0002_quiz_attempts.sql").read_text())
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0003_challenge_question_versions.sql").read_text())
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0004_rewards.sql").read_text())
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0005_missions.sql").read_text())
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0006_achievements.sql").read_text())
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0007_shop.sql").read_text())
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0008_duel_chat_blocks.sql").read_text())
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0009_question_reports.sql").read_text())
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0010_avatar_style.sql").read_text())
                connection.executescript((verifier.REPOSITORY /
                    "backend-rust/migrations/0011_duel_progress.sql").read_text())
            with redirect_stdout(io.StringIO()):
                verifier.verify_migration(database, original)
            with sqlite3.connect(database) as connection:
                connection.execute("UPDATE admin_users SET role='moderator'")
            with self.assertRaisesRegex(AssertionError, "changed existing"):
                verifier.verify_migration(database, original)

    def test_reports_upgrade_preserves_saved_avatar_and_review_on_restart(self):
        migrations = sorted((verifier.REPOSITORY / "backend-rust/migrations").glob("*.sql"))
        with tempfile.TemporaryDirectory() as temporary:
            database = Path(temporary) / "upgrade.db"
            verifier.create_legacy_fixture(database)
            # The avatar change reached main before the lower-numbered reports migration.
            with sqlite3.connect(database) as db:
                db.execute("PRAGMA foreign_keys=ON")
                for path in migrations[1:]:
                    if not path.name.startswith("0009_"):
                        db.executescript(path.read_text())
                db.execute("INSERT INTO user_avatar_style VALUES (41, 'braids', 'classic')")
            before = verifier.snapshot(database)
            self.assertNotIn("question_reports", before)

            def upgrade():
                with sqlite3.connect(database) as db:
                    db.execute("PRAGMA foreign_keys=ON")
                    for path in migrations[1:]:
                        db.executescript(path.read_text())
                    self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
                return verifier.snapshot(database)

            self.assertEqual(upgrade(), {**before, "question_reports": []})
            with sqlite3.connect(database) as db:
                db.execute("""INSERT INTO question_reports
                    (question_id, reason, snapshot_json, status, revision, reviewed_by, reviewed_at)
                    VALUES (1, 'wording', '{"id":1}', 'verified', 1, 'superadmin', CURRENT_TIMESTAMP)""")
                db.execute("""INSERT INTO audit_logs (admin_username, action, target)
                    VALUES ('superadmin', 'question.review', 'report:1')""")
            reviewed = verifier.snapshot(database)
            self.assertEqual(upgrade(), reviewed)

    def test_fresh_migrations_require_every_shipped_version_and_no_unexpected_rows(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.execute("CREATE TABLE _sqlx_migrations (version INTEGER PRIMARY KEY, success INTEGER)")
        for migration in (verifier.REPOSITORY / "backend-rust/migrations").glob("*.sql"):
            version, _ = migration.name.split("_", 1)
            db.execute("INSERT INTO _sqlx_migrations VALUES (?, 1)", (int(version),))
        db.commit()
        verifier.verify_fresh_migrations(db)
        for sql in (
            "DELETE FROM _sqlx_migrations WHERE version = 9",
            "DELETE FROM _sqlx_migrations WHERE version = 10",
            "DELETE FROM _sqlx_migrations WHERE version = 11",
            "UPDATE _sqlx_migrations SET success = 0 WHERE version = 10",
            "INSERT INTO _sqlx_migrations VALUES (99999, 1)",
        ):
            with self.subTest(sql=sql):
                db.execute(sql)
                with self.assertRaisesRegex(AssertionError, "Fresh migrations are incomplete"):
                    verifier.verify_fresh_migrations(db)
                db.rollback()

    def test_timed_out_create_is_cleaned_up_by_its_reserved_name(self):
        calls = []

        def docker(*arguments, **kwargs):
            calls.append(arguments)
            if arguments[0] == "create":
                raise subprocess.TimeoutExpired("docker create", 60)
            return subprocess.CompletedProcess(arguments, 0, "", "")

        with patch.object(verifier, "docker", docker), redirect_stdout(io.StringIO()):
            with self.assertRaises(subprocess.TimeoutExpired):
                with verifier.running_image("sha256:fixture", Path("/unused-fixture")):
                    self.fail("A timed-out create cannot produce a successful test context")
        create = calls[0]
        reserved_name = create[create.index("--name") + 1]
        self.assertEqual(calls[-1], ("rm", "--force", "--volumes", reserved_name))

    def test_cleanup_failure_cannot_pass_or_replace_the_original_failure(self):
        def docker(*arguments, **kwargs):
            if arguments[0] == "create":
                return subprocess.CompletedProcess(arguments, 0, "a" * 64, "")
            if arguments[0] == "port":
                return subprocess.CompletedProcess(arguments, 0, "127.0.0.1:9876", "")
            if arguments[0] == "rm":
                return subprocess.CompletedProcess(arguments, 1, "", "daemon failed")
            return subprocess.CompletedProcess(arguments, 0, "", "")

        api = MagicMock()
        api.json.return_value = ({}, {"status": "ready", "service": "KwizBox"})
        with patch.object(verifier, "docker", docker), \
                patch.object(verifier, "LocalApi", return_value=api), \
                patch.object(verifier, "wait_for_health"), \
                redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            with self.assertRaisesRegex(AssertionError, "Could not remove"):
                with verifier.running_image("sha256:fixture", Path("/unused-fixture")):
                    pass
            with self.assertRaisesRegex(ValueError, "original failure"):
                with verifier.running_image("sha256:fixture", Path("/unused-fixture")):
                    raise ValueError("original failure")

    def test_unexpected_auth_response_does_not_leak_token(self):
        response = MagicMock()
        response.__enter__.return_value = response
        response.status = 200
        response.headers = {"Content-Type": "application/json"}
        response.read.return_value = b'{"access_token":"secret-test-token"}'
        api = verifier.LocalApi("http://127.0.0.1:9876")
        api.opener = MagicMock()
        api.opener.open.return_value = response
        with self.assertRaises(AssertionError) as failure:
            api.json("/admin/token", {"username": "test", "password": "test"}, expected=401)
        self.assertNotIn("secret-test-token", str(failure.exception))
        self.assertIn("expected 401, got 200", str(failure.exception))

    def test_player_cookie_and_body_fail_closed(self):
        # Stop before gameplay: these insecure registration responses must fail
        # immediately, even if a backend still accepts the returned token.
        for suffix, token_field in (("SameSite=Lax", {}),
                                    ("SameSite=Strict", {"access_token": ""})):
            with self.subTest(suffix=suffix, token_field=token_field):
                api = MagicMock()
                api.json.side_effect = [
                    ({}, {"detail": "Not authenticated"}),
                    ({"set-cookie": "kwizbox_access=fixture; Path=/; HttpOnly; Secure; "
                                    "Max-Age=2592000; " + suffix},
                     {"user": {"id": 1}, **token_field}),
                ]
                with self.assertRaises(AssertionError):
                    verifier.verify_quiz(api, Path("/unused-fixture"))
                self.assertEqual(api.json.call_count, 2)


if __name__ == "__main__":
    unittest.main()
