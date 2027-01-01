"""Opt-in import to a disposable local API. Never send credentials to another host."""
from http.client import HTTPConnection, HTTPException
import json
import os
from pathlib import Path
import sys

BANK = Path(__file__).resolve().parent / "output" / "quiz_bank_vetted.json"


def post(path, body, token=None):
    # Direct loopback connection, without environment proxies or redirect handling.
    client = HTTPConnection("127.0.0.1", 8001, timeout=30)
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        client.request("POST", path, json.dumps(body).encode("utf-8"), headers)
        response = client.getresponse()
        if response.status not in (200, 201):
            raise SystemExit(f"Local import stopped at HTTP {response.status}. Check the disposable service.")
        return json.loads(response.read())
    finally:
        client.close()


def payload(q):
    return {
        "class_level": q.get("class_level", "B4"),
        "subject": q["subject"],
        "topic": q.get("topic", q.get("strand", "")),
        "strand": q.get("strand", ""),
        "difficulty": q.get("difficulty", "Easy"),
        "question": q["question"],
        "options": q["options"],
        "answer_index": q["answer_index"],
        "explanation": q.get("explanation", ""),
        "question_type": "mcq",
    }


def main():
    if sys.argv[1:] != ["--apply"]:
        raise SystemExit("Pass --apply only for a disposable local API. Credentials must come from the environment.")
    username = os.environ.get("ADMIN_USERNAME")
    password = os.environ.get("ADMIN_PASSWORD")
    if not username or not password:
        raise SystemExit("Set ADMIN_USERNAME and ADMIN_PASSWORD privately for the disposable service.")
    created = 0
    try:
        questions = [payload(q) for q in json.loads(BANK.read_text(encoding="utf-8"))]
        if not questions:
            raise SystemExit("Question bank is empty.")
        token = post("/admin/token", {"username": username, "password": password})["access_token"]
        if not isinstance(token, str) or not token:
            raise SystemExit("No token from local API.")
        for question in questions:
            result = post("/admin/questions", question, token)
            if not isinstance(result, dict) or type(result.get("id")) is not int or result["id"] <= 0:
                raise ValueError("No valid question ID")
            created += 1
    except SystemExit as exc:
        raise SystemExit(f"{exc} Confirmed questions: {created}.") from None
    except (OSError, HTTPException, KeyError, AttributeError, TypeError, ValueError):
        raise SystemExit(f"Local import failed after {created} confirmed questions. Inspect the copy before retrying.") from None
    print(f"Created {created} questions in the local service.")


if __name__ == "__main__":
    main()
