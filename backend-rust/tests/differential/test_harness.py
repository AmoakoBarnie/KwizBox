"""Failure-path tests for the CI oracle, without running either application."""
import contextlib
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import Mock, patch

import run_differential as harness


class HarnessTests(unittest.TestCase):
    def test_extra_json_keys_are_reported(self):
        self.assertEqual(
            harness.first_diff({"user": {"id": 1}}, {"user": {"id": 1, "token": "unexpected"}}),
            "root.user.token: unexpected in rust",
        )

    def test_matching_server_errors_are_not_success(self):
        with self.assertRaisesRegex(AssertionError, "expected HTTP 200, got 500"):
            harness.require_success((500, {"detail": "same error on both servers"}), "oracle")

    def test_numeric_serializer_equivalence_does_not_hide_boolean_change(self):
        harness.require_equal({"accuracy": 1}, {"accuracy": 1.0}, "JSON numbers")
        with self.assertRaisesRegex(AssertionError, "bool vs int"):
            harness.require_equal({"is_correct": True}, {"is_correct": 1}, "JSON boolean")

    def test_empty_duplicate_and_answer_leaking_packs_fail(self):
        for pack in ([], [{"id": 1}, {"id": 1}], [{"id": 1, "answer_index": 0}, {"id": 2}]):
            with self.subTest(pack=pack), self.assertRaises(AssertionError):
                harness.validated_pack(pack, [1, 2])

    def test_nonlocal_url_is_rejected_before_http(self):
        with patch.object(harness.OPENER, "open") as send:
            for url in ("https://example.com/health", "http://127.0.0.1.example.com:80/health",
                        "http://name:password@127.0.0.1:8098/health"):
                with self.subTest(url=url), self.assertRaises(AssertionError):
                    harness.request(url)
            send.assert_not_called()

    def test_failed_second_start_stops_first_process(self):
        process = Mock()
        process.poll.return_value = None
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(harness.subprocess, "Popen", side_effect=[process, OSError("cannot start")]):
                with self.assertRaisesRegex(OSError, "cannot start"):
                    with contextlib.ExitStack() as cleanup:
                        harness.start_process(cleanup, Path(directory) / "one.log", ["one"], {}, directory)
                        harness.start_process(cleanup, Path(directory) / "two.log", ["two"], {}, directory)
        process.terminate.assert_called_once()
        process.wait.assert_called_once_with(timeout=5)

    def test_stuck_process_is_killed_after_bounded_wait(self):
        process = Mock()
        process.poll.return_value = None
        process.wait.side_effect = [subprocess.TimeoutExpired("fixture", 5), 0]
        harness.stop_process(process)
        process.terminate.assert_called_once()
        process.kill.assert_called_once()
        self.assertEqual(process.wait.call_count, 2)

    def test_failed_health_never_counts_as_ready(self):
        process = Mock()
        process.poll.return_value = None
        with patch.object(harness, "http", return_value=(500, {"detail": "unavailable"})), \
             patch.object(harness.time, "monotonic", side_effect=[0, 0, 31]), \
             patch.object(harness.time, "sleep"):
            with self.assertRaisesRegex(AssertionError, "expected health/readiness"):
                harness.wait_ready([process, process])


if __name__ == "__main__":
    unittest.main()
