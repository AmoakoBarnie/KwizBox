# How to work on KwizBox

Onboarding guide for a new developer or AI agent joining this project. Read this file first, then follow the chain: `AGENTS.md` → `README.md` → `PROJECT_STATUS.md` → `SESSION_HANDOFF.md` → `docs/01` through `docs/07`.

---

## 1. What this project is

KwizBox is a mobile-first, curriculum-aligned STEM trivia app for Ghanaian learners. It covers Primary 4 (B4) through JHS 3 (B9), plus senior levels S1–S3 and SHS 1–3.

**Tech stack**

- **Frontend:** React 18 + Vite with `vite-plugin-pwa`, and Capacitor for Android.
- **Backend:** FastAPI + SQLite for development and parity tests. Rust (Axum + SQLx) serves production. JWT auth, guest sessions, and rate limiting.
- **Content:** 7,922 questions across 16 subjects, tagged by class, subject, topic, and difficulty. Each has a 1–4 sentence explanation.
- **3D mascot:** React Three Fiber, a real-time character with four variants (two rigged).
- **Design:** Ghana flag colors, glassmorphism, a night-sky background, a dark and light theme, and confetti celebrations.

---

## 2. Repository layout

```
KwizBox/
├── AGENTS.md                  # Operating rules. Read first.
├── README.md                  # Project map, stack, run guide, API reference
├── PROJECT_STATUS.md          # Current phase, milestones, blockers
├── SESSION_HANDOFF.md         # What the last session did, next actions
├── CHANGELOG.md               # Notable changes, newest first
├── CONTRIBUTING.md            # How to contribute (humans and AI)
├── Master P                   # Master prompt (governance framework)
├── .env.example               # Environment variable template
├── .gitignore                 # Git ignore rules
├── docs/
│   ├── 00-getting-started.md  # This file
│   ├── 01-project-planning/   # Brief, discovery, requirements, scope, roadmap
│   ├── 02-architecture/       # System, tech stack, DB schema, API, security
│   ├── 03-design/             # UI/UX guidelines, user flows
│   ├── 04-development/        # Coding standards, dependency register, and more
│   ├── 05-testing/            # Test strategy, results, bug tracker
│   ├── 06-deployment/         # Deployment, environment, backup and recovery
│   ├── 07-project-history/    # Decision log, ADRs, lessons learned
│   └── README.md              # Index to the right doc
├── backend/
│   ├── src/
│   │   ├── main.py            # FastAPI app, CORS, static and media serving
│   │   ├── config.py          # Settings for DB, JWT, and pack size
│   │   ├── database.py        # Engine/session, idempotent SQLite ALTER migrations
│   │   ├── models.py          # SQLAlchemy models (14)
│   │   ├── auth.py            # JWT, password hashing, optional and guest users
│   │   ├── schemas.py         # Pydantic request and response models
│   │   ├── schemas_admin.py   # Admin schemas
│   │   ├── question_types.py  # mcq, true_false, image_mcq
│   │   ├── mastery.py         # Topic mastery calculation
│   │   ├── periods.py         # Weekly and monthly bucketing
│   │   ├── progress.py        # Per-subject and per-topic progress
│   │   ├── xp.py              # Levels 1–10, leagues, streak calendar
│   │   ├── seed_admin.py      # Seeds the super admin on startup
│   │   └── routes/
│   │       ├── auth.py        # register, login, guest, me, password reset
│   │       ├── quiz.py        # pack, check, submit, leaderboard, progress
│   │       ├── admin.py       # dashboard, users, questions CRUD, and more
│   │       ├── curriculum.py  # GET /curriculum/manifest + /topics
│   │       ├── challenge.py   # challenge create, questions, submit, compare
│   │       └── duel.py        # WS /ws/duel/{code}, display-only relay
│   ├── tests/                 # pytest: question types and duel relay
│   ├── trivia.db              # SQLite with questions and user data (gitignored)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── main.jsx           # React entry, ErrorBoundary
│   │   ├── App.jsx            # React Router and page transitions
│   │   ├── api.js             # Fetch client with credentials: 'include'
│   │   ├── auth.jsx           # AuthContext (cookie session, no JS token)
│   │   ├── duel.js            # useDuelRoom, a display-only WebSocket hook
│   │   ├── styles.css         # Design system: dark/light, Ghana flags, and more
│   │   ├── badges.js          # 24 badge definitions
│   │   ├── subjects.js        # SUBJECTS and BADGE_SUBJECT_MAP
│   │   ├── sound.js           # Sound effects hooks
│   │   ├── components/        # Mascot, AnimatedBg, KenteFrame, and others
│   │   └── pages/             # Landing, ChooseQuiz, Challenge, Quiz,
│   │                            #   Summary, Leaderboard, Profile, Admin
│   ├── tests/                 # Playwright e2e and unit checks
│   ├── public/                # PWA assets and served mascot copies
│   ├── vite.config.js         # Vite, port 5174, per-route proxy and /ws
│   ├── .env.development       # VITE_API_URL empty → same-origin proxy
│   └── package.json
├── scripts/                   # Question parsers, generators, importers, vetters
└── models/                    # 3D mascot source library, copied into public/
```

---

## 3. Running the app locally

### Prerequisites

- Python 3.12 or newer
- Node.js 18 or newer with npm
- Nothing special for web development. Use an Android emulator only for mobile testing.

### Backend (port 8001)

```bash
cd "/media/stephen/FILES/My Projects/KwizBox/backend"
python3 -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
ADMIN_PASSWORD='<choose-one>' ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001
```

`ADMIN_PASSWORD` is mandatory. Startup seeds or updates the super-admin account and exits without it.

Health check: `curl http://localhost:8001/health` → `{"status":"ok","service":"KwizBox"}`

### Frontend (port 5174)

```bash
cd "/media/stephen/FILES/My Projects/KwizBox/frontend"
npm install
npm run dev -- --port 5174 --strictPort
```

Open `http://localhost:5174`, not `127.0.0.1`, so the session cookie stays first-party. If 5174 is busy, Vite stops because of `--strictPort`; pick another port and update the URL you use.

`.env.development` keeps `VITE_API_URL` empty on purpose. The app then calls its own origin and Vite proxies the API routes and `/ws` to `:8001`. Pointing the frontend directly at `http://localhost:8001` makes Chrome drop the `Secure` cookie between sites, so the app looks signed out.

---

## 4. Key facts about the app

- **Guest mode:** any nickname plus a class level gives a temporary session stored only on the device. It works out of the box, with CORS configured for localhost:5173/5174.
- **Rate limits:** register 10 per minute, quiz check 30 per minute, admin token 5 per minute. These are security controls, not bugs.
- **Password reset:** intentionally not shipped in this release. Registration still collects a security answer, but it is never used for recovery.
- **Female mascots:** `shs_female` and `youth_female` are unrigged, with no skin and no animation clips. They render a static pose because the state machine maps them but no clip exists. This is a known limitation.
- **3D mascot loading:** the browser loads from `frontend/public/assets/mascots-v2/animated/`, which copies `models/models/`. The `models/` folder is the source library; the `public/` copy is what gets served.
- **Admin access:** sign in as the admin, then visit `/admin` in the frontend.

---

## 5. Documentation conventions

- **Root files** (`AGENTS.md`, `README.md`, `PROJECT_STATUS.md`, `SESSION_HANDOFF.md`, `CHANGELOG.md`, `CONTRIBUTING.md`) are quick reference: entry point, status, and handoff.
- **docs/01 through docs/07** hold the detailed technical documentation.
- **docs/README.md** is the index. Use it to find the right detailed doc.
- **Docs update rule:** every feature or change gets a CHANGELOG entry, a docs update, and, if it is architectural, an ADR. Record actual test results in `docs/05-testing/TEST_RESULTS.md`. At the end of a session, update `PROJECT_STATUS.md` and `SESSION_HANDOFF.md`.

---

## 6. Git rules

- Conventional Commits: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`.
- Frontend: run `npm run build` to verify the production build compiles.
- Backend: run `cd backend && ./venv/bin/python -m py_compile src/main.py` to check imports.
- Admin token: `curl -X POST http://localhost:8001/admin/token` with `{"nickname":"admin","password":"..."}`. Then send `Authorization: Bearer <token>` on protected endpoints.
- Secrets: never commit `.env` contents, JWT secrets, database passwords, or API keys. CI runs gitleaks across the full history.
- History rewrite: `git-filter-repo` is used to purge sensitive data. Pre-rewrite SHAs are dead. The commit map lives at `.git/filter-repo/commit-map` locally.

---

## 7. Testing

| Test level | Command | What it covers |
|---|---|---|
| Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | Every route renders |
| Auth smoke | `node tests/smoke-auth.mjs` | Auth endpoints, cookies, headers, and rate limits |
| Full E2E | `node tests/full-e2e.mjs` | Auth, quiz, admin, challenge, and security |
| Guest flow | `node tests/e2e-guest.mjs` | Guest through quiz, submit, and leaderboard |
| Register flow | `node tests/e2e-register.mjs` | The registration flow |

Playwright UI tests for the guest and register flows need a browser. Run `npx playwright install chromium` in `frontend/` first. If a browser build is missing, install it before debugging the test itself.

---

## 8. Five memory layers

Every task in this project draws from these five layers:

1. **Project identity and objectives** — `README.md`, `AGENTS.md`, `PROJECT_STATUS.md`
2. **Technical and architectural knowledge** — `docs/02-architecture/`: the SYSTEM files, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, and `SECURITY_ARCHITECTURE.md`
3. **Decision history** — `docs/07-project-history/DECISION_LOG.md` and `decisions/` (ADR-001 through ADR-009)
4. **Development and execution history** — `CHANGELOG.md`, newest first
5. **Session continuity** — `SESSION_HANDOFF.md`, which records what the last session did

---

## 9. Current milestones

Owner decisions were recorded on 2026-11-10 and 2026-11-11.

| ID | Milestone | Status |
|---|---|---|
| M0 | Project initialization and governance | Done and approved |
| M0.5 | PR #2 merge and question import | Done (7,922 questions in the database) |
| M0.7 | BUG-007 purge of sensitive history | Executed |
| M1 | SQLite to Postgres (Supabase) migration | Rejected. The app stays on SQLite. |
| M2 | Backend hosting and deployment | Done 2026-11-14, live at https://kwizbox-gh.fly.dev on Fly Machines |
| M3 | Android APK rebuild with Capacitor | In progress on the M3 branch |
| M4 | Play Store submission | Not started. Needs a $25 developer account. |
| M5 | Post-launch stabilization and feature work | Not started |

---

## 10. Troubleshooting

**Backend crashes on startup:** set `ADMIN_PASSWORD`. The seed script refuses to run without it.

**CORS errors on guest login:** add `http://localhost:5173` and `http://localhost:5174` to `ALLOWED_ORIGINS` in `backend/src/main.py`.

**Frontend serves 404:** always start Vite from the `frontend/` directory, not the project root.

**Question count looks wrong:** the database is the source of truth, not the documentation. Check `GET /curriculum/manifest` or count the rows in `trivia.db`.

**The app looks signed out after a backend restart:** you probably pointed the frontend directly at port 8001 instead of using the Vite proxy. The `Secure` cookie will not stick across origins. Use the empty `VITE_API_URL` in `.env.development`.

---

## 11. Contacts and references

- **Project owner:** Stephen (KNUST Agric Biology, 2018–2022)
- **GitHub repo:** `git@github.com:AmoakoBarnie/KwizBox.git` (branch `main`)
- **Working copy:** `/media/stephen/FILES/My Projects/KwizBox`
- **Backend dev server:** http://localhost:8001
- **Frontend dev server:** http://localhost:5174