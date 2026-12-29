"""Recheck the correspondence between reading sets, frozen content and editorial evidence."""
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


class ReadingCatalogue(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = load(ROOT / "docs/05-testing/UPGRADE_4_REVIEW.json")
        initial = {v["id"] for v in cls.report["passages"]}
        cls.stories = [s for s in load(SRC / "reviewed_passages.json") if s["id"] in initial]
        cls.rows = {q["id"]: q for q in load(SRC / "reviewed_questions.json")
                    if q.get("authored_batch") == cls.report["batch"]}

    def test_complete_unique_groups(self):
        self.assertEqual(self.report["batch"], "2026-12-27-reading-90")
        self.assertEqual(Counter(s["class_level"] for s in self.stories), {"B4": 10, "B5": 10, "B6": 10})
        for key in ("id", "title", "text"):
            self.assertEqual(len({s[key].strip().casefold() for s in self.stories}), 30)
        ids = [q["id"] for s in self.stories for q in s["questions"]]
        self.assertEqual(ids, list(range(-1132741, -1132831, -1)))
        self.assertEqual(set(ids), set(self.rows))
        self.assertFalse(audit(list(self.rows.values()))["issues"])

    def test_citations_readability_and_keys(self):
        paths = {i: path for path in load(RELEASE_MAP) for i in path["ids"]}
        for story, review in zip(self.stories, self.report["passages"], strict=True):
            grade = story["class_level"]
            with self.subTest(passage=story["id"]):
                self.assertEqual(review["id"], story["id"])
                self.assertEqual(review["passage_sha256"], digest(story))
                self.assertIn(grade, review["readability"])
                self.assertTrue(review["genre"])
                words = re.findall(r"[^\W\d_]+(?:[’'-][^\W\d_]+)*", story["text"])
                self.assertEqual(len(words), review["words"])
                self.assertEqual(len(story["questions"]), 3)
                for ref, checked in zip(story["questions"], review["items"], strict=True):
                    q = self.rows[ref["id"]]
                    path = paths[q["id"]]
                    self.assertEqual(checked["id"], q["id"])
                    self.assertEqual(checked["question_sha256"], digest(q))
                    self.assertEqual((q["question_type"], q["review"]), ("reading", "editorial"))
                    for field, expected in (("class_level", grade), ("subject", "English"),
                                            ("topic", "Reading"), ("sub_topic", "Comprehension")):
                        self.assertEqual(q[field], expected)
                        self.assertEqual(path[field], expected)
                    for citation in (review, checked):
                        self.assertRegex(citation["indicator"], grade + r"\.2\.[78]\.\d+\.\d+$")
                        self.assertIn(citation["source"], path["sources"])
                    self.assertEqual(story["text"].count(ref["evidence"]), 1)
                    self.assertEqual(checked["evidence"], ref["evidence"])
                    index = q["answer_index"]
                    self.assertEqual(checked["blind_keys"], ["ABCD"[index]] * 2)
                    self.assertEqual(q[OPTIONS[index]], checked["answer"])

    def test_install_and_repeat(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.executescript((SRC.parent / "migrations/0001_initial_sqlite_schema.sql").read_text())
        install = (SRC / "install_reviewed_authored.sql").read_text()
        args = {"1": (SRC / "reviewed_questions.json").read_text(), "2": self.report["batch"]}
        self.assertEqual(db.execute(install, args).rowcount, 90)
        self.assertEqual(db.execute(install, args).rowcount, 0)
        for stored in db.execute("SELECT * FROM questions"):
            self.assertEqual(stored["is_active"], 1)
            q = self.rows[stored["id"]]
            for field in q.keys() & set(stored.keys()):
                self.assertEqual(stored[field], q[field], (q["id"], field))
