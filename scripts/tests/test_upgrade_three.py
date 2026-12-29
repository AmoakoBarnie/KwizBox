"""Bind each interactive question to its curriculum evidence and two blind reviews."""
from collections import Counter
import hashlib
from itertools import product
import xml.etree.ElementTree as ET
import json
import sqlite3
import unittest

from scripts.build_reviewed_topics import RELEASE_MAP, ROOT, SRC, load
from scripts.review_question_bank import answer_letters, audit, OPTIONS


class VisualCatalogue(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = load(ROOT / "docs/05-testing/UPGRADE_3_REVIEW.json")
        cls.rows = [q for q in load(SRC / "reviewed_questions.json")
                    if q.get("authored_batch") == cls.report["batch"]]

    def test_balanced_and_verified(self):
        self.assertEqual([q["id"] for q in self.rows], list(range(-1132651, -1132741, -1)))
        expected = Counter()
        for grade, subject in product(("B4", "B5", "B6"), ("Mathematics", "English", "Science")):
            expected[grade, subject, "matching"] = 10 if subject == "English" else 5
            if subject != "English":
                expected[grade, subject, "diagram_label"] = 5
        self.assertEqual(Counter((q["class_level"], q["subject"], q["question_type"])
                                 for q in self.rows), expected)
        self.assertFalse(audit(self.rows)["issues"])
        images = set()
        paths = {i: path for path in load(RELEASE_MAP) for i in path["ids"]}
        for q, review in zip(self.rows, self.report["items"], strict=True):
            with self.subTest(id=q["id"]):
                path = paths[q["id"]]
                self.assertEqual(review["id"], q["id"])
                self.assertEqual(q["review"], "editorial")
                self.assertRegex(review["indicator"], q["class_level"] + r"(\.\d+){4}$")
                self.assertIn(review["source"], path["sources"])
                for field in ("class_level", "subject", "topic", "sub_topic"):
                    self.assertEqual(q[field], path[field])
                raw = json.dumps(q, sort_keys=True, ensure_ascii=False).encode()
                self.assertEqual(hashlib.sha256(raw).hexdigest(), review["question_sha256"])
                key = answer_letters(q["question_type"], q["answer_index"])
                self.assertEqual(review["blind_keys"], [key, key])
                choices = [json.loads(q[cell])[1] for cell in OPTIONS]
                self.assertEqual(review["answer"], [choices["ABCD".index(c)] for c in key])
                if q["question_type"] == "matching":
                    self.assertIsNone(q["image_url"])
                    continue
                data = (ROOT / "backend/static/questions" / q["image_url"].split("/")[-1]).read_bytes()
                digest = hashlib.sha256(data).hexdigest()
                self.assertEqual(review["image_sha256"], digest)
                images.add(digest)
                svg = ET.fromstring(data)
                self.assertEqual(svg.get("viewBox"), "0 0 480 320")
                for n, (x, y) in enumerate([(40, 80), (440, 80), (40, 240), (440, 240)], 1):
                    marker = svg.find(f".//*[@id='marker-{n}']")
                    self.assertEqual(marker.find("{*}text").text, str(n))
                    point = marker.find("{*}circle")
                    self.assertEqual((point.get("cx"), point.get("cy")), (str(x), str(y)))
        self.assertEqual(len(images), 18)

    def test_invalid_pairs(self):
        row = self.rows[0]
        left, right = json.loads(row["option_a"])
        for bad in ("oops", "[]", '["",""]', '[null,"B"]', json.dumps([left.upper(), "z"]),
                    json.dumps(["z", right]), json.dumps(["a\nb", "z"])):
            flags = audit([row | {"option_b": bad}])["issues"][0]["flags"]
            self.assertIn("invalid_pair_columns", flags)
        for kind, flag in [("matching", "unexpected_pair_image"), ("diagram_label", "unapproved_diagram")]:
            bad = row | {"image_url": "/media/questions/u3-19.svg", "question_type": kind}
            self.assertIn(flag, audit([bad])["issues"][0]["flags"])

    def test_audit_invalid_keys(self):
        for kind in ("matching", "diagram_label"):
            for key in (0, 123, 1134, 1235, 12341, None, -1, True, "1234"):
                q = self.rows[0] | {"question_type": kind, "answer_index": key}
                self.assertIn("invalid_key", audit([q])["issues"][0]["flags"])

    def test_batch_install_preserves_keys_and_existing_rows(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.executescript((SRC.parent / "migrations/0001_initial_sqlite_schema.sql").read_text())
        install = (SRC / "install_reviewed_authored.sql").read_text()
        args = {"1": (SRC / "reviewed_questions.json").read_text(), "2": self.report["batch"]}
        self.assertEqual(db.execute(install, args).rowcount, 90)
        self.assertEqual(db.execute(install, args).rowcount, 0)
        for row in self.rows:
            stored = db.execute("SELECT * FROM questions WHERE id=?", (row["id"],)).fetchone()
            self.assertEqual(stored["is_active"], 1)
            for field in row.keys() & set(stored.keys()):
                self.assertEqual(stored[field], row[field], (row["id"], field))
