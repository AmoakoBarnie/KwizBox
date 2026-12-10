"""Regression guards for the Phase 1 defect fixes.

Covers:
- duplicate question IDs / duplicate answer entries in /quiz/submit
- account deletion removing leaderboard, challenge and school-code rows
- administrator tokens being rejected by user endpoints (and vice versa)
- /auth/login no longer accepting administrator credentials
- CSV exports escaping spreadsheet formula injection
"""
from fastapi.testclient import TestClient
import pytest

from src.main import app
from src.database import SessionLocal
from src.models import (
    User, AdminUser, Question, QuizSession, SubjectProgress, TopicProgress,
    UserQuestionSeen, LeaderboardPeriod, Challenge, ChallengeSession, SchoolCode,
)
from src.auth import hash_password


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def make_question(topic="GuardProbe", answer_index=0):
    db = SessionLocal()
    q = Question(
        class_level="B9",
        subject="Mathematics",
        topic=topic,
        strand="Number",
        difficulty="Easy",
        question="Guard question?",
        option_a="A",
        option_b="B",
        option_c="C",
        option_d="D",
        answer_index=answer_index,
        explanation="Guard explanation",
        is_active=True,
    )
    db.add(q)
    db.commit()
    qid = q.id
    db.close()
    return qid


def answer(qid, selected=0):
    return {"question_id": qid, "selected_index": selected, "seconds_taken": 1}


def guest_token(client, nickname="GuardGuest"):
    r = client.post("/auth/guest", json={"nickname": nickname, "class_level": "B9"})
    assert r.status_code == 200, r.text
    return r.cookies.get("kwizbox_access")


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def make_admin():
    db = SessionLocal()
    if not db.query(AdminUser).filter_by(username="guardadmin").first():
        db.add(AdminUser(
            username="guardadmin",
            password_hash=hash_password("guardpass"),
            role="super_admin",
            is_active=True,
        ))
        db.commit()
    db.close()


def admin_token(client):
    make_admin()
    r = client.post("/admin/token", json={"username": "guardadmin", "password": "guardpass"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def submit(client, token, question_ids, answers):
    return client.post(
        "/quiz/submit",
        json={
            "class_level": "B9",
            "subject": "Mathematics",
            "topic": "GuardProbe",
            "question_ids": question_ids,
            "answers": answers,
            "duration_seconds": 2,
        },
        headers=auth(token),
    )


def test_submit_rejects_duplicate_question_ids(client):
    q1, q2 = make_question(), make_question()
    token = guest_token(client)
    r = submit(client, token, [q1, q1], [answer(q1), answer(q1)])
    assert r.status_code == 400
    assert "unique" in r.json()["detail"].lower()


def test_submit_rejects_duplicate_answer_entries(client):
    q1, q2 = make_question(), make_question()
    token = guest_token(client)
    r = submit(
        client, token, [q1, q2],
        [answer(q1), answer(q1), answer(q2)],
    )
    assert r.status_code == 400
    assert "unique" in r.json()["detail"].lower()


def test_delete_account_removes_progress_leaderboard_challenges_and_school_code(client):
    q1, q2 = make_question(), make_question()
    token = guest_token(client, "GuardDelete")
    r = submit(client, token, [q1, q2], [answer(q1), answer(q2)])
    assert r.status_code == 200, r.text

    db = SessionLocal()
    uid = db.query(User).filter_by(nickname="GuardDelete").one().id
    # Seed the rows the old implementation left behind.
    db.add(LeaderboardPeriod(user_id=uid, kind="manual", period="2026-12-10", points=10))
    db.add(SchoolCode(code="GUARDSC", name="Guard School", created_by=uid))
    db.add(Challenge(
        code="GUARD01", creator_id=uid, class_level="B9", subject="Mathematics",
        question_ids=f"{q1},{q2}", status="open",
    ))
    db.add(ChallengeSession(
        challenge_code="GUARD01", player_id=uid, score=0, correct=0,
        wrong=0, total=0, accuracy=0.0,
    ))
    db.commit()
    assert db.query(LeaderboardPeriod).filter_by(user_id=uid).count() > 0
    db.close()

    r = client.request("DELETE", "/auth/me", json={}, headers=auth(token))
    assert r.status_code == 204, r.text

    db = SessionLocal()
    assert db.get(User, uid) is None
    assert db.query(LeaderboardPeriod).filter_by(user_id=uid).count() == 0
    assert db.query(QuizSession).filter_by(user_id=uid).count() == 0
    assert db.query(SubjectProgress).filter_by(user_id=uid).count() == 0
    assert db.query(TopicProgress).filter_by(user_id=uid).count() == 0
    assert db.query(UserQuestionSeen).filter_by(user_id=uid).count() == 0
    assert db.query(ChallengeSession).filter_by(player_id=uid).count() == 0
    assert db.query(Challenge).filter_by(creator_id=uid).count() == 0
    school = db.query(SchoolCode).filter_by(code="GUARDSC").one()
    assert school.created_by is None  # shared school code survives, detached
    db.close()


def test_admin_token_is_rejected_on_user_routes(client):
    token = admin_token(client)
    r = client.get("/auth/me", headers=auth(token))
    assert r.status_code == 401
    assert "Admin tokens" in r.json()["detail"]
    # The same admin token is still valid for admin routes.
    r = client.get("/admin/me", headers=auth(token))
    assert r.status_code == 200


def test_user_token_is_rejected_on_admin_routes(client):
    token = guest_token(client)
    r = client.get("/admin/me", headers=auth(token))
    assert r.status_code == 401


def test_auth_login_rejects_administrator_credentials(client):
    make_admin()
    r = client.post(
        "/auth/login",
        json={"nickname": "guardadmin", "password": "guardpass"},
    )
    assert r.status_code == 401


def test_csv_export_escapes_formula_injection(client):
    db = SessionLocal()
    db.add(User(
        nickname="=1+1", class_level="B9", is_guest=False, is_active=True,
        password_hash=hash_password("x"), age=12,
    ))
    db.commit()
    db.close()

    token = admin_token(client)
    r = client.get("/admin/export/users", headers=auth(token))
    assert r.status_code == 200
    assert "'=1+1" in r.text