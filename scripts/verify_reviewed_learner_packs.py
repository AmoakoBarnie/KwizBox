#!/usr/bin/env python3
"""Check fresh, non-writing practice packs against the checked-out release catalogue."""
import argparse
import json
from pathlib import Path
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

CLASSES = "B4 B5 B6 B7 B8 B9 S1 S2 S3".split()
FIELDS = (
    "id", "class_level", "subject", "topic", "sub_topic", "strand",
    "difficulty", "question", "answer_index", "explanation", "question_type", "image_url",
)
CATALOGUE = Path(__file__).resolve().parents[1] / "backend-rust/src/reviewed_questions.json"


def compare(expected, records):
    """Record only the IDs/dimensions of discrepancies, never copy answer keys into logs."""
    mismatches = []
    for actual in records:
        qid = actual["id"]
        if qid not in expected:
            mismatches.append({"id": qid, "difference": "not_in_catalogue"})
            continue
        target = expected[qid]
        fields = [name for name in FIELDS if actual.get(name) != target.get(name)]
        if actual.get("options") != [
            target[f"option_{option}"] for option in "abcd" if target[f"option_{option}"] not in ("", None)
        ]:
            fields.append("options")
        if fields:
            mismatches.append({"id": qid, "difference": fields})
    return mismatches


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("origin", help="Authorized KwizBox origin, e.g. https://kwizbox-gh.fly.dev")
    p.add_argument("--count", type=int, default=12, choices=range(1, 21), metavar="1–20")
    args = p.parse_args()
    expected = {item["id"]: item for item in json.loads(CATALOGUE.read_text(encoding="utf-8"))}
    result = {}
    for i, grade in enumerate(CLASSES):
        if i:
            time.sleep(3.5)
        req = Request(
            args.origin.rstrip("/") + "/quiz/offline-pack",
            data=json.dumps({"class_level": grade, "subject": "Mixed", "count": args.count}).encode(),
            headers={"Content-Type": "application/json", "User-Agent": "KwizBox release smoke check"},
        )
        try:
            with urlopen(req, timeout=25) as response:
                records = json.load(response)
        except HTTPError as exc:
            result[grade] = {"count": 0, "http_error": exc.code}
            if exc.code == 429:
                # A shared quota may be busy. Stop; do not work around the limiter.
                break
            continue
        mismatches = compare(expected, records)
        result[grade] = {"count": len(records), "mismatches": mismatches}
    passed = len(result) == len(CLASSES) and all(
        report["count"] >= args.count and not report.get("mismatches") for report in result.values()
    )
    print(json.dumps({"passed": passed, "classes": result}, indent=2))
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
