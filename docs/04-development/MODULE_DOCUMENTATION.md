# MODULE_DOCUMENTATION.md

Part of `docs/04-development/`. A map of the codebase: where things live and what each module does. Deep technical lore about mascot rigging, meshopt, and walk-cycle math lives in `brain.md` and `models/README.md`. This file is the index.

## Backend (`backend/`)

| Module | Responsibility |
|---|---|
| `src/main.py` | FastAPI app assembly: CORS, security headers, rate limits, proxy headers, static and media serving, SPA fallback, and PWA routes |
| `src/config.py` | Pydantic settings from the environment: `DATABASE_URL`, required `JWT_SECRET`, token expiries, and pack size |
| `src/database.py` | Engine and session, plus idempotent SQLite ALTER and CREATE INDEX migrations. SQLite `create_all()` never alters existing tables. |
| `src/models.py` | 13 SQLAlchemy models plus the admin `ROLE_PERMISSIONS` map. See `DATABASE_SCHEMA.md`. |
| `src/auth.py` | JWT creation and validation, password hashing with passlib/bcrypt, guest handling, and current-user resolution |
| `src/schemas.py` and `src/schemas_admin.py` | Pydantic request and response contracts, including the `QuestionOut` schema that omits the answer key |
| `src/scoring.py` | Points rules (10/15/25 multiplied by the combo) and streak math |
| `src/mastery.py` | Topic mastery score calculation from accuracy and volume |
| `src/periods.py` | Weekly and monthly leaderboard period bucketing |
| `src/progress.py` | Per-subject and per-topic progress builder |
| `src/question_types.py` | Helpers for mcq, true_false, and image_mcq, plus a demo seed |
| `src/rate_limit.py` | slowapi configuration |
| `src/seed_admin.py` | Super-admin bootstrap on startup |
| `src/routes/auth.py` | Register, login, guest, me, password change, avatar, and account deletion |
| `src/routes/quiz.py` | Pack without answer leakage, check, submit, leaderboard, progress, and challenge endpoints |
| `src/routes/admin.py` | Admin: dashboard, users, questions CRUD, school codes, settings, audit, monitor, exports, and guest cleanup |
| `src/routes/curriculum.py` | Manifest and topics for the selection UI |
| `src/routes/challenge.py` | Create, join, submit, and compare head-to-head challenges |
| `src/routes/duel.py` | Display-only WebSocket relay for live duel presence and progress |
| `scripts/migrate_sqlite_to_pg.py` | The proven SQLite-to-Postgres migration, kept from M1 |
| `static/questions/*.svg` | Ten image-question diagrams, served at `/media/questions/` |
| `tests/test_question_types.py` | Backend pytest coverage for question types |
| `trivia.db` | The live database: 7,922 questions plus user data. It is gitignored and precious. |

## Frontend (`frontend/`)

| Module | Responsibility |
|---|---|
| `src/main.jsx` | Entry point, ErrorBoundary, and fonts |
| `src/App.jsx` | React Router routes and AnimatePresence page transitions |
| `src/api.js` | The fetch client. All API calls go through it. |
| `src/auth.jsx` | AuthContext: the HttpOnly cookie session and auto-validation on mount |
| `src/styles.css` | The complete design system: tokens, themes, glass cards, and the night sky |
| `src/subjects.js` | The subject list and the badge-to-subject mapping |
| `src/badges.js` | 24 badge definitions and evaluation, stored in localStorage |
| `src/sound.js` | Sound-effect hooks for correct, wrong, streak, combo, and click |
| `src/pages/` | Landing, ChooseQuiz, Challenge, Play (redirect), Quiz, Summary, Leaderboard, Profile, Admin, Settings, PrivacyPolicy, TermsAndConditions, and CookiePolicy |
| `src/components/` | The mascot system (Mascot, Mascot3D, WalkingMascot, SHSMascot, HeroStage, PesewaBody), AnimatedBg, KenteFrame, SoundToggle, ThemeToggle, and Confetti |
| `tests/*.mjs` | Noderunnable browser test scripts. See TEST_STRATEGY. |
| `android/` | The Capacitor project, package `com.kwizbox.app` |

## Asset pipeline, special attention

- `models/` is the source library: masters, clips, previews, a manifest with md5s, and Blender scripts in `models/scripts/`.
- The browser loads from `frontend/public/assets/mascots-v2/animated/`. Changes in `models/` do nothing until they are copied there, and the copies must be byte-identical.
- GLBs are meshopt-compressed. `Mascot3D.jsx` must attach `MeshoptDecoder`.
- `models/README.md` holds the full rig contract. Read it before touching 3D.

## Root-level

| Path | Responsibility |
|---|---|
| `scripts/` | Question bank tooling: parsers, generators, importers, vetters, and quarantine logic |
| `docs/` | This documentation system (01–07), plus the historical `APP_DOCUMENTATION.md` |
| `Dockerfile`, `fly.toml`, `railway.toml` | Deploy configuration |
| `.github/workflows/ci.yml` | CI: frontend build, backend smoke tests, and gitleaks |
| `.github/workflows/fly-deploy.yml` | The Fly.io deploy workflow |
| `brain.md`, `CLAUDE.md`, `project-log.md`, `roadmap.md` | Agent memory and history, kept canonical alongside this system |
| `REMEDIATION_PLAN.md`, `HARDENING_LOG.md` | Security work state |