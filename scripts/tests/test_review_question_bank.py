from contextlib import closing
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from scripts import generate_shs_questions, review_question_bank as review, shs_gen_core


ROOT = Path(__file__).resolve().parents[2]


class ReviewQuestionBankTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "test.db"
        schema = ROOT / "backend-rust/migrations/0001_initial_sqlite_schema.sql"
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript(schema.read_text(encoding="utf-8"))

    def add_fixture(self, db, patch, database_id, **overrides):
        row = {
            "id": database_id, "subject": patch["subject"], "topic": "Fixture",
            "strand": "Fixture", "difficulty": "Easy", "option_a": "A",
            "option_b": "B", "option_c": "C", "option_d": "D", "answer_index": 0,
            "is_active": 1, "explanation": "Fixture explanation.", "question_type": "mcq",
            "times_answered": 25, "times_correct": 12,
        } | patch["before"] | overrides
        columns = ", ".join(row)
        values = ", ".join("?" for _ in row)
        db.execute(f"INSERT INTO questions ({columns}) VALUES ({values})", tuple(row.values()))

    def test_preview_apply_and_repeat_without_using_seed_ids(self):
        corrections = review.corrections()
        with closing(sqlite3.connect(self.path)) as db, db:
            for database_id, correction in enumerate(corrections, 10000):
                self.add_fixture(db, correction, database_id)

        preview = review.patch_database(self.path)
        self.assertEqual(preview["counts"], {"would_update": len(corrections)})
        self.assertEqual(review.patch_database(self.path), preview)
        self.assertEqual(
            review.patch_database(self.path, write=True)["counts"], {"updated": len(corrections)}
        )
        repeat = review.patch_database(self.path, write=True)["counts"]
        self.assertEqual(sum(repeat.get(status, 0) for status in ("already_correct", "inactive")),
                         len(corrections))
        with closing(review.open_database(self.path)) as db:
            for database_id, correction in enumerate(corrections, 10000):
                row = db.execute("SELECT * FROM questions WHERE id = ?", (database_id,)).fetchone()
                self.assertEqual({key: row[key] for key in correction["after"]}, correction["after"])
                self.assertEqual((row["times_answered"], row["times_correct"]), (25, 12))

    def test_skips_reordered_choices_duplicate_matches_and_other_classes(self):
        corrections = {p["seed_id"]: p for p in review.corrections()}
        with closing(sqlite3.connect(self.path)) as db, db:
            self.add_fixture(db, corrections[234], 100, option_b="4.5", option_c="4")
            self.add_fixture(db, corrections[449], 101)
            self.add_fixture(db, corrections[449], 102)
            self.add_fixture(db, corrections[440], 103, class_level="S2")

        report = review.patch_database(self.path, write=True)
        statuses = {row["seed_id"]: row["status"] for row in report["items"]}
        self.assertEqual([statuses[n] for n in (234, 449, 440)], ["conflict", "conflict", "missing"])
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("SELECT SUM(is_active) FROM questions").fetchone()[0], 4)
            self.assertEqual(db.execute("SELECT answer_index FROM questions WHERE id = 101").fetchone()[0], 2)

    def test_missing_path_does_not_create_a_database(self):
        missing = self.path.with_name("typo.db")
        with self.assertRaises(sqlite3.OperationalError):
            review.patch_database(missing, write=True)
        self.assertFalse(missing.exists())

    def test_batch_rolls_back_if_any_update_fails(self):
        corrections = review.corrections()[:2]
        with closing(sqlite3.connect(self.path)) as db, db:
            self.add_fixture(db, corrections[0], 100)
            self.add_fixture(db, corrections[1], 101)
            db.execute(
                "CREATE TRIGGER reject_edit BEFORE UPDATE ON questions WHEN old.id = 101 "
                "BEGIN SELECT RAISE(ABORT, 'fixture failure'); END"
            )
        with patch.object(review, "corrections", return_value=corrections):
            with self.assertRaises(sqlite3.IntegrityError):
                review.patch_database(self.path, write=True)
            self.assertEqual(review.patch_database(self.path)["counts"], {"would_update": 2})

    def test_audit_distinguishes_equivalent_fractions_and_genotypes(self):
        common = {"class_level": "S1", "topic": "Topic", "difficulty": "Easy",
                  "answer_index": 0, "explanation": "An explanation."}
        rows = [
            common | {"id": 1, "subject": "Mathematics", "question": "What is 1/4 + 1/4?",
                      "options": ["1/2", "2/4", "1/8", "2"]},
            common | {"id": 2, "subject": "Biology", "question": "What is the genotype?",
                      "options": ["Aa", "aa", "AA", "aaBB"]},
        ]
        self.assertEqual(review.audit(rows)["issues"], [
            {"id": 1, "question": "What is 1/4 + 1/4?", "flags": ["arithmetic_key_or_choices"]}
        ])

    def test_tracked_seeds_pass_the_mechanical_audit(self):
        for name in ("questions.json", "shs_generation/shs_questions.json"):
            with self.subTest(bank=name):
                bank = json.loads((ROOT / "scripts" / name).read_text(encoding="utf-8"))
                self.assertEqual(review.audit(bank)["issues"], [])

    def test_exact_math_and_legacy_fixer_decline_ambiguous_matches(self):
        from backend.fix_answers import find_correct_idx
        from scripts.question_math import expected_value

        self.assertEqual(find_correct_idx(
            "What is the value of the digit in the tens place in 7596?", ["9", "900", "99", "90"]
        ), 3)
        self.assertEqual(find_correct_idx(
            "What is the perimeter of a rectangle 6 cm by 3 cm?", ["9", "18", "27", "36"]
        ), 1)
        self.assertEqual(expected_value("What is the perimeter of a rectangle 7 cm by 5 cm?"), 24)
        self.assertIsNone(find_correct_idx("What is 1/4 + 1/4?", ["2/4", "1/2", "1", "0"]))
        self.assertIsNone(find_correct_idx("Which dimensions are 5 by 6?", ["30", "5", "6", "7"]))
        self.assertEqual(expected_value("Share 60 in the ratio 4:2. How much is the smaller share?"), 20)
        self.assertIsNone(expected_value("Share 60 in the ratio 2:2. How much is the smaller share?"))
        self.assertEqual(expected_value("Share 60 in the ratio 2:2. How much is each share?"), 30)
        self.assertEqual(expected_value("Round 16.5 to the nearest whole number."), 17)
        self.assertEqual(expected_value("Calculate 1 ÷ 8. Round the answer to two decimal places."),
                         review.numeric("0.13"))
        self.assertEqual(review.numeric("6.123 × 10^3"), 6123)

    def test_math_generator_class_limits_and_keys(self):
        from scripts import generate_math as maths

        self.assertEqual(maths.templates_for("B4", "Unknown"), [])
        self.assertEqual(maths.templates_for("B5", "Ratio"), [])
        self.assertEqual(maths.templates_for("B6", "Statistics"), [])
        self.assertEqual(maths.templates_for("B9", "Number"), [])
        self.assertNotIn(maths.t_area_triangle, maths.templates_for("B6", "Geometry"))
        self.assertIn(maths.t_area_triangle, maths.templates_for("B7", "Geometry"))
        self.assertIn(maths.t_ratio_share, maths.templates_for("B6", "Number: Ratios and Proportion"))
        with patch.object(maths.random, "sample", return_value=[5, 2]):
            question, options, answer, _ = maths.t_ratio_share()
            self.assertEqual(review.numeric(options[answer]), review.expected_value(question))
        for fn in set(sum(maths.TOPIC_MAP.values(), [])):
            with self.subTest(template=fn.__name__):
                for _ in range(20):
                    question, options, answer, _ = fn()
                    values = [review.numeric(x) for x in options]
                    self.assertEqual(len(set(values)), 4)
                    self.assertIsNotNone(review.expected_value(question))
                    self.assertEqual(values[answer], review.expected_value(question))

    def test_practice_edits_match_all_content_and_roll_back_together(self):
        with closing(review.open_database(self.path, writable=True)) as db, db:
            for i in [101, 102, 103]:
                self.add_fixture(db, review.corrections()[0], i)
            rows = [dict(row) for row in db.execute("SELECT * FROM questions ORDER BY id")]
        edits = []
        for row in rows[:2]:
            update = {"difficulty": "Hard", "explanation": "Revised."}
            edits.append({"id": row["id"], "before": review.content_digest(row),
                          "after": review.content_digest(row | update), "set": update})
        edits[1]["keep"] = {"id": 103, "after": review.content_digest(rows[2])}

        def run(write=False):
            with patch.object(Path, "read_text", return_value=json.dumps(edits)):
                return review.patch_database(self.path, write=write, practice=True)["counts"]

        self.assertEqual(run(), {"would_update": 2})
        with closing(review.open_database(self.path, writable=True)) as db, db:
            db.execute("UPDATE questions SET times_answered = 99")
            db.execute("UPDATE questions SET option_a = 'edited' WHERE id = 102")
        with self.assertRaisesRegex(ValueError, "rolled back"):
            run(True)
        self.assertEqual(run(), {"would_update": 1, "conflict": 1})
        with closing(review.open_database(self.path, writable=True)) as db, db:
            db.execute("UPDATE questions SET option_a = ? WHERE id = 102", (rows[1]["option_a"],))
            db.execute("UPDATE questions SET is_active = 0 WHERE id = 103")
        with self.assertRaisesRegex(ValueError, "rolled back"):
            run(True)
        with closing(review.open_database(self.path, writable=True)) as db, db:
            db.execute("UPDATE questions SET is_active = 1 WHERE id = 103")
        self.assertEqual(run(True), {"updated": 2})
        self.assertEqual(run(True), {"already_correct": 2})
        with closing(review.open_database(self.path)) as db:
            self.assertEqual(db.execute("SELECT SUM(times_answered) FROM questions").fetchone()[0], 297)

    def test_practice_manifest_is_consistent(self):
        rows = json.loads((ROOT / "scripts/practice_corrections_2026_12.json").read_text(encoding="utf-8"))
        indexed = {row["id"]: row for row in rows}
        self.assertEqual(len(rows), len(indexed))
        for row in rows:
            self.assertNotEqual(row["before"], row["after"])
            self.assertTrue(row["reason"])
            self.assertTrue(row["set"].keys() <= set(review.EDITABLE))
            if row["reason"][0].startswith(("duplicate", "truncated-copy")):
                keep = row["keep"]
                self.assertEqual(row["set"], {"is_active": 0})
                if keep["id"] in indexed:
                    self.assertEqual(indexed[keep["id"]]["after"], keep["after"])
                    self.assertNotEqual(indexed[keep["id"]]["set"].get("is_active"), 0)

    def test_senior_generators_produce_distinct_choices_and_supply_neutrons(self):
        for subject, topic in shs_gen_core.TOPIC_GENERATORS:
            rows = shs_gen_core.generate(subject, "S1", topic, 500)
            for row in rows:
                options = review.options_from(row)
                self.assertEqual(len(set(options)), 4)
                self.assertFalse(any("(alt " in option for option in options))
        for row in generate_shs_questions.gen_chemistry_atomic_s1():
            self.assertRegex(row["question"], r"and (?:1 neutron|(?!1 )\d+ neutrons)\.")
        with self.assertRaisesRegex(ValueError, "four distinct choices"):
            shs_gen_core._shuffle_opts({"question": "Fixture?", "correct": "A", "wrong": ["A", "B", "C"]})


if __name__ == "__main__":
    unittest.main()
