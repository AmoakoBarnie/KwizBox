"""Preserve the 2,777-question production baseline through the release gate.

Fingerprint derived from the exact previously deployed #74 catalogue (6ff50172),
with all topic/subtopic/difficulty and named/Mixed wildcard combinations. New
curriculum metadata remains a separate view; not a migration of old attempts.
"""
from collections import defaultdict
from itertools import product
import hashlib
import json
from pathlib import Path
import unittest

SRC = Path(__file__).resolve().parents[2] / "backend-rust" / "src"
NEW_BATCHES = {"2026-12-23-five-pools-reviewed", "2026-12-23-b7-b4-b8-languages-reviewed", "2026-12-20-b5-english-french-review"}
LATER_BATCHES = {
    "2026-12-31-shs1-accounting-12",
    "2026-12-31-shs1-core-maths-60",
    "2026-12-31-shs-general-science-36",
    "2026-12-30-jhs-432", "2026-12-30-shs-chemistry-128",
    "2026-12-30-french-36", "2026-12-30-jhs-48",
    "2026-12-29-coverage-605", "2026-12-29-shs1-biology-76", "2026-12-30-shs3-biology-60",
    "2026-12-27-b9-english-five-reviewed", "2026-12-27-b7-b8-english-ten-reviewed",
    "2026-12-27-b7-french-ten-reviewed", "2026-12-26-shs-three-pools-reviewed",
    "2026-12-25-shs-computing-maths-reviewed", "2026-12-28-primary-72",
    "2026-12-28-shs1-138", "2026-12-29-shs2-214",
}


def load(p):
    rows = json.loads(p.read_text())
    if p.name == "reviewed_questions.json":
        return [q for q in rows if q["question_type"] not in {"fill_blank", "blank_choice", "picture_id", "multi_select", "ordering", "matching", "diagram_label", "reading", "calculation", "listening", "dictation"}]
    return rows
def fingerprint(obj):
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
def projections(rows, dates, day):
    out = defaultdict(set)
    for q in rows:
        i = q["id"]
        if dates.get(str(i), 0) > day or not (i >= 100000 or i < 130570):
            continue
        for s, d, t, st in product((q["subject"], "Mixed"), (None, q["difficulty"]),
                                   (None, q["topic"]), (None, q["sub_topic"])):
            out[q["class_level"], s, d, t, st].add(i)
    return {k: sorted(v, key=lambda i: (hashlib.sha256(f"{day}:{i}".encode()).hexdigest(), i))[:12]
            for k, v in out.items()}

class DailyCatalogueCompatibility(unittest.TestCase):
    def test_predecessor_payload_and_ordered_daily_projections(self):
        rows = [q for q in load(SRC / "reviewed_questions.json")
                if q.get("authored_batch") not in LATER_BATCHES | {"2026-12-25-b6-english-reviewed"}]
        dates = load(SRC / "routes/reviewed_daily_start_dates.json")
        old = [q for q in rows if q.get("authored_batch") not in NEW_BATCHES]
        new = [q for q in rows if q.get("authored_batch") in NEW_BATCHES]
        self.assertEqual((len(old), len(new)), (2777, 37))
        self.assertEqual(fingerprint(sorted(old, key=lambda q:q["id"])), "c5db85f4b733ecf9f40ebdcbef9b87a2cf6e60e1b3e54ad39a9d2d2cc8568efb")
        for day, expected in ((20261224, "c3871756a20d4b9bd7f2fbb217d3ab69f9a329e9e04db9c2b6bf723a74d81b47"),
                              (20261225, "002c78172b61ff70604251be992a7b61a62ca56175d60d03688995c651e8b52f")):
            before = projections(old, dates, day)
            after = projections(rows, dates, day)
            self.assertEqual(len(before), 22583)
            self.assertEqual(fingerprint(sorted((json.dumps(k), v) for k,v in before.items())), expected)
            self.assertEqual(before, after)
        start = {dates[str(q["id"])] for q in new}
        self.assertEqual(start, {20261226})
        before = projections(old, dates, 20261226)
        after = projections(rows, dates, 20261226)
        self.assertTrue(set(before).issubset(after))
        self.assertEqual(len(after[("B4", "French", None, None, None)]), 12)
        self.assertEqual(len(after[("B6", "Physical Education", None, None, None)]), 12)
        self.assertEqual(len(after[("B7", "Science", None, "THE HUMAN BODY SYSTEM", None)]), 5)
        self.assertEqual(len(after[("B7", "Science", None, "The Human Body System", None)]), 7)

    def test_b6_english_rollout_preserves_previous_daily(self):
        rows = [q for q in load(SRC / "reviewed_questions.json")
                if q.get("authored_batch") not in LATER_BATCHES]
        dates = load(SRC / "routes/reviewed_daily_start_dates.json")
        old = [q for q in rows if q.get("authored_batch") != "2026-12-25-b6-english-reviewed"]
        new = [q for q in rows if q.get("authored_batch") == "2026-12-25-b6-english-reviewed"]
        self.assertEqual((len(old), len(new)), (2814, 12))
        self.assertEqual({dates[str(q["id"])] for q in new}, {20261227})
        key = ("B6", "English", None, None, None)
        for day in (20261225, 20261226):
            self.assertEqual(projections(old, dates, day), projections(rows, dates, day))
            self.assertNotIn(key, projections(rows, dates, day))
        after = projections(rows, dates, 20261227)
        self.assertEqual(set(after[key]), {q["id"] for q in new})
