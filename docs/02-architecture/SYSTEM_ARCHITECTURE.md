# SYSTEM_ARCHITECTURE.md

## 2026-12-13 — local M3 Android implementation

Android now packages its React/Vite shell at `https://localhost` and uses a
restricted native HTTP/WSS bridge for the compiled Rust API origin. The user's
HttpOnly session is in a private native cookie jar, encrypted with Android
Keystore on API 23+ and memory-only on API 22. Browser builds keep the same-origin
web cookie contract. There is no remote-document or hot-update architecture.

Public images use a separate anonymous native GET with exact origin/image-path
validation, no credentials or redirects, bounded bytes and MIME/decode checks.
This path does not require a deployed browser CORS grant. Browser cross-origin
downloads still use credential-free CORS fetch. Practice commits its active
pack only after validated media is staged in a generation-specific cache.
Cached blob images and the packaged shell support native offline use without a
service worker. Official scoring remains on Rust; offline results never sync
for credit. Debug has a separate `.debug` package.

The real WebSocket handshake now checks Origin and current cookie validity.
The relay remains guest-capable, display-only and single-process. Backend/CORS
source changes were not deployed. Decisions, commands and remaining gates:
[M3 guide](../06-deployment/M3_ANDROID_REBUILD.md) and
[ADR-010](../07-project-history/decisions/ADR-010-bundled-android-native-session.md).
Historical Python/Bearer descriptions below are not the current native design.

> **Current-state correction — 2026-12-13:** Production uses Rust/Axum/SQLx;
> Python remains the parity/rollback implementation. The browser uses HttpOnly
> sessions. PR #4 added immutable normal quiz attempts and repaired the audited
> page, account, scoring and static-serving defects, with Rust/browser tests;
> those changes are live in v10, from source `8fe10643`, since 2026-12-13
> 12:14:18 UTC. The [release checkpoint](../06-deployment/RELEASE_CHECKPOINT_2026-12-13.md)
> records backup, preservation and live acceptance evidence. The additional
> CI/security and dependency work in PR #5 is not deployed; it is described in
> [ADR-009](../07-project-history/decisions/ADR-009-rust-ci-security-gates.md).
> See [ADR-007](../07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md)
> and [current evidence](../05-testing/TEST_RESULTS.md). Web offline cold-start
> remains open (BUG-035); worker recovery is not app-shell caching. Older
> Python-era sections below are historical where they conflict with current code.


> Part of `docs/02-architecture/`. The **as-built** architecture, verified
> against the code 2026-11-14. Change this document whenever the architecture
> changes — via an ADR first if the change is significant. M1 (Postgres) was
> **rejected** by the owner; M2 (hosting) was reopened on 2026-11-14 and is
> now **live on Fly.io**. The app stays on SQLite. Android (Capacitor) remains
> the post-launch native platform.

## Overview

Two-tier client-server application with a static frontend talking to a
stateless REST API, plus an Android wrapper that reuses the same frontend.

```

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

                ## Frontend (`frontend/`)

## Frontend (`frontend/`)

- **React 18 SPA** built with Vite, served as a **PWA** (`vite-plugin-pwa`,
  service worker caches the app shell for offline startup).
- Pages (`frontend/src/pages/`): Landing (login/signup/guest), ChooseQuiz,
  Challenge, Quiz, Summary, Leaderboard, Profile, Admin, Settings, plus policy
  pages (PrivacyPolicy, TermsAndConditions, CookiePolicy).
- Components (`frontend/src/components/`): 3D mascot system (`Mascot3D`,
  `WalkingMascot`, `SHSMascot`, `HeroStage`), theme/sound toggles, Kente frame,
  animated background, confetti.
- State: `AuthContext` (`auth.jsx`) — JWT stored client-side, auto-validated on
  mount; cookie auth supported after hardening `d17a252`.
- API client: `src/api.js` (fetch wrapper; base URL from `VITE_API_URL`).
- Design system: `src/styles.css` (dark/light themes, Ghana-flag accents,
  glassmorphism, night-sky background).

## Backend (`backend/src/`)

- **FastAPI** application, modular routers: `routes/auth.py`, `routes/quiz.py`,
  `routes/admin.py`, `routes/curriculum.py`, `routes/challenge.py`.
- Domain modules: `models.py` (13 SQLAlchemy models), `auth.py` (JWT +
  passlib/bcrypt), `schemas.py` / `schemas_admin.py` (Pydantic), `scoring.py`,
  `mastery.py`, `periods.py`, `progress.py`, `question_types.py`,
  `rate_limit.py`, `seed_admin.py`, `database.py` (engine + idempotent
  SQLite ALTER migrations).
- Static media served under `/media/questions/` (10 SVG diagrams).
- Serves PWA files (`manifest.webmanifest`, `sw.js`, workbox) when built.

## Database

- **Today:** SQLite. Development: `backend/trivia.db`; production:
  `/data/trivia.db` on the Fly volume `kwizbox_data`. 13 tables, **7,890
  curated questions** plus live users/sessions. Live data + question bank in
  one file.
- **Target:** none — the Postgres/Supabase migration (M1) was rejected by the
  owner. The schema is documented in `DATABASE_SCHEMA.md`.

## Data flow — core quiz loop

1. Client requests a pack (`POST /quiz/pack`) with class/subject/topic filters.
2. Backend selects questions (excluding seen ones for registered users; daily
   seed for daily mode), returns options **without** `answer_index`/`explanation`.
3. Client answers; `POST /quiz/check` grades immediately and returns feedback.
4. `POST /quiz/submit` grades the full session server-side, persists
   `QuizSession`, updates `User` aggregates, `SubjectProgress`, `TopicProgress`,
   `LeaderboardPeriod` buckets (weekly/monthly).
5. Leaderboards/progress read back via `GET /quiz/leaderboard`, `/quiz/progress`.

## Deployment topology (as-built, 2026-11-14)

- **Platform:** Fly.io Machines, app `kwizbox-gh` at
  <https://kwizbox-gh.fly.dev>, region `jnb`.
- **Backend:** one `shared-cpu-1x`/512 MB Machine; multi-stage Docker image
  (`node:20-alpine` build → `python:3.12-slim` runtime); uvicorn on
  `0.0.0.0:8080`; FastAPI serves the same-origin Vite build from
  `/app/frontend/dist`. Health check `/health` every 30 s.
- **Database:** SQLite at `/data/trivia.db` on the 1 GB volume
  `kwizbox_data`. The image carries a sanitized questions-only seed;
  `deploy/entrypoint.sh` installs it only when the volume DB is absent.
- **Secrets:** Fly secrets only (`JWT_SECRET`, `ADMIN_USERNAME`,
  `ADMIN_PASSWORD`, `ADMIN_FULLNAME`, `DATABASE_URL`) — never `fly.toml`/Git.
- **Frontend:** same-origin web build plus the Android Capacitor wrapper; the
  native build must set `VITE_API_URL=https://kwizbox-gh.fly.dev`.
- **One Machine only:** a Fly volume attaches to one Machine, so horizontal
  scaling requires a Postgres migration first.
- **Dev tunnels:** `cloudflared` configs remain for local-exposure testing
  (historical; not part of production).

## Cross-cutting concerns

- **Auth:** JWT Bearer + cookie-based auth; guests get short-lived tokens and
  are excluded from leaderboards by design.
- **Rate limiting:** slowapi on sensitive endpoints (`rate_limit.py`); in
  production `FlyClientIPMiddleware` makes the key the real client IP from
  Fly's edge (`Fly-Client-IP`), not the proxy address.
- **Security headers:** applied in hardening `d17a252`; CSP allows `blob:`
  textures/workers, Google Fonts, and the inline SW-kill script hash.
- **CORS:** env-driven `ALLOWED_ORIGINS`.
- **Admin:** separate admin accounts with roles and permission sets; audit log.

## Known architectural limitations (honest view)

- Single-process API + SQLite caps concurrent writes; fine for current scale
  (tens of users). M1 (Postgres migration) was **rejected** by the owner; the
  production app is one Machine with one volume, so it cannot scale out.
- Badges live in `localStorage` (frontend) — device-bound, not server-authoritative.
- `models.py.bak_before_pg` exists in `backend/src/` — historical backup file;
  candidate for cleanup (tracked in BUG_TRACKER as housekeeping).
- Question bank and user data share one SQLite file: back up together, restore
  together.
