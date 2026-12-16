# KwizBox — project documentation index

This file was the original project README. It describes the project during the early MVP: a 200-question seed, Phase-1 scope, and the old layout. It is kept for archaeology only.

Do not follow instructions from this file.

**Current truth, in priority order:**

1. Root `README.md`: project map, stack, run guide, and API quick reference.
2. `AGENTS.md`: operating rules for AI agents and developers. Read this first.
3. `PROJECT_STATUS.md`: where the project stands right now.
4. `SESSION_HANDOFF.md`: what happened last, and what comes next.
5. `docs/01` through `docs/07`: detailed architecture, planning, testing, and deployment notes.
6. `CONTRIBUTING.md`: how to contribute, for humans and AI.
7. `Master P`: the master prompt and project initialization system.

---

# KwizBox

KwizBox is STEM trivia for Ghanaian learners, from Primary 4 (B4) to JHS 3 (B9). It was built foundation-first: the backend and a 200-question seed were verified before the UI.

## Stack

- **Frontend:** React + Vite, with `vite-plugin-pwa`. Mobile-first and built for low data.
- **Backend:** FastAPI + SQLite, with JWT auth for registered users and guests.
- **Content:** 200 questions parsed from the product brief's PDF, tagged by class, subject, strand/topic, and difficulty. Each has a 1–4 sentence explanation.

## Layout

```
ghana-stem-trivia/
├── backend/
│   ├── src/
│   │   ├── main.py          # FastAPI app, CORS, router registration
│   │   ├── config.py        # settings (DB url, JWT secret)
│   │   ├── database.py      # engine/session
│   │   ├── models.py        # User, Question, QuizSession, Challenge, …
│   │   ├── auth.py          # JWT in an HttpOnly cookie, password hashing
│   │   ├── schemas.py       # Pydantic request/response models
│   │   ├── scoring.py       # points rules
│   │   ├── xp.py            # levels 1–10, leagues, streak calendar
│   │   ├── question_types.py# mcq, true-false, image-mcq shaping
│   │   └── routes/          # auth, quiz, challenge, admin, curriculum, duel
│   ├── scripts/seed.py      # loads ../scripts/questions.json into SQLite
│   ├── tests/               # pytest (question types, duel relay)
│   ├── trivia.db            # SQLite data (seeded)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api.js           # fetch client (credentials: 'include')
│   │   ├── auth.jsx         # AuthContext (cookie session, no JS token)
│   │   ├── duel.js          # useDuelRoom, a display-only WS relay hook
│   │   ├── App.jsx          # routes
│   │   └── pages/           # Landing, Play, Quiz, Summary, Leaderboard, …
│   ├── tests/               # Playwright e2e + unit checks
│   ├── public/              # favicon.svg, icon-192/512.png (PWA)
│   ├── vite.config.js       # per-route dev proxy, including WebSocket /ws
│   └── package.json
├── scripts/parse_questions.py   # PDF text to questions.json
└── models/                      # 3D mascot source library (copy into frontend/public)
```

## Run it locally

**Backend (port 8001).** `ADMIN_PASSWORD` is required. Startup refuses to seed the admin account without it.

```bash
cd backend
python3 -m venv venv && source venv/bin/activate    # Windows: venv\Scripts\activate
pip install -r requirements.txt
python scripts/seed.py          # only needed once, or when content changes
ADMIN_PASSWORD='<choose-one>' uvicorn src.main:app --host 0.0.0.0 --port 8001
```

**Frontend.** The dev server picks the next free port, usually 5174 because MusicApp uses 5173.

```bash
cd frontend
npm install
npm run dev -- --port 5174 --strictPort
```

Open `http://localhost:5174`. Keep `VITE_API_URL=` empty in `.env.development` so the app uses a same-origin proxy. That keeps the HttpOnly session cookie first-party. Vite proxies the API routes and `/ws` (WebSocket) to `:8001`.

## Seed content from the PDF

```bash
cd scripts
cp "<pdf extracted txt>" extracted_py.txt
python parse_questions.py       # writes questions.json (200 questions, checks the answer key)
cd ../backend && python scripts/seed.py
```

## API quick reference

- `POST /auth/register` with `{nickname,password,class_level?,school_code?}` sets an HttpOnly session cookie.
- `POST /auth/login` with `{nickname,password}` sets an HttpOnly session cookie.
- `POST /auth/guest` with `{nickname?,class_level?,school_code?}` sets a guest cookie with no persistence.
- `GET /auth/me` with the session cookie returns the profile.
- `POST /quiz/pack` with `{class_level,subject,Mixed?,difficulty,count,topic?}` returns questions without leaking answers. Each item includes `question_type` (`mcq`, `true_false`, or `image_mcq`) and `image_url` (or null). True/false items have two options.
- `POST /quiz/offline-pack` with the same body returns questions **with** `answer_index` and `explanation` for device-local practice. It writes no session, XP, or seen history, and refuses daily packs. See `docs/adr/0003-offline-practice-answer-keys.md`.
- `POST /quiz/submit` with `{class_level,subject,difficulty,answers:[{question_id,selected_index}],duration_seconds?}` returns a graded result and feedback. It handles both two-option true/false and four-option MCQ.
- `GET /media/questions/...` serves placeholder diagrams for `image_mcq`, for example `/media/questions/lever.svg`.
- `GET /quiz/leaderboard?scope=global|class&class_level=&school_code=&limit=` returns the board.

## Question types

- `mcq` (default): four options, `answer_index` 0–3. All existing seed rows use this type.
- `true_false`: options A and B are True and False, while C and D are stored empty. `answer_index` is 0 or 1. Pack responses send only two options.
- `image_mcq`: four options plus `image_url`, such as `/media/questions/lever.svg`.

SQLite `create_all` does not add columns to an existing `questions` table. On startup the API runs an idempotent `ALTER TABLE ... ADD COLUMN` for `question_type` (default `mcq`) and `image_url`, then backfills `mcq`. Keep the live `backend/trivia.db`. Restart the backend once after pulling this change.

Demo true/false and image questions (B4 Science or Computing, Easy) are inserted on startup if they are missing. Play B4 → Science → Easy (or Computing) a few times, or create items in Admin → Questions with the type selector and image URL. Placeholder SVGs live in `backend/static/questions/`.

The JSON seed treats `question_type` and `image_url` as optional, defaulting to `mcq`. Tests: `cd backend && ./venv/bin/python -m pytest tests/ -q`.

## Notes and pitfalls

- `bcrypt` is pinned to `4.0.1`. Newer versions break `passlib` at import on this host.
- Port 8000 is taken by the MusicApp backend. Trivia uses **8001**.
- Guest mode does not persist progress or scores, by design. Sign-up persists and joins leaderboards.
- Auth is cookie-based. The JWT lives in an HttpOnly, `Secure`, `SameSite=Strict` cookie named `kwizbox_access`. JavaScript never reads it, and fetch calls use `credentials: 'include'`. Use `http://localhost:5174` rather than `127.0.0.1` so the dev proxy keeps the cookie first-party.
- Engagement features now exist: XP and levels, weekly leagues, a streak calendar, badges, school codes, and a Schools leaderboard. Live duel rooms use a display-only WebSocket, see `docs/adr/0002-live-duel-relay.md`. Device-local offline practice is documented in `docs/adr/0003-offline-practice-answer-keys.md`.