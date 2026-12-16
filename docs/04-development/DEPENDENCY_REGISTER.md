# Dependency register

<<<<<<< HEAD
Part of `docs/04-development/`. Why each dependency exists, and the rules for changing it. Versions come from the lockstep files as of 2026-11-10.

## Backend, `backend/requirements.txt` (Python)

| Dependency | Version | Why it exists | Change rule |
|---|---|---|---|
| fastapi | 0.115.0 | API framework | Minor bumps are fine. Test `/docs` after major bumps. |
| uvicorn[standard] | 0.30.6 | ASGI server | — |
| sqlalchemy | 2.0.35 | ORM for SQLite and Postgres | Check both backends whenever the schema changes. The Postgres path is not the production database, but the code still supports it. |
| pydantic | 2.9.2 | Validation | Tied to FastAPI. Bump it together with fastapi. |
| pydantic-settings | 2.5.2 | Environment configuration | — |
| python-jose[cryptography] | 3.3.0 | JWT | Cryptography changes can affect token compatibility. |
| passlib | 1.7.4 | Password hashing framework | Do not upgrade past its pairing with bcrypt. |
| bcrypt | 4.0.1, pinned | Hash backend | Never bump blindly. Newer bcrypt breaks passlib at import, verified on this host. If you upgrade, move `auth.py` off passlib first, then test login with an existing hash. |
| python-multipart | 0.0.12 | Form and file parsing | — |
| psycopg2-binary | 2.9.13 | Postgres driver for the migration and sync paths | Needed when `DATABASE_URL` is a postgres URL. |
| slowapi | 0.1.10 | Rate limiting | Check that limits still apply after an upgrade. |
| asyncpg | 0.30.0 | Async Postgres driver | Pair it with SQLAlchemy async usage. |

## Frontend, `frontend/package.json` (npm, with a lockfile)

| Dependency | Version | Why it exists | Change rule |
|---|---|---|---|
| react and react-dom | 18.3.1 | UI runtime | A major bump needs a coordinated migration and an ADR. |
| react-router-dom | 6.26.2 | Routing | v7 is a major migration and needs an ADR. |
| vite | 5.4.8 (dev) | Build tool and dev server | Check compatibility with `vite-plugin-pwa` when bumping. |
| @vitejs/plugin-react | 4.3.1 (dev) | JSX transform | Keep it paired with the Vite version. |
| vite-plugin-pwa | 0.20.5 (dev) | PWA and service worker | Cache-strategy changes affect offline behavior. Test `offlinePractice.test.js`. |
| framer-motion | 13.1.0 | Animation | New usage needs reduced-motion guards. |
| three | 0.169.0 | 3D engine | Check GLB and meshopt compatibility. Test mascot rendering with `mascot-render-check.mjs`. |
| @react-three/fiber | 8.17.10 | React renderer for three | Keep it paired with the three version. |
| @react-three/drei | 9.114.3 | 3D helpers such as loaders | The MeshoptDecoder wiring must survive. |
| react-confetti | 6.4.0 | Results celebration | — |
| @capacitor/core, cli, and android | 6.2.2 | Android wrapper | Android build and WebView matrix changes require an APK rebuild after a bump. |
| playwright | 1.64.0 (dev) | Browser test scripts | Test-only. Keep the scripts compatible. |
=======
Part of `docs/04-development/`. Why each dependency exists, and the rules for
changing it. Versions come from the lockstep files, checked on 2026-11-10.

## Backend: `backend/requirements.txt` (Python)

| Dependency | Version | Why it exists | Change rule |
|---|---|---|---|
| fastapi | 0.115.0 | API framework | Minor bumps OK; test `/docs` after major bumps |
| uvicorn[standard] | 0.30.6 | ASGI server | No special rule |
| sqlalchemy | 2.0.35 | ORM (SQLite + Postgres) | Verify against BOTH backends until M1 done |
| pydantic | 2.9.2 | Validation | FastAPI-coupled; bump together with fastapi |
| pydantic-settings | 2.5.2 | Env config | No special rule |
| python-jose[cryptography] | 3.3.0 | JWT | Cryptography changes affect token compat |
| passlib | 1.7.4 | Password hashing framework | **Do not upgrade past pair with bcrypt** |
| **bcrypt** | **4.0.1 PINNED** | Hash backend | **NEVER bump blindly**: newer bcrypt breaks passlib at import (verified on this host); if upgrading, migrate auth.py off passlib first, then test login of an existing hash |
| python-multipart | 0.0.12 | Form/file parsing | No special rule |
| psycopg2-binary | 2.9.13 | Postgres driver (migration + sync paths) | Needed when DATABASE_URL is postgres:// |
| slowapi | 0.1.10 | Rate limiting | Check limits still apply after upgrade |
| asyncpg | 0.30.0 | Async Postgres driver | Pair with SQLAlchemy async usage |

## Frontend: `frontend/package.json` (npm, lockfile present)

| Dependency | Version | Why it exists | Change rule |
|---|---|---|---|
| react / react-dom | 18.3.1 | UI runtime | Major bumps = coordinated migration, ADR |
| react-router-dom | 6.26.2 | Routing | v7 is a major migration; ADR requires one |
| vite | 5.4.8 (dev) | Build + dev server | Bump with vite-plugin-pwa compatibility check |
| @vitejs/plugin-react | 4.3.1 (dev) | JSX transform | Pair with vite |
| vite-plugin-pwa | 0.20.5 (dev) | PWA + service worker | Service worker cache strategy changes affect offline behaviour; test `offlinePractice.test.js` |
| framer-motion | 13.1.0 | Animation | Reduced-motion guards required for new usage |
| three | 0.169.0 | 3D engine | GLB/meshopt compat; test mascot rendering (`mascot-render-check.mjs`) |
| @react-three/fiber | 8.17.10 | React renderer for three | Pair with three version |
| @react-three/drei | 9.114.3 | 3D helpers (loaders etc.) | MeshoptDecoder wiring must survive |
| react-confetti | 6.4.0 | Results celebration | No special rule |
| @capacitor/core, cli, android | 6.2.2 | Android wrapper | Android build + WebView matrix changes; rebuild APK after bump |
| playwright | 1.64.0 (dev) | Browser test scripts | Test-only; keep scripts compatible |
>>>>>>> docs/human-voice-b

## Infrastructure dependencies

| Item | Version or state | Notes |
|---|---|---|
| Docker multi-stage | `Dockerfile` at the repo root | Builds the Vite app and the Python runtime for Fly. |
| Fly.io app | `kwizbox-gh.fly.dev` | Live since 2026-11-14. One Machine plus a 1 GB volume, deployed with `flyctl`. |
| Fly volume | `kwizbox_data`, 1 GB in `jnb` | SQLite at `/data/trivia.db`, with scheduled snapshots. |
| Supabase project | none in use | M1, the Postgres migration, was rejected. The connection string is not a blocker. |
| GitHub Actions CI | `ci.yml` | Node 20 and Python 3.11. |

## Rules

<<<<<<< HEAD
1. Every addition, removal, or upgrade of a dependency needs a CHANGELOG entry, an update to this register, and a run of the relevant tests.
2. Commit the lockfile (`frontend/package-lock.json`). Use `npm ci`, not `npm install`, in CI and fresh setups.
3. For security advisories, prefer a patch bump immediately. If a fix is blocked, such as by the bcrypt pin, record it in BUG_TRACKER.
=======
1. Every dependency addition, removal or upgrade gets a CHANGELOG entry, an update
   to this register, and a run of the relevant tests.
2. The lockfile (`frontend/package-lock.json`) is committed. Use `npm ci` rather
   than `npm install` in CI and in fresh setups.
3. Security advisories: take patch bumps as soon as they are safe, and document in
   BUG_TRACKER if a fix is blocked, as with the bcrypt pin.
>>>>>>> docs/human-voice-b
