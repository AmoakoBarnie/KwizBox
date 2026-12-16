# Dependency register

Part of `docs/04-development/`. Why each dependency exists, and the rules for changing it. Versions come from the lockstep files, checked on 2026-11-10.

## Backend: `backend/requirements.txt` (Python)

| Dependency | Version | Why it exists | Change rule |
|---|---|---|---|
| fastapi | 0.115.0 | API framework | Minor bumps are fine; test `/docs` after major bumps |
| uvicorn[standard] | 0.30.6 | ASGI server | No special rule |
| sqlalchemy | 2.0.35 | ORM (SQLite + Postgres) | Verify against both backends until M1 is done |
| pydantic | 2.9.2 | Validation | FastAPI-coupled; bump together with fastapi |
| pydantic-settings | 2.5.2 | Env config | No special rule |
| python-jose[cryptography] | 3.3.0 | JWT | Cryptography changes affect token compatibility |
| passlib | 1.7.4 | Password hashing framework | Do not upgrade past its pairing with bcrypt |
| bcrypt | 4.0.1 (pinned) | Hash backend | Never bump blindly: newer bcrypt breaks passlib at import, verified on this host. If upgrading, move `auth.py` off passlib first, then test login with an existing hash |
| python-multipart | 0.0.12 | Form and file parsing | No special rule |
| psycopg2-binary | 2.9.13 | Postgres driver (migration and sync paths) | Needed when `DATABASE_URL` is a postgres URL |
| slowapi | 0.1.10 | Rate limiting | Check limits still apply after an upgrade |
| asyncpg | 0.30.0 | Async Postgres driver | Pair with SQLAlchemy async usage |

## Frontend: `frontend/package.json` (npm, lockfile present)

| Dependency | Version | Why it exists | Change rule |
|---|---|---|---|
| react / react-dom | 18.3.1 | UI runtime | Major bumps need a coordinated migration and an ADR |
| react-router-dom | 6.26.2 | Routing | v7 is a major migration; an ADR is required |
| vite | 5.4.8 (dev) | Build and dev server | Bump with a vite-plugin-pwa compatibility check |
| @vitejs/plugin-react | 4.3.1 (dev) | JSX transform | Pair with vite |
| vite-plugin-pwa | 0.20.5 (dev) | PWA and service worker | Service worker cache strategy changes affect offline behavior; test `offlinePractice.test.js` |
| framer-motion | 13.1.0 | Animation | Reduced-motion guards are required for new usage |
| three | 0.169.0 | 3D engine | GLB and meshopt compatibility; test mascot rendering (`mascot-render-check.mjs`) |
| @react-three/fiber | 8.17.10 | React renderer for three | Pair with the three version |
| @react-three/drei | 9.114.3 | 3D helpers (loaders) | MeshoptDecoder wiring must survive |
| react-confetti | 6.4.0 | Results celebration | No special rule |
| @capacitor/core, cli, android | 6.2.2 | Android wrapper | Android build and WebView matrix changes; rebuild the APK after a bump |
| playwright | 1.64.0 (dev) | Browser test scripts | Test-only; keep the scripts compatible |

## Infrastructure dependencies

| Item | Version or state | Notes |
|---|---|---|
| Docker multi-stage | `Dockerfile` at the repo root | Builds the Vite app and the Python runtime for Fly. |
| Fly.io app | `kwizbox-gh.fly.dev` | Live since 2026-11-14. One Machine plus a 1 GB volume, deployed with `flyctl`. |
| Fly volume | `kwizbox_data`, 1 GB in `jnb` | SQLite at `/data/trivia.db`, with scheduled snapshots. |
| Supabase project | none in use | M1, the Postgres migration, was rejected. The connection string is not a blocker. |
| GitHub Actions CI | `ci.yml` | Node 20 and Python 3.11. |

## Rules

1. Every dependency addition, removal or upgrade gets a CHANGELOG entry, an update to this register, and a run of the relevant tests.
2. The lockfile (`frontend/package-lock.json`) is committed. Use `npm ci` rather than `npm install` in CI and in fresh setups.
3. Security advisories: take patch bumps as soon as they are safe, and document in BUG_TRACKER if a fix is blocked, as with the bcrypt pin.