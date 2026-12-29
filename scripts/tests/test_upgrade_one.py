"""Keep the reviewed Free Play pilot bound to its keys, artwork and NaCCA pages."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import unittest

from scripts.build_reviewed_topics import RELEASE_MAP, ROOT, SRC, load
from scripts.review_question_bank import audit, OPTIONS


class UpgradeOne(unittest.TestCase):
    def test_review_record(self):
        report = load(ROOT / "docs/05-testing/UPGRADE_1_REVIEW.json")
        rows = [q for q in load(SRC / "reviewed_questions.json")
                if q.get("authored_batch") == report["batch"]]
        self.assertEqual(len(rows), 60)
        self.assertEqual([q["id"] for q in rows], list(range(-1132501, -1132561, -1)))
        self.assertEqual(Counter(q["class_level"] for q in rows), {"B4": 20, "B5": 20, "B6": 20})
        self.assertEqual(Counter(q["subject"] for q in rows),
                         {"English": 20, "Science": 20, "Mathematics": 20})
        self.assertEqual(Counter(q["question_type"] for q in rows),
                         {"fill_blank": 24, "blank_choice": 16, "picture_id": 20})
        self.assertEqual(Counter(q["answer_index"] for q in rows), dict.fromkeys(range(4), 15))
        paths = {i: path for path in load(RELEASE_MAP) for i in path["ids"]}
        for q, check in zip(rows, report["items"], strict=True):
            with self.subTest(id=q["id"]):
                self.assertEqual(check["id"], q["id"])
                self.assertIn(check["source"], paths[q["id"]]["sources"])
                self.assertTrue(check["indicator"].startswith(q["class_level"] + "."))
                raw = json.dumps(q, sort_keys=True, ensure_ascii=False).encode()
                self.assertEqual(hashlib.sha256(raw).hexdigest(), check["question_sha256"])
                self.assertEqual(check["blind_keys"], ["ABCD"[q["answer_index"]]] * 2)
                self.assertEqual(check["answer"], q[OPTIONS[q["answer_index"]]])
                if q["question_type"] == "picture_id":
                    svg = ROOT / "backend/static/questions" / Path(q["image_url"]).name
                    self.assertEqual(hashlib.sha256(svg.read_bytes()).hexdigest(), check["image_sha256"])
                if q["question_type"] == "fill_blank":
                    pattern = r"(?:0|[1-9][0-9]*)" if q["subject"] == "Mathematics" else "[A-Za-z]+"
                    self.assertTrue(all(re.fullmatch(pattern, q[k]) for k in OPTIONS))
                    self.assertEqual(len({q[k].lower() for k in OPTIONS}), 4)

    def test_invalid_prompts_are_held(self):
        template = next(q for q in load(SRC / "reviewed_questions.json")
                        if q["question_type"] == "picture_id")
        for kind in ("fill_blank", "blank_choice"):
            self.assertTrue(audit([template | {"question_type": kind}])["issues"])
        self.assertTrue(audit([template | {"image_url": None}])["issues"])
