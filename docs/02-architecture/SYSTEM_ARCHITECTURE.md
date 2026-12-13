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
> sessions. The [v11 release record](../06-deployment/RELEASE_2026-12-13_CI_SECURITY.md)
> identifies deployed source `291453e`, retaining PR #4's gameplay/auth repairs
> and adding PR #5's frontend dependency updates. The v10 checkpoint remains
> historical release evidence. BUG-035 is separate in owner-approved
> [draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6): head `9528557`
> passed all 11 jobs in run `49119053528`, including offline browser 9/9.
> The branch now reconciles current main `b003e811`, a documentation-only
> release-record update; require the PR's checks on the combined revision.
> BUG-035 merge/deployment remain unauthorized. V11 excludes this worker change.
> Older Python-era sections below are historical where they conflict with code.


> Part of `docs/02-architecture/`. The **as-built** architecture, verified
> against the code 2026-11-14. Change this document whenever the architecture
> changes — via an ADR first if the change is significant. M1 (Postgres) was
> **rejected** by the owner; M2 (hosting) was reopened on 2026-11-14 and is
> now **live on Fly.io**. The app stays on SQLite. Android (Capacitor) remains
> the post-launch native platform.

## BUG-035 candidate architecture — 2026-12-13

[ADR-010](../07-project-history/decisions/ADR-010-secure-offline-cold-start.md)
records the new source design and its acceptance limits. No dependency,
database schema or official scoring contract is changed. The initial isolated
review was unpushed; owner-approved publication is draft PR #6, first head
`544ac4c`. Implementation/test head `2c4cc788` passed all 11 CI jobs in run
`49118239870`, including 9/9 offline browser cases under the ready-state contract.
Merge/release and physical Android/iOS acceptance remain pending; merge and
deployment are unauthorized. This is not evidence of a new production release. Hosted
outcomes are recorded separately in [TEST_RESULTS.md](../05-testing/TEST_RESULTS.md).

| Boundary | Candidate behavior |
|---|---|
| Build | Local Vite plugin reads final written index/JS/CSS/favicon/manifest bytes; emits a versioned worker and SHA-256 fetch-integrity entries. No Workbox/PWA package is reintroduced. |
| Shell installation | Same-origin public resources only; credentials omitted; missing, redirected, opaque, error or integrity-mismatched resources fail the new installation. Partial shell writes are cleaned up. |
| Offline navigation | Known public SPA routes use the current version's index; query and fragment remain in the browser URL. Exact listed assets use that version's cache. `/admin`, unknown paths and API descendants do not receive an offline HTML fallback. |
| Account/API access | Shared API requests use `cache: 'no-store'` and bypass the worker. Offline startup exposes no cached identity; reconnection validates the HttpOnly cookie. |
| Practice | IndexedDB/localStorage pack and explicit `kwizbox-offline-media` remain separate; no official attempts, score uploads, background sync or leaderboard writes are introduced. |
| Updates | No forced reload, `skipWaiting` or `clients.claim`; a new worker waits for all old controlled tabs to close. Readiness requires complete cache contents. |
| Eviction repair | On startup/reconnect, an explicit worker message may refetch only missing pinned public entries, with a 30-second fetch abort budget. Concurrent checks coalesce; surviving entries remain on failure and readiness is rechecked. No general runtime cache or background queue. |
| Cleanup | Only old `kwizbox-shell-v1-*` caches and the exact old Workbox precache for this scope are removed. Saved packs/media and unrelated caches survive. |
| Server | Rust serves actual emitted index/worker/manifest bytes with security and no-store/revalidation headers; no script injection or timestamp rewriting. Static fallback supports GET/HEAD only and keeps API/containment guards. |
| Native/development | Capacitor uses its bundled shell; native and Vite development skip web worker registration. The retained Python static path is not the supported PWA-serving path for this candidate. |

The first online installation and a saved practice pack are prerequisites for
offline reopening. Browser storage eviction remains possible. Optional 3D
models and external typography are not shell downloads, so the existing 2D and
system-font fallbacks remain necessary.

Local Rust and actual-build HTTP checks passed; those results do not establish
browser-process cold-start or CSP execution. At the initial local checkpoint,
the new browser lifecycle/auth-race suites could not execute because Chromium
was unavailable and its download returned HTTP 403; Docker was unavailable too.
That local limitation is separate from subsequent hosted validation. See
[TEST_RESULTS.md](../05-testing/TEST_RESULTS.md) for current executed counts.

A server rollback alone does not evict an active cache-first worker. Any release
or rollback must keep compatible frontend/worker/Rust contracts and explicitly
validate connected, signed-out recovery before account revalidation. Preserve
downloaded packs and media; do not treat blanket cache deletion or worker
unregistration alone as a tested recovery procedure.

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

- **React 18 SPA** built with Vite. The BUG-035 candidate uses the local
  `build/offlineShellPlugin.js` and `src/service-worker.js` for public-shell
  caching; hosted browser acceptance passed on `2c4cc788`, with release pending.
- Pages (`frontend/src/pages/`): Landing (login/signup/guest), ChooseQuiz,
  Challenge, Quiz, Summary, Leaderboard, Profile, Admin, Settings, plus policy
  pages (PrivacyPolicy, TermsAndConditions, CookiePolicy).
- Components (`frontend/src/components/`): 3D mascot system (`Mascot3D`,
  `WalkingMascot`, `SHSMascot`, `HeroStage`), theme/sound toggles, Kente frame,
  animated background, confetti.
- State: `AuthContext` (`auth.jsx`) — user sessions use HttpOnly cookies; the
  browser does not store the user JWT in JavaScript. The candidate skips account
  validation while offline and revalidates on reconnect with stale-response
  guards, without restarting an active quiz.
- API client: `src/api.js` (fetch wrapper; base URL from `VITE_API_URL`;
  `cache: 'no-store'` for shared account/official quiz requests).
- Design system: `src/styles.css` (dark/light themes, Ghana-flag accents,
  glassmorphism, night-sky background).

## Retained Python backend (`backend/src/`; historical baseline)

- **FastAPI** application, modular routers: `routes/auth.py`, `routes/quiz.py`,
  `routes/admin.py`, `routes/curriculum.py`, `routes/challenge.py`.
- Domain modules: `models.py` (13 SQLAlchemy models), `auth.py` (JWT +
  passlib/bcrypt), `schemas.py` / `schemas_admin.py` (Pydantic), `scoring.py`,
  `mastery.py`, `periods.py`, `progress.py`, `question_types.py`,
  `rate_limit.py`, `seed_admin.py`, `database.py` (engine + idempotent
  SQLite ALTER migrations).
- Static media served under `/media/questions/` (10 SVG diagrams).
- Its historical static fallback retains worker-removal behavior. The BUG-035
  PWA candidate requires its matching Rust static server; Python is not a
  validated drop-in PWA deployment target.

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
- **Security headers:** current rendering permissions include `blob:`
  textures/workers and Google Fonts. BUG-035 removes the obsolete inline
  worker-removal hash from the candidate Rust CSP; all other directives remain.
  The deployed v10 policy is recorded separately in its release checkpoint.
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
