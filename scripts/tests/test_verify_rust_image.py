"""Failure-path checks for the disposable image verifier; no Docker required."""

from contextlib import redirect_stderr, redirect_stdout
import importlib.util
import io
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
            with redirect_stdout(io.StringIO()):
                verifier.verify_migration(database, original)
            with sqlite3.connect(database) as connection:
                connection.execute("UPDATE admin_users SET role='moderator'")
            with self.assertRaisesRegex(AssertionError, "changed existing"):
                verifier.verify_migration(database, original)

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
