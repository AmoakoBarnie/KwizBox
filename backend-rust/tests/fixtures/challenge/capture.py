"""Capture the Python-oracle challenge scenario for the Rust parity suite.

The script drives the *Python* FastAPI backend against a throwaway SQLite DB
seeded with `questions.json` (the same corpus the Rust harness seeds) through
the real HTTP surface, then records each request/response plus a snapshot of
the challenge tables.

Output: `scenario.json` next to this script, consumed by
`backend-rust/tests/challenge_parity.rs`.

Run from the repo root:

    backend/venv/bin/python backend-rust/tests/fixtures/challenge/capture.py

Regenerate after changing the Python challenge implementation, then review the
diff before committing: a change here means the Python oracle moved.
"""

from __future__ import annotations

import json
import os
import re
import sqlite3
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[4] / "backend"
RUST = Path(__file__).resolve().parents[3]
FIXTURES = Path(__file__).resolve().parent

sys.path.insert(0, str(BACKEND))

# Must be set before importing the app/config.
_TMP = tempfile.TemporaryDirectory(prefix="kwizbox-capture-")
DB_PATH = Path(_TMP.name) / "capture.db"
os.environ["DATABASE_URL"] = "sqlite:///" + DB_PATH.as_posix()
os.environ.setdefault("ADMIN_PASSWORD", "capture-only")

from fastapi.testclient import TestClient  # noqa: E402

from src.database import init_db  # noqa: E402
from src.main import app  # noqa: E402
from src.models import Question  # noqa: E402

CORPUS = json.loads((FIXTURES / "questions.json").read_text())

# Regex for the ISO-ish timestamps stored by SQLite/SQLAlchemy.
TIMESTAMP = re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{1,6})?$")


def seed_questions() -> None:
    init_db()
    with sqlite3.connect(DB_PATH) as db:
        for q in CORPUS:
            db.execute(
                "INSERT INTO questions (id, class_level, subject, topic, sub_topic, strand, "
                "difficulty, question, option_a, option_b, option_c, option_d, answer_index, "
                "explanation, question_type, image_url, is_active, times_answered, times_correct) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0)",
                (
                    q["id"], q["class_level"], q["subject"], q["topic"], q["sub_topic"],
                    q["strand"], q["difficulty"], q["question"], q["option_a"], q["option_b"],
                    q["option_c"], q["option_d"], q["answer_index"], q["explanation"],
                    q["question_type"], q["image_url"],
                ),
            )
        db.commit()


def snapshot(db: sqlite3.Connection, codes: list[str]) -> dict:
    """Snapshot the three challenge tables with volatile values normalised."""
    out: dict[str, list[dict]] = {}
    for table, order in (
        ("challenges", "id"),
        ("challenge_sessions", "id"),
        ("quiz_sessions", "id"),
    ):
        cursor = db.execute(f"SELECT * FROM {table} ORDER BY {order}")
        columns = [column[0] for column in cursor.description]
        rows = []
        for raw in cursor.fetchall():
            row = dict(zip(columns, raw))
            for key, value in list(row.items()):
                if isinstance(value, str):
                    if any(value == code for code in codes):
                        row[key] = "<code>"
                    elif TIMESTAMP.match(value):
                        row[key] = "<ts>"
                    elif value.startswith("$2"):
                        row[key] = "<hash>"
                elif key == "duration_seconds":
                    row[key] = "<duration>"
            rows.append(row)
        out[table] = rows
    return out


class Capture:
    def __init__(self) -> None:
        self.client = TestClient(app)
        self.tokens: dict[str, str] = {}
        self.codes: list[str] = []
        self.steps: list[dict] = []
        self.db = sqlite3.connect(DB_PATH)

    def guest(self, name: str) -> str:
        response = self.client.post("/auth/guest", json={"nickname": name, "class_level": "B9"})
        assert response.status_code == 200, response.text
        token = response.cookies.get("kwizbox_access")
        assert token, "guest did not set a token"
        self.tokens[name] = token
        return token

    def headers(self, who: str | None) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.tokens[who]}"} if who else {}

    def record(
        self,
        name: str,
        method: str,
        path: str,
        who: str | None,
        body: dict | list | None = None,
        *,
        request_path: str | None = None,
        snapshot_db: bool = True,
    ) -> dict:
        response = self.client.request(
            method, request_path or path, headers=self.headers(who), json=body
        )
        step = {
            "name": name,
            "request": {
                "method": method,
                "path": path,
                "auth": who or "none",
                **({"body": body} if body is not None else {}),
            },
            "response": {
                "status": response.status_code,
                "body": response.json() if response.headers.get("content-type", "").startswith("application/json") else response.text,
            },
        }
        if snapshot_db:
            step["db"] = snapshot(self.db, self.codes)
        self.steps.append(step)
        return step

    def create(self, name: str, who: str, class_level: str, subject: str) -> dict:
        response = self.client.post(
            "/quiz/challenge/create",
            headers=self.headers(who),
            json={"class_level": class_level, "subject": subject},
        )
        body = response.json()
        step = {
            "name": name,
            "request": {
                "method": "POST",
                "path": "/quiz/challenge/create",
                "auth": who,
                "body": {"class_level": class_level, "subject": subject},
            },
            "response": {"status": response.status_code, "body": body},
        }
        if response.status_code == 200:
            self.codes.append(body["code"])
        step["db"] = snapshot(self.db, self.codes)
        self.steps.append(step)
        assert response.status_code == 200, response.text
        return step

    def submit(self, name: str, who: str, answers: list[dict]) -> dict:
        code = self.codes[-1]
        return self.record(
            name, "POST", "/quiz/challenge/<code>/submit", who, answers,
            request_path=f"/quiz/challenge/{code}/submit",
        )

    def questions(self, name: str, who: str | None, lowercase: bool = False) -> dict:
        # The recorded path always uses the <code> placeholder; the actual request
        # may lowercase it to prove the lookup is case-insensitive.
        code = self.codes[-1]
        actual = f"/quiz/challenge/{code.lower() if lowercase else code}/questions"
        return self.record(
            name, "GET", "/quiz/challenge/<code>/questions", who,
            request_path=actual,
        )

    def compare(self, name: str, who: str | None) -> dict:
        code = self.codes[-1]
        return self.record(
            name, "GET", "/quiz/challenge/<code>/compare", who,
            request_path=f"/quiz/challenge/{code}/compare",
        )

    def expire_current(self, name: str) -> None:
        """Move the newest challenge into the past, like a stale shared link."""
        code = self.codes[-1]
        with self.db:
            self.db.execute(
                "UPDATE challenges SET expires_at = ? WHERE code = ?",
                ((datetime.now(timezone.utc) - timedelta(hours=1)).strftime("%Y-%m-%d %H:%M:%S.%f"), code),
            )
        step = {"name": name, "request": None, "db": snapshot(self.db, self.codes)}
        self.steps.append(step)


def answers_for(question_ids: list[int], *, all_wrong: bool) -> list[dict]:
    """Deterministic answers: mostly correct, or deliberately all wrong."""
    by_id = {q["id"]: q for q in CORPUS}
    answers = []
    for question_id in question_ids:
        question = by_id[question_id]
        if all_wrong:
            selected = (question["answer_index"] + 1) % (2 if question["question_type"] == "true_false" else 4)
        else:
            # A stable pattern that leaves a few misses, so the fixtures carry a
            # non-trivial score/accuracy rather than a perfect round.
            selected = question["answer_index"] if question_id % 4 else (question["answer_index"] + 1) % len(
                [0, 1] if question["question_type"] == "true_false" else [0, 1, 2, 3]
            )
        answers.append({"question_id": question_id, "selected_index": selected})
    return answers


def main() -> None:
    seed_questions()
    capture = Capture()
    capture.guest("Alpha")  # user1
    capture.guest("Beta")  # user2
    capture.guest("Gamma")  # user3

    # 1. Creator opens a challenge; the 12-question pack must match Python's RNG.
    capture.create("create_first", "Alpha", "B9", "Mathematics")
    first_code = capture.codes[-1]

    # 2-4. Fetching questions binds a player (logged-in) or not (anonymous),
    #      accepts lowercase codes and returns the public question shape.
    capture.questions("questions_first_user1", "Alpha")
    capture.questions("questions_first_anon", None)
    capture.questions("questions_first_user2_lowercase", "Beta", lowercase=True)

    # 5. First submission: server-authoritative score, challenge stays open.
    questions = capture.client.get(
        f"/quiz/challenge/{first_code}/questions", headers=capture.headers("Alpha")
    ).json()["questions"]
    capture.submit(
        "submit_first_user1", "Alpha",
        answers_for([q["id"] for q in questions], all_wrong=False),
    )

    # 6. One submission per player per challenge.
    capture.submit(
        "submit_first_duplicate", "Alpha",
        [{"question_id": 100, "selected_index": 0}],
    )

    # 7. Second player submits all wrong: flips the challenge to completed and
    #    gives the compare leaderboard a zero-accuracy entry (JSON `0`, not 0.0).
    capture.submit(
        "submit_second_user2_all_wrong", "Beta",
        answers_for([q["id"] for q in questions], all_wrong=True),
    )

    # 8-9. A finished challenge rejects reads and submissions with 410.
    capture.questions("questions_finished_user3", "Gamma")
    capture.submit("submit_finished_user3", "Gamma", [{"question_id": 100, "selected_index": 0}])

    # 10-12. Compare: leaderboard order, creator flag and the Python quirk where
    #         my_rank is the creator's rank for every authenticated caller.
    capture.compare("compare_first_user1", "Alpha")
    capture.compare("compare_first_user2", "Beta")
    capture.compare("compare_first_anon", None)

    # 13. Not enough active questions for the selection.
    capture.record(
        "create_insufficient_questions", "POST", "/quiz/challenge/create", "Alpha",
        {"class_level": "B9", "subject": "French"},
    )
    # 14. Creating requires a user.
    capture.record("create_anonymous", "POST", "/quiz/challenge/create", None,
                   {"class_level": "B9", "subject": "Mathematics"})

    # 15. A second challenge, used for the invalid-id / no-join / expiry paths.
    capture.create("create_second", "Alpha", "B9", "Mathematics")
    second_code = capture.codes[-1]
    assert second_code != first_code

    # 16. Question IDs outside the challenge are rejected before any scoring.
    capture.submit(
        "submit_invalid_question_ids", "Gamma",
        [{"question_id": 999999, "selected_index": 0}],
    )

    # 17. An anonymous fetch does not bind the player; submitting afterwards
    #     still records a completed session and a challenge session (the Python
    #     treats a submission without a join as join + complete).
    capture.record(
        "questions_second_anon", "GET", "/quiz/challenge/<code>/questions", None,
        request_path=f"/quiz/challenge/{second_code}/questions",
    )
    second_questions = capture.client.get(
        f"/quiz/challenge/{second_code}/questions"
    ).json()["questions"]
    capture.submit(
        "submit_second_without_join", "Gamma",
        answers_for([q["id"] for q in second_questions[:3]], all_wrong=False),
    )

    # 18. Compare on a one-player challenge: my_rank is null because the
    #     creator is not in the leaderboard, for every authenticated caller.
    capture.compare("compare_second_user2", "Beta")

    # 19-21. Expiry: reads and submits 410, compare still serves the leaderboard.
    capture.expire_current("expire_second")
    capture.questions("questions_expired_user3", "Gamma")
    capture.submit("submit_expired_user3", "Gamma", [{"question_id": 100, "selected_index": 0}])
    capture.compare("compare_expired_user3", "Gamma")

    # Scrub every real challenge code so the fixture is replayable.
    codes = capture.codes

    def scrub(value):
        if isinstance(value, str):
            for code in codes:
                if value == code:
                    return "<code>"
                value = value.replace(code, "<code>")
            return value
        if isinstance(value, list):
            return [scrub(item) for item in value]
        if isinstance(value, dict):
            return {key: scrub(item) for key, item in value.items()}
        return value

    scenario = {
        "captured_at": datetime.now(timezone.utc).isoformat(),
        "python": "KwizBox Python backend (FastAPI/SQLAlchemy)",
        "notes": [
            "Each step replays the recorded request on a fresh, identically seeded Rust DB and compares status/body and the challenges/challenge_sessions/quiz_sessions snapshots.",
            "Timestamps, durations, ids and challenge codes are normalised; question_ids and scores are not.",
            "The <code> placeholder always means the newest created challenge, matching capture order.",
            "submit_finished_* and submit_expired_* send empty answer lists because the status check runs before grading.",
        ],
        "steps": [scrub(step) for step in capture.steps],
    }
    out = FIXTURES / "scenario.json"
    out.write_text(json.dumps(scenario, indent=2))
    print(f"wrote {out} ({len(capture.steps)} steps)")


if __name__ == "__main__":
    main()