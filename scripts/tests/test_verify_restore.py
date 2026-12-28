"""Local restoration must compare the full snapshot without disclosing its rows."""

from contextlib import closing
from pathlib import Path
import json
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from scripts import verify_restore as vr


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "offline copy.db"
        with closing(sqlite3.connect(self.path)) as db:
            for migration in sorted((vr.CATALOGUE.parent / "migrations").glob("*.sql")):
                db.executescript(migration.read_text())
            db.execute("INSERT INTO users(id,nickname,is_active,lifetime_score) VALUES(1,'private',1,17)")
            questions = json.loads((vr.CATALOGUE / "reviewed_questions.json").read_text())
            self.size = len(questions)
            questions = [q for q in questions if -1999999 <= q["id"] <= -1000000]
            for item in questions[:3]:
                item["authored_batch"] = "restore-test"
            db.execute((vr.CATALOGUE / "install_reviewed_authored.sql").read_text(),
                       (json.dumps(questions[:3]), "restore-test"))
            db.execute("UPDATE questions SET is_active=0 WHERE id=?", (questions[0]["id"],))
            db.execute("UPDATE questions SET question='different' WHERE id=?", (questions[1]["id"],))
            db.commit()
        self.digest = vr.checksum(self.path)

    def test_only_active_matches_count_and_no_source_changes(self):
        report = vr.rehearse(self.path, self.digest)
        self.assertEqual(vr.checksum(self.path), self.digest)
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])
        self.assertGreater(report.pop("tables_compared"), 4)
        self.assertEqual(report, dict(stored=3, active=2, active_reviewed=1,
                                      reviewed_in_checkout=self.size, practice_mapped=1))

    def test_incorrect_checksum_and_live_sidecar(self):
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            vr.rehearse(self.path, "0" * 64)
        Path(str(self.path) + "-wal").touch()
        with self.assertRaisesRegex(ValueError, "standalone"):
            vr.rehearse(self.path, self.digest)

    def test_bad_foreign_key(self):
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("PRAGMA foreign_keys=OFF")
            db.execute("""INSERT INTO quiz_attempts
                (attempt_id,user_id,config_json,questions_json,created_at,expires_at)
                VALUES(?,998,'{}','[]',1,2)""", ("x"*64,))
            db.commit()
        with self.assertRaisesRegex(ValueError, "foreign key"):
            vr.rehearse(self.path, vr.checksum(self.path))

    def test_same_counts_different_progress_and_schema(self):
        with closing(sqlite3.connect(self.path)) as source, closing(sqlite3.connect(":memory:")) as dest:
            source.backup(dest)
            dest.execute("UPDATE users SET lifetime_score=0")
            with self.assertRaisesRegex(ValueError, "rows differ"):
                vr.compare(source, dest)
            dest.execute("CREATE TABLE extra (a)")
            with self.assertRaisesRegex(ValueError, "schema"):
                vr.compare(source, dest)

    def test_missing_columns_or_tables(self):
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("ALTER TABLE users RENAME COLUMN lifetime_score TO wrong_field")
            with self.assertRaisesRegex(ValueError, "missing required"):
                vr.compare(db, db)
            db.execute("ALTER TABLE users RENAME COLUMN wrong_field TO lifetime_score")
            db.execute("DROP TABLE quiz_attempts")
            with self.assertRaisesRegex(ValueError, "missing required"):
                vr.compare(db, db)

    def test_view_cannot_substitute_for_table_and_migrations_must_exist(self):
        with closing(sqlite3.connect(self.path)) as db:
            with patch.object(vr, "CATALOGUE", self.path.parent / "missing"):
                with self.assertRaisesRegex(ValueError, "migrations"):
                    vr.compare(db, db)
            db.execute("ALTER TABLE quiz_attempts RENAME TO archive_attempts")
            db.execute("CREATE VIEW quiz_attempts AS SELECT * FROM archive_attempts")
            with self.assertRaisesRegex(ValueError, "missing required"):
                vr.compare(db, db)

    def test_duplicate_reviewed_or_curriculum_ids(self):
        for name in ("reviewed_questions.json", "reviewed_curriculum.json"):
            def duplicate(path):
                data = original(path)
                if path.name == name:
                    rows = json.loads(data)
                    return json.dumps(rows + [rows[0]])
                return data
            original = Path.read_text
            with self.subTest(name=name), patch.object(Path, "read_text", duplicate):
                with self.assertRaises(sqlite3.IntegrityError):
                    vr.rehearse(self.path, self.digest)

    def test_wrong_database(self):
        with closing(sqlite3.connect(":memory:")) as empty:
            with self.assertRaisesRegex(ValueError, "KwizBox"):
                vr.compare(empty, empty)
