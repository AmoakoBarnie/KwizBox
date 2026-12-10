#!/usr/bin/env python3
"""Generate the Rust curriculum parity fixture from the Python oracle.

Run from the repository root with the project virtualenv:

    backend/venv/bin/python backend-rust/tests/fixtures/generate_curriculum_golden.py

Outputs tests/fixtures/curriculum/topics_golden.json containing:
  - rows: the question rows seeded into the Rust harness DB (every column the
    questions table needs, including options),
  - cases: queries plus the exact JSON the Python `/curriculum/topics` route
    returns for that query (subject/class_level nulls mean "omit the param").

Every expected value comes from backend/src/routes/curriculum.py:get_topics, so
the Rust side is checked against the real implementation, including its
truthiness quirk (`?subject=` behaves like no filter) and its handling of
NULL/empty sub-topics, inactive questions, empty topics and duplicate
sub-topics.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "backend"))

os.environ["DATABASE_URL"] = "sqlite://"
os.environ.setdefault("JWT_SECRET", "x")

from src.database import SessionLocal, engine  # noqa: E402
from src.models import Base, Question  # noqa: E402

FIXTURES = Path(__file__).resolve().parent
OUTPUT = FIXTURES / "curriculum" / "topics_golden.json"


def question(
    qid: int,
    class_level: str,
    subject: str,
    topic: str,
    sub_topic: str | None,
    *,
    active: bool = True,
) -> dict:
    return {
        "id": qid,
        "class_level": class_level,
        "subject": subject,
        "topic": topic,
        "sub_topic": sub_topic,
        "strand": "Number",
        "difficulty": "Easy",
        "question": f"Question {qid}?",
        "options": ["alpha", "beta", "gamma", "delta"],
        "answer_index": 0,
        "explanation": f"Explanation {qid}",
        "question_type": "mcq",
        "is_active": active,
    }


# Deliberately covers: NULL sub_topic (skipped), empty sub_topic (skipped but the
# topic survives with []), duplicate sub_topics (deduped), inactive questions
# (excluded), empty topics (excluded), inactive-only subjects (absent), and a
# topic whose sub_topics need BINARY ordering ("10" before "2" before letters).
ROWS = [
    question(1, "B9", "Mathematics", "Fractions", "halves"),
    question(2, "B9", "Mathematics", "Fractions", "quarters"),
    question(3, "B9", "Mathematics", "Fractions", None),
    question(4, "B9", "Mathematics", "Algebra", ""),
    question(5, "B9", "Mathematics", "Algebra", "linear"),
    question(6, "B9", "Mathematics", "Algebra", "linear"),
    question(7, "B9", "Mathematics", "Geometry", ""),
    question(8, "B9", "Mathematics", "", "ignored"),
    question(9, "B4", "Mathematics", "Numbers", "ones"),
    question(10, "S1", "Mathematics", "Decimals", "tenths"),
    question(11, "B9", "Science", "Forces", ""),
    question(12, "B9", "Science", "Forces", "motion"),
    question(13, "B9", "Science", "Climate", "", active=False),
    question(14, "B4", "English", "Comprehension", ""),
    question(15, "B4", "English", "Comprehension", "vocab"),
    question(16, "B4", "Creative Arts", "Design", ""),
    question(21, "B4", "Religious and Moral Education", "Ethics", "", active=False),
    question(17, "B9", "Mathematics", "Statistics", "Zeta"),
    question(18, "B9", "Mathematics", "Statistics", "Alpha"),
    question(19, "B9", "Mathematics", "Statistics", "10"),
    question(20, "B9", "Mathematics", "Statistics", "2"),
]


def main() -> int:
    Base.metadata.create_all(engine)
    cases = [
        ("all", None, None),
        ("subject_mathematics", "Mathematics", None),
        ("class_b9", None, "B9"),
        ("subject_and_class", "Mathematics", "B9"),
        ("subject_and_class_b4", "Mathematics", "B4"),
        ("class_s1", None, "S1"),
        ("subject_missing", "Geography", None),
        ("class_missing", None, "B3"),
        # Python's `if subject:` / `if class_level:` treat blank as no filter.
        ("blank_subject", "", None),
        ("blank_class_level", None, ""),
        # Space in the value exercises URL encoding on the Rust query string, and
        # the topic is visible so the assertion is not just an empty result.
        ("subject_creative_arts_encoded", "Creative Arts", None),
        # Religious and Moral Education has only an inactive question.
        ("subject_inactive_only", "Religious and Moral Education", None),
        # Science/Forces has an active row; Climate is inactive-only.
        ("subject_science", "Science", None),
    ]

    seeded_rows = []
    for offset, row in enumerate(ROWS, start=100):
        row["id"] = offset
        seeded_rows.append(row)

    with SessionLocal() as db:
        for row in seeded_rows:
            db.add(
                Question(
                    id=row["id"],
                    class_level=row["class_level"],
                    subject=row["subject"],
                    topic=row["topic"],
                    sub_topic=row["sub_topic"],
                    strand=row["strand"],
                    difficulty=row["difficulty"],
                    question=row["question"],
                    option_a=row["options"][0],
                    option_b=row["options"][1],
                    option_c=row["options"][2],
                    option_d=row["options"][3],
                    answer_index=row["answer_index"],
                    explanation=row["explanation"],
                    question_type=row["question_type"],
                    is_active=row["is_active"],
                )
            )
        db.commit()

        from src.routes.curriculum import get_topics

        rendered_cases = []
        for name, subject, class_level in cases:
            expected = get_topics(subject=subject, class_level=class_level, db=db)
            rendered_cases.append(
                {
                    "name": name,
                    "subject": subject,
                    "class_level": class_level,
                    "expected": expected,
                }
            )

    fixture = {
        "generated_by": "Python oracle: backend/src/routes/curriculum.py:get_topics",
        "rows": seeded_rows,
        "cases": rendered_cases,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(fixture, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {OUTPUT} ({len(rendered_cases)} cases, {len(ROWS)} rows)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())