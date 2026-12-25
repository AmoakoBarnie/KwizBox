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
        self.assertEqual(len({q["subject"] for q in QUESTIONS}), 18)
        self.assertEqual(len(QUESTIONS), 2910)
        self.assertEqual(len({(q["class_level"], q["subject"]) for q in QUESTIONS}), 76)
        pairs = Counter((q["class_level"], q["subject"]) for q in QUESTIONS)
        self.assertEqual({key: count for key, count in pairs.items() if count < 12}, {})
        for grade in CLASSES:
            for subject in ["Mathematics", "Computing", "Science"] if grade.startswith("B") else ["Mathematics", "Computing", "Elective Mathematics"]:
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
        authored = [q for q in QUESTIONS if q.get("authored_batch") and q.get("authored_batch") not in ("2026-12-19-seven-reasoning", '2026-12-19-shs1-economics', '2026-12-19-uploaded-nine-class-review', '2026-12-19-uploaded-780-second-review', '2026-12-19-uploaded-72-review', '2026-12-20-english-maths-reviewed', '2026-12-20-uploaded-48-review', '2026-12-22-b4-history-pe-reviewed', '2026-12-23-b7-b4-b8-languages-reviewed', '2026-12-23-five-pools-reviewed', '2026-12-20-b5-english-french-review', '2026-12-25-b6-english-reviewed', '2026-12-25-shs-computing-maths-reviewed')]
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

    def test_uploaded_nine_class_batch(self):
        q = [item for item in QUESTIONS if item.get("authored_batch") == '2026-12-19-uploaded-nine-class-review']
        self.assertEqual(len(q), 106)
        self.assertEqual(Counter((row["class_level"], row["subject"]) for row in q), {('B4', 'Mathematics'): 4, ('B4', 'Science'): 4, ('B4', 'Computing'): 4, ('B5', 'Mathematics'): 4, ('B5', 'Science'): 4, ('B5', 'Computing'): 3, ('B6', 'Mathematics'): 4, ('B6', 'Science'): 3, ('B6', 'Computing'): 4, ('B7', 'Mathematics'): 4, ('B7', 'Science'): 4, ('B7', 'Computing'): 4, ('B8', 'Mathematics'): 4, ('B8', 'Science'): 4, ('B8', 'Computing'): 4, ('B9', 'Mathematics'): 4, ('B9', 'Science'): 4, ('B9', 'Computing'): 4, ('S1', 'Mathematics'): 6, ('S1', 'English'): 6, ('S2', 'Mathematics'): 6, ('S2', 'English'): 6, ('S3', 'Mathematics'): 6, ('S3', 'English'): 6})
        self.assertEqual([row["id"] for row in q], [-1000060, -1000061, -1000062, -1000063, -1000064, -1000065, -1000066, -1000067, -1000068, -1000069, -1000070, -1000071, -1000072, -1000073, -1000074, -1000075, -1000076, -1000077, -1000078, -1000079, -1000080, -1000081, -1000082, -1000083, -1000084, -1000085, -1000086, -1000087, -1000088, -1000089, -1000090, -1000091, -1000092, -1000093, -1000094, -1000095, -1000096, -1000097, -1000098, -1000099, -1000100, -1000101, -1000102, -1000103, -1000104, -1000105, -1000106, -1000107, -1000108, -1000109, -1000110, -1000111, -1000112, -1000113, -1000114, -1000115, -1000116, -1000117, -1000118, -1000119, -1000120, -1000121, -1000122, -1000123, -1000124, -1000125, -1000126, -1000127, -1000128, -1000129, -1000130, -1000131, -1000132, -1000133, -1000134, -1000135, -1000136, -1000137, -1000138, -1000139, -1000140, -1000141, -1000142, -1000143, -1000144, -1000145, -1000146, -1000147, -1000148, -1000149, -1000150, -1000151, -1000152, -1000153, -1000154, -1000155, -1000156, -1000157, -1000158, -1000159, -1000160, -1000161, -1000162, -1000163, -1000164, -1000165])
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertTrue(all(dates[str(row["id"])] == 20261220 for row in q))

    def test_uploaded_780_second_review_release(self):
        added = [q for q in QUESTIONS if q.get("authored_batch") == '2026-12-19-uploaded-780-second-review']
        self.assertEqual(len(added), 148)
        self.assertEqual([q["id"] for q in added], list(range(-1100108, -1100256, -1)))
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertTrue(all(dates[str(q["id"])] == 20261220 for q in added))
        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_UPLOAD_780_SECOND_REVIEW.json").read_text())
        receipts = {row["id"]: row["payload_sha256"] for row in evidence["items"]}
        self.assertEqual(len(receipts), len(added))
        for q in added:
            self.assertEqual(hashlib.sha256(json.dumps(q, ensure_ascii=False, sort_keys=True).encode()).hexdigest(), receipts[q["id"]])

    def test_uploaded_72_vetted_release(self):
        added = [q for q in QUESTIONS if q.get("authored_batch") == '2026-12-19-uploaded-72-review']
        self.assertEqual(len(added), 69)
        self.assertEqual([q["id"] for q in added], list(range(-1100256, -1100325, -1)))
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertTrue(all(dates[str(q["id"])] == 20261220 for q in added))
        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_UPLOAD_72_REVIEW.json").read_text())
        receipts = {row["id"]: row["payload_sha256"] for row in evidence["items"]}
        self.assertEqual(len(receipts), 69)
        self.assertEqual(evidence["held"], [3, 14, 28])
        for q in added:
            self.assertEqual(hashlib.sha256(json.dumps(q, ensure_ascii=False, sort_keys=True).encode()).hexdigest(), receipts[q["id"]])

    def test_english_maths_vetted_release(self):
        added = [q for q in QUESTIONS if q.get("authored_batch") == '2026-12-20-english-maths-reviewed']
        self.assertEqual(len(added), 15)
        self.assertEqual(Counter((q["class_level"], q["subject"]) for q in added), {("B4", "English"): 12, ("B9", "Mathematics"): 1, ("S2", "Mathematics"): 2})
        self.assertEqual([q["id"] for q in added], list(range(-1100325, -1100340, -1)))
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertTrue(all(dates[str(q["id"])] == 20261221 for q in added))
        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_ENGLISH_MATHS_15_REVIEW.json").read_text())
        receipts = {row["id"]: row["payload_sha256"] for row in evidence["items"]}
        self.assertEqual(len(receipts), 15)
        for q in added:
            self.assertEqual(hashlib.sha256(json.dumps(q, ensure_ascii=False, sort_keys=True).encode()).hexdigest(), receipts[q["id"]])

    def test_uploaded_48_vetted_release(self):
        added = [q for q in QUESTIONS if q.get("authored_batch") == '2026-12-20-uploaded-48-review']
        self.assertEqual([q["id"] for q in added], list(range(-1100340, -1100384, -1)))
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertTrue(all(dates[str(q["id"])] == 20261221 for q in added))
        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_UPLOAD_48_REVIEW.json").read_text())
        self.assertEqual(evidence["held"], [1, 44, 46, 48])
        receipts = {row["id"]: row["payload_sha256"] for row in evidence["items"]}
        self.assertEqual(len(receipts), 44)
        for q in added:
            self.assertEqual(hashlib.sha256(json.dumps(q, ensure_ascii=False, sort_keys=True).encode()).hexdigest(), receipts[q["id"]])

    def test_b4_history_pe_threshold_release(self):
        added = [q for q in QUESTIONS if q.get("authored_batch") == '2026-12-22-b4-history-pe-reviewed']
        self.assertEqual([q["id"] for q in added], [-1100399, -1100397, -1100398])
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertTrue(all(dates[str(q["id"])] == 20261224 for q in added))
        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_B4_HISTORY_PE_REVIEW.json").read_text())
        receipts = {row["id"]: row["payload_sha256"] for row in evidence["items"]}
        for q in added:
            self.assertEqual(hashlib.sha256(json.dumps(q, ensure_ascii=False, sort_keys=True).encode()).hexdigest(), receipts[q["id"]])
        for subject in ("History", "Physical Education"):
            self.assertEqual(Counter(q["answer_index"] for q in QUESTIONS if q["class_level"] == "B4" and q["subject"] == subject), Counter({0: 3, 1: 3, 2: 3, 3: 3}))

    def test_language_batch_evidence_and_balance(self):
        batch = "2026-12-23-b7-b4-b8-languages-reviewed"
        added = [q for q in QUESTIONS if q.get("authored_batch") == batch]
        self.assertEqual([q["id"] for q in added], list(range(-1100400, -1100413, -1)))
        expected = {("B7", "French"): 5, ("B4", "French"): 4, ("B8", "English"): 4}
        self.assertEqual(Counter((q["class_level"], q["subject"]) for q in added), expected)
        for pair in expected:
            keys = Counter(q["answer_index"] for q in QUESTIONS
                           if (q["class_level"], q["subject"]) == pair)
            self.assertEqual(keys, {0: 3, 1: 3, 2: 3, 3: 3})

        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_B7_B4_B8_LANGUAGES_13_REVIEW.json").read_text())
        self.assertEqual(evidence["batch"], batch)
        self.assertEqual(evidence["proposed"], len(added))
        self.assertEqual(evidence["daily_start_utc"], 20261226)
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertEqual([row["id"] for row in evidence["items"]], [q["id"] for q in added])
        self.assertEqual(len({row["indicator"] for row in evidence["items"]}), len(added))
        for q, row in zip(added, evidence["items"]):
            self.assertEqual(dates[str(q["id"])], evidence["daily_start_utc"])
            self.assertEqual(q["question"], q["source_question"])
            self.assertEqual(row["key"], "ABCD"[q["answer_index"]])
            self.assertEqual(row["answer"], q[OPTIONS[q["answer_index"]]])
            for field in ("class_level", "subject", "strand", "topic", "sub_topic", "difficulty"):
                self.assertEqual(row[field], q[field])
            self.assertTrue(row["indicator"].startswith(q["class_level"] + "."))
            self.assertTrue(row["source"].endswith(f'#page={row["pdf_page"]}'))
            payload = json.dumps(q, sort_keys=True, ensure_ascii=False).encode()
            self.assertEqual(hashlib.sha256(payload).hexdigest(), row["payload_sha256"])

    def test_language_batch_install_preserves_existing_rows_and_withdrawals(self):
        batch = "2026-12-23-b7-b4-b8-languages-reviewed"
        added = [q for q in QUESTIONS if q.get("authored_batch") == batch]
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.executescript((SRC.parent / "migrations/0001_initial_sqlite_schema.sql").read_text())
        db.execute((SRC / "reviewed_questions.sql").read_text(), {"1": RELEASE})
        db.execute((SRC / "learner_questions.sql").read_text())
        sql = (SRC / "install_reviewed_authored.sql").read_text()
        args = {"1": RELEASE, "2": batch}
        db.execute("SAVEPOINT trial")
        self.assertEqual(db.execute(sql, args).rowcount, len(added))
        rows = dict(db.execute("SELECT id, question FROM learner_questions"))
        self.assertEqual(rows, {q["id"]: q["question"] for q in added})
        db.execute("UPDATE questions SET is_active = 0, times_answered = 5 WHERE id = ?",
                   (added[0]["id"],))
        snapshot = db.execute("SELECT * FROM questions ORDER BY id").fetchall()
        self.assertEqual(db.execute(sql, args).rowcount, 0)
        self.assertEqual(db.execute("SELECT * FROM questions ORDER BY id").fetchall(), snapshot)
        self.assertEqual(db.execute("SELECT count(*) FROM learner_questions").fetchone()[0], 12)
        db.execute("ROLLBACK TO trial")
        self.assertEqual(db.execute("SELECT count(*) FROM questions").fetchone()[0], 0)
        self.assertEqual(db.execute("PRAGMA integrity_check").fetchone()[0], "ok")
        self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_five_short_pools_release(self):
        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_FIVE_POOLS_20261223.json").read_text())
        batch = "2026-12-23-five-pools-reviewed"
        added = [q for q in QUESTIONS if q.get("authored_batch") == batch]
        self.assertEqual([q["id"] for q in added], [-1132301, -1132302, -1132303, -1132313, *range(-1132305, -1132313, -1)])
        self.assertEqual(evidence["batch"], batch)
        self.assertEqual(len(evidence["items"]), len(added))
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        self.assertEqual(evidence["daily_start_utc"], 20261226)
        changes = {(r["class_level"], r["subject"]): r["added"] for r in evidence["coverage"]}
        self.assertEqual(Counter((q["class_level"], q["subject"]) for q in added), changes)
        self.assertEqual(len(changes), 5)
        for q, receipt in zip(added, evidence["items"]):
            self.assertEqual(q["id"], receipt["id"])
            self.assertEqual(dates[str(q["id"])], evidence["daily_start_utc"])
            self.assertEqual("ABCD"[q["answer_index"]], receipt["key"])
            self.assertEqual(q[OPTIONS[q["answer_index"]]], receipt["solution"])
            self.assertEqual(q["source_class"], q["class_level"])
            self.assertEqual(q["source_subject"], q["subject"])
            self.assertEqual(q["source_question"], q["question"])
            self.assertEqual(hashlib.sha256(json.dumps(q, ensure_ascii=False, sort_keys=True).encode()).hexdigest(),
                             receipt["payload_sha256"])

    def test_basic5_english_french_review(self):
        batch = "2026-12-20-b5-english-french-review"
        added = [q for q in QUESTIONS if q.get("authored_batch") == batch]
        self.assertEqual([q["id"] for q in added], list(range(-1100384, -1100396, -1)))
        self.assertEqual(Counter((q["class_level"], q["subject"]) for q in added),
                         {("B5", "English"): 7, ("B5", "French"): 5})
        dates = json.loads((SRC / "routes/reviewed_daily_start_dates.json").read_text())
        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_B5_ENGLISH_FRENCH_20_REVIEW.json").read_text())
        self.assertEqual(evidence["batch"], batch)
        self.assertEqual(evidence["daily_start_utc"], 20261226)
        self.assertEqual(evidence["proposed"], len(added))
        self.assertEqual([r["ref"] for r in evidence["held"]],
                         ["EN01", "EN02", "EN03", "FR01", "FR03", "FR04", "FR05", "FR10"])
        refs = [row["ref"] for row in evidence["items"] + evidence["held"]]
        self.assertEqual(len(refs), evidence["source_total"])
        self.assertCountEqual(refs, [f"{lang}{n:02}" for lang in ("EN", "FR") for n in range(1, 11)])
        checks = {row["id"]: row for row in evidence["items"]}
        self.assertEqual(set(checks), {q["id"] for q in added})
        for q in added:
            row = checks[q["id"]]
            self.assertEqual(dates[str(q["id"])], evidence["daily_start_utc"])
            self.assertEqual(row["key"], "ABCD"[q["answer_index"]])
            self.assertEqual(row["answer"], q[OPTIONS[q["answer_index"]]])
            for field in ("class_level", "subject", "strand", "topic", "sub_topic", "difficulty"):
                self.assertEqual(row[field], q[field])
            self.assertTrue(row["indicator"].startswith("B5."))
            self.assertTrue(row["source"].endswith(f'#page={row["pdf_page"]}'))
            self.assertEqual(q["question"], q["source_question"])
            payload = json.dumps(q, ensure_ascii=False, sort_keys=True).encode()
            self.assertEqual(hashlib.sha256(payload).hexdigest(), row["payload_sha256"])

    def test_b6_english_candidate_matches_review_evidence_and_installs_additively(self):
        batch = "2026-12-25-b6-english-reviewed"
        added = [q for q in QUESTIONS if q.get("authored_batch") == batch]
        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_B6_ENGLISH_REVIEW_20261225.json").read_text())
        ids = {q["id"] for q in added}
        self.assertEqual(ids, set(range(-1132412, -1132400)))
        self.assertEqual(Counter(q["answer_index"] for q in added), {0:3,1:3,2:3,3:3})
        self.assertEqual(Counter(q["difficulty"] for q in added), {"Medium":10,"Easy":2})
        self.assertEqual(len({i["indicator"] for i in evidence["items"]}), 12)
        for i, q in zip(evidence["items"], added):
            self.assertEqual(i["id"], q["id"])
            self.assertEqual(i["question"]["options"], [q["option_" + c] for c in "abcd"])
            for k, v in i["question"].items():
                if k != "options":
                    self.assertEqual(q[k], v)
        self.db.execute("DELETE FROM questions WHERE id IN (" + ",".join(map(str,ids)) + ")")
        self.assertEqual(self.db.execute("SELECT count(*) FROM learner_questions WHERE class_level='B6' AND subject='English'").fetchone()[0], 0)
        self.db.execute("DROP TABLE questions")
        self.db.execute("""CREATE TABLE questions (
                id INTEGER PRIMARY KEY, class_level TEXT NOT NULL, subject TEXT NOT NULL,
                topic TEXT, sub_topic TEXT, strand TEXT, difficulty TEXT,
                question TEXT NOT NULL, option_a TEXT, option_b TEXT, option_c TEXT,
                option_d TEXT, answer_index INTEGER, explanation TEXT, question_type TEXT,
                image_url TEXT, is_active INTEGER, times_answered INTEGER, times_correct INTEGER)""")
        self.db.execute("INSERT INTO questions (id,class_level,subject,question,is_active,times_answered,times_correct) VALUES (100,'B4','Science','Sentinel',1,21,11)")
        sql = (SRC / "install_reviewed_authored.sql").read_text()
        self.assertEqual(self.db.execute(sql, (RELEASE, batch)).rowcount, 12)
        self.assertEqual(self.db.execute(sql, (RELEASE, batch)).rowcount, 0)
        self.assertEqual(tuple(self.db.execute("SELECT question,times_answered,times_correct FROM questions WHERE id=100").fetchone()), ("Sentinel",21,11))
        mapping = (SRC / "reviewed_curriculum.json").read_text()
        self.db.execute((SRC / "practice_paths.sql").read_text(), (mapping,))
        self.db.execute((SRC / "practice_questions.sql").read_text())
        for view in ("learner_questions","practice_questions"):
            self.assertEqual({r[0] for r in self.db.execute(f"SELECT id FROM {view} WHERE class_level='B6' AND subject='English' AND is_active=1")}, ids)
        actual = dict(self.db.execute("SELECT topic,count(*) FROM practice_questions WHERE class_level='B6' AND subject='English' GROUP BY topic"))
        self.assertEqual(actual, {"Reading":3,"Writing":3,"Grammar Usage at Word and Phrase Levels":4,"Using Writing Conventions and Grammar":2})
        self.assertEqual(self.db.execute("SELECT count(*) FROM (SELECT DISTINCT topic,sub_topic FROM practice_questions WHERE class_level='B6' AND subject='English')").fetchone()[0], 10)

    def test_shs_computing_and_maths_review(self):
        evidence = json.loads((SRC.parents[1] / "docs/05-testing/KWIZBOX_SHS_84_REVIEW_20261225.json").read_text())
        self.assertEqual(evidence["batch"], "2026-12-25-shs-computing-maths-reviewed")
        added = [q for q in QUESTIONS if q.get("authored_batch") == evidence["batch"]]
        self.assertEqual({q["id"] for q in added}, set(range(-1132584, -1132500)))
        self.assertEqual(Counter((q["class_level"], q["subject"]) for q in added), {
            ("S1", "Computing"): 24, ("S1", "Elective Mathematics"): 24,
            ("S2", "Computing"): 24, ("S3", "Computing"): 12,
        })
        self.assertEqual(Counter(q["answer_index"] for q in added), dict.fromkeys(range(4), 21))
        self.assertEqual(Counter(q["difficulty"] for q in added), {"Easy": 21, "Medium": 42, "Hard": 21})
        self.assertEqual(len({row["code"] for row in evidence["items"]}), 84)
        self.assertEqual(evidence["daily_start_utc"], 20261227)
        paths = json.loads((SRC / "reviewed_curriculum.json").read_text())
        by_id = {i: path for path in paths for i in path["ids"]}
        for q, row in zip(added, evidence["items"], strict=True):
            self.assertEqual(row["id"], q["id"])
            for field in ("class_level", "subject", "topic", "sub_topic"):
                self.assertEqual(row[field], q[field])
                self.assertEqual(by_id[q["id"]][field], q[field])
            self.assertEqual(row["difficulty"], q["difficulty"])
            self.assertTrue(row["difficulty_rationale"].strip())
            self.assertTrue(row["indicator"].startswith(q["class_level"][1] + "."))
            self.assertIn(row["source"], by_id[q["id"]]["sources"])
            self.assertTrue(row["source"].endswith(f'#page={row["pdf_page"]}'))
            self.assertEqual(row["key"], "ABCD"[q["answer_index"]])
            self.assertEqual(row["answer"], q[OPTIONS[q["answer_index"]]])
            self.assertEqual(q["question"], q["source_question"])
            payload = json.dumps(q, ensure_ascii=False, sort_keys=True).encode()
            self.assertEqual(hashlib.sha256(payload).hexdigest(), row["payload_sha256"])
