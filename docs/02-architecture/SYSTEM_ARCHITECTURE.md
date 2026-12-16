# SYSTEM_ARCHITECTURE.md

Part of `docs/02-architecture/`. The as-built architecture, checked against the code on 2026-11-14. Update this document whenever the architecture changes, and write an ADR first if the change is significant.

M1, the Postgres migration, was rejected by the owner. M2, hosting, reopened on 2026-11-14 and is live on Fly.io. The app stays on SQLite. Android through Capacitor remains the post-launch native platform.

## Overview

A two-tier client-server application. A static frontend talks to a stateless REST API, and an Android wrapper reuses the same frontend.

```
                ┌────────────────────────────────────────────┐
                │                  Clients                   │
                │  Browser (PWA)      Android (Capacitor)    │
                │  React 18 + Vite    same code, WebView     │
                │  React Router 6, framer-motion              │
                │  Three.js/R3F 3D mascots                   │
                └───────────────┬────────────────────────────┘
                                │ HTTPS, JSON (fetch client src/api.js)
                                │ Auth: HttpOnly cookie, optional Bearer
                                ▼
                ┌────────────────────────────────────────────┐
                │            FastAPI backend (:8001)          │
                │  src/routes/: auth, quiz, admin,            │
                │    curriculum, challenge (52 endpoints)     │
                │  src/: models (13), auth, schemas,          │
                │    scoring, mastery, periods, progress,     │
                │    question_types, rate_limit, seed_admin   │
                │  middleware: CORS (ALLOWED_ORIGINS),        │
                │    rate limiting (slowapi), security        │
                │    headers, proxy headers                   │
                └───────┬──────────────────┬─────────────────┘
                        │                  │
                        ▼                  ▼
                      ┌──────────────┐   ┌────────────────────┐
                      │ SQLite       │   │ Static /media      │
                      │ trivia.db    │   │ (question SVGs)    │
                      │ (dev/live)   │   └────────────────────┘
                      └──────────────┘
```

## Frontend (`frontend/`)

- A React 18 SPA built with Vite and served as a PWA through `vite-plugin-pwa`. The service worker is disabled for now, so offline practice works through IndexedDB while the app stays open.
- Pages in `frontend/src/pages/`: Landing (login, signup, guest), ChooseQuiz, Challenge, Quiz, Summary, Leaderboard, Profile, Admin, Settings, plus the policy pages PrivacyPolicy, TermsAndConditions, and CookiePolicy.
- Components in `frontend/src/components/`: the 3D mascot system (`Mascot3D`, `WalkingMascot`, `SHSMascot`, `HeroStage`), theme and sound toggles, a Kente frame, an animated background, and confetti.
- State lives in `AuthContext` (`auth.jsx`). The session is an HttpOnly cookie, validated on mount; JavaScript never reads the token. Cookie auth landed in hardening commit `d17a252`.
- The API client is `src/api.js`, a fetch wrapper whose base URL comes from `VITE_API_URL`.
- The design system is `src/styles.css`: dark and light themes, Ghana-flag accents, glassmorphism, and a night-sky background.

## Backend (`backend/src/`)

- A FastAPI application with modular routers: `routes/auth.py`, `routes/quiz.py`, `routes/admin.py`, `routes/curriculum.py`, and `routes/challenge.py`.
- Domain modules: `models.py` with 13 SQLAlchemy models, `auth.py` for JWT and passlib/bcrypt, `schemas.py` and `schemas_admin.py` for Pydantic, plus `scoring.py`, `mastery.py`, `periods.py`, `progress.py`, `question_types.py`, `rate_limit.py`, `seed_admin.py`, and `database.py` for the engine and idempotent SQLite ALTER migrations.
- Static media is served under `/media/questions/` with 10 SVG diagrams.
- When built, the app also serves PWA files such as `manifest.webmanifest`, `sw.js`, and Workbox assets.

## Database

- Today: SQLite. Development uses `backend/trivia.db`; production uses `/data/trivia.db` on the Fly volume `kwizbox_data`. There are 13 tables and 7,922 curated questions, plus live users and sessions. The question bank and user data share one file.
- Target: none. The Postgres and Supabase migration (M1) was rejected by the owner. The schema is documented in `DATABASE_SCHEMA.md`.

## Data flow, core quiz loop

1. The client requests a pack with `POST /quiz/pack`, passing class, subject, and topic filters.
2. The backend selects questions, excluding seen ones for registered users and using a daily seed for daily mode. It returns options without `answer_index` or `explanation`.
3. The client answers, and `POST /quiz/check` grades immediately and returns feedback.
4. `POST /quiz/submit` grades the whole session server-side. It persists the `QuizSession`, updates the user aggregates, `SubjectProgress`, `TopicProgress`, and the weekly and monthly `LeaderboardPeriod` buckets.
5. Leaderboards and progress are read back with `GET /quiz/leaderboard` and `GET /quiz/progress`.

## Deployment topology, as built on 2026-11-14

- **Platform:** Fly.io Machines, app `kwizbox-gh` at <https://kwizbox-gh.fly.dev>, region `jnb`.
- **Backend:** one `shared-cpu-1x` with 512 MB. The multi-stage Docker image builds from `node:20-alpine` and runs on `python:3.12-slim`. Uvicorn listens on `0.0.0.0:8080`, and FastAPI serves the same-origin Vite build from `/app/frontend/dist`. A health check hits `/health` every 30 seconds.
- **Database:** SQLite at `/data/trivia.db` on the 1 GB volume `kwizbox_data`. The image carries a sanitized questions-only seed. `deploy/entrypoint.sh` installs it only when the volume database is absent.
- **Secrets:** Fly secrets only (`JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_FULLNAME`, `DATABASE_URL`), never `fly.toml` or Git.
- **Frontend:** a same-origin web build plus the Android Capacitor wrapper. The native build must set `VITE_API_URL=https://kwizbox-gh.fly.dev`.
- **One Machine only.** A Fly volume attaches to one Machine, so horizontal scaling would need the Postgres migration first. That migration was rejected.
- **Dev tunnels:** the `cloudflared` configs remain for local-exposure testing. They are historical and not part of production.

## Cross-cutting concerns

- **Auth:** HttpOnly cookie auth as the default, with JWT Bearer support for clients that need it. Guests get short-lived tokens and are excluded from leaderboards by design.
- **Rate limiting:** slowapi on sensitive endpoints in `rate_limit.py`. In production, `FlyClientIPMiddleware` uses the real client IP from Fly's edge (`Fly-Client-IP`) instead of the proxy address.
- **Security headers:** applied in hardening commit `d17a252`. The CSP allows `blob:` textures and workers, Google Fonts, and the inline script hash that kills the service worker.
- **CORS:** driven by the `ALLOWED_ORIGINS` environment variable.
- **Admin:** separate admin accounts with roles and permission sets, plus an audit log.

## Known architectural limitations

- A single-process API with SQLite caps concurrent writes. That is fine at the current scale of tens of users. The production app is one Machine with one volume, so it cannot scale out. M1 was rejected.
- Badges live in `localStorage` on the client. They are device-bound, not server-authoritative.
- `models.py.bak_before_pg` still exists in `backend/src/`. It is a historical backup and a candidate for cleanup, tracked in the bug tracker as housekeeping.
- The question bank and user data share one SQLite file, so back them up and restore them together.