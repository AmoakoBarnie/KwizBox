#!/usr/bin/env python3
"""Generate the Rust parity golden fixtures from the Python oracle.

Run from the repository root with the project virtualenv (which has the
backend dependencies):

    backend/venv/bin/python backend-rust/tests/fixtures/generate_golden.py

Outputs:
  tests/fixtures/scoring_xp/golden.json   pure scoring/mastery/XP/league cases
  tests/fixtures/progress/golden.json     a seeded DB + the Python build_progress output

The JSON is the oracle, not a hand-written expectation: every value comes from
backend/src/scoring.py, mastery.py, xp.py or progress.py, so the Rust side can
be checked against the real implementation including Python's round() semantics.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "backend"))

from src.mastery import calculate_mastery, is_mastered  # noqa: E402
from src.models import Base, LeaderboardPeriod, SubjectProgress, TopicProgress, User, QuizSession  # noqa: E402
from src.progress import build_progress  # noqa: E402
from src.scoring import question_points  # noqa: E402
from src.xp import league_info, level_info  # noqa: E402

FIXTURES = Path(__file__).resolve().parent
SCORING_XP = FIXTURES / "scoring_xp"
PROGRESS = FIXTURES / "progress"
SCORING_XP.mkdir(parents=True, exist_ok=True)
PROGRESS.mkdir(parents=True, exist_ok=True)


def generate_scoring_xp() -> dict:
    difficulties = ["Easy", "Medium", "Hard"]
    seconds = [None, 0.0, 1.0, 5.0, 11.9, 12.0, 12.1, 18.0, 21.0, 24.0, 33.6, 36.0, 100.0, -5.0]
    streaks = [0, 1, 2, 3, 4, 5, 6, 10, 50]

    scoring = []
    index = 0
    for difficulty in difficulties:
        for seconds_taken in seconds:
            for streak in streaks:
                index += 1
                scoring.append(
                    {
                        "case": f"s{index:04d}",
                        "difficulty": difficulty,
                        "seconds_taken": seconds_taken,
                        "streak": streak,
                        "expected": question_points(difficulty, seconds_taken, streak),
                    }
                )

    mastery = []
    index = 0
    for accuracy in [0.0, 0.2, 0.4, 0.6, 0.7, 0.79, 0.8, 0.81, 0.9, 1.0]:
        for attempts in [0, 1, 4, 5, 6, 9, 10, 11, 25, 100]:
            index += 1
            mastery.append(
                {
                    "case": f"m{index:04d}",
                    "accuracy": accuracy,
                    "attempts": attempts,
                    "expected_mastery": calculate_mastery(accuracy, attempts),
                    "expected_mastered": is_mastered(accuracy, attempts),
                }
            )

    xp_points = [
        -100, -1, 0, 1, 99, 100, 101, 299, 300, 301, 599, 600, 601, 999, 1000,
        1001, 1499, 1500, 1501, 2099, 2100, 2101, 2799, 2800, 2801, 3599, 3600,
        3601, 4499, 4500, 4501, 5000, 100000,
    ]
    xp = [{"points": points, "expected": level_info(points)} for points in xp_points]

    league_points = [-100, -1, 0, 1, 99, 100, 101, 299, 300, 301, 699, 700, 701, 1499, 1500, 1501, 5000]
    league = [{"weekly_points": points, "expected": league_info(points)} for points in league_points]

    return {
        "generated_by": "Python oracle: backend/src/scoring.py, mastery.py, xp.py",
        "rounding": "Python round() is half-even; Rust f64::round() is half-away-from-zero and must not be used for scores/progress.",
        "scoring": scoring,
        "mastery": mastery,
        "xp": xp,
        "league": league,
    }


def generate_progress() -> dict:
    """Seed a DB with known progress rows and capture build_progress() output."""
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    from src.models import (
        LeaderboardPeriod,
        SubjectProgress,
        TopicProgress,
        User,
        QuizSession,
    )
    from src.periods import month_period, week_period

    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(bind=engine)
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        user = User(
            id=1,
            nickname="ProgressUser",
            class_level="B9",
            is_guest=False,
            is_active=True,
            lifetime_score=1234,
            total_questions=50,
            total_correct=42,
            current_streak=3,
            longest_streak=7,
            last_played=now - timedelta(days=2),
            created_at=now - timedelta(days=30),
            avatar_skin="warm",
            avatar_hat="none",
            avatar_accessory="none",
            avatar_gender="male",
        )
        db.add(user)
        db.flush()

        subjects = [
            ("B9", "Mathematics", 30, 24),
            ("B9", "Science", 20, 12),
        ]
        for class_level, subject, answered, correct in subjects:
            db.add(
                SubjectProgress(
                    user_id=1,
                    class_level=class_level,
                    subject=subject,
                    questions_answered=answered,
                    correct=correct,
                )
            )

        topics = [
            ("B9", "Mathematics", "Fractions", 20, 16),
            ("B9", "Mathematics", "Algebra", 10, 8),
            ("B9", "Science", "Forces", 20, 12),
            ("B9", "Mathematics", "Geometry", 4, 4),
        ]
        for class_level, subject, topic, answered, correct in topics:
            accuracy = correct / answered if answered else 0.0
            db.add(
                TopicProgress(
                    user_id=1,
                    class_level=class_level,
                    subject=subject,
                    topic=topic,
                    questions_answered=answered,
                    correct=correct,
                    mastery_score=round(calculate_mastery(accuracy, answered), 4),
                    mastered=is_mastered(accuracy, answered),
                )
            )

        db.add_all(
            [
                LeaderboardPeriod(user_id=1, kind="weekly", period=week_period(), points=850),
                LeaderboardPeriod(user_id=1, kind="monthly", period=month_period(), points=1500),
                LeaderboardPeriod(user_id=1, kind="weekly", period="2020-W01", points=5000),
                LeaderboardPeriod(user_id=1, kind="monthly", period="2020-01", points=4000),
            ]
        )

        sessions = [
            # (days_ago, status, total, correct, score, subject, topic)
            (1, "completed", 10, 8, 120, "Mathematics", "Fractions"),
            (3, "completed", 5, 5, 75, "Science", "Forces"),
            (10, "completed", 4, 2, 40, "Mathematics", "Algebra"),
            (100, "completed", 3, 3, 60, "Science", "Forces"),
            (0, "active", 0, 0, 0, "Mathematics", "Fractions"),
        ]
        for days_ago, status, total, correct, score, subject, topic in sessions:
            db.add(
                QuizSession(
                    user_id=1,
                    class_level="B9",
                    subject=subject,
                    topic=topic,
                    total=total,
                    correct=correct,
                    score=score,
                    accuracy=round(correct / total, 4) if total else 0.0,
                    status=status,
                    created_at=now - timedelta(days=days_ago),
                    max_streak=0,
                    is_daily=False,
                )
            )

        db.commit()
        expected = build_progress(db, user)

        current_week = week_period()
        current_month = month_period()

        seed = {
            "user": {
                "id": 1,
                "nickname": user.nickname,
                "class_level": user.class_level,
                "is_guest": bool(user.is_guest),
                "is_active": bool(user.is_active),
                "lifetime_score": user.lifetime_score,
                "total_questions": user.total_questions,
                "total_correct": user.total_correct,
                "current_streak": user.current_streak,
                "longest_streak": user.longest_streak,
                "last_played": user.last_played.isoformat(sep=" "),
                "avatar_skin": user.avatar_skin,
                "avatar_hat": user.avatar_hat,
                "avatar_accessory": user.avatar_accessory,
                "avatar_gender": user.avatar_gender,
            },
            "subjects": [
                {
                    "class_level": row.class_level,
                    "subject": row.subject,
                    "questions_answered": row.questions_answered,
                    "correct": row.correct,
                }
                for row in db.query(SubjectProgress)
                .filter_by(user_id=1)
                .order_by(SubjectProgress.id)
            ],
            "topics": [
                {
                    "class_level": row.class_level,
                    "subject": row.subject,
                    "topic": row.topic,
                    "questions_answered": row.questions_answered,
                    "correct": row.correct,
                    "mastery_score": row.mastery_score,
                    "mastered": bool(row.mastered),
                }
                for row in db.query(TopicProgress)
                .filter_by(user_id=1)
                .order_by(TopicProgress.id)
            ],
            "periods": [
                {
                    "kind": row.kind,
                    "period": row.period,
                    "points": row.points,
                    "current": row.period
                    == (current_week if row.kind == "weekly" else current_month),
                }
                for row in db.query(LeaderboardPeriod)
                .filter_by(user_id=1)
                .order_by(LeaderboardPeriod.id)
            ],
            "sessions": [
                {
                    "class_level": row.class_level,
                    "subject": row.subject,
                    "topic": row.topic,
                    "total": row.total,
                    "correct": row.correct,
                    "score": row.score,
                    "accuracy": row.accuracy,
                    "status": row.status,
                    "created_at": row.created_at.isoformat(sep=" "),
                    "max_streak": row.max_streak,
                    "is_daily": bool(row.is_daily),
                }
                for row in db.query(QuizSession)
                .filter_by(user_id=1)
                .order_by(QuizSession.id)
            ],
        }

    return {"seed": seed, "expected": expected}


def main() -> int:
    scoring_xp = generate_scoring_xp()
    (SCORING_XP / "golden.json").write_text(json.dumps(scoring_xp, indent=2, ensure_ascii=False) + "\n")

    progress = generate_progress()
    (PROGRESS / "golden.json").write_text(json.dumps(progress, indent=2, ensure_ascii=False) + "\n")

    print(f"wrote {SCORING_XP / 'golden.json'} ({len(scoring_xp['scoring'])} scoring cases)")
    print(f"wrote {PROGRESS / 'golden.json'} (xp={scoring_xp['xp'][0]['expected']['level']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())