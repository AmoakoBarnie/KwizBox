"""Exercise the same reviewed content and SQLite projection as the Fly build."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import unittest

from scripts.question_math import expected_value, numeric
from scripts.review_question_bank import audit, CLASSES, OPTIONS

SRC = Path(__file__).resolve().parents[2] / "backend-rust" / "src"
RELEASE = (SRC / "reviewed_questions.json").read_text(encoding="utf-8")
QUESTIONS = json.loads(RELEASE)


class ReviewedReleaseTests(unittest.TestCase):
    def test_catalogue_content_and_coverage(self):
        self.assertEqual(audit(QUESTIONS)["issues"], [])
        self.assertEqual(len({q["id"] for q in QUESTIONS}), len(QUESTIONS))
        self.assertEqual({q["class_level"] for q in QUESTIONS}, CLASSES)
        self.assertEqual(len({q["subject"] for q in QUESTIONS}), 16)
        self.assertEqual(len(QUESTIONS), 2500)
        self.assertEqual(len({(q["class_level"], q["subject"]) for q in QUESTIONS}), 59)
        pairs = Counter((q["class_level"], q["subject"]) for q in QUESTIONS)
        self.assertTrue(all(count >= 12 for count in pairs.values()))
        for grade in CLASSES:
            for subject in ["Mathematics", "Computing", "Science"] if grade.startswith("B") else ["Mathematics"]:
                self.assertGreaterEqual(pairs[grade, subject], 12)

    def test_reviewed_illustrations_keep_the_vetted_svg(self):
        expected = {
            19: ('/media/questions/plant-parts.svg', '7e3a138fec0f06a70b992778e80c8b974cde8f4b0e5e74a6da7e37bfccc35936'),
            34767692: ('/media/questions/water-cycle.svg', '1d2a7d2555990a68649044b3c4e7be5f76bb02fc0947ddc00bad0233abc06299'),
            36474039: ('/media/questions/food-chain.svg', '7628c25a0c26c736397511e2651ef7803fbae2fbc1fc83f335ecbb2800118cfd'),
            36482224: ('/media/questions/food-chain.svg', '7628c25a0c26c736397511e2651ef7803fbae2fbc1fc83f335ecbb2800118cfd'),
        }
        questions = {q["id"]: q for q in QUESTIONS}
        directory = SRC.parents[1] / "backend" / "static" / "questions"
        for question_id, (url, sha256) in expected.items():
            with self.subTest(question_id=question_id):
                self.assertEqual(questions[question_id]["question_type"], "image_mcq")
                self.assertEqual(questions[question_id]["image_url"], url)
                asset = directory / url.rsplit("/", 1)[-1]
                self.assertEqual(hashlib.sha256(asset.read_bytes()).hexdigest(), sha256)

    def test_recalculate_keys_and_check_all_choices(self):
        for q in QUESTIONS:
            self.assertIn(q["review"], {"calculation", "isotope", "editorial"})
            if q["review"] == "editorial":
                continue
            if q["review"] == "calculation":
                result = expected_value(q["question"])
            else:
                protons, neutrons = map(int, re.findall(r"\d+", q["question"]))
                result = protons + neutrons
            self.assertIsNotNone(result, q["id"])
            choices = [numeric(q[key]) for key in OPTIONS]
            self.assertNotIn(None, choices, q["id"])
            self.assertEqual(len(set(choices)), 4, q["id"])
            self.assertEqual(choices[q["answer_index"]], result, q["id"])

    def setUp(self):
        db = self.db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.execute((SRC / "reviewed_questions.sql").read_text(), (RELEASE,))
        db.execute("CREATE UNIQUE INDEX reviewed_id ON reviewed_questions(id)")
        db.execute((SRC / "learner_questions.sql").read_text())
        db.execute("""CREATE TABLE questions AS SELECT id, source_class AS class_level,
                   COALESCE(source_subject, subject) AS subject, source_question AS question, 1 AS is_active, 'unreviewed' AS option_a,
                   99 AS answer_index, 'draft' AS explanation FROM reviewed_questions""")

    def test_only_reviewed_content_reaches_learners(self):
        db = self.db
        db.execute("INSERT INTO questions SELECT -1, 'B4', 'Science', 'New', 1, 'draft', 0, 'draft'")
        rows = list(db.execute("SELECT * FROM learner_questions ORDER BY id"))
        self.assertEqual(len(rows), len(QUESTIONS))
        for row, q in zip(rows, sorted(QUESTIONS, key=lambda q: q["id"])):
            self.assertEqual({k: row[k] for k in q if k not in {"review", "authored_batch"}},
                             {k: v for k, v in q.items() if k not in {"review", "authored_batch"}})
        self.assertEqual(db.execute("SELECT min(answer_index) FROM questions WHERE id > 0").fetchone()[0], 99)

    def test_authored_seed_is_add_only_and_does_not_replace_existing_rows(self):
        authored = [q for q in QUESTIONS if q.get("authored_batch") == "2026-12-17-nine-classes"]
        self.assertEqual(len(authored), 27)
        self.assertEqual(Counter(q["class_level"] for q in authored), dict.fromkeys(CLASSES, 3))
        self.assertTrue(all(-1999999 <= q["id"] <= -1000000 for q in authored))
        self.assertTrue(all(q["source_class"] == q["class_level"] and
                            q["source_subject"] == q["subject"] and
                            q["source_question"] == q["question"] for q in authored))

        self.db.executescript("""
            DROP TABLE questions;
            CREATE TABLE questions (
                id INTEGER PRIMARY KEY, class_level TEXT NOT NULL, subject TEXT NOT NULL,
                topic TEXT, sub_topic TEXT, strand TEXT, difficulty TEXT,
                question TEXT NOT NULL, option_a TEXT, option_b TEXT, option_c TEXT,
                option_d TEXT, answer_index INTEGER, explanation TEXT, question_type TEXT,
                image_url TEXT, is_active INTEGER, times_answered INTEGER, times_correct INTEGER
            );
            INSERT INTO questions (id, class_level, subject, question, is_active)
                VALUES (100, 'B4', 'Science', 'Unreviewed positive row', 1);
        """)
        sql = (SRC / "install_reviewed_authored.sql").read_text()
        batch = "2026-12-17-nine-classes"
        pid = authored[0]["id"]
        self.db.execute(
            "INSERT INTO questions (id,class_level,subject,question,is_active) "
            "VALUES (?,'B4','Science','Existing withdrawn nonmatching row',0)", (pid,)
        )
        # The operator rejects collisions and rolls back any partial statement.
        self.db.execute("SAVEPOINT before_seed")
        self.assertEqual(self.db.execute(sql, (RELEASE, batch)).rowcount, 26)
        self.db.execute("ROLLBACK TO before_seed")
        self.db.execute("RELEASE before_seed")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM questions").fetchone()[0], 2)
        self.assertEqual(self.db.execute("SELECT is_active FROM questions WHERE id=?", (pid,)).fetchone()[0], 0)
        self.db.execute("DELETE FROM questions WHERE id=?", (pid,))
        self.assertEqual(self.db.execute(sql, (RELEASE, "not-a-batch")).rowcount, 0)
        self.assertEqual(self.db.execute(sql, (RELEASE, batch)).rowcount, 27)
        seen = set(q[0] for q in self.db.execute("SELECT id FROM learner_questions"))
        self.assertEqual(seen, {q["id"] for q in authored})
        next_id = self.db.execute(
            "INSERT INTO questions (class_level, subject, question, is_active) "
            "VALUES ('B4','Science','Future admin draft',1) RETURNING id"
        ).fetchone()[0]
        self.assertEqual(next_id, 101)
        self.db.execute("UPDATE questions SET is_active=0 WHERE id=?", (pid,))
        self.assertEqual(self.db.execute(sql, (RELEASE, batch)).rowcount, 0)
        self.assertIsNone(self.db.execute("SELECT id FROM learner_questions WHERE id=?", (pid,)).fetchone())

    def test_subject_retag_requires_the_matching_original_or_reviewed_payload(self):
        row = self.db.execute(
            "SELECT id, subject, source_question, source_class, question, class_level "
            "FROM reviewed_questions WHERE source_question <> question AND COALESCE(source_subject, subject) = subject AND source_class = class_level LIMIT 1"
        ).fetchone()
        original_subject = row["subject"]
        new_subject = "Reviewed subject"
        self.db.execute(
            "UPDATE reviewed_questions SET source_subject = ?, subject = ? WHERE id = ?",
            (original_subject, new_subject, row["id"]),
        )

        def served_subject():
            current = self.db.execute(
                "SELECT subject FROM learner_questions WHERE id = ?", (row["id"],)
            ).fetchone()
            return current[0] if current else None

        self.assertEqual(served_subject(), new_subject)
        self.db.execute("UPDATE questions SET subject = ? WHERE id = ?", ("Unreviewed subject", row["id"]))
        self.assertIsNone(served_subject())
        self.db.execute(
            "UPDATE questions SET subject = ?, question = ?, class_level = ? WHERE id = ?",
            (new_subject, row["question"], row["class_level"], row["id"]),
        )
        self.assertEqual(served_subject(), new_subject)

    def test_class_moves_withdrawals_and_reused_ids(self):
        db = self.db
        # Make a synthetic grade correction; the shipped catalogue may not contain one.
        q = QUESTIONS[0] | {"class_level": "S3" if QUESTIONS[0]["source_class"] != "S3" else "B4"}
        db.execute("UPDATE reviewed_questions SET class_level=:class_level WHERE id=:id", q)
        def visible():
            return db.execute("SELECT class_level FROM learner_questions WHERE id = ?", (q["id"],)).fetchone()
        self.assertEqual(visible()[0], q["class_level"])
        db.execute("UPDATE questions SET question=:question, class_level=:class_level WHERE id=:id", q)
        self.assertEqual(visible()[0], q["class_level"])
        for change in ["class_level='X'", "subject='Other'", "question='New'", "is_active=0"]:
            db.execute("SAVEPOINT before_change")
            db.execute(f"UPDATE questions SET {change} WHERE id=?", (q["id"],))
            self.assertIsNone(visible(), change)
            db.execute("ROLLBACK TO before_change")
            db.execute("RELEASE before_change")
        db.execute("DELETE FROM questions WHERE id=?", (q["id"],))
        self.assertIsNone(visible())

    def test_real_alias_and_subject_corrections_use_historical_identities(self):
        db = self.db
        elected = db.execute(
            """SELECT current.subject, current.class_level, src.subject
               FROM learner_questions current JOIN main.questions src USING (id)
               WHERE current.id = 36944337"""
        ).fetchone()
        self.assertEqual(tuple(elected), ("Elective Mathematics", "S2", "Mathematics"))
        literal = db.execute(
            """SELECT current.subject, current.class_level, src.class_level, COUNT(*)
               FROM learner_questions current JOIN main.questions src USING (id)
               WHERE src.class_level <> current.class_level
               GROUP BY current.subject, current.class_level, src.class_level
               ORDER BY current.subject, current.class_level"""
        )
        self.assertEqual([tuple(r) for r in literal], [('Agricultural Science', 'S1', 'SHS 1', 12), ('Agricultural Science', 'S2', 'SHS 2', 6), ('Agricultural Science', 'S3', 'SHS 3', 3), ('Biology', 'S1', 'SHS 1', 1), ('Biology', 'S3', 'SHS 3', 1), ('Economics', 'S1', 'SHS 1', 19), ('Economics', 'S2', 'SHS 2', 16), ('Economics', 'S3', 'SHS 3', 9), ('English', 'S1', 'SHS 1', 25), ('English', 'S2', 'SHS 2', 8), ('French', 'S1', 'SHS 1', 21), ('French', 'S2', 'SHS 2', 22), ('French', 'S3', 'SHS 3', 18), ('Geography', 'S1', 'SHS 1', 13), ('Geography', 'S2', 'SHS 2', 11), ('Geography', 'S3', 'SHS 3', 14), ('Government', 'S1', 'SHS 1', 12), ('Government', 'S2', 'SHS 2', 11), ('Government', 'S3', 'SHS 3', 6), ('Mathematics', 'S1', 'SHS 1', 19), ('Religious and Moral Education', 'S1', 'SHS 1', 15), ('Religious and Moral Education', 'S2', 'SHS 2', 14), ('Religious and Moral Education', 'S3', 'SHS 3', 16), ('Social Studies', 'S1', 'SHS 1', 9), ('Social Studies', 'S2', 'SHS 2', 11), ('Social Studies', 'S3', 'SHS 3', 4)])


    def test_shs3_elective_identity_remains_catalogue_only(self):
        row = self.db.execute("""
            SELECT current.subject, current.class_level, src.subject, src.class_level
            FROM learner_questions current JOIN main.questions src USING (id)
            WHERE current.id IN (36944592, 36944783, 36944784) ORDER BY current.id
        """).fetchall()
        self.assertEqual(
            [tuple(r) for r in row],
            [("Elective Mathematics", "S3", "Mathematics", "S3")] * 3,
        )


    def test_four_additional_shs2_calculus_items_keep_original_ids(self):
        mapped = self.db.execute("""
            SELECT current.subject, current.class_level, src.subject, src.class_level
            FROM learner_questions current JOIN main.questions src USING (id)
            WHERE current.id IN (36944174, 36944338, 36944339, 36945006)
            ORDER BY current.id
        """).fetchall()
        self.assertEqual(
            [tuple(row) for row in mapped],
            [("Elective Mathematics", "S2", "Mathematics", "S2")] * 4,
        )

    def test_approved_authored_batches_and_daily_dates(self):
        authored = [q for q in QUESTIONS if q.get("authored_batch", "").startswith(
            ("2026-12-17-", "2026-12-18-")
        )]
        self.assertEqual(Counter(q["class_level"] for q in authored), {'B4': 5, 'B5': 5, 'B6': 5, 'B7': 5, 'B8': 5, 'B9': 5, 'S1': 7, 'S2': 5, 'S3': 6})
        self.assertEqual(Counter(q["authored_batch"] for q in authored), {'2026-12-17-nine-classes': 27, '2026-12-18-b7-reasoning': 2, '2026-12-18-b9-reasoning': 2, '2026-12-18-computing': 3, '2026-12-18-french': 1, '2026-12-18-maths-skills': 2, '2026-12-18-primary-maths': 3, '2026-12-18-shs1-depth': 3, '2026-12-18-shs1-french': 1, '2026-12-18-shs2-core': 2, '2026-12-18-shs3-core': 2})
        self.assertEqual({q["id"] for q in authored}, set(range(-1000047, -999999)))
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        new_ids = [-1000047, -1000046, -1000045, -1000044, -1000043, -1000042, -1000041, -1000040, -1000039, -1000038, -1000037, -1000036, -1000035, -1000034, -1000033, -1000032, -1000031, -1000030, -1000029, -1000028, -1000027, -1000026, -1000025, -1000024, -1000023, -1000022, -1000021, -1000020, -1000019, -1000018, -1000017, -1000016, -1000015, -1000014, -1000013, -1000012, -1000011, -1000010, -1000009, -1000008, -1000007, -1000006, -1000005, -1000004, -1000003, -1000002, -1000001, -1000000, 61, 211, 281, 2192, 36944416, 36945043, 36947943, 36948139, 36948957, 36949017]
        self.assertTrue(all(dates[str(question_id)] == 20261219 for question_id in new_ids))
        row = next(q for q in QUESTIONS if q["id"] == 36944204)
        self.assertEqual(row["answer_index"], 1)
        self.assertIn("input 1 has two different outputs", row["explanation"])

    def test_second_vetted_release(self):
        added = [q for q in QUESTIONS if q.get("authored_batch") == '2026-12-19-seven-reasoning']
        self.assertEqual({q["id"] for q in added}, set(range(-1000054, -1000047)))
        self.assertEqual(Counter((q["class_level"], q["subject"]) for q in added), {("B9", "Science"): 2, ("S3", "Elective Mathematics"): 2, ("S3", "Social Studies"): 3})
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertTrue(all(dates[str(q["id"])] == 20261220 for q in added))

    def test_shs1_economics_release(self):
        added = [q for q in QUESTIONS if q.get("authored_batch") == '2026-12-19-shs1-economics']
        self.assertEqual([q["id"] for q in added], list(range(-1000055, -1000060, -1)))
        self.assertEqual([q["answer_index"] for q in added], [1, 0, 2, 3, 0])
        self.assertEqual(Counter(q["difficulty"] for q in added), {"Easy": 2, "Medium": 3})
        self.assertTrue(all((q["class_level"], q["subject"]) == ("S1", "Economics") for q in added))
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertTrue(all(dates[str(q["id"])] == 20261220 for q in added))

    def test_nine_class_practice_evidence_and_distribution(self):
        batch = "2026-12-19-nine-class-practice"
        path = SRC.parents[1] / "docs/05-testing/KWIZBOX_NINE_CLASS_PRACTICE_EVIDENCE.json"
        evidence = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(evidence["authored_batch"], batch)
        self.assertEqual(evidence["candidate_count"], 108)
        rows = [q for q in QUESTIONS if q.get("authored_batch") == batch]
        self.assertEqual([q["id"] for q in rows], list(range(-1100000, -1100108, -1)))
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertGreaterEqual(evidence["earliest_daily_date"], 20261220)
        for grade in CLASSES:
            group = [q for q in rows if q["class_level"] == grade]
            subjects = ({"Mathematics": 4, "Science": 4, "Computing": 4}
                        if grade.startswith("B") else {"Mathematics": 6, "English": 6})
            self.assertEqual(Counter(q["subject"] for q in group), subjects)
            self.assertEqual(Counter(q["difficulty"] for q in group), {"Easy": 3, "Medium": 6, "Hard": 3})
            self.assertEqual(Counter(q["answer_index"] for q in group), dict.fromkeys(range(4), 3))
        for q, record in zip(rows, evidence["items"], strict=True):
            with self.subTest(question_id=q["id"]):
                for field in ("id", "class_level", "subject", "topic", "difficulty"):
                    self.assertEqual(record[field], q[field])
                for field in ("skill", "rationale", "check", "indicator", "official_sources"):
                    self.assertTrue(record[field])
                grade = q["class_level"]
                prefix = grade if grade.startswith("B") else grade[1:]
                self.assertTrue(record["indicator"].startswith(prefix + "."))
                for url in record["official_sources"]:
                    self.assertRegex(url, r"^https://(nacca\.gov\.gh|curriculumresources\.edu\.gh)/.+\.pdf#page=[1-9]\d*$")
                self.assertEqual(record["answer"], "ABCD"[q["answer_index"]])
                payload = json.dumps(q, ensure_ascii=False, sort_keys=True).encode("utf-8")
                self.assertEqual(record["payload_sha256"], hashlib.sha256(payload).hexdigest())
                self.assertEqual(dates[str(q["id"])], evidence["earliest_daily_date"])

    def test_nine_class_practice_requires_explicit_install(self):
        batch = "2026-12-19-nine-class-practice"
        expected = {q["id"]: q for q in QUESTIONS if q.get("authored_batch") == batch}
        db = self.db
        db.execute("DROP TABLE questions")
        db.executescript((SRC.parent / "migrations/0001_initial_sqlite_schema.sql").read_text())
        sql = (SRC / "install_reviewed_authored.sql").read_text()
        self.assertEqual(db.execute("SELECT count(*) FROM learner_questions").fetchone()[0], 0)
        self.assertEqual(db.execute(sql, (RELEASE, batch)).rowcount, len(expected))
        self.assertEqual(db.execute(sql, (RELEASE, batch)).rowcount, 0)
        visible = {row["id"]: row for row in db.execute("SELECT * FROM learner_questions")}
        self.assertEqual(visible.keys(), expected.keys())
        for key, q in expected.items():
            for field, value in q.items():
                if field not in {"review", "authored_batch"}:
                    self.assertEqual(visible[key][field], value, (key, field))
        db.execute("UPDATE questions SET is_active = 0 WHERE id = -1100000")
        self.assertEqual(db.execute(sql, (RELEASE, batch)).rowcount, 0)
        self.assertIsNone(db.execute("SELECT * FROM learner_questions WHERE id = -1100000").fetchone())
