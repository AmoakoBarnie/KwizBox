#!/usr/bin/env python3
"""Capture /quiz/offline-pack fixtures from the Python oracle.

Run from the repository root with the project virtualenv (which has the
backend dependencies):

    backend/venv/bin/python backend-rust/tests/fixtures/capture_offline_fixtures.py

Outputs (tests/fixtures/quiz/):

  offline_pack_parity_probe.json   anonymous pack, forced set {4,5,7,9}
  offline_user_seen.json           authenticated pack with seen {4,5} -> all 5
  offline_daily_400.json           daily:true -> 400 detail
  offline_empty_404.json           unknown subject -> 404 detail

The question corpus is rebuilt from the same manifest/pack snapshots the Rust
harness seeds (tests/common/quiz_fixtures.rs + parity_harness.rs::seed_questions),
so the captured bodies use the same question text, options and explanations.
The fixture format matches the other quiz snapshots: {"body", "headers",
"status"}. Pack order is random in Python, so the Rust harness compares these
bodies as id-keyed maps, not arrays.

This script writes only to a throwaway SQLite DB (never backend/trivia.db).
"""

from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
BACKEND = ROOT / "backend"
FIXTURES = Path(__file__).resolve().parent
QUIZ_FIXTURES = FIXTURES / "quiz"

sys.path.insert(0, str(BACKEND))

_fd, _db_path = tempfile.mkstemp(prefix="kwizbox-offline-capture-", suffix=".db")
os.close(_fd)
os.environ["DATABASE_URL"] = "sqlite:///" + Path(_db_path).as_posix()
os.environ.setdefault("ADMIN_PASSWORD", "test-only")
os.environ.setdefault("JWT_SECRET", "fixture-capture-secret")

from fastapi.testclient import TestClient  # noqa: E402

from src.auth import create_token  # noqa: E402
from src.database import SessionLocal, engine  # noqa: E402
from src.main import app  # noqa: E402
from src.models import Base, Question, User, UserQuestionSeen  # noqa: E402

Base.metadata.create_all(bind=engine)

# The nine canonical questions, keyed like the Rust harness.
READABLE_KEYS = ["math1", "math2", "math3", "math4", "math5", "math6", "sci1", "sci2", "sci3"]
PACK_FIXTURES = [
    "pack_anonymous_parity",
    "pack_mixed",
    "pack_difficulty_easy",
    "pack_sub_topic",
    "pack_exclude_ids",
    "pack_daily",
    "pack_guest",
    "pack_user",
    "pack_user_recycle",
]
PUBLIC_FIELDS = ("question", "strand", "sub_topic", "image_url")


def build_corpus() -> dict[int, dict]:
    """Manifest grading fields + public fields captured in the pack snapshots."""
    manifest = json.loads((QUIZ_FIXTURES / "manifest.json").read_text())
    corpus: dict[int, dict] = {}
    for name in PACK_FIXTURES:
        path = QUIZ_FIXTURES / f"{name}.json"
        if not path.exists():
            continue
        for item in json.loads(path.read_text())["body"]:
            if isinstance(item, dict) and "id" in item:
                corpus[item["id"]] = item

    questions = {}
    for key in READABLE_KEYS:
        question = manifest["questions"][key]
        item = corpus.get(question["id"])
        if item:
            for field in PUBLIC_FIELDS:
                if field in item:
                    question[field] = item[field]
        # Mirror the Rust harness fallbacks: no captured pack contains ids 10-12
        # (manifest-only), so their stem/strand get deterministic placeholders.
        if "question" not in question:
            question["question"] = f"Science question {question['id']}"
        if "strand" not in question:
            question["strand"] = (
                "Forces and energy" if question["subject"] == "Science" else "Number"
            )
        questions[question["id"]] = question
    return questions


def seed(questions: dict[int, dict]) -> None:
    with SessionLocal() as db:
        for qid, question in questions.items():
            options = question["options"]
            db.add(
                Question(
                    id=qid,
                    class_level=question["class_level"],
                    subject=question["subject"],
                    topic=question["topic"],
                    sub_topic=question.get("sub_topic"),
                    strand=question["strand"],
                    difficulty=question["difficulty"],
                    question=question["question"],
                    option_a=options[0],
                    option_b=options[1] if len(options) > 1 else "",
                    option_c=options[2] if len(options) > 2 else "",
                    option_d=options[3] if len(options) > 3 else "",
                    answer_index=question["answer_index"],
                    explanation=question["explanation"],
                    question_type=question["question_type"],
                    image_url=question.get("image_url"),
                    is_active=True,
                )
            )
        db.commit()


def write_fixture(name: str, payload: dict) -> None:
    # Keep the header block to the content type; the other captured headers are
    # middleware noise and are not part of the contract.
    payload["headers"] = {
        key: value for key, value in payload.get("headers", {}).items() if key.lower() == "content-type"
    }
    (QUIZ_FIXTURES / name).write_text(json.dumps(payload, indent=2) + "\n")
    print(f"wrote {name}")


def main() -> None:
    questions = build_corpus()
    seed(questions)

    with TestClient(app) as client:
        # Anonymous, forced set {4,5,7,9}: the pool is exactly those four so the
        # body is order-independent for the Rust harness.
        selection = {
            "class_level": "B9",
            "subject": "Mathematics",
            "topic": "ParityProbe",
            "count": 4,
            "exclude_ids": [6],
        }
        response = client.post("/quiz/offline-pack", json=selection)
        assert response.status_code == 200, response.text
        write_fixture(
            "offline_pack_parity_probe.json",
            {"body": response.json(), "headers": dict(response.headers), "status": 200},
        )

        # Authenticated download with seen {4,5}: the unseen three are preferred
        # and the two seen are recycled, so all five come back.
        with SessionLocal() as db:
            user = User(
                nickname="OfflineFixtureUser",
                class_level="B9",
                password_hash="test-only",
                is_guest=False,
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            user_id = user.id
            for qid in (4, 5):
                db.add(UserQuestionSeen(user_id=user_id, question_id=qid))
            db.commit()
        token = create_token(user_id)

        response = client.post(
            "/quiz/offline-pack",
            json={
                "class_level": "B9",
                "subject": "Mathematics",
                "topic": "ParityProbe",
                "count": 5,
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 200, response.text
        write_fixture(
            "offline_user_seen.json",
            {"body": response.json(), "headers": dict(response.headers), "status": 200},
        )

        daily = client.post(
            "/quiz/offline-pack",
            json={**selection, "daily": True},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert daily.status_code == 400, daily.text
        write_fixture(
            "offline_daily_400.json",
            {"body": daily.json(), "headers": dict(daily.headers), "status": 400},
        )

        empty = client.post(
            "/quiz/offline-pack",
            json={"class_level": "B9", "subject": "French", "count": 5},
        )
        assert empty.status_code == 404, empty.text
        write_fixture(
            "offline_empty_404.json",
            {"body": empty.json(), "headers": dict(empty.headers), "status": 404},
        )


if __name__ == "__main__":
    try:
        main()
    finally:
        try:
            os.unlink(_db_path)
        except OSError:
            pass