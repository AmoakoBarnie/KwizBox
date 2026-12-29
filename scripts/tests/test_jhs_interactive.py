"""Check the JHS collection, marker geometry, answers and additive installation."""
from collections import Counter
from itertools import permutations, product
import hashlib
import json
import sqlite3
import unittest
import xml.etree.ElementTree as ET

from scripts.build_reviewed_topics import ROOT, SRC, RELEASE_MAP, load
from scripts.review_question_bank import OPTIONS, audit


class JuniorHighPractice(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = load(ROOT / "docs/05-testing/JHS_INTERACTIVE_45.json")
        cls.raw = (SRC / "reviewed_questions.json").read_text(encoding="utf-8")
        cls.rows = [q for q in json.loads(cls.raw) if q.get("authored_batch") == cls.report["batch"]]

    def test_balance_and_curriculum(self):
        self.assertEqual([q["id"] for q in self.rows], list(range(-1132901, -1132946, -1)))
        self.assertEqual(audit(self.rows)["issues"], [])
        paths = {i: p for p in load(RELEASE_MAP) for i in p["ids"]}
        dates = load(SRC / "routes/reviewed_daily_start_dates.json")
        for level, subject in product(("B7", "B8", "B9"), ("Mathematics", "Science", "Computing")):
            group = [q for q in self.rows if q["class_level"] == level and q["subject"] == subject]
            blank = "fill_blank" if subject == "Mathematics" else "blank_choice"
            self.assertEqual(Counter(q["question_type"] for q in group),
                             Counter(["diagram_label", "matching", "multi_select", "ordering", blank]))
            self.assertEqual({q["difficulty"] for q in group}, {"Easy", "Medium", "Hard"})
        for q, item in zip(self.rows, self.report["items"], strict=True):
            self.assertEqual(q["id"], item["id"])
            raw = json.dumps(q, sort_keys=True, ensure_ascii=False).encode()
            self.assertEqual(hashlib.sha256(raw).hexdigest(), item["question_sha256"])
            self.assertRegex(item["indicator"], q["class_level"] + r"(\.\d+){4}$")
            path = paths[q["id"]]
            self.assertIn(item["source"], path["sources"])
            self.assertNotIn(str(q["id"]), dates)
            for field in ("subject", "class_level", "topic", "sub_topic"):
                self.assertEqual(q[field], path[field])

    def test_complete_keys_and_reviewed_artwork(self):
        digests = set()
        for q, item in zip(self.rows, self.report["items"], strict=True):
            opts = [q[k] for k in OPTIONS]
            kind = q["question_type"]
            answer = item["answer"]
            if kind in ("matching", "diagram_label", "ordering"):
                if kind == "ordering":
                    target = answer
                else:
                    left, opts = zip(*(json.loads(v) for v in opts))
                    target = [answer[k] for k in left]
                keys = [int("".join(str(i + 1) for i in perm)) for perm in permutations(range(4))
                        if [opts[i] for i in perm] == target]
            elif kind == "multi_select":
                keys = [mask for mask in range(16)
                        if {opt for i, opt in enumerate(opts) if mask & (1 << i)} == set(answer)]
            else:
                keys = [i for i, opt in enumerate(opts) if opt == answer]
            self.assertEqual(keys, [q["answer_index"]])
            if kind != "diagram_label":
                self.assertIsNone(q["image_url"])
                continue
            name = q["image_url"].split("/")[-1]
            self.assertRegex(name, r"^jhs-0[1-9]\.svg$")
            data = (ROOT / "backend/static/questions" / name).read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            self.assertEqual(digest, item["image_sha256"])
            digests.add(digest)
            art = ET.fromstring(data)
            self.assertEqual(art.get("viewBox"), "0 0 480 320")
            for n, (x, y) in enumerate([(40, 80), (440, 80), (40, 240), (440, 240)], 1):
                marker = art.find(f".//*[@id='marker-{n}']")
                self.assertEqual(marker.find("{*}text").text, str(n))
                circle = marker.find("{*}circle")
                self.assertEqual((circle.get("cx"), circle.get("cy")), (str(x), str(y)))
            for name in ("jhs-00.svg", "jhs-28.svg", "jhs-1.svg", "jhs-01.svg?x"):
                bad = dict(q, image_url="/media/questions/" + name)
                self.assertIn("unapproved_diagram", audit([bad])["issues"][0]["flags"])
        self.assertEqual(len(digests), 9)

    def test_install_once(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.executescript((SRC.parent / "migrations/0001_initial_sqlite_schema.sql").read_text())
        sql = (SRC / "install_reviewed_authored.sql").read_text()
        args = (self.raw, self.report["batch"])
        self.assertEqual(db.execute(sql, args).rowcount, 45)
        self.assertEqual(db.execute(sql, args).rowcount, 0)
        for q in self.rows:
            row = db.execute("SELECT * FROM questions WHERE id=?", (q["id"],)).fetchone()
            self.assertEqual(row["is_active"], 1)
            for k in set(q) & set(row.keys()):
                self.assertEqual(q[k], row[k])

    def test_reviewed_replacements_and_spreadsheet_rows(self):
        by_id = {q["id"]: q for q in self.rows}
        self.assertEqual([by_id[i]["answer_index"] for i in
                          (-1132903, -1132905, -1132914, -1132921, -1132932)],
                         [5, 2, 3241, 3421, 3412])
        # The numbered cell range shown in the SVG must match the stated
        # formula range rather than showing values one row above it.
        art = ET.parse(ROOT / "backend/static/questions/jhs-06.svg").getroot()
        labels = [el.text for el in art.findall("{*}text") if el.get("x") == "206"]
        values = [el.text for el in art.findall("{*}text")
                  if el.get("x") == "261" and el.text != "B"]
        self.assertEqual(labels, ["2", "3", "4", "5"])
        self.assertEqual(values, ["6", "8", "10", "16"])
        self.assertEqual([sum(map(int,values)),sum(map(int,values))//len(values),
                          max(map(int,values)),len(values)], [40,10,16,4])
