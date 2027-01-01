# Module guide

## Rust service

| Module | Responsibility |
| --- | --- |
| [Application](../../backend-rust/src/app.rs) | Routes, middleware and static serving |
| [Database](../../backend-rust/src/database.rs) and [schema](../../backend-rust/src/schema.rs) | Connection views, migration paths and schema validation |
| [Quiz](../../backend-rust/src/routes/quiz.rs) | Online attempt issuance, checks, submission, offline packs and progress |
| [Practice](../../backend-rust/src/routes/quiz/practice.rs) and [rotation](../../backend-rust/src/routes/quiz/rotation.rs) | Personal review priorities and shared UTC selection |
| [Challenges](../../backend-rust/src/routes/challenge.rs), [relay](../../backend-rust/src/routes/duel.rs) and [chat](../../backend-rust/src/routes/duel_chat.rs) | Official scoring, presence and private room messages |
| [Maintenance CLI](../../backend-rust/src/bin/db_maintenance.rs) | Audit, backup, restore and reviewed batch installation |

## Python reference (`backend/`)

| Module | Responsibility |
|---|---|
| `src/main.py` | FastAPI app assembly: CORS, security headers, rate limits, proxy headers, static/media serving, SPA fallback, PWA routes |
| `src/config.py` | Pydantic settings from env: `DATABASE_URL`, `JWT_SECRET` (required), token expiries, pack size |
| `src/database.py` | Engine/session; **idempotent SQLite ALTER/CREATE INDEX migrations** (SQLite create_all never alters) |
| `src/models.py` | 13 SQLAlchemy models + admin `ROLE_PERMISSIONS` (see DATABASE_SCHEMA.md) |
| `src/auth.py` | JWT create/validate, password hashing (passlib/bcrypt), guest handling, current-user resolution |
| `src/schemas.py` / `schemas_admin.py` | Pydantic request/response contracts (incl. the no-answer-leak `QuestionOut`) |
| `src/scoring.py` | Points rules (10/15/25 × combo), streak math |
| `src/mastery.py` | Topic mastery score calculation (accuracy + volume) |
| `src/periods.py` | Weekly/monthly leaderboard period bucketing |
| `src/progress.py` | Per-subject/topic progress builder |
| `src/question_types.py` | mcq / true_false / image_mcq helpers + demo seed |
| `src/rate_limit.py` | slowapi configuration |
| `src/seed_admin.py` | Super-admin account bootstrap on startup |
| `src/routes/auth.py` | register, login, guest, me, password change, avatar, account deletion |
| `src/routes/quiz.py` | pack (no answer leak), check, submit, leaderboard, progress, challenge endpoints |
| `src/routes/admin.py` | Admin: dashboard, users, questions CRUD, school codes, settings, audit, monitor, exports, guest cleanup |
| `src/routes/curriculum.py` | Manifest + topics for the selection UI |
| `src/routes/challenge.py` | Create/join/submit/compare head-to-head |
| `scripts/migrate_sqlite_to_pg.py` | The proven SQLite→Postgres migration (M1's engine) |
| `static/questions/*.svg` | 10 image-question diagrams (served at `/media/questions/`) |
| `tests/test_question_types.py` | Backend pytest for question types |
| `trivia.db` | Private local SQLite data when present. The Fly volume has a separate database. |

## Frontend (`frontend/`)

| Module | Responsibility |
|---|---|
| `src/main.jsx` | Entry, ErrorBoundary, fonts |
| `src/App.jsx` | React Router routes, launch screen styles and motion preferences for page transitions |
| `src/api.js` | The fetch client (all API calls go through this) |
| `src/auth.jsx` | AuthContext — JWT lifecycle, auto-validation on mount |
| `src/styles.css`, `src/themes.css` | Base controls, screen palettes, scene motion and scoped shop previews |
| `src/components/CalculationAnswer.jsx`, `CalculationAnswer.css` | Shared Mathematics working space, hints and answer entry. The drawing SVG captures the writing pointer and prevents native scrolling for touches that start on the pad. Swipes above and below the workspace retain normal page scrolling. |
| `src/components/ThemeShop.jsx`, `ThemeShop.css` | Profile catalogue and shared preview dialog. The preview mode stays local. Purchase and equip refresh the account to show confirmed ownership, selection and balance. |
| `src/components/AvatarStudio.jsx`, `OutfitStage.jsx` | Account-scoped trial and saved edit histories. A shared rigged preview supports drag, keyboard buttons and zoom. Profile owns the avatar update request. |
| `src/pages/Profile.jsx`, `Profile.css` | My Progress navigation and account controls. The URL fragments `#rewards`, `#avatar` and `#theme-shop` select a section. Only the selected section mounts. Missing or unavailable sections open Overview. |
| `src/pages/ProgressOverview.jsx` | Renders the account's scores, level, weekly league, subject and topic accuracy, 56 days of UTC activity and personal records. |
| `src/components/ProgressArt.jsx` | Local SVG artwork for score cards, mascot stages and badge medals. Profile opens a native dialog using the existing badge catalogue and earned IDs. No additional requests or rewards are involved. |
| `src/components/ThemeScenes.jsx` | Local vector scenes shared by the shop, Home, Play and compact headers through `Campus.jsx` |
| `src/components/ThemeArt.jsx`, `src/themeControls.css`, `src/art/themes/` | Shared emblems, progress markers, trophies, tile and answer illustrations and control shapes for each theme. The shop preview can use a different theme from the surrounding page. |
| `src/components/Confetti.jsx` | One short celebration per perfect score or Victory preview. Both skip the effect when reduced motion is on. |
| `src/campus.css`, `src/pages/QuizAndResults.css` | Shared surfaces and controls, page layout, answer feedback, score review and reduced-motion rules |
| `src/components/CampusHeader.jsx` | Compact campus illustration and heading for Live Duel, Leaderboard, My Learning, staff login and policy pages |
| `src/learningTutor.js`, `src/tutorStrategies.js`, `src/mathsTutor.js`, `src/jhsTutor.js` | On-device clues and methods for reviewed study. The selector checks task format and recognised question patterns before matching subject examples. The visible prompt supplies the values for arithmetic hints and optional intermediate checks. The checked result must differ from the final answer. StudyRound keeps step attempts separate from quiz answers. After submission, equation review verifies the supplied key by substitution. |
| `src/subjects.js` | Subject list + badge-subject mapping |
| `src/badges.js` | 24 badge definitions + evaluation (localStorage) |
| `src/sound.js` | SFX hooks (correct/wrong/streak/combo/click) |
| `src/pages/` | Landing, ChooseQuiz, Challenge, Play (mode picker), Quiz, Summary, Leaderboard, Learning, Profile, Admin, Settings, PrivacyPolicy, TermsAndConditions, CookiePolicy |
| `src/components/` | Mascot system (Mascot, Mascot3D, SoftwareMascot, WalkingMascot, HeroStage), AnimatedBg, KenteFrame, SoundToggle, ThemeToggle, Confetti |
| `src/components/HeroStage.jsx`, `Campus.jsx`, `Wordmark.jsx` | Home schoolyard, responsive walking track and title. The scene follows the theme and system motion preference. |
| `src/components/ShareResult.jsx`, `src/resultPresentation.js`, `src/shareCard.js` | Shared public fields for text and a local 1080 × 1350 PNG. Nicknames require an explicit choice and a matching owner. |
| `src/publicAppUrl.js`, `vite.config.js` | Both exports and the public metadata use the same configured site. The 1200 × 630 link image has no player information. |
| `public/favicon.svg`, `public/kwizbox-logo.svg`, `build/brandIcons.mjs` | Keep the same quiz book in both vectors. Run `node build/brandIcons.mjs` from `frontend` with Playwright Chromium to refresh the web and Android icons. Update the monochrome cutouts separately. |
| `src/components/PlayBanner.jsx` | Compact schoolyard shared by Play and quiz setup |
| `src/components/PlayModes.jsx`, `ModeIcon.jsx` | Shared Home and Play menu with online status, accessible labels and illustrated buttons |
| `src/pages/ChooseQuiz.jsx` | Class grid and subject, topic and sub-topic pickers. Selecting or pressing Escape returns focus to the row button. |
| `src/offlinePractice.js`, `src/service-worker.js` | Device-local packs and web shell caching |
| `tests/*.mjs` | Browser scripts, including Rust gameplay and offline startup |
| `android/` | Capacitor project (`com.kwizbox.app`) |

## Asset pipeline (special attention)

- `models/` = **source library** (masters, clips, previews, manifest with md5s,
  Blender scripts in `models/scripts/`).
- Browser loads from `frontend/public/assets/mascots-v2/animated/` — changes in
  `models/` do nothing until copied there (byte-identical requirement).
- `Mascot3D.jsx` uses drei’s meshopt decoder and a separate skeleton per character. Reactions use the animation mixer. Walking uses the track clock in `walkMotion.js` and the inverse kinematics in `walkRig.js`. `SoftwareMascot.jsx` uses the same actor on devices without WebGL 2. It expects one indexed, textured, opaque skinned mesh per GLB.
- `models/README.md` holds the full rig contract — read it before touching 3D.

## Root-level

| Path | Responsibility |
|---|---|
| `scripts/` | Question bank tooling: parsers, generators, importers, vetters, quarantine logic |
| [Documentation](../README.md) | Player, developer and operational guides |
| [Fly configuration](../../fly-rust.toml), [Rust Dockerfile](../../backend-rust/Dockerfile) | Production build and deployment |
| `Dockerfile`, `fly.toml` | Historical Python build and deployment |
| [CI](../../.github/workflows/ci.yml) | Build, test, parity and security checks |
| `brain.md`, `project-log.md` | Technical notes and project history |
