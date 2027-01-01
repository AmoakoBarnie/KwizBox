"""No live API, user records, service processes or provider access."""
from contextlib import closing, redirect_stdout
import io
import json
import os
from pathlib import Path
import runpy
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from backend import tool_db, verify_and_restart
from backend.curriculum import parse_nacca, push_questions

ROOT = Path(__file__).resolve().parents[2]
READERS = ("backend/audit_all.py", "backend/check_opts.py", "backend/inspect_db.py",
           "backend/read_all_questions.py", "backend/verify_and_restart.py", "backend/verify_fixes.py")
WRITERS = ("backend/fix_opts.py", "backend/fix_phase3.py", "backend/fix_phase3_final.py",
           "backend/gen_fill.py", "backend/gen_more2.py", "backend/gen_more_qs.py",
           "backend/curriculum/remap_topics.py", "scripts/generate_shs_questions.py")
OPTIONS = "backend/fix_opts.py"


class WorkingCopyTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name).resolve()
        self.db = self.folder / "working # copy.db"
        with closing(sqlite3.connect(self.db)) as db, db:
            db.executescript((ROOT / "backend-rust/migrations/0001_initial_sqlite_schema.sql").read_text())
            db.executemany("""
                INSERT INTO questions
                (id,subject,class_level,topic,strand,sub_topic,difficulty,question,
                 option_a,option_b,option_c,option_d,answer_index,explanation,is_active)
                VALUES (?, 'Science', 'B4', ?, 'General', 'Fixture', 'Easy', 'A stem with ...',
                        'A. A. First', 'B. Second', 'C. Third', 'D. Fourth', 0, 'Fixture', ?)
            """, [(215, "UNDERSTANDING THE ENVIRONMENT", 1), (542, "GENERAL", 1), (600, "Other", 0)])

    def invoke(self, script, *args, path=None, unset=False, **extra):
        env = {"LANG": "C.UTF-8", "PATH": "", **extra}
        if not unset:
            env["KWIZBOX_TOOL_DB"] = str(self.db if path is None else path)
        return subprocess.run([sys.executable, "-B", ROOT / script, *args], env=env, cwd=self.folder,
                              timeout=30, capture_output=True, text=True)

    def test_imports_do_not_connect_or_launch(self):
        with patch.dict(os.environ, {"KWIZBOX_TOOL_DB": str(self.db)}, clear=True), \
                patch("sqlite3.connect", side_effect=AssertionError), \
                patch("subprocess.Popen", side_effect=AssertionError), \
                patch("socket.socket.connect", side_effect=AssertionError):
            for script in (*READERS, *WRITERS, "backend/curriculum/push_questions.py",
                           "backend/curriculum/generate_questions.py"):
                with self.subTest(script=script):
                    runpy.run_path(str(ROOT / script), run_name="import_probe")

    def test_closed_copy_required_by_every_script(self):
        missing = self.folder / "missing.db"
        for script in (*READERS, *WRITERS):
            args = ["--apply"] if script in WRITERS else []
            for path in (None, "", self.folder, missing):
                with self.subTest(script=script, path=path):
                    result = self.invoke(script, *args, path=path, unset=path is None)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("KWIZBOX_TOOL_DB", result.stderr)
                    self.assertNotIn(str(self.folder), result.stderr)
        self.assertFalse(missing.exists())

    def test_writers_need_explicit_apply(self):
        before = self.db.read_bytes()
        for script in WRITERS:
            with self.subTest(script=script):
                self.assertIn("--apply", self.invoke(script).stderr)
        self.assertEqual(self.db.read_bytes(), before)

    def test_links_checkout_service_and_hot_copies_refused(self):
        before = self.db.read_bytes()
        link = self.folder / "alias.db"
        link.symlink_to(self.db)
        directory = self.folder / "linked-folder"
        directory.symlink_to(self.folder, target_is_directory=True)
        for target in (link, directory / self.db.name, ROOT / "AGENTS.md", self.db.name):
            self.assertIn("KWIZBOX_TOOL_DB", self.invoke(OPTIONS, "--apply", path=target).stderr)
        hard = self.folder / "hard.db"
        os.link(self.db, hard)
        self.assertIn("KWIZBOX_TOOL_DB", self.invoke(OPTIONS, "--apply", path=hard).stderr)
        hard.unlink()
        for url in ("sqlite:///" + str(self.db), "sqlite:///" + self.db.as_uri() + "?mode=rw&uri=true",
                    "sqlite+aiosqlite:///" + self.db.as_uri(), self.db.as_uri()):
            self.assertIn("KWIZBOX_TOOL_DB", self.invoke(OPTIONS, "--apply", DATABASE_URL=url).stderr)
        journal = Path(str(self.db) + "-wal")
        journal.touch()
        self.assertIn("KWIZBOX_TOOL_DB", self.invoke(OPTIONS, "--apply").stderr)
        self.assertEqual(self.db.read_bytes(), before)

    def test_incompatible_files_fail_privately(self):
        for data in (b"", b"synthetic non-database content"):
            self.db.write_bytes(data)
            result = self.invoke(OPTIONS, "--apply")
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn(str(self.db), result.stderr)
            self.assertEqual(data, self.db.read_bytes())

    def test_readers_are_offline_and_read_only(self):
        before = self.db.read_bytes()
        for script in READERS:
            with self.subTest(script=script):
                result = self.invoke(script)
                self.assertEqual(result.returncode, 0, result.stderr)
        with patch.dict(os.environ, {"KWIZBOX_TOOL_DB": str(self.db)}, clear=True), patch.object(sys, "argv", ["read"]):
            with self.assertRaises(SystemExit):
                tool_db.run_tool(lambda db: db.execute("DELETE FROM questions"))
        self.assertEqual(before, self.db.read_bytes())

    def test_bad_verification_stops_without_process_or_network(self):
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("UPDATE questions SET subject='Mathematics', topic='Number Operations', question='Find the area'")
            with patch("subprocess.Popen") as launch, patch("socket.socket.connect") as network, redirect_stdout(io.StringIO()):
                with self.assertRaisesRegex(SystemExit, "failed"):
                    verify_and_restart.verify(db)
                launch.assert_not_called()
                network.assert_not_called()
        self.assertNotEqual(self.invoke("backend/verify_and_restart.py").returncode, 0)

    def test_repairs_repeat_without_changing_stems_or_inactive_rows(self):
        self.assertIn("double: 2", self.invoke("backend/check_opts.py").stdout)
        for count in (2, 0):
            result = self.invoke(OPTIONS, "--apply")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(f"on {count} questions", result.stdout)
        with closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute("SELECT option_a FROM questions ORDER BY id").fetchall(),
                             [("First",), ("First",), ("A. A. First",)])
            self.assertEqual(db.execute("SELECT DISTINCT question FROM questions").fetchall(), [("A stem with ...",)])

    def test_failed_write_rolls_back_earlier_rows(self):
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("""CREATE TRIGGER stop_repair BEFORE UPDATE ON questions WHEN OLD.id=542
                          BEGIN SELECT RAISE(ABORT, 'private fixture'); END""")
        result = self.invoke(OPTIONS, "--apply")
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("private fixture", result.stderr)
        self.assertIn("double: 2", self.invoke("backend/check_opts.py").stdout)

    def test_generators_and_remappers_repeat_from_another_directory(self):
        for script in WRITERS[1:]:
            with self.subTest(script=script):
                def run():
                    result = self.invoke(script, "--apply")
                    self.assertEqual(result.returncode, 0, result.stderr)
                    with closing(sqlite3.connect(self.db)) as db:
                        return db.execute("SELECT count(*) FROM questions").fetchone()[0]
                self.assertEqual(run(), run())
        self.assertEqual(len(list(self.folder.glob("shs-*.json"))), 1)

    def test_export_failure_rolls_back_inserts_and_cleans_up(self):
        from scripts import generate_shs_questions as shs

        with patch.dict(os.environ, {"KWIZBOX_TOOL_DB": str(self.db)}, clear=True), \
                patch.object(sys, "argv", ["generate", "--apply"]), patch.object(sys, "path", sys.path.copy()), \
                patch.object(shs.os, "fsync", side_effect=OSError), redirect_stdout(io.StringIO()):
            with self.assertRaisesRegex(SystemExit, "export failed"):
                shs.main()
        self.assertFalse(list(self.folder.glob("shs-*.json")))
        with closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM questions").fetchone()[0], 3)

    def test_manifest_is_validated_before_writes(self):
        source = self.folder / "sample.pdf"
        source.touch()
        manifest = self.folder / "nacca_manifest.json"
        original = '{"subjects":[{"code":"existing"}]}'
        manifest.write_text(original)
        with patch.object(parse_nacca, "OUTPUT_DIR", self.folder), \
                patch.object(parse_nacca, "parse_pdf", return_value={"levels": []}) as parse, \
                patch.object(sys, "argv", ["parse", "--url", str(source), "--subject-name", ""]), \
                redirect_stdout(io.StringIO()):
            for name in ("NaCCA Manifest", "nacca_manifest", "quiz_bank_vetted", "../science"):
                sys.argv[-1] = name
                with self.assertRaises(SystemExit):
                    parse_nacca.main()
                self.assertEqual(manifest.read_text(), original)
            sys.argv[-1] = "Science"
            subject = self.folder / "science.json"
            subject.symlink_to(manifest)
            with self.assertRaises(SystemExit):
                parse_nacca.main()
            subject.unlink()
            manifest.write_text("{}")
            with self.assertRaises(SystemExit):
                parse_nacca.main()
            parse.assert_not_called()
            self.assertFalse(subject.exists())
            manifest.write_text(original)
            parse_nacca.main()
            self.assertEqual(json.loads(subject.read_text()), {"levels": []})
            self.assertEqual([s["code"] for s in json.loads(manifest.read_text())["subjects"]], ["existing", "science"])

    def test_invalid_api_reply_never_counts_as_created(self):
        bank = self.folder / "fixture.json"
        bank.write_text(json.dumps([dict(subject="Science", question="Fixture?", options=["a", "b"], answer_index=0)] * 2))
        with patch.object(push_questions, "BANK", bank), patch.object(push_questions, "post") as post, \
                patch.dict(os.environ, {"ADMIN_USERNAME": "fixture-user", "ADMIN_PASSWORD": "fixture-value"}, clear=True), \
                patch.object(sys, "argv", ["push", "--apply"]):
            for invalid in ({}, {"id": False}, {"id": 0}, {"id": None}, {"id": "1"}):
                post.side_effect = [{"access_token": "fixture-only"}, {"id": 1}, invalid]
                with self.assertRaisesRegex(SystemExit, "after 1 confirmed"):
                    push_questions.main()

    def test_api_import_requires_opt_in_and_never_follows_redirects(self):
        bank = self.folder / "fixture.json"
        bank.write_text(json.dumps([dict(subject="Science", question="Fixture?", options=["a", "b"], answer_index=0)]))
        output = io.StringIO()
        with patch.object(push_questions, "BANK", bank), patch.object(push_questions, "HTTPConnection") as client, \
                patch.dict(os.environ, {"ADMIN_USERNAME": "fixture-user", "ADMIN_PASSWORD": "fixture-value"}, clear=True), \
                patch.object(sys, "argv", ["push"]), redirect_stdout(output):
            with self.assertRaises(SystemExit):
                push_questions.main()
            client.assert_not_called()
            sys.argv.append("--apply")
            response = client.return_value.getresponse.return_value
            response.status = 302
            with self.assertRaisesRegex(SystemExit, "302"):
                push_questions.main()
            client.assert_called_once_with("127.0.0.1", 8001, timeout=30)
            response.status = 200
            response.read.side_effect = [b'{"access_token":"fixture-only"}', b'{"id":1}']
            push_questions.main()
            self.assertEqual(client.call_count, 3)
        self.assertNotIn("fixture", output.getvalue())
