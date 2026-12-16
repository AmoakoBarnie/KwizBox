# KwizBox

STEM trivia for Ghanaian learners, from Primary 4 (B4) through JHS 3 (B9), plus senior high (S1–S3). It follows the NaCCA curriculum and holds 7,922 questions across 16 subjects. The backend and question bank came first. Both were verified before any UI was built.

- Working repo: `/media/stephen/FILES/My Projects/KwizBox`
- Remote: `github.com/AmoakoBarnie/KwizBox` (branch `main`)
- Live: <https://kwizbox-gh.fly.dev>, Fly.io in Johannesburg (`jnb`). One Machine, a persistent SQLite volume, deployed 2026-11-14.

## Where everything lives

Start with **`AGENTS.md`**. It sets the rules for how work gets done here: read first, verify before you claim done, follow the feature workflow, respect the security rules.

| Path | What it's for |
|---|---|
| `AGENTS.md` | Operating rules for AI agents and developers. Read this first. |
| `PROJECT_STATUS.md` | Current phase, milestones, blockers, decisions still open |
| `SESSION_HANDOFF.md` | Continuity: what the last session did, and the exact next actions |
| `CHANGELOG.md` / `CONTRIBUTING.md` | Notable changes, and how to contribute |
| `brain.md` / `CLAUDE.md` / `project-log.md` / `roadmap.md` | Technical knowledge, runbook, append-only history, the day-to-day board |
| `docs/01-project-planning/` | Brief, discovery, requirements (REQ-IDs), scope, milestone roadmap |
| `docs/02-architecture/` | The system as built, technology stack, database schema (13 tables), API (52 routes), security |
| `docs/03-design/` | User flows and UI/UX guidelines |
| `docs/04-development/` | Implementation plan, coding standards, module map, dependencies, traceability |
| `docs/05-testing/` | Test strategy, results evidence log, bug tracker |
| `docs/06-deployment/` | Deployment, environment setup, backup and recovery |
| `docs/07-project-history/` | Decision log, ADRs (`decisions/`), lessons learned |
| `backend/`, `backend-rust/`, `frontend/`, `scripts/`, `models/` | FastAPI API (parity and rollback) · Rust/Axum API (production) · React PWA and Android · question tooling · 3D mascot library |

## Stack

- **Frontend:** React + Vite, with `vite-plugin-pwa` for the PWA shell. Mobile-first and built for low data.
- **Backend:** Rust (Axum + SQLx) in production. The FastAPI implementation stays in the repo for parity and differential tests, and for rollback. JWT auth for registered users and guests.
- **Hosting:** Fly.io Machines (`kwizbox-gh`, region `jnb`). Multi-stage Docker image, the Rust backend serves the same-origin Vite build, and SQLite sits on a 1 GB persistent volume mounted at `/data`.
- **Content:** 7,922 questions across 16 subjects, tagged by class (B4–B9), subject, strand/topic, and difficulty. Each one carries a 1–4 sentence explanation. 7,710 came from the original bank; 180 were imported in PR #2 on 2026-11-10.

## Layout

```
MY APP/
├── backend/
│   ├── src/
│   │   ├── main.py          # FastAPI app + CORS + static/media serving
│   │   ├── config.py        # settings (DB url, JWT secret, pack size)
│   │   ├── database.py      # engine/session, idempotent SQLite ALTER migrations
│   │   ├── models.py        # 14 models: User, Question, QuizSession, SubjectProgress,
│   │   │                      #   TopicProgress, LeaderboardPeriod, SchoolCode,
│   │   │                      #   UserQuestionSeen, AdminUser, AuditLog, SystemSetting,
│   │   │                      #   Challenge, ChallengeSession
│   │   ├── auth.py          # JWT creation/validation, password hashing, optional/guest user
│   │   ├── schemas.py       # Pydantic request/response models (auth, quiz)
│   │   ├── schemas_admin.py # Admin-specific Pydantic schemas
│   │   ├── question_types.py# mcq | true_false | image_mcq helpers + demo seed
│   │   ├── mastery.py       # topic mastery score calculation
│   │   ├── periods.py       # weekly/monthly period bucketing
│   │   ├── progress.py      # per-subject + per-topic progress builder
│   │   ├── xp.py            # levels 1–10, weekly leagues, streak calendar
│   │   ├── seed_admin.py    # seeds super admin account on startup
│   │   └── routes/
│   │       ├── auth.py      # register, login, guest, me, password reset
│   │       ├── quiz.py      # pack, check, submit, leaderboard, progress
│   │       ├── admin.py     # dashboard, users, questions CRUD, school codes,
│   │       │                #   settings, audit, monitor, exports
│   │       ├── curriculum.py# GET /curriculum/manifest + /topics
│   │       ├── challenge.py # POST /create, GET /{code}/questions,
│   │       │                  #   POST /{code}/submit, GET /{code}/compare
│   │       └── duel.py      # WS /ws/duel/{code} — display-only relay
│   │   └── static/questions/ # 10 SVGs for image_mcq (lever, food chain, etc.)
│   ├── trivia.db            # SQLite — questions, users, sessions (gitignored)
│   ├── trivia.db.bak_*      # backup snapshots (gitignored)
│   ├── tests/               # pytest: question types + duel relay
│   └── requirements.txt     # Python deps (FastAPI 0.115, SQLAlchemy 2.0, etc.)
├── frontend/
│   ├── src/
│   │   ├── main.jsx         # React entry, ErrorBoundary, Google Fonts
│   │   ├── App.jsx          # React Router + AnimatePresence page transitions
│   │   ├── api.js           # fetch client (credentials: 'include', same-origin proxy in dev)
│   │   ├── auth.jsx         # AuthContext (HttpOnly cookie session, auto-validate on mount)
│   │   ├── styles.css       # Complete design system — dark/light themes, glass cards,
│   │   │                      #   Ghana flag accents, night sky background, ~752 lines
│   │   ├── subjects.js      # SUBJECTS list (15 subjects) + BADGE_SUBJECT_MAP
│   │   ├── sound.js         # SFX hooks: correct, wrong, streak, combo, click
│   │   ├── badges.js        # 24 badge definitions + evaluateBadges + loadBadges/saveBadges
│   │   ├── duel.js          # useDuelRoom — display-only live duel WebSocket hook
│   │   ├── mascotPrefs.js   # 3D/2D mascot preference (localStorage, same-tab bus)
│   │   ├── mascotClips.js   # resolves exported GLB clip names (idle_*_Mascot_Rig)
│   │   ├── shareCard.js     # 1080×1350 PNG result card (canvas)
│   │   └── components/
│   │       ├── HeroStage.jsx# Animated hero letter interaction (landing page)
│   │       ├── Mascot.jsx   # KwizBox mascot — gender + class level variants,
│   │       │                #   states: thinking/celebrate/encourage/sad/thinking
│   │       ├── Mascot.css   # Mascot component styles
│   │       ├── Mascot3D.jsx # R3F 3D mascot — loads models/, state-driven clips
│   │       ├── Mascot3D.css # 3D mascot container styles
│   │       ├── WalkingMascot.jsx # Mascot with locomotion (walk clip)
│   │       ├── AnimatedBg.jsx# Gradient blob background (orbs + sparkles)
│   │       ├── KenteFrame.jsx# Kente-pattern decorative frame
│   │       ├── SoundToggle.jsx# Sound on/off toggle button
│   │       ├── ThemeToggle.jsx# Dark/light theme toggle button
│   │       ├── Confetti.jsx # Confetti overlay for quiz results
│   │       └── PesewaBody.jsx# Body mascot character
│   │   └── pages/
│   │       ├── Landing.jsx  # Home: login, signup, guest play, password reset
│   │       ├── ChooseQuiz.jsx# Quiz selection — class, subject, topic, sub-topic,
│   │       │                  #   challenge mode. Inline expandable sections.
│   │       ├── Challenge.jsx# Friend challenge: create/join/compare with 6-letter code
│   │       ├── Play.jsx     # Redirect stub → /choose-quiz
│   │       ├── Quiz.jsx     # Active quiz: 12 questions, timer, streak, combo,
│   │       │                #   live feedback, mascot reactions
│   │       ├── Summary.jsx  # Results: score, accuracy, breakdown, confetti,
│   │       │                #   ShareCard modal, badge evaluation
│   │       ├── Leaderboard.jsx# Global/class/school/weekly/monthly boards
│   │       ├── Profile.jsx  # User progress, badges, stats, mastery
│   │       └── Admin.jsx    # Admin dashboard (questions, users, settings, audit)
│   ├── public/              # favicon.svg, icon-192.png, icon-512.png (PWA icons)
│   ├── dist/                # Production build output (sw.js, workbox, built JS/CSS)
│   ├── tests/               # Playwright e2e + unit checks
│   ├── vite.config.js       # Vite: port 5173, per-route proxy + WebSocket /ws
│   ├── .env.development     # VITE_API_URL= (empty → same-origin proxy, cookie-safe)
│   ├── index.html           # Entry HTML
│   └── package.json         # React 18, React Router 6, Framer Motion 13, React Confetti 6
├── scripts/                 # Question parsers, generators, importers, vetters
├── models/                  # 3D mascot source library (masters + clips + renders)
│   ├── models/              # 4 canonical rigged masters (.glb)
│   ├── clips/               # Per-clip animation GLBs (idle/celebrate/encourage/walk/blink)
│   ├── previews/            # Reference renders (front / profile / three-quarter)
│   ├── manifest.json        # Provenance: source path, md5, rig + clip inventory
│   └── README.md            # Rig contract, load paths, regeneration
├── docs/
│   ├── APP_DOCUMENTATION.md # Complete app documentation (features, API, run guide)
│   └── ...
└── README.md               # This file
```

## Run it locally

### Backend (port 8001)

```bash
cd "/media/stephen/FILES/My Projects/KwizBox/backend"
ADMIN_PASSWORD='<choose-one>' ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001
```

`ADMIN_PASSWORD` is required. Startup seeds the super-admin account and refuses to run without it.

Health check: `curl http://localhost:8001/health` → `{"status":"ok","service":"KwizBox"}`

### Frontend (port 5174)

```bash
cd "/media/stephen/FILES/My Projects/KwizBox/frontend"
npm run dev -- --port 5174 --strictPort
```

Open `http://localhost:5174`. Use `localhost`, not `127.0.0.1`. `.env.development` leaves `VITE_API_URL` empty, so the app calls its own origin and Vite proxies the API routes plus `/ws` to the backend. That keeps the HttpOnly session cookie first-party.

First-time setup: `docs/06-deployment/ENVIRONMENT_SETUP.md`.

Guest mode: any nickname plus a class level gives a temporary session stored on the device only.

## Setup

### Development mode

1. Start the backend (see above).
2. Startup seeds the super-admin account. Set `ADMIN_PASSWORD` before you start, or the backend will refuse to boot.
3. Sign in as that admin to reach `/admin` in the frontend.
4. To play without an account, enter any nickname and class level for guest mode.

### Production mode

- Run Docker containers, or deploy the backend and frontend separately.
- Set `VITE_API_URL` correctly for the environment.
- Put a reverse proxy such as NGINX in front for SSL and routing.
- Back up `backend/trivia.db` regularly.

## Features

### Authentication

- Register with a nickname, password, class level (B4–B9), school code, and security question.
- Log in with nickname and password. The app sets an HttpOnly, `Secure`, `SameSite=Strict` session cookie with a 30-day expiry.
- Guest mode gives a temporary session with no persistence.
- The app validates the session cookie on load. JavaScript never reads the token.

> **Known gap, documented:** password reset is not shipped in this release. There is no `/auth/reset/question` or `/auth/reset/verify` endpoint. Registration still asks for a security answer, but the answer is never used for recovery. Don't rely on password reset.

### Quiz selection (`/choose-quiz`)

- Pick class (B4–B9), then subject (15), then topic and sub-topic.
- Sections expand inline. No popup overlay.
- Toggle challenge mode: free play or daily challenge.
- Offline practice card: save up to 12 questions for the selected class, subject, and topic, start the saved pack, or remove it from the device.
- Animated mascot and a Kente-pattern title.
- Start button with a green glow.

### Friend challenge and head-to-head (`/challenge`)

- **Create** a challenge: pick class and subject, then get a 6-letter code (for example `UHAYGK`).
- **Share** the code with a friend.
- **Join** with the code and get the same 12 questions.
- **Play** at the same time, then **compare** scores on a leaderboard.
- **Live duel room:** both players join a display-only WebSocket keyed by the code. The lobby shows who is connected, and the quiz screen shows the rival's progress (`1/12 · N ✓`) and a `Finished` state. Scores still come only from the server-authoritative challenge submit.
- Codes expire after 24 hours.
- Question selection is deterministic: the same code, class, and subject always produces the same questions.

### Quiz gameplay

- 12 questions per session, configurable.
- Topics and sub-topics load live from the database curriculum.
- Daily challenge: the same 12 questions for everyone, seeded by UTC date.
- Logged-in users don't see repeated questions until the pool runs out.
- A timer per question, with a speed bonus for fast answers.
- Immediate correct or incorrect feedback after each answer.
- Points: Easy 10, Medium 15, Hard 25, multiplied by the combo multiplier.
- Streaks with a flame animation. Three or more in a row doubles the combo.
- The mascot reacts: thinking while you answer, celebrate when correct, encourage when wrong.

### Offline practice

- Save up to 12 questions **with their answer key** in IndexedDB (`kwizbox-offline-practice` / `packs` / `active`), with a localStorage fallback at `kwizbox_offline_practice_pack`.
- Question diagrams are cached in Cache Storage (`kwizbox-offline-media`) and read explicitly while offline.
- `?offline=true` loads the saved pack and grades it locally. It makes no `/quiz/check`, `/quiz/submit`, duel, or challenge requests.
- Practice only: no XP, badges, streak, seen history, or leaderboard writes. The summary shows a "saved on this device only" banner and hides the leaderboard action.
- `POST /quiz/offline-pack` refuses daily challenge packs, so a live competition's answers can't be downloaded ahead of time.
- Web caveat: reloading the page while offline needs a connection, because the PWA service worker is currently disabled. Android and Capacitor builds bundle the app shell locally.
- Design trade-off: `docs/adr/0003-offline-practice-answer-keys.md`.

### Results summary (`/summary`)

- Score, accuracy, letter grade, and stat rings.
- Actions: Play Again, Leaderboard, Share Result.
- **Share result card modal:** the full card, with score, grade, stats, accuracy bar, and date.
- Copy to clipboard, share through the Web Share API, or close the modal.
- Badge evaluation runs when the quiz finishes.
- Offline results show a device-only banner and skip badge and leaderboard actions.

### Badges (`/profile`)

- **24 badges**, defined and wired.
- Categories: first quiz, streaks, perfect scores, subjects, difficulty.
- `evaluateBadges()` runs when a quiz completes.
- The badge grid shows earned badges with a gold glow and locked ones at 40% opacity.
- A BadgeToast popup appears when a new badge is earned.
- Badges are stored in localStorage per device.

### Progress and leaderboards

- Lifetime score, total questions, current streak, and longest streak.
- Per-subject progress: questions answered and correct count.
- Per-topic mastery scores based on accuracy and volume.
- Five leaderboard scopes: global, class, school, weekly, monthly.
- Weekly and monthly point buckets reset at the start of each period.

### Admin dashboard (`/admin`, sign in as admin)

- Dashboard: total users, questions, active sessions, and today's activity.
- User management: view users, activate or deactivate them, set class level and school code.
- Question management: full CRUD, activate or deactivate, search and filter.
- School code management: create and update codes.
- Leaderboard view across all scopes.
- Live monitor: who is playing right now.
- Settings: app-wide configuration.
- Audit log: records admin actions.
- Exports: CSV downloads for questions, users, and sessions.

### Question types

- **MCQ** (multiple choice): four options, A/B/C/D, `answer_index` 0–3. 7,825 questions.
- **True/False:** two options, `answer_index` 0 or 1. 17 questions.
- **Image MCQ:** four options plus `image_url` pointing at a diagram SVG. 80 questions, using 10 hand-drawn SVGs.

### Night sky background (dark theme)

- Deep navy gradient sky, from `#050a18` to `#0f1f35`.
- A soft horizon glow.
- 200+ stars in three tiers, with twinkle animations.
- Five faint planets orbiting at different speeds and distances.
- A ringed planet (Saturn-like) on a 90-second orbit.
- A barely visible nebula haze.
- A shooting star roughly every 12 seconds.
- Everything is hidden in light theme.

### Mascot 3D (`models/`)

The mascot is a real-time 3D character built with React Three Fiber, not a sprite or GIF.

**Characters:** four variants, matched to class level and gender.

| Slug | File | Rigged | Clips |
|---|---|---|---|
| `shs_male` | `models/models/shs_male.glb` | Yes, 14 joints | idle, celebrate, encourage, walk, blink |
| `youth_male` | `models/models/youth_male.glb` | Yes, 14 joints | idle, celebrate, encourage, walk, blink |
| `shs_female` | `models/models/shs_female.glb` | No, unrigged | none |
| `youth_female` | `models/models/youth_female.glb` | No, unrigged | none |

**Animation contract:** the component maps app state to clip names, so the names must match exactly or the mascot freezes.

| App state | Clip | Loop |
|---|---|---|
| `thinking` | `idle` | yes |
| `celebrate` | `celebrate` | no, returns to idle |
| `encourage` | `encourage` | yes |
| `walking` | `walk` | yes |
| *(random)* | `blink` | no |

**Load path:** `Mascot3D.jsx` serves from `frontend/public/assets/mascots-v2/animated/`, which is byte-identical to `models/models/`. `models/` is the source library (masters, split clips, renders); the `public/` copy is what the browser fetches. See `models/README.md` for the full rig contract and regeneration steps.

### UI/UX

- Dark theme by default, with a light theme toggle (sun/moon icon, top right).
- Ghana flag colors as accents: Green `#00B36B`, Gold `#FFD23F`, Red `#CE1126`.
- Glassmorphism cards with backdrop blur.
- Kente-pattern decorative elements.
- An animated mascot with states for thinking, celebrating, and encouraging.
- HeroStage: interactive letter animation on the landing page.
- Sound effects toggle for correct, wrong, streak, combo, and click sounds.
- Confetti when a quiz is completed.
- Smooth page transitions with Framer Motion and spring physics.
- Mobile-first responsive layout that works on phones.
- PWA assets exist, but the service worker is disabled for now. Offline practice works while the app stays open, and native builds bundle the app shell.
- Accessibility: focus-visible rings, a skip-navigation link, and reduced-motion support.

## API quick reference

Base URL: `http://localhost:8001`

**Auth:**

- `POST /auth/register` with `{nickname,password,class_level?,school_code?,security_question,security_answer}` sets an HttpOnly session cookie.
- `POST /auth/login` with `{nickname,password}` sets an HttpOnly session cookie.
- `POST /auth/guest` with `{nickname?,class_level?,school_code?}` sets a guest session cookie (`is_guest=true`).
- `GET /auth/me` with the session cookie returns the user profile.

> **Known gap, documented:** password reset through the security question is not implemented on the server. Registration still collects a security question and answer, but neither is used to reset or recover a password. Treat password reset as unavailable in this release.

**Quiz:**

- `POST /quiz/pack` with `{class_level, subject, topic?, sub_topic?, difficulty?, count?, daily?, exclude_ids?}` (optional cookie or Bearer) returns questions **without** answers.
- `POST /quiz/offline-pack` with the same body (optional cookie or Bearer) returns questions **with** `answer_index` and `explanation` for device-local practice. It writes no session, seen history, or progress, and refuses daily packs.
- `POST /quiz/check` with `{question_id, selected_index}` (optional cookie or Bearer) returns `{is_correct, correct_index, explanation}`.
- `POST /quiz/submit` returns the graded result and feedback.
- `GET /quiz/leaderboard?scope=&class_level=&school_code=&limit=` returns ranked entries.
- `GET /quiz/progress` with cookie or Bearer returns detailed progress.

**Challenge:**

- `POST /quiz/challenge/create` with `{code, class_level, subject, question_count}` requires Bearer auth and returns the challenge details.
- `GET /quiz/challenge/{code}/questions` returns `{questions: [...]}`, the same 12 questions for everyone.
- `POST /quiz/challenge/{code}/submit` with Bearer auth returns `{score, correct, total, accuracy}`.
- `GET /quiz/challenge/{code}/compare` returns `{leaderboard, player_count, my_rank}`.

**Live duel (display-only WebSocket):**

- `WS /ws/duel/{code}?nickname=…` carries presence, `progress`, `finished`, and `left`.
- It never carries answers or official scores. See `docs/adr/0002-live-duel-relay.md`.

**Curriculum:**

- `GET /curriculum/manifest` (Bearer optional) returns subjects, then class levels, then topics, then sub-topics.

**Admin** (all require an admin token from `POST /admin/token`):

- `POST /admin/token` with `{nickname, password}` returns an admin token.
- `GET /admin/dashboard` returns stats.
- `GET /admin/users?...` returns users.
- `POST /admin/users/{id}/status` updates a user.
- `GET/POST /admin/questions?...` lists or creates questions.
- `PUT/DELETE /admin/questions/{id}` updates or deletes a question.
- `POST /admin/questions/{id}/active` toggles active status.
- `GET/POST /admin/school-codes` lists or creates school codes.
- `PATCH /admin/school-codes/{id}` updates a school code.
- `GET /admin/leaderboard?...` returns the leaderboard.
- `GET /admin/monitor` returns who is currently playing.
- `GET/PUT /admin/settings/{key}` reads or writes a setting.
- `GET /admin/audit?...` returns the audit log.
- `GET/POST /admin/admins` lists or creates admins.

## Question counts (`trivia.db`, verified 2026-12-11)

```
Rows: 7,922 total / 7,858 active (64 same-class duplicates deactivated)
By subject:  Math 3,370 | Science 1,424 | Physics 794 | Computing 708 | Chemistry 302
             ICT 242 | Biology 185 | English 131 | Social Studies 128 | Economics 116
             French 99 | Geography 96 | Agric Science 87 | Government 75 | RME 71 | Elective Math 30
By class:    B4 557 | B5 581 | B6 590 | B7 896 | B8 560 | B9 633
             S1 810 | S2 362 | S3 418 | SHS 1 1,877 | SHS 2 450 | SHS 3 124
By type:     MCQ: 7,761  |  Image MCQ: 80  |  True/False: 17
```

Earlier revisions of this file said 3,230 questions for B4–B9 only. The bank has grown since then (PR #2 added 180 on 2026-11-10) and senior levels were added. `backend/trivia.db` is the source of truth. Inactive rows are retired duplicates, not content players see.

## Class levels (Ghana Education Service)

- B4 = Primary 4 (Grade 4)
- B5 = Primary 5 (Grade 5)
- B6 = Primary 6 (Grade 6)
- B7 = JHS 1 (Grade 7)
- B8 = JHS 2 (Grade 8)
- B9 = JHS 3 (Grade 9)

## Subjects (16 bank codes)

Mathematics, Science, Physics, Computing, Chemistry, ICT, Biology, English, Social Studies, Economics, French, Geography, Agricultural Science, Government, Religious and Moral Education, Elective Mathematics

## Image MCQ diagrams (10 SVGs)

- `lever.svg` — levers and simple machines
- `food-chain.svg` — food chains and ecosystems
- `circuit.svg` — electrical circuits
- `plant-parts.svg` — plant anatomy
- `water-cycle.svg` — water cycle
- `desktop-computer.svg` — computer hardware
- `motherboard-cpu.svg` — motherboard and CPU
- `open-circuit.svg` — open versus closed circuits
- `body-organs.svg` — human body organs
- `computer-parts.svg` — computer parts

## Notes and pitfalls

- `bcrypt` is pinned to `4.0.1`. Newer bcrypt breaks `passlib` at import.
- Port 8000 is taken by the MusicApp backend. Trivia uses **8001**.
- The frontend reads `.env.development` with an empty `VITE_API_URL`. The app calls its own origin, and Vite proxies `/auth/*`, `/quiz/*`, `/admin/*`, `/curriculum/*`, `/media/*`, `/health`, and `/ws` to `:8001`. Pointing it directly at `http://localhost:8001` makes Chrome drop the `Secure` session cookie.
- Guest mode does not persist progress or scores across devices or browsers. Sign-up does persist.
- SQLite `create_all()` does not add columns to existing tables. On startup the API runs an idempotent `ALTER TABLE ... ADD COLUMN` for `question_type` and `image_url`.
- Always start Vite from the `frontend/` directory. Starting from the project root serves 404s.
- `trivia.db` is the question bank (7,922 rows, 7,858 active). Keep it safe.
- Both servers must be running for the app to work: backend on `:8001`, frontend on `:5173`.
- **Female mascots are not rigged.** `shs_female` and `youth_female` in `models/models/` carry no skin and no animation clips, but `Mascot3D.jsx` maps them into the same state machine as the males. Selecting a female mascot therefore renders a static pose: the `idle`, `celebrate`, and `encourage` lookups find no clip and silently do nothing. Rigging them is a Blender job. `animate_mascots.py` currently loops only `youth` and `shs`, so it needs a female pass before clips can be authored.
- **`models/` is a source library, not a runtime path.** The browser loads `frontend/public/assets/mascots-v2/animated/`. If you replace a master in `models/models/`, copy it to that `public/` path too, or the change never reaches the app. `models/manifest.json` records the committed md5 (plus `source_md5` for the original exports). `models/README.md` has the one-liner that verifies all 26 assets and the `cmp` loop for the shipped copies.