# KwizBox — App Documentation

Complete feature reference for the Ghana STEM Trivia app.

- Working copy: `/media/stephen/FILES/My Projects/KwizBox/`
- Dev servers: backend `:8001`, frontend `:5174`

---

## Quick stats

| Metric | Value |
|---|---|
| Questions | 7,922 total, 7,858 active (64 retired duplicates) |
| Question types | MCQ 7,761 · Image MCQ 80 · True/False 17 |
| Subjects | 16 bank codes |
| Classes | B4–B9 plus S1–S3 and SHS 1–3 |
| Database tables | 13 |
| API routes | 52 |
| Badges | 24 |
| Diagram SVGs | 10 hand-drawn files in `/backend/static/questions/` |

---

## Project structure

The full tree is in the main `README.md`. The short version:

```
MY APP/
├── backend/          FastAPI app: src/main.py, config.py, database.py,
│                    models.py, auth.py, schemas*.py, routes/
│                    static/questions/   10 SVG diagrams
│                    trivia.db            local SQLite file (gitignored)
│                    requirements.txt
├── backend-rust/     Production Axum + SQLx API (app.rs, auth.rs, routes/, tests/)
├── frontend/         React + Vite PWA
│   ├── src/          main.jsx, App.jsx, api.js, auth.jsx, styles.css,
│   │                 subjects.js, sound.js, badges.js, duel.js, mascot*.js,
│   │                 shareCard.js, components/, pages/
│   ├── public/       favicon, PWA icons, mascot assets
│   ├── tests/        Playwright e2e and unit checks
│   └── vite.config.js
├── models/           3D mascot source library (masters, clips, renders, manifest)
├── scripts/          question parsers, generators, importers, vetters
├── docs/             this project's documentation
└── README.md         overview, layout, run instructions, API quick reference
```

`backend/` stays in the repo as the FastAPI reference implementation. It runs parity and differential tests against the Rust service and supports rollback. Production serves Rust.

---

## Running the app

### Backend (port 8001)

```bash
cd "/media/stephen/FILES/My Projects/KwizBox/backend"
ADMIN_PASSWORD='<choose-one>' ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001
```

`ADMIN_PASSWORD` is required. Startup seeds the super-admin account and exits without it.

Health check: `curl http://localhost:8001/health` → `{"status":"ok","service":"KwizBox"}`

### Frontend (port 5174)

```bash
cd "/media/stephen/FILES/My Projects/KwizBox/frontend"
npm run dev -- --port 5174 --strictPort
```

Open `http://localhost:5174` (use `localhost`, not `127.0.0.1`). `.env.development` leaves `VITE_API_URL` empty, so the app calls its own origin and Vite proxies `/auth/*`, `/quiz/*`, `/admin/*`, `/curriculum/*`, `/media/*`, `/health`, and `/ws` to `127.0.0.1:8001`. That keeps the HttpOnly session cookie first-party.

### Production build

```bash
cd frontend && npx vite build
```

The Rust backend serves the built `frontend/dist` assets in production, so there is one origin and no CORS policy to manage.

---

## Test credentials

Credentials are not stored in this repository. Ask the app owner for the admin account (kept in a password manager or the local credentials file) and never commit passwords, tokens, or `.env` files.

- Admin: set `ADMIN_USERNAME` and `ADMIN_PASSWORD` when starting the backend. Startup seeds the super-admin with those values.
- Player accounts: create them locally, or let the Playwright suites register throwaway `e2e_*` users against a dev database only.
- Guest mode: any nickname plus a class level gives a temporary, device-only session.

---

## App features

### 1. Authentication

- Register with a nickname, password, class level (B4–B9 or S1–S3/SHS), school code, and security question.
- Log in with nickname and password. The server sets an HttpOnly, `Secure`, `SameSite=Strict` cookie named `kwizbox_access` with a 30-day expiry.
- Guest mode creates a temporary session with no persistence.
- The app validates the cookie on load. JavaScript never reads the token.

> **Known gap, documented:** password reset through the security question is not shipped. There is no `/auth/reset/question` or `/auth/reset/verify` endpoint, even though registration still collects a security answer. Treat password reset as unavailable in this release.

### 2. Quiz selection (`/choose-quiz`)

- Class picker (B4–B9, plus senior levels) using inline expandable sections.
- Subject picker (16 subjects) using the same inline pattern.
- Topic and sub-topic come from the live database curriculum.
- Challenge mode toggle: free play or daily challenge.
- Offline practice card: save up to 12 questions with their answer key for the selected class, subject, and topic, start the saved pack, or remove it from the device.
- Animated mascot and a Kente-pattern title.
- Start button with a green glow.

### 3. Friend challenge and head-to-head (`/challenge`)

- **Create:** pick class and subject, then get a 6-letter code (for example `UHAYGK`).
- **Join:** enter a friend's code and get the same 12 questions.
- **Play:** both players take the quiz at the same time.
- **Compare:** see both scores on a leaderboard.
- Flow: create, share the code, both play, compare.
- A live duel WebSocket shows who is connected and the rival's progress. It never carries answers or official scores.

### 4. Quiz gameplay (`/quiz`)

- 12 questions per session, configurable.
- Topics and sub-topics load live from the database curriculum.
- Daily challenge: the same questions for everyone, seeded by UTC date.
- No repeated questions for logged-in users until the pool runs out.
- Timer per question with a speed bonus.
- Immediate correct or incorrect feedback.
- Points: Easy 10, Medium 15, Hard 25, multiplied by the combo multiplier.
- Streaks with a flame animation. Three or more in a row doubles the combo.
- The mascot reacts: thinking, then celebrate or encourage.
- Confetti when the quiz is completed.
- Offline mode (`?offline=true`): plays the saved pack, grades it locally, shows an "answers are checked on this device" banner, and makes no quiz or auth API calls. Cached diagrams come from Cache Storage (`kwizbox-offline-media`).

### 5. Results summary (`/summary`)

- Score with a trophy animation and stat rings.
- Correct and incorrect breakdown with a review list.
- Letter grade (A–F) and accuracy percentage.
- Actions: Play Again, Leaderboard, Share Result.
- Share result card modal: score, grade, stats, accuracy bar, date, and share text, with Copy, Share, and Close.
- Badge evaluation: 24 badges are checked when the quiz completes and shown on the profile.
- Offline results: a "saved on this device only" banner, no badge or XP writes, the leaderboard action hidden, and a "Practise again" button that replays the saved pack.

### 6. Badges (`/profile`)

- 24 badges defined in `badges.js`.
- Categories: first quiz, streaks, perfect scores, subjects, difficulty.
- `evaluateBadges()` runs when a quiz completes.
- The grid shows earned badges with a gold glow and locked ones at 40% opacity.
- A BadgeToast popup appears when a new badge is earned.
- Badges live in browser localStorage per device.

### 7. Profile and progress (`/profile`)

- User info, class level, and school code.
- Badge grid with all 24 badges.
- Statistics: lifetime score, total questions, current and longest streak.
- Subject progress: questions answered and correct count.
- Topic mastery scores.

### 8. Leaderboards (`/leaderboard`)

- Five scopes: global, class, school, weekly, monthly.
- Filter by class level and school code.
- Ranked entries with scores.

### 9. Admin dashboard (`/admin`)

- Dashboard: total users, questions, active sessions, and activity.
- User management: view, activate or deactivate, set class level and school code.
- Question management: full CRUD, activate or deactivate, search and filter.
- School code management.
- Leaderboard view across all scopes.
- Live monitor: who is playing right now.
- Settings and configuration.
- Audit log.
- Exports: CSV downloads for questions, users, and sessions.

### 10. Image MCQs (80 questions)

Ten hand-drawn SVG diagrams in `/backend/static/questions/`:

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

Images are served at `/media/questions/<name>.svg`. A question shows the diagram with multiple-choice options.

### 11. True/False questions

- `question_type: "true_false"` is supported.
- `answer_index` is 0 for True or 1 for False.
- 17 questions use this type.
- The logic lives in `question_types.py`, and `Quiz.jsx` handles the two-option layout.

### 12. UI/UX design

- Dark theme by default with a night sky background built from CSS animations.
- Light theme toggle (sun/moon icon, top right).
- Ghana flag colors as accents: Green `#00B36B`, Gold `#FFD23F`, Red `#CE1126`.
- Glassmorphism cards with backdrop blur.
- Kente-pattern decorative elements.
- An animated mascot with state-based expressions.
- HeroStage: interactive letter animation on the landing page.
- Sound effects toggle for correct, wrong, streak, combo, and click sounds.
- Confetti when a quiz is completed.
- Smooth page transitions with Framer Motion and spring physics.
- Mobile-first responsive design.
- PWA assets exist, but the service worker is disabled for now. Offline practice works while the app stays open, and native builds bundle the app shell.
- Accessibility: focus-visible rings, a skip-navigation link, and reduced-motion support.

### 13. Night sky background (dark theme)

- Deep navy gradient sky, `#050a18` to `#0f1f35`.
- A soft atmospheric horizon glow.
- About 200 stars in three tiers, with twinkle animations.
- Five faint planets orbiting at different speeds and distances (teal, gold, crimson, blue-white).
- A ringed planet (Saturn-like) on a 90-second orbit.
- A barely visible nebula haze.
- A shooting star roughly every 12 seconds.
- Everything is hidden in light theme.

---

## API reference

Base URL: `http://localhost:8001`

### Authentication

| Endpoint | Method | Body | Response |
|---|---|---|---|
| `/auth/register` | POST | `{nickname, password, class_level?, school_code?, security_question?, security_answer?}` | sets `kwizbox_access` cookie, returns user |
| `/auth/login` | POST | `{nickname, password}` | sets `kwizbox_access` cookie, returns user |
| `/auth/guest` | POST | `{nickname?, class_level?, school_code?}` | sets guest cookie, returns user |
| `/auth/me` | GET | — | `{user}` |

> **Known gap, documented:** `/auth/reset/question` and `/auth/reset/verify` are not implemented. Registration still collects a security question and answer, but neither is used to reset or recover a password. Treat password reset as unavailable in this release.

### Quiz

| Endpoint | Method | Body | Response |
|---|---|---|---|
| `/quiz/pack` | POST | `{class_level, subject, topic?, sub_topic?, difficulty?, count?, daily?, exclude_ids?}` | `{questions: [...]}` without answers |
| `/quiz/offline-pack` | POST | same as `/quiz/pack` | questions with `answer_index` and `explanation`; no session or progress writes; refuses daily packs |
| `/quiz/check` | POST | `{question_id, selected_index}` | `{is_correct, correct_index, explanation}` |
| `/quiz/submit` | POST | `{class_level, subject, question_ids, answers: [...], duration_seconds?}` | `{score, correct, total, accuracy}` |
| `/quiz/leaderboard` | GET | `?scope=&class_level=&school_code=&limit=` | ranked entries |
| `/quiz/progress` | GET | — | `{overall, subjects, topics}` |

### Challenge and head-to-head

| Endpoint | Method | Body | Response |
|---|---|---|---|
| `/quiz/challenge/create` | POST | `{class_level, subject, question_count?}` (Bearer) | `{code, class_level, subject, question_count, expires_at}` |
| `/quiz/challenge/{code}/questions` | GET | — | `{code, class_level, subject, questions: [...]}` |
| `/quiz/challenge/{code}/submit` | POST | `{answers: [{question_id, selected_index}], duration_seconds?}` (Bearer) | `{score, correct, total, accuracy}` |
| `/quiz/challenge/{code}/compare` | GET | — | `{code, leaderboard, player_count, creator, my_rank}` |

### Live duel (display only)

`WS /ws/duel/{code}?nickname=…` carries presence, `progress`, `finished`, and `left`. It never carries answers or official scores. See `docs/adr/0002-live-duel-relay.md`.

### Curriculum

| Endpoint | Method | Response |
|---|---|---|
| `/curriculum/manifest` | GET | `{subjects: [...]}` |
| `/curriculum/topics` | GET | same shape as the manifest |

### Admin (requires an admin token)

| Endpoint | Method | Notes |
|---|---|---|
| `/admin/token` | POST | `{nickname, password}` returns an admin token |
| `/admin/dashboard` | GET | stats |
| `/admin/users` | GET | filtered user list |
| `/admin/users/{id}` | GET | user detail |
| `/admin/users/{id}/status` | POST | update user status |
| `/admin/questions` | GET/POST | list or create questions |
| `/admin/questions/{id}` | PUT/DELETE | update or delete a question |
| `/admin/questions/{id}/active` | POST | toggle active |
| `/admin/school-codes` | GET/POST | list or create school codes |
| `/admin/school-codes/{id}` | PATCH | update a school code |
| `/admin/leaderboard` | GET | admin leaderboard |
| `/admin/monitor` | GET | currently playing users |
| `/admin/settings/{key}` | GET/PUT | read or write one setting |
| `/admin/audit` | GET | admin action log |
| `/admin/admins` | GET/POST | list or create admins |

---

## Question bank breakdown

### By subject

| Subject | Questions |
|---|---|
| Mathematics | 3,370 |
| Science | 1,424 |
| Physics | 794 |
| Computing | 708 |
| Chemistry | 302 |
| ICT | 242 |
| Biology | 185 |
| English | 131 |
| Social Studies | 128 |
| Economics | 116 |
| French | 99 |
| Geography | 96 |
| Agricultural Science | 87 |
| Government | 75 |
| Religious and Moral Education | 71 |
| Elective Mathematics | 30 |
| **Total** | **7,922** |

### By class

| Class | Questions |
|---|---|
| B4 (Primary 4) | 557 |
| B5 (Primary 5) | 581 |
| B6 (Primary 6) | 590 |
| B7 (JHS 1) | 896 |
| B8 (JHS 2) | 560 |
| B9 (JHS 3) | 633 |
| S1 | 810 |
| S2 | 362 |
| S3 | 418 |
| SHS 1 | 1,877 |
| SHS 2 | 450 |
| SHS 3 | 124 |

### By question type

| Type | Count |
|---|---|
| MCQ | 7,761 |
| Image MCQ | 80 |
| True/False | 17 |

### 16 subjects

Mathematics, Science, Physics, Computing, Chemistry, ICT, Biology, English, Social Studies, Economics, French, Geography, Agricultural Science, Government, Religious and Moral Education, Elective Mathematics

### Class levels (Ghana Education Service)

- **B4** = Primary 4 (Grade 4)
- **B5** = Primary 5 (Grade 5)
- **B6** = Primary 6 (Grade 6)
- **B7** = JHS 1 (Grade 7)
- **B8** = JHS 2 (Grade 8)
- **B9** = JHS 3 (Grade 9)

Senior levels in the bank are S1, S2, S3, SHS 1, SHS 2, and SHS 3.

---

## Technical notes and pitfalls

1. `bcrypt` is pinned to `4.0.1`. Newer versions break `passlib` at import.
2. Port 8000 is taken by the MusicApp backend. Trivia uses 8001.
3. The frontend uses `.env.development` with an empty `VITE_API_URL`, so it calls its own origin and Vite proxies the API. Pointing it directly at `http://localhost:8001` makes Chrome drop the `Secure` session cookie.
4. Guest mode does not persist progress or scores across devices or browsers. Sign-up does persist.
5. SQLite `create_all()` does not add columns to existing tables. The API runs an idempotent `ALTER TABLE ... ADD COLUMN` for `question_type` and `image_url` on startup.
6. Always start Vite from the `frontend/` directory. Starting from the project root serves 404s.
7. `/media/questions/` serves the static SVGs through a FastAPI `StaticFiles` mount in `main.py`.
8. `models.py` contains every model, including `Challenge` and `ChallengeSession`.
9. Challenge endpoints expire after 24 hours and select questions deterministically from class and subject.
10. Badges are stored in localStorage per device, not in the database.
11. The production API is Rust. `backend/` is the FastAPI reference implementation used by parity tests and rollback.

---

## Recent upgrades

### Image MCQs

- 80 questions use `image_mcq` with real SVG diagrams.
- Ten hand-drawn SVGs: lever, food-chain, plant-parts, water-cycle, circuit, desktop-computer, motherboard-cpu, open-circuit, body-organs, and computer-parts.
- All images serve from `/media/questions/<name>.svg` with HTTP 200.

### True/False

- 17 questions use the true/false type.
- The infrastructure lives in `question_types.py`, and `Quiz.jsx` detects the two-option layout.

### Badges earned in-app

- 24 badges are defined and wired.
- `evaluateBadges()` runs when a quiz completes in `Summary.jsx`.
- A BadgeToast popup appears when a new badge is earned.
- `Profile.jsx` reads the last quiz result, awards badges, and updates the grid.
- Badges are stored in localStorage per device.

### Share results

- The share card modal carries the full details: score, letter grade, stats, accuracy bar, and date.
- Copy to clipboard, share through the Web Share API, or close the modal.
- A toast confirms copy or share.
- CSS classes: `.share-overlay`, `.share-card`, `.share-score`, `.share-grade`, `.share-stats`, `.share-accuracy-bar`, `.share-toast`.

### Friend challenge and head-to-head

- Four backend endpoints: `POST /quiz/challenge/create`, `GET /quiz/challenge/{code}/questions`, `POST /quiz/challenge/{code}/submit`, and `GET /quiz/challenge/{code}/compare`.
- `Challenge` and `ChallengeSession` models live in `models.py`.
- The `Challenge.jsx` page handles create, join, and compare modes.
- Codes are six alphanumeric characters.
- Question selection is deterministic for the same code, class, and subject.
- Codes expire after 24 hours.
- The compare view shows a side-by-side leaderboard.

### Night sky background

- Deep navy gradient from `#050a18` to `#0f1f35`.
- About 200 stars in three tiers with twinkle animations.
- Five faint planets in teal, gold, crimson, and blue-white.
- A ringed planet on a 90-second orbit.
- A nebula haze and a shooting star roughly every 12 seconds.
- Hidden in light theme.

### CSS design system

- The design system is restored and extended with share-card styles.
- Ghana flag colors, dark and light themes, glass cards, and responsive layouts.
- `styles.css` is about 752 lines.

---

## Server management

### Restart both servers

```bash
# Stop old processes
pkill -f "uvicorn.*8001" 2>/dev/null
pkill -f "vite.*5174" 2>/dev/null
sleep 2

# Start the backend
cd "/media/stephen/FILES/My Projects/KwizBox/backend"
ADMIN_PASSWORD='<choose-one>' ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001 &

# Start the frontend
cd "/media/stephen/FILES/My Projects/KwizBox/frontend"
npm run dev -- --port 5174 --strictPort &
```

### Health check

```bash
curl -s http://localhost:8001/health
curl -s -o /dev/null -w "Frontend: HTTP %{http_code}\n" http://localhost:5174/
```

### Build the frontend for production

```bash
cd "/media/stephen/FILES/My Projects/KwizBox/frontend"
npx vite build
```

---

## Files created or modified (2026-09-09)

| File | Change |
|---|---|
| `backend/src/models.py` | Added `Challenge` and `ChallengeSession` models, restored the original models |
| `backend/src/routes/challenge.py` | New challenge endpoints: create, questions, submit, compare |
| `backend/src/main.py` | Added the challenge router import and registration |
| `frontend/src/pages/Challenge.jsx` | New friend challenge page (create, join, compare) |
| `frontend/src/pages/Summary.jsx` | Fixed `showShareCard` state so it reaches `renderSummary()` |
| `frontend/src/api.js` | Added `api.challenge` helper functions |
| `frontend/src/App.jsx` | Added the `/challenge` route and import |
| `frontend/src/styles.css` | Appended share card styles to the restored design system |
| `README.md` | Updated with features, API reference, and upgrade history |
| `frontend/dist/` | Production build (1,603 files, 253 MB) |

---

*Documentation last updated 2026-12-16.*