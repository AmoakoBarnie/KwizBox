# Technology stack

Part of `docs/02-architecture/`. For each technology: what it is, why it is here, what else we considered, and what it costs us over time. Versions come from `backend/requirements.txt` and `frontend/package.json`.

## Backend

| Technology | Version | Purpose | Why selected | Alternatives | Trade-offs accepted |
|---|---|---|---|---|---|
| Python + FastAPI | 0.115.0 | REST API framework | Fast development, automatic OpenAPI docs, async support, and Pydantic-native validation | Django REST, Flask, Node/Express | Fewer built-in batteries than Django. We had to build our own admin dashboard. |
| Uvicorn | 0.30.6 | ASGI server | The standard FastAPI server | Gunicorn with workers | Single process for development. Production runs Docker with Uvicorn. |
| SQLAlchemy | 2.0.35 | ORM and database layer | Mature, and one codebase supports both SQLite and Postgres | Django ORM, raw SQL | Hand-rolled idempotent ALTER migrations instead of Alembic. Simpler, but less auditable. |
| Pydantic and pydantic-settings | 2.9.2 / 2.5.2 | Validation and configuration | Declarative schemas and environment-driven settings | marshmallow, dataclasses | None worth noting. |
| python-jose[cryptography] | 3.3.0 | JWT creation and validation | Lightweight JWT | PyJWT | None worth noting. |
| passlib and bcrypt | 1.7.4 / bcrypt pinned to 4.0.1 | Password hashing | Standard and proven | argon2 | bcrypt must stay at 4.0.1. Newer versions break passlib at import. We verified this on the host. |
| slowapi | 0.1.10 | Rate limiting | Rate limiting built for FastAPI | Limiting at the nginx level | Limits live in the app. A deploy proxy should still add its own limits. |
| psycopg2-binary and asyncpg | 2.9.13 / 0.30.0 | Postgres drivers | Needed for `DATABASE_URL=postgresql://` | — | Two drivers are present. The migration script uses one and the async runtime uses the other. |
| SQLite | standard library | Current database | Zero operations, one file, and a good fit for development and early live use | — | Write concurrency is capped. No migration is planned; M1 was rejected. |

## Frontend

| Technology | Version | Purpose | Why selected | Alternatives | Trade-offs accepted |
|---|---|---|---|---|---|
| React | 18.3.1 | UI framework | The largest ecosystem, team familiarity, and a deep hiring pool | Vue, Svelte | Bundle size. Vite code splitting keeps it manageable. |
| Vite | 5.4.8 | Build tool and dev server | Fast hot reload, simple config, and a first-class PWA plugin | CRA, webpack, Next.js | SPA only, with no SSR or SEO. Fine for an app, not for a content site. |
| vite-plugin-pwa | 0.20.5 | PWA support: installable shell and offline caching | Matches the low-connectivity target | A custom service worker, or Workbox directly | The service worker is disabled for now. Offline practice works through IndexedDB while the app stays open. |
| React Router | 6.26.2 | Routing | Declarative and standard | TanStack Router | None worth noting. |
| framer-motion | 13.1.0 | Animation and transitions | Springs, gestures, and layout animations | CSS only, GSAP | JavaScript-driven motion needs explicit reduced-motion guards. The CSS `no-motion` class does not stop it. Recorded in `LESSONS_LEARNED`. |
| three, @react-three/fiber, and drei | 0.169 / 8.17 / 9.114 | 3D mascots | Real 3D characters instead of sprites or GIFs | Sprite sheets, Lottie, video | The bundle is heavy. Meshopt-compressed GLBs need the `MeshoptDecoder`. Clip-name mismatches fail silently, so the animation contract is load-bearing. |
| react-confetti | 6.4.0 | Results celebration | A simple win animation | Custom canvas | None worth noting. |
| Capacitor | 6.2.2 | Android wrapper | Reuses the web build as a native app | React Native, a Kotlin rewrite, a pure PWA | The WebView has a performance ceiling. Play Store submission still needs compliance work. |
| Playwright | 1.64.0 (dev) | End-to-end and scripted tests | Browser automation for the test scripts | Cypress, Puppeteer | A development-only dependency. CI runs Node directly. |

## Infrastructure

| Technology | Purpose | Why | Alternatives | Trade-offs |
|---|---|---|---|---|
| Docker (multi-stage) | Backend packaging | Reproducible deploys, reusing the hardened Dockerfile | Bare-metal deploys | Image maintenance. |
| GitHub Actions | CI and deploy | `ci.yml` runs build, smoke tests, and gitleaks | GitLab CI, local scripts | None worth noting. |
| gitleaks in CI | Secret scanning | Stops credential leaks in history | trufflehog | None worth noting. |

## Maintenance implications

1. **bcrypt stays pinned.** Upgrading it means retesting the passlib import. See the bug tracker.
2. **SQLite is the database.** The Postgres driver and migration path remain in the repo, but M1 was rejected. There is no plan to move.
3. **The 3D pipeline needs the copy step.** Any mascot edit has to go through `models/` into `public/`, and the Meshopt decoder must be wired. See `models/README.md` and `LESSONS_LEARNED`.
4. **The NTFS working copy is slower.** Builds and installs are slower than on native Linux. The owner accepted this in ADR-002. CI is unaffected.