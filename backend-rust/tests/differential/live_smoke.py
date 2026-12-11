#!/usr/bin/env python3
"""Live end-to-end smoke test for the Rust backend.

Usage:
  # start the Rust binary with a seeded DB on 8098 first, then:
  python3 backend-rust/tests/differential/live_smoke.py --base http://127.0.0.1:8098

Requires the fixture seed (admin_users/users/questions/school_codes/quiz_sessions)
to be loaded; the differential harness seeds it after the Rust binary creates
the schema. The script registers a fresh user, exercises pack/submit, admin
endpoints, error paths and the /admin/token rate limit.

Parity notes (verified against the Python oracle):
  * /auth/me with the kwizbox_access cookie ONLY returns 401; send
    `Authorization: Bearer <cookie>` to authenticate. The Python oracle does
    the same, so this is intended API behaviour, not a Rust regression.
  * /quiz/check with an out-of-range selected_index returns 200 with
    is_correct=false (no index validation); the Python oracle behaves the same.
"""
import argparse
import http.cookiejar
import json
import sys
import urllib.error
import urllib.request

ADMIN = {"username": "superadmin", "password": "admin-super-123"}
PASSWORD = "LivePass123!"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8098")
    args = parser.parse_args()
    base = args.base.rstrip("/")
    results = []

    def opener():
        jar = http.cookiejar.CookieJar()
        return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar)), jar

    def call(op, method, path, token=None, body=None, raw=False):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(base + path, data=data, method=method)
        req.add_header("Content-Type", "application/json")
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        try:
            with op.open(req, timeout=5) as r:
                payload = r.read().decode()
                return r.status, (payload if raw else (json.loads(payload) if payload else None))
        except urllib.error.HTTPError as e:
            payload = e.read().decode()
            try:
                parsed = json.loads(payload) if payload else None
            except Exception:
                parsed = payload
            return e.code, (payload if raw else parsed)

    def check(name, ok, detail=""):
        results.append((name, ok, detail))
        print(("PASS" if ok else "FAIL"), name, "|", detail)

    op, jar = opener()

    st, body = call(op, "GET", "/health")
    check("GET /health", st == 200 and body.get("status") == "ok", f"{st} {body}")

    st, man = call(op, "GET", "/curriculum/manifest")
    check("GET /curriculum/manifest", st == 200 and "subjects" in man,
          f"{st} subjects={len(man.get('subjects', []))}")
    st, _ = call(op, "GET", "/curriculum/topics")
    check("GET /curriculum/topics", st == 200, f"{st}")

    st, reg = call(op, "POST", "/auth/register",
                   body={"nickname": "live_test", "password": PASSWORD,
                         "class_level": "B4", "school_code": "GH-00001"})
    check("POST /auth/register", st in (200, 201), f"{st} detail={reg.get('detail') if isinstance(reg, dict) else reg}")
    cookie = next((c.value for c in jar if c.name == "kwizbox_access"), None)
    check("register sets kwizbox_access cookie", bool(cookie))

    st, me = call(op, "GET", "/auth/me", token=cookie)
    check("GET /auth/me with Bearer(cookie)", st == 200 and me.get("nickname") == "live_test", f"{st}")
    st, _ = call(op, "GET", "/auth/me")
    check("GET /auth/me cookie-only -> 401 (matches Python)", st == 401, f"{st}")

    st, _ = call(op, "POST", "/auth/login", body={"nickname": "live_test", "password": PASSWORD})
    check("POST /auth/login", st == 200, f"{st}")
    cookie = next((c.value for c in jar if c.name == "kwizbox_access"), None)

    st, pack = call(op, "POST", "/quiz/pack", token=cookie,
                    body={"class_level": "B4", "subject": "Mathematics", "count": 12})
    check("POST /quiz/pack B4 Mathematics count=12", st == 200 and isinstance(pack, list) and pack,
          f"{st} count={len(pack) if isinstance(pack, list) else pack}")
    qids = [q.get("id") for q in pack] if isinstance(pack, list) else []

    if qids:
        answers = [{"question_id": qid, "selected_index": 0, "seconds_taken": 5} for qid in qids]
        st, sub = call(op, "POST", "/quiz/submit", token=cookie, body={
            "class_level": "B4", "subject": "Mathematics", "question_ids": qids,
            "answers": answers, "duration_seconds": 60,
        })
        check("POST /quiz/submit", st == 200, f"{st} keys={list(sub)[:8] if isinstance(sub, dict) else sub}")
        st, me2 = call(op, "GET", "/auth/me", token=cookie)
        check("GET /auth/me after submit", st == 200,
              f"{st} score={me2.get('lifetime_score')} total={me2.get('total_questions')}")

    st, adm = call(op, "POST", "/admin/token", body=ADMIN)
    check("POST /admin/token (superadmin)", st == 200, f"{st}")
    admin_token = adm.get("access_token") or adm.get("token") if isinstance(adm, dict) else None

    st, _ = call(op, "GET", "/admin/settings", token=admin_token)
    check("GET /admin/settings", st == 200, f"{st}")
    st, dash = call(op, "GET", "/admin/dashboard", token=admin_token)
    check("GET /admin/dashboard", st == 200, f"{st}")
    st, audit = call(op, "GET", "/admin/audit", token=admin_token)
    check("GET /admin/audit", st == 200 and isinstance(audit, list) and audit, f"{st} count={len(audit) if isinstance(audit, list) else audit}")
    st, codes = call(op, "GET", "/admin/school-codes", token=admin_token)
    check("GET /admin/school-codes", st == 200, f"{st}")
    st, csv = call(op, "GET", "/admin/export/users", token=admin_token, raw=True)
    lines = [l for l in csv.splitlines() if l.strip()]
    check("GET /admin/export/users (CSV)", st == 200 and len(lines) > 1 and lines[0].lower().startswith("id"),
          f"{st} lines={len(lines)}")

    st, put = call(op, "PUT", "/admin/settings/maintenance_mode", token=admin_token, body={"value": "true"})
    check("PUT /admin/settings/maintenance_mode=true", st == 200, f"{st}")
    st, settings2 = call(op, "GET", "/admin/settings", token=admin_token)
    check("GET /admin/settings after update", st == 200 and settings2.get("maintenance_mode") == "true",
          f"{st} value={settings2.get('maintenance_mode') if isinstance(settings2, dict) else '?'}")
    call(op, "PUT", "/admin/settings/maintenance_mode", token=admin_token, body={"value": "false"})

    st, _ = call(op, "GET", "/admin/settings")
    check("GET /admin/settings no token -> 401", st == 401, f"{st}")
    st, _ = call(op, "POST", "/auth/login", body={"nickname": "live_test", "password": "WrongPass123!"})
    check("POST /auth/login bad password -> 401", st == 401, f"{st}")
    st, _ = call(op, "POST", "/quiz/pack", token=cookie,
                 body={"class_level": "Z9", "subject": "Mathematics", "count": 12})
    check("POST /quiz/pack invalid class -> 4xx", 400 <= st < 500, f"{st}")
    st, _ = call(op, "GET", "/does-not-exist")
    check("GET /does-not-exist -> 404", st == 404, f"{st}")
    st, chk = call(op, "POST", "/quiz/check", token=cookie,
                   body={"question_id": 1001, "selected_index": 99})
    check("POST /quiz/check index 99 -> 200 is_correct=false (matches Python)",
          st == 200 and isinstance(chk, dict) and chk.get("is_correct") is False,
          f"{st} is_correct={chk.get('is_correct') if isinstance(chk, dict) else chk}")
    st, _ = call(op, "POST", "/quiz/submit", token=cookie,
                 body={"class_level": "B4", "subject": "Mathematics",
                       "question_ids": [999999], "answers": [], "duration_seconds": 60})
    check("POST /quiz/submit unknown question -> 400", st == 400, f"{st}")

    codes = []
    for _ in range(6):
        st, _ = call(op, "POST", "/admin/token", body={"username": "superadmin", "password": "WrongPass"})
        codes.append(st)
    check("rate limit on /admin/token (6 bad attempts)", 429 in codes, f"statuses={codes}")

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\n{passed}/{len(results)} live checks passed")
    for name, ok, detail in results:
        if not ok:
            print("FAILED:", name, "|", detail)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())