# KwizBox

Fun, curriculum-aligned STEM trivia for Ghanaian learners, from Primary 4 (B4) through SHS 3.

Learners choose a class level and subject, answer twelve-question rounds, and earn points, streaks, and badges. They can climb leaderboards, take a daily challenge, play a saved offline pack, or challenge a friend to a head-to-head with a six-letter code. A 3D mascot reacts to every answer.

**Live:** https://kwizbox-gh.fly.dev (Fly.io, Johannesburg). Production release v14 deployed 2026-12-14.

**What runs:** Rust (Axum + SQLx) serves the built React app, with SQLite on a 1 GB persistent volume. FastAPI stays in `backend/` as the reference implementation for parity, differential tests, and rollback.

**Content:** 7,922 question rows, 7,858 active, across 16 subjects and 12 class levels. Each question carries a short explanation. Inactive rows are retired duplicates, not served content.

## Features

- Quiz rounds: twelve questions, a timer, streaks, combos, and immediate feedback.
- Daily challenge: the same twelve questions for everyone on a given UTC date.
- Offline practice: save a pack to the device and grade it locally. Web availability is pending a release; Android bundles its app shell.
- Friend challenges: create, share a six-letter code, play the same questions, and compare scores. Codes last 24 hours.
- Live duel room: a display-only WebSocket shows presence and rival progress. Official scores still come from the server.
- Leaderboards: global, class, school, weekly, and monthly.
- Progress and badges: per-subject and per-topic mastery, 24 badges, and streaks.
- Admin: dashboard, users, questions, school codes, settings, audit, exports, and a live monitor.
- Accounts: register, login, and guest. Sessions use an HttpOnly cookie with a 30-day life. Password reset is not implemented; treat it as unavailable.
- 3D mascots: four rigged characters, rendered with WebGL 2 and a software fallback when WebGL is unavailable.
- Presentation: light and dark themes, reduced-motion support, a mobile-first layout, an installable PWA, sound effects, confetti, and a night-sky background.

## Stack

- Frontend: React 18, Vite, React Router, Framer Motion, Three.js with React Three Fiber, and Capacitor for Android.
- Backend: Rust Axum + SQLx in production; FastAPI + SQLAlchemy for parity and rollback.
- Data: SQLite, 13 tables. A sanitized questions-only seed is baked into the image and copied to the volume on first boot.
- Quality: pytest, Node and Playwright browser scripts, GitHub Actions, and gitleaks.

## Run locally

You need Python 3.11+, Node 20+, and a backend virtual environment.

Backend on port 8001:

```bash
cd backend
python3 -m venv venv
./venv/bin/pip install -r requirements.txt
ADMIN_PASSWORD='choose-a-strong-password' ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001
```

`ADMIN_PASSWORD` is required. Startup seeds the super-admin and refuses to run without it. Check `curl http://localhost:8001/health`.

Frontend on port 5174:

```bash
cd frontend
npm ci
npm run dev -- --port 5174 --strictPort
```

Open http://localhost:5174, not 127.0.0.1. The development env leaves `VITE_API_URL` empty so Vite proxies the API, WebSocket, and media routes to the backend. That keeps the HttpOnly cookie first-party. Pointing the frontend directly at localhost:8001 makes Chrome drop the cookie.

Guest mode: any nickname plus a class level starts a temporary, device-only session.

First-time setup: docs/06-deployment/ENVIRONMENT_SETUP.md.

## Tests and CI

- Backend tests: `cd backend && ./venv/bin/python -m pytest tests/ -q`.
- Browser and UI checks live in `frontend/tests/`. Some need a running backend, and some need a browser.
- CI: `.github/workflows/ci.yml` runs Rust, frontend, Python contract, dependency, and container checks behind an aggregate required check.
- Recorded results and bugs: docs/05-testing/TEST_RESULTS.md and BUG_TRACKER.md.

## Documentation

Start with docs/README.md for the index. Then:

- docs/APP_DOCUMENTATION.md, for features and the API reference.
- docs/02-architecture/, for system, data, and technology design.
- docs/03-design/, for user flows and UI guidelines.
- docs/04-development/, for plan, standards, modules, dependencies, and traceability.
- docs/05-testing/, for strategy, results, and bugs.
- docs/06-deployment/, for environment, deploy, backup, and cutover.
- docs/07-project-history/, for the decision log and ADRs.
- PROJECT_STATUS.md, for the current phase, blockers, and next actions.

## Question counts

```
Rows: 7,922 total / 7,858 active (64 inactive duplicates)
By subject:  Math 3,370 | Science 1,424 | Physics 794 | Computing 708 | Chemistry 302
             ICT 242 | Biology 185 | English 131 | Social Studies 128 | Economics 116
             French 99 | Geography 96 | Agric Science 87 | Government 75 | RME 71 | Elective Math 30
By class:    B4 557 | B5 581 | B6 590 | B7 896 | B8 560 | B9 633
             S1 810 | S2 362 | S3 418 | SHS 1 1,877 | SHS 2 450 | SHS 3 124
By type:     MCQ 7,761 | Image MCQ 80 | True/False 17
```

`backend/trivia.db` is the source of truth. The schema and full breakdown are in docs/02-architecture/DATABASE_SCHEMA.md.

## Class levels and subjects

- B4 through B9 are Primary 4 through JHS 3. S1 through S3 and SHS 1 through 3 are the senior levels.
- Subjects: Mathematics, Science, Physics, Computing, Chemistry, ICT, Biology, English, Social Studies, Economics, French, Geography, Agricultural Science, Government, Religious and Moral Education, and Elective Mathematics.

## Notes

- `bcrypt` is pinned to 4.0.1. Newer versions break passlib at import.
- The live `backend/trivia.db` is gitignored and holds the question bank plus user data. Back it up before any seed or migration script.
- Ports 8000 and 5173 may be busy. KwizBox uses 8001 and 5174.
- This development host has no KVM. Android emulator tests run in slow software mode, and the Android 14 WebView crashes there. Use the Android 11 AVD.
- `models/` is the source library. The browser loads `frontend/public/assets/mascots-v2/animated/`. When you replace a master, copy it to that path or the app will not see it.
- No secrets are committed. `.env` files and `trivia.db` are gitignored.