"""Keep every reading item linked to exactly one age-appropriate passage."""
from collections import Counter
import hashlib
import json
import re
import sqlite3
import unittest

from scripts.build_reviewed_topics import RELEASE_MAP, ROOT, SRC, load
from scripts.review_question_bank import audit, OPTIONS


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


class ReadingExtension(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        primary = {"B4": 15, "B5": 15, "B6": 15}
        jhs = {"B7": 24, "B8": 24, "B9": 24}
        cls.batches = {
            "2026-12-27-reading-extension-45": ("READING_EXTENSION_45.json", -1133201, primary),
            "2026-12-27-reading-discovery-45": ("READING_DISCOVERY_45.json", -1133301, primary),
            "2026-12-27-jhs-reading-72": ("JHS_READING_72.json", -1133401, jhs),
        }
        cls.stories = load(SRC / "reviewed_passages.json")
        cls.reading = [q for q in load(SRC / "reviewed_questions.json") if q["question_type"] == "reading"]
        cls.new = {q["id"]: q for q in cls.reading if q["authored_batch"] in cls.batches}

    def test_every_item_linked_once(self):
        self.assertEqual(len(self.reading), 252)
        self.assertEqual(Counter(s["class_level"] for s in self.stories),
                         {"B4": 20, "B5": 20, "B6": 20, "B7": 8, "B8": 8, "B9": 8})
        for key in ("id", "title", "text"):
            self.assertEqual(len({s[key].strip().casefold() for s in self.stories}), 84)
        ids = [r["id"] for s in self.stories for r in s["questions"]]
        self.assertCountEqual(ids, [r["id"] for r in self.reading])
        self.assertEqual(len(set(ids)), len(ids))
        for batch, (_, start, levels) in self.batches.items():
            actual = [i for i, q in self.new.items() if q["authored_batch"] == batch]
            self.assertEqual(actual, list(range(start, start - sum(levels.values()), -1)))
            self.assertEqual(Counter(self.new[i]["class_level"] for i in actual), levels)
        self.assertEqual(audit(self.reading)["issues"], [])
        dates = load(SRC / "routes/reviewed_daily_start_dates.json")
        self.assertTrue(all(str(i) not in dates for i in ids))

    def test_jhs_keys_are_balanced_per_class(self):
        for level in ("B7", "B8", "B9"):
            rows = [q for q in self.reading if q["class_level"] == level]
            self.assertEqual(Counter(q["answer_index"] for q in rows), {0: 6, 1: 6, 2: 6, 3: 6})

    def test_evidence_and_curriculum(self):
        for batch, (filename, _, _) in self.batches.items():
            with self.subTest(batch=batch):
                report = load(ROOT / "docs/05-testing" / filename)
                self.assertEqual(report["batch"], batch)
                self.check_report(report, {i: q for i, q in self.new.items() if q["authored_batch"] == batch})

    def check_report(self, report, rows):
        self.assertEqual(len(report["passages"]) * 3, len(rows))
        paths = {i: p for p in load(RELEASE_MAP) for i in p["ids"]}
        checked = []
        stories = {s["id"]: s for s in self.stories}
        for review in report["passages"]:
            story = stories[review["id"]]
            level = story["class_level"]
            self.assertEqual(digest(story), review["passage_sha256"])
            self.assertIn(level, review["readability"])
            self.assertTrue(review["genre"])
            words = re.findall(r"[^\W\d_]+(?:[’'-][^\W\d_]+)*", story["text"])
            self.assertEqual(len(words), review["words"])
            self.assertEqual(len(story["questions"]), 3)
            for ref, rec in zip(story["questions"], review["items"], strict=True):
                q = rows[ref["id"]]
                checked.append(q["id"])
                self.assertEqual(q["id"], rec["id"])
                self.assertEqual(digest(q), rec["question_sha256"])
                self.assertEqual(ref["evidence"], rec["evidence"])
                self.assertEqual(story["text"].count(ref["evidence"]), 1)
                self.assertEqual(q[OPTIONS[q["answer_index"]]], rec["answer"])
                self.assertEqual(q["review"], "editorial")
                path = paths[q["id"]]
                for k, v in (("class_level", level), ("subject", "English"),
                             ("topic", "Reading"), ("sub_topic", "Comprehension")):
                    self.assertEqual((q[k], path[k]), (v, v))
                for entry in (rec, review):
                    strand = "1" if level in ("B7", "B8", "B9") else "[78]"
                    self.assertRegex(entry["indicator"], rf"^{level}\.2\.{strand}\.\d+\.\d+$")
                    self.assertIn(entry["source"], path["sources"])
        self.assertCountEqual(checked, list(rows))

    def test_additive_install(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.executescript((SRC.parent / "migrations/0001_initial_sqlite_schema.sql").read_text())
        raw = (SRC / "reviewed_questions.json").read_text(encoding="utf-8")
        sql = (SRC / "install_reviewed_authored.sql").read_text()
        self.assertEqual(db.execute(sql, (raw, "2026-12-27-reading-90")).rowcount, 90)
        old = dict(db.execute("SELECT id, question FROM questions"))
        for batch, (_, _, levels) in self.batches.items():
            self.assertEqual(db.execute(sql, (raw, batch)).rowcount, sum(levels.values()))
            self.assertEqual(db.execute(sql, (raw, batch)).rowcount, 0)
        expected = old | {i: row["question"] for i, row in self.new.items()}
        self.assertEqual(dict(db.execute("SELECT id, question FROM questions WHERE is_active=1")), expected)
