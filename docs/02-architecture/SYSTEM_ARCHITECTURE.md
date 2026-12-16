# System architecture

Part of `docs/02-architecture/`. This is the as-built architecture, checked against
the code on 2026-11-14. Update this document whenever the architecture changes,
and open an ADR first if the change is significant. M1 (Postgres) was rejected by
the owner. M2 (hosting) was reopened on 2026-11-14 and is live on Fly.io. The app
stays on SQLite. Android (Capacitor) remains the post-launch native platform.

## Overview

A two-tier client-server application: a static frontend talks to a stateless REST
API, and an Android wrapper reuses the same frontend.

```
                ┌────────────────────────────────────────────┐
                │                  Clients                   │
                │  Browser (PWA)      Android (Capacitor)    │
                │  React 18 + Vite    same code, WebView     │
                │  React Router 6, framer-motion              │
                │  Three.js/R3F 3D mascots                   │
                └───────────────┬────────────────────────────┘
                                │ HTTPS, JSON (fetch client src/api.js)
                                │ Auth: JWT (Bearer) + hardened cookie auth
                                ▼
                ┌────────────────────────────────────────────┐
                │            FastAPI backend (:8001)          │
                │  src/routes/: auth, quiz, admin,            │
                │    curriculum, challenge (52 endpoints)     │
                │  src/: models (13), auth, schemas,         │
                │    scoring, mastery, periods, progress,   │
                │    question_types, rate_limit, seed_admin   │
                │  middleware: CORS (ALLOWED_ORIGINS),        │
                │    rate limiting (slowapi), security        │
                │    headers, proxy headers                   │
                └───────┬──────────────────┬─────────────────┘
                        │                  │
                        ▼                  ▼
                      ┌──────────────┐   ┌────────────────────┐
                      │ SQLite       │   │ Static /media      │
                      │ trivia.db    │   │ (question SVGs)   │
                      │ (dev/live)   │   └────────────────────┘
                      └──────────────┘
```

## Frontend (`frontend/`)

- React 18 SPA built with Vite, served as a PWA through `vite-plugin-pwa`. The
  service worker caches the app shell so the app can start offline.
- Pages in `frontend/src/pages/`: Landing (login, signup, guest), ChooseQuiz,
  Challenge, Quiz, Summary, Leaderboard, Profile, Admin, Settings, plus the policy
  pages PrivacyPolicy, TermsAndConditions and CookiePolicy.
- Components in `frontend/src/components/`: the 3D mascot system (`Mascot3D`,
  `WalkingMascot`, `SHSMascot`, `HeroStage`), theme and sound toggles, a Kente
  frame, an animated background, and confetti.
- State lives in `AuthContext` (`auth.jsx`). A JWT is stored client-side and
  validated on mount. Cookie auth works after hardening `d17a252`.
- The API client is `src/api.js`, a fetch wrapper that takes its base URL from
  `VITE_API_URL`.
- The design system is `src/styles.css`: dark and light themes, Ghana flag
  accents, glassmorphism, and a night-sky background.

## Backend

Production runs Rust (Axum + SQLx) since the 2026-12-11 cutover, release v9. `backend/src/` is the FastAPI reference implementation, kept for parity and differential tests and for rollback.

The FastAPI app is split into modular routers: `routes/auth.py`,
  `routes/quiz.py`, `routes/admin.py`, `routes/curriculum.py` and
  `routes/challenge.py`.
- Domain modules: `models.py` with 13 SQLAlchemy models; `auth.py` for JWT and
  passlib/bcrypt; `schemas.py` and `schemas_admin.py` for Pydantic; `scoring.py`,
  `mastery.py`, `periods.py`, `progress.py`, `question_types.py`,
  `rate_limit.py`, `seed_admin.py`; and `database.py` for the engine plus the
  idempotent SQLite ALTER migrations.
- Static media is served under `/media/questions/` (10 SVG diagrams).
- The app also serves the PWA files (`manifest.webmanifest`, `sw.js`, workbox)
  when they are built.

## Database

- Today, SQLite. Development uses `backend/trivia.db`; production uses
  `/data/trivia.db` on the Fly volume `kwizbox_data`. There are 13 tables and
  7,922 curated questions (7,858 active), plus live users and sessions. The live data and the
  question bank share one file.
- Target: none. The Postgres/Supabase migration (M1) was rejected by the owner.
  The schema is documented in `DATABASE_SCHEMA.md`.

## Data flow: the core quiz loop

1. The client requests a pack with `POST /quiz/pack`, passing class, subject and
   topic filters.
2. The backend picks the questions. It excludes ones the user has already seen for
   registered users and uses the daily seed in daily mode. The response carries
   options but no `answer_index` or `explanation`.
3. The client answers, and `POST /quiz/check` grades it immediately and returns
   feedback.
4. `POST /quiz/submit` grades the whole session on the server and persists the
   `QuizSession`. It updates the `User` aggregates, `SubjectProgress`,
   `TopicProgress` and the `LeaderboardPeriod` buckets for weekly and monthly.
5. The client reads back leaderboards and progress with
   `GET /quiz/leaderboard` and `GET /quiz/progress`.

## Deployment topology (as-built, 2026-11-14)

- Platform: Fly.io Machines, app `kwizbox-gh` at <https://kwizbox-gh.fly.dev>, region
  `jnb`.
- Backend: one `shared-cpu-1x` / 512 MB Machine running the Rust Axum service on `0.0.0.0:8080`. The image is multi-stage (Node build for the frontend, Rust runtime) and serves the same-origin Vite build from `/app/frontend/dist`. The health check hits `/health` every 30 seconds. The rollback target is the Python v4 image running FastAPI under Uvicorn.
- Database: SQLite at `/data/trivia.db` on the 1 GB volume `kwizbox_data`. The
  image carries a sanitized questions-only seed, and `deploy/entrypoint.sh`
  installs it only when the volume database is absent.
- Secrets: Fly secrets only (`JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`,
  `ADMIN_FULLNAME`, `DATABASE_URL`). They never go in `fly.toml` or Git.
- Frontend: a same-origin web build plus the Android Capacitor wrapper. The native
  build must set `VITE_API_URL=https://kwizbox-gh.fly.dev`.
- One Machine only. A Fly volume attaches to one Machine, so scaling out needs a
  Postgres migration first.
- Dev tunnels: the `cloudflared` configs are still around for local-exposure
  testing. They are historical and not part of production.

## Cross-cutting concerns

- **Auth:** JWT Bearer plus cookie auth. Guests get short-lived tokens and are
  excluded from leaderboards by design.
- **Rate limiting:** slowapi on sensitive endpoints (`rate_limit.py`). In
  production, `FlyClientIPMiddleware` makes the key the real client IP from Fly's
  edge (`Fly-Client-IP`), not the proxy address.
- **Security headers:** applied in hardening `d17a252`. The CSP allows `blob:`
  textures and workers, Google Fonts, and the inline SW-kill script hash.
- **CORS:** driven by `ALLOWED_ORIGINS` from the environment.
- **Admin:** separate admin accounts with roles and permission sets, plus an audit
  log.

## Known architectural limitations (honest view)

- The single-process API and SQLite cap concurrent writes. That is fine for the
  current scale of tens of users. M1 (Postgres migration) was rejected by the
  owner, and the production app is one Machine with one volume, so it cannot scale
  out.
- Badges live in `localStorage` on the frontend. They are device-bound, not
  server-authoritative.
- `models.py.bak_before_pg` exists in `backend/src/`. It is a historical backup
  file and a candidate for cleanup, tracked in BUG_TRACKER as housekeeping.
- The question bank and user data share one SQLite file. Back them up together and
  restore them together.