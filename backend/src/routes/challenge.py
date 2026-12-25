"""Challenge / head-to-head endpoints."""
import hashlib
import random
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel
from typing import Optional
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..rate_limit import limiter

from ..database import get_db
from ..models import Challenge, Question, QuizSession, User, ChallengeSession
from ..auth import get_current_user, optional_user
from ..question_types import options_from_question

router = APIRouter(prefix="/quiz", tags=["challenge"])

CHALLENGE_LIFETIME_HOURS = 24
CHALLENGE_QUESTION_COUNT = 12


def generate_code(db):
    chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    while True:
        code = "".join(random.choices(chars, k=6))
        if not db.query(Challenge).filter(Challenge.code == code).first():
            return code


def pick_questions(db, class_level, subject, count=CHALLENGE_QUESTION_COUNT):
    pool = db.query(Question.id).filter(
        Question.class_level == class_level,
        Question.subject == subject,
        Question.is_active.is_(True),
    ).all()
    ids = [r[0] for r in pool]
    if len(ids) < count:
        raise HTTPException(400, f"Only {len(ids)} questions for {class_level} {subject} — need {count}")
    seed = int(hashlib.sha256(f"{class_level}:{subject}".encode()).hexdigest()[:8], 16)
    rng = random.Random(seed)
    rng.shuffle(ids)
    return db.query(Question).filter(Question.id.in_(ids[:count])).all()


def q_to_public_dict(q):
    """Public challenge-question response — never leaks answer_index or grading-only fields."""
    return {
        "id": q.id,
        "class_level": q.class_level,
        "subject": q.subject,
        "topic": q.topic,
        "sub_topic": q.sub_topic,
        "strand": q.strand,
        "difficulty": q.difficulty,
        "question": q.question,
        # Same option packing as /quiz/pack: true/false collapses to 2 options
        # (raw option_c/option_d columns hold empty strings for those rows).
        "options": options_from_question(q),
        "question_type": q.question_type,
        "image_url": q.image_url,
    }


def q_to_dict(q):
    """Full question dict — used server-side only (grading, admin)."""
    return {
        "id": q.id,
        "class_level": q.class_level,
        "subject": q.subject,
        "topic": q.topic,
        "sub_topic": q.sub_topic,
        "strand": q.strand,
        "difficulty": q.difficulty,
        "question": q.question,
        "options": [q.option_a, q.option_b, q.option_c, q.option_d],
        "answer_index": q.answer_index,
        "question_type": q.question_type,
        "image_url": q.image_url,
    }


@router.get("/challenge/subjects")
@limiter.limit("30/minute")
def available_subjects(request: Request, db: Session = Depends(get_db)):
    """Use the same active exact-subject rows as the Python creator."""
    rows = db.query(Question.class_level, Question.subject).filter(
        Question.is_active.is_(True), Question.subject != "Mixed",
    ).group_by(Question.class_level, Question.subject).having(
        func.count(Question.id) >= CHALLENGE_QUESTION_COUNT,
    ).order_by(Question.class_level, Question.subject).all()
    classes = {}
    for class_level, subject in rows:
        classes.setdefault(class_level, []).append(subject)
    return classes


# ============ CREATE ============
class CreateChallengeReq(BaseModel):
    class_level: str
    subject: str


@router.post("/challenge/create")
@limiter.limit("15/minute")
def create_challenge(
    request: Request,
    body: CreateChallengeReq, db: Session = Depends(get_db), user=Depends(get_current_user)):
    code = generate_code(db)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=CHALLENGE_LIFETIME_HOURS)
    questions = pick_questions(db, body.class_level, body.subject, CHALLENGE_QUESTION_COUNT)
    qids = [q.id for q in questions]

    challenge = Challenge(
        code=code,
        creator_id=user.id,
        class_level=body.class_level,
        subject=body.subject,
        question_ids=",".join(str(qid) for qid in qids),
        expires_at=expires_at,
        status="open",
    )
    db.add(challenge)
    db.commit()
    db.refresh(challenge)

    return {
        "code": challenge.code,
        "class_level": challenge.class_level,
        "subject": challenge.subject,
        "question_count": 12,
        "expires_at": challenge.expires_at.isoformat(),
        "message": f"Share code {challenge.code} with your friend! Same 12 {body.subject} questions for {body.class_level}.",
    }


# ============ JOIN (GET questions for a code) ============
@router.get("/challenge/{code}/questions")
@limiter.limit("15/minute")
def get_challenge_questions(
    request: Request,
    code: str, db: Session = Depends(get_db), user=Depends(optional_user)):
    challenge = db.query(Challenge).filter(Challenge.code == code.upper()).first()
    if not challenge:
        raise HTTPException(404, "Challenge not found")
    if challenge.expires_at and challenge.expires_at.replace(tzinfo=None) < datetime.utcnow():
        raise HTTPException(410, "Challenge has expired")
    if challenge.status == "completed":
        raise HTTPException(410, "Challenge is already finished")

    # P0-6: Bind the player to the challenge at join time (logged-in users only).
    if user is not None and user.id is not None:
        existing = db.query(ChallengeSession).filter(
            ChallengeSession.challenge_code == code.upper(),
            ChallengeSession.player_id == user.id,
        ).first()
        if not existing:
            db.add(ChallengeSession(challenge_code=code.upper(), player_id=user.id, status="pending"))
            db.commit()

    qids = challenge.question_list
    by_id = {q.id: q for q in db.query(Question).filter(Question.id.in_(qids)).all()}
    questions = [q_to_public_dict(by_id[qid]) for qid in qids if qid in by_id]

    return {
        "code": challenge.code,
        "class_level": challenge.class_level,
        "subject": challenge.subject,
        "question_count": len(questions),
        "questions": questions,
        "creator_id": challenge.creator_id,
        "created_at": challenge.created_at.isoformat() if challenge.created_at else None,
        "expires_at": challenge.expires_at.isoformat() if challenge.expires_at else None,
    }


# ============ SUBMIT SCORE ============
class AnswerSubmission(BaseModel):
    question_id: int
    selected_index: int


@router.post("/challenge/{code}/submit")
@limiter.limit("15/minute")
def submit_challenge_score(
    request: Request,
    code: str,
    answers: list[AnswerSubmission],
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    challenge = db.query(Challenge).filter(Challenge.code == code.upper()).first()
    if not challenge:
        raise HTTPException(404, "Challenge not found")
    if challenge.expires_at and challenge.expires_at.replace(tzinfo=None) < datetime.utcnow():
        raise HTTPException(410, "Challenge has expired")
    if challenge.status == "completed":
        raise HTTPException(410, "Challenge is already finished")

    # --- P0-6: Server-authoritative scoring ---
    # 1) Enforce one submission per (challenge, player) via ChallengeSession
    existing_cs = db.query(ChallengeSession).filter(
        ChallengeSession.challenge_code == code.upper(),
        ChallengeSession.player_id == user.id,
    ).first()
    if existing_cs and existing_cs.status == "completed":
        raise HTTPException(409, "Already submitted for this challenge")

    # 2) Validate submitted question IDs belong to this challenge
    challenge_qids = set(challenge.question_list)
    submitted_qids = {ans.question_id for ans in answers}
    if not submitted_qids.issubset(challenge_qids):
        invalid = submitted_qids - challenge_qids
        raise HTTPException(400, f"Invalid question IDs for this challenge: {invalid}")

    # 3) Grade only against server-side answer_index (never trust client)
    questions = {q.id: q for q in db.query(Question).filter(Question.id.in_(challenge_qids)).all()}
    correct_count = 0
    total_pts = 0
    for ans in answers:
        q = questions.get(ans.question_id)
        if not q:
            continue
        if ans.selected_index == q.answer_index:
            correct_count += 1
            base = 25 if q.difficulty == "Hard" else (15 if q.difficulty == "Medium" else 10)
            total_pts += base

    accuracy = correct_count / len(answers) if answers else 0

    # 4) Compute duration server-side (ignore client-supplied value). SQLite stores
    #    created_at as a naive datetime, so use a naive 'now' too.
    now = datetime.now()

    sess = QuizSession(
        user_id=user.id,
        class_level=challenge.class_level,
        subject=challenge.subject,
        total=len(answers),
        correct=correct_count,
        score=total_pts,
        accuracy=accuracy,
        duration_seconds=int((now - challenge.created_at).total_seconds()),
        max_streak=0,
        challenge_code=code,
        status="completed",
        school_code=None,
        is_daily=False,
    )
    db.add(sess)

    # 5) Mark this challenge completed when 2+ distinct players completed sessions for it
    if existing_cs:
        existing_cs.status = "completed"
        existing_cs.completed_at = datetime.now(timezone.utc)
    else:
        # A player who submits without having joined (e.g. restored tab that
        # never re-fetched questions): treat the submission as join + complete.
        db.add(ChallengeSession(
            challenge_code=code.upper(),
            player_id=user.id,
            status="completed",
            completed_at=datetime.now(timezone.utc),
        ))
    # Sessions are created with autoflush=False (database.py), so the pending
    # status change above is INVISIBLE to queries until flushed explicitly —
    # without this flush the completed-player count misses this very request
    # and the challenge never flips to "completed" on the second submission.
    db.flush()

    completed_sessions = db.query(ChallengeSession).filter(
        ChallengeSession.challenge_code == code.upper(),
        ChallengeSession.status == "completed",
    ).all()
    if len({cs.player_id for cs in completed_sessions}) >= 2:
        challenge.status = "completed"
        db.commit()
    else:
        db.commit()

    return {
        "score": total_pts,
        "correct": correct_count,
        "total": len(answers),
        "accuracy": round(accuracy, 4),
        "session_id": sess.id,
        "max_streak": sess.max_streak,
        "rank": "pending",
    }


# ============ COMPARE ============
@router.get("/challenge/{code}/compare")
@limiter.limit("30/minute")
def compare_challenge_scores(request: Request, code: str, db: Session = Depends(get_db), user=Depends(optional_user)):
    challenge = db.query(Challenge).filter(Challenge.code == code.upper()).first()
    if not challenge:
        raise HTTPException(404, "Challenge not found")

    # P0-7: Query only THIS challenge's players (challenge_code filter)
    window_end = datetime.now(timezone.utc) + timedelta(minutes=10)

    sessions = (
        db.query(QuizSession, User.nickname)
        .join(User, User.id == QuizSession.user_id)
        .filter(
            QuizSession.challenge_code == code.upper(),
            QuizSession.status == "completed",
            QuizSession.is_daily == False,
            QuizSession.created_at <= window_end,
        )
        .order_by(QuizSession.score.desc())
        .all()
    )

    leaderboard = []
    for i, (sess, nickname) in enumerate(sessions, 1):
        leaderboard.append({
            "rank": i,
            "session_id": sess.id,
            "user_id": sess.user_id,
            "nickname": nickname,
            "class_level": sess.class_level,
            "score": sess.score,
            "correct": sess.correct,
            "total": sess.total,
            "accuracy": round(sess.accuracy * 100, 1) if sess.accuracy else 0,
            "max_streak": sess.max_streak,
            "is_creator": sess.user_id == challenge.creator_id,
        })

    creator = db.query(User).filter(User.id == challenge.creator_id).first()
    my_rank = next((e["rank"] for e in leaderboard if e["is_creator"]), None) if user else None

    return {
        "code": code.upper(),
        "class_level": challenge.class_level,
        "subject": challenge.subject,
        "creator": creator.nickname if creator else "?",
        "created_at": challenge.created_at.isoformat() if challenge.created_at else None,
        "expires_at": challenge.expires_at.isoformat() if challenge.expires_at else None,
        "status": challenge.status,
        "leaderboard": leaderboard,
        "player_count": len(leaderboard),
        "my_rank": my_rank,
    }