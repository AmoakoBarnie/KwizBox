# Technology stack

## Current implementation

| Layer | Components | Source |
| --- | --- | --- |
| Browser | React 18, React Router 7, Vite 6, Framer Motion and Three.js with React Three Fiber | [Package manifest](../../frontend/package.json) and [lockfile](../../frontend/package-lock.json) |
| Offline | Custom Vite plugin, service worker, Cache Storage and IndexedDB with a localStorage fallback for packs | [Shell design](SYSTEM_ARCHITECTURE.md#offline-shell) |
| Android | Capacitor 6 and the bundled web build | [Android project](../../frontend/android) |
| API | Rust, Axum, Tokio and SQLx | [Crate](../../backend-rust/Cargo.toml) and [toolchain](../../backend-rust/rust-toolchain.toml) |
| Persistence | SQLite in WAL mode on one mounted Fly volume | [Database schema](DATABASE_SCHEMA.md) |
| Delivery | Multi-stage Docker build and Fly Machines | [Dockerfile](../../backend-rust/Dockerfile) and [Fly configuration](../../fly-rust.toml) |
| Verification | Cargo, Node tests, Playwright, differential tests and dependency and secret scans | [CI workflow](../../.github/workflows/ci.yml) |

## Historical Python stack

The following selection notes describe the earlier FastAPI implementation. For current reference dependencies consult [requirements.txt](../../backend/requirements.txt).

| Technology | Version | Purpose | Why selected | Alternatives | Trade-offs accepted |
|---|---|---|---|---|---|
| Python + FastAPI | 0.115.0 | REST API framework | Fast development, automatic OpenAPI docs, async support, and Pydantic-native validation | Django REST, Flask, Node/Express | Fewer built-in batteries than Django. We had to build our own admin dashboard. |
| Uvicorn | 0.30.6 | ASGI server | The standard FastAPI server | Gunicorn with workers | Single process for development. The historical Python image used Uvicorn. |
| SQLAlchemy | 2.0.35 | ORM and database layer | Mature, and one codebase supports both SQLite and Postgres | Django ORM, raw SQL | Hand-rolled idempotent ALTER migrations instead of Alembic. Simpler, but less auditable. |
| Pydantic and pydantic-settings | 2.9.2 / 2.5.2 | Validation and configuration | Declarative schemas and environment-driven settings | marshmallow, dataclasses | None worth noting. |
| python-jose[cryptography] | 3.3.0 | JWT creation and validation | Lightweight JWT | PyJWT | None worth noting. |
| passlib and bcrypt | 1.7.4 / bcrypt pinned to 4.0.1 | Password hashing | Standard and proven | argon2 | bcrypt must stay at 4.0.1. Newer versions break passlib at import. We verified this on the host. |
| slowapi | 0.1.10 | Rate limiting | Rate limiting built for FastAPI | Limiting at the nginx level | Limits live in the app. A deploy proxy should still add its own limits. |
| psycopg2-binary and asyncpg | 2.9.13 / 0.30.0 | Postgres drivers | Needed for `DATABASE_URL=postgresql://` | — | Two drivers are present. The migration script uses one and the async runtime uses the other. |
| SQLite | standard library | Current database | Zero operations, one file, and a good fit for development and early live use | — | Write concurrency is capped. No migration is planned; M1 was rejected. |

## Maintenance implications

1. **bcrypt stays pinned.** Upgrading it means retesting the passlib import. See the bug tracker.
2. **SQLite is the database.** The Postgres driver and migration path remain in the repo, but M1 was rejected. There is no plan to move.
3. **The 3D pipeline needs the copy step.** Any mascot edit has to go through `models/` into `public/`, and the Meshopt decoder must be wired. See the [served assets](../../frontend/public/assets/mascots-v2/animated).
4. **The NTFS working copy is slower.** Builds and installs are slower than on native Linux. The owner accepted this in ADR-002. CI is unaffected.
