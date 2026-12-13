# DEPLOYMENT_GUIDE.md

## M3 Android handoff — 2026-12-13

Use [M3_ANDROID_REBUILD.md](M3_ANDROID_REBUILD.md) for the bundled APK build,
first-release signing, future identity-preserving updates, artifact checks and
device matrix. No production APK has previously been distributed; this initial
candidate is versionCode 1 / versionName 1.0.0. The signed
`KwizBox_M3_Release_Candidate_1.0.0.apk` passed local build/package inspection;
device execution remains unverified after emulator installation failure. These source changes
are local only; this task excludes deployment and publication. Website builds
keep same-origin API paths. Rebuild and sync in Android mode before Gradle;
never point `server.url` at the API or copy web-mode output into the APK.
Release keystores and passwords must remain outside the repository/artifacts.

> Part of `docs/06-deployment/`. How KwizBox is deployed and operated.
> **Live:** <https://kwizbox-gh.fly.dev> (Fly.io, `jnb` / Johannesburg).
> This supersedes the 2026-11-10 hosting deferral: the owner explicitly
> requested a Fly.io deployment on 2026-11-14.

## Current production deployment

**Release v10 is live.** Fly completed the paired frontend/Rust deployment from
source `8fe10643` at **2026-12-13 12:14:18 UTC**. The
[release checkpoint](RELEASE_CHECKPOINT_2026-12-13.md) records the tested image
identities, successful real backup/restore, preserved database rows and schema,
15 public HTTP checks and the live nine-question guest journey. The additional
CI and dependency updates in [PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5)
are not included in that deployed image.

| Item | Value |
|---|---|
| Fly app | `kwizbox-gh` (personal org, display name "Stephen Amoako") |
| Public URL | <https://kwizbox-gh.fly.dev> |
| Region | `jnb` (Johannesburg — the closest Fly region to Ghana; there is no Lagos region) |
| Machine | 1 × `shared-cpu-1x`, 512 MB RAM |
| Persistent volume | `kwizbox_data`, 1 GB, mounted at `/data` |
| Database | SQLite at `/data/trivia.db` |
| Container port | `8080` (declared as `internal_port` in `fly-rust.toml`) |
| Image | Multi-stage `backend-rust/Dockerfile`: Vite build → Rust runtime |
| Frontend | Built same-origin and served by Axum from `/app/frontend/dist` |
| Admin | `/admin`; existing administrator accounts preserved on the mounted database |

**One Machine only.** SQLite lives on a single volume and Fly volumes cannot
be attached to two Machines. Do not scale this app to multiple Machines while
it uses SQLite. Migrating to Postgres is a prerequisite for horizontal scale.

## Deployment artifacts in the repo

| Path | Purpose |
|---|---|
| `backend-rust/Dockerfile` | Current paired frontend/Rust runtime and database-maintenance helper |
| `fly-rust.toml` | Current Rust deployment: app, region, port, volume, health check and VM size |
| `Dockerfile`, `fly.toml` | Historical Python image/configuration; not the release target for the attempt-dependent frontend |
| `.dockerignore` | Keeps secrets, dev DBs, venvs, `node_modules` and docs out of the image |
| `deploy/entrypoint.sh` | Historical Python startup: seeds an absent database, then starts uvicorn |
| `scripts/build_production_seed.py` | Historical Python questions-only seed builder |
| `deploy/trivia-seed.db` | Generated, gitignored Python seed; not copied or required by the current Rust image |

## Historical Python initial deployment — 2026-11-14

The secrets, seed and first-deployment procedure below describe the original
Python release. Current Rust releases preserve the mounted production database
and use [RUST_CUTOVER_RUNBOOK.md](RUST_CUTOVER_RUNBOOK.md). Empty-volume Rust
schema initialization does not provision questions or administrator accounts.

### Secrets and runtime configuration

Secrets are **only** in Fly (`fly secrets`), never in `fly.toml` or Git:

| Secret | Purpose |
|---|---|
| `JWT_SECRET` | Signs user/admin JWTs; rotating it invalidates all sessions |
| `ADMIN_USERNAME` | Seeded super-admin username (`Pblack`) |
| `ADMIN_PASSWORD` | Seeded super-admin password (set once; admin seeding is idempotent) |
| `ADMIN_FULLNAME` | Display name for the seeded admin |
| `DATABASE_URL` | `sqlite:////data/trivia.db` (four slashes = absolute path) |

Create/rotate them without writing values into a tracked file:

```bash
export PATH="$HOME/.fly/bin:$PATH"
flyctl secrets set --app kwizbox-gh --stage \
  JWT_SECRET="$(python3 -c 'import secrets;print(secrets.token_urlsafe(64))')" \
  ADMIN_USERNAME="Pblack" \
  ADMIN_PASSWORD="$(python3 -c 'import secrets;print(secrets.token_urlsafe(18))')" \
  ADMIN_FULLNAME="Stephen Amoako" \
  DATABASE_URL="sqlite:////data/trivia.db"
```

`flyctl secrets set` stages changes; the next `fly deploy` applies them. The
current production secrets were set on 2026-11-14. The admin password is not
stored in the repo; the owner holds it.

### Data: sanitized seed + persistent volume

The deployment never ships the development database. `build_production_seed.py`
copies the schema and question bank, then removes **everything else**:

- users, guest accounts, subjects/topics progress, seen-question history
- quiz sessions, challenges/challenge sessions, leaderboard periods
- admin accounts, audit logs, school codes
- the 32 probe questions created by the old BUG-018 test-isolation leak

It keeps **7,826 active questions** — inactive duplicates and the 32 probe
rows are excluded — and two safe system settings
(`maintenance_mode=false`, `max_class_level=B9`), resets per-question answer
counters, runs `PRAGMA integrity_check`, and writes `deploy/trivia-seed.db`.

At container start, `deploy/entrypoint.sh` copies the seed to `/data/trivia.db`
**only when the file is absent**. On every later boot the existing volume
database is used untouched. FastAPI then runs idempotent migrations and seeds
the super-admin if that username does not exist.

Regenerate the seed after changing the question bank:

```bash
cd "/media/stephen/FILES/My Projects/KwizBox"
python3 scripts/build_production_seed.py \
  --source backend/trivia.db \
  --output deploy/trivia-seed.db
```

The seed is gitignored. It is still included in the Docker build context
(`.dockerignore` explicitly does not exclude it).

### First-time deployment (completed 2026-11-14)

```bash
export PATH="$HOME/.fly/bin:$PATH"
cd "/media/stephen/FILES/My Projects/KwizBox"

flyctl auth login
flyctl apps create kwizbox-gh --org personal
flyctl volumes create kwizbox_data --region jnb --size 1 --app kwizbox-gh
# set the secrets (section above), then:
flyctl deploy --app kwizbox-gh --remote-only --ha=false
```

`fly.toml` uses `[deploy] strategy = "immediate"` because a rolling deploy
cannot attach one volume to two Machines. A deploy briefly replaces the single
Machine; the volume and database survive.

## Redeploying a release

**Current Rust release:** follow [RUST_CUTOVER_RUNBOOK.md](RUST_CUTOVER_RUNBOOK.md)
and the [verified release checkpoint](RELEASE_CHECKPOINT_2026-12-13.md). Use
`fly-rust.toml`, preserve the existing mounted database, and complete a
consistent production backup plus restored-copy rehearsal before rollout. The
historical default `fly.toml` selects the paired Python implementation; it is
not the deployment configuration for the attempt-dependent frontend.

The repaired `smoke-auth.mjs` is now **disposable loopback only**. It creates
synthetic accounts and exhausts rate-limit buckets, so it is no longer a public
release probe. Run the [CI validation sequence](../05-testing/RUST_CI_IMPLEMENTATION.md)
before release; its smoke has 37 checks against isolated Python/Rust services.
The earlier Fly Machines API access interruption was resolved through normal
authorized access before v10's successful backup and deployment. Its historical
failure is not a current deployment block. PR #5's dependency updates still
require a separate release with a fresh backup and acceptance record.

After an authorized rollout, start with read-only live health verification:

```bash
curl --fail --show-error --silent https://kwizbox-gh.fly.dev/health
curl --fail --show-error --silent https://kwizbox-gh.fly.dev/ready
```

Use the release runbook's controlled UI/account acceptance procedure. Historical
browser commands below can create test data and require an explicitly intended
live acceptance run:

```bash
node frontend/tests/route-smoke.mjs https://kwizbox-gh.fly.dev
node frontend/tests/e2e-guest.mjs https://kwizbox-gh.fly.dev
```

## Backups and recovery

Fly takes scheduled volume snapshots (5 retained). Create one manually before
any risky change:

```bash
flyctl volumes snapshots create <volume-id> --app kwizbox-gh
flyctl volumes list --app kwizbox-gh
flyctl volumes snapshots list <volume-id> --app kwizbox-gh
```

For a consistent SQLite backup, follow the current
[Rust backup/restore procedure](RUST_CUTOVER_RUNBOOK.md). The v10 image includes
`/app/kwizbox-db-maintenance`; it does not rely on Python being installed in the
runtime container. Use a distinct snapshot path, record and verify SHA-256,
download the completed snapshot privately, and rehearse restore into a separate
file. Verify a fresh snapshot through a disposable copy so WAL initialization
cannot alter the authoritative backup. The release checkpoint records this
procedure's successful execution against the actual pre-v10 database.

**Never delete or replace `/data/trivia.db` without the owner's explicit
approval and a verified backup.** The current Rust image does not reseed
questions, users or administrator accounts on an empty volume.

## Rollback

- **Application code:** use the paired image, matching configuration and
  rollback procedure in [RUST_CUTOVER_RUNBOOK.md](RUST_CUTOVER_RUNBOOK.md).
  The release checkpoint records the preceding v9 image. Preserve the existing
  Machine, volume and newer user writes.
- **Database:** restore a verified snapshot only when the data recovery need
  justifies it and the owner has approved the resulting effect on newer writes.
  An additive attempts table alone does not require restoring an older database.
- Never roll back by force-pushing Git history; roll forward with a `fix:` commit.

## Local development

```bash
# Backend (port 8001) — ADMIN_PASSWORD is required
cd "/media/stephen/FILES/My Projects/KwizBox/backend"
ADMIN_PASSWORD='<choose-one>' ./venv/bin/python -m uvicorn src.main:app \
  --host 0.0.0.0 --port 8001

# Frontend (port 5174; Vite proxies API + WebSocket, keeping the cookie first-party)
cd "/media/stephen/FILES/My Projects/KwizBox/frontend"
npm run dev -- --port 5174 --strictPort
```

Production build (same-origin, served by the backend):

```bash
cd frontend
VITE_API_URL= npm run build
```

`frontend/.env.production` is intentionally empty (`VITE_API_URL=`), so a
normal `npm run build` is same-origin too. First-time environment setup:
`ENVIRONMENT_SETUP.md`.

## Post-deploy checklist (each release)

- [ ] `flyctl status` shows the Machine `started` and health check passing
- [ ] `GET /health` → `{"status":"ok","service":"KwizBox"}`
- [ ] `/admin` loads; admin login returns 200 and role `super_admin`
- [ ] Dashboard question count matches the verified pre-release production inventory; do not substitute a historical seed count
- [ ] `route-smoke.mjs` 13/13 against the public URL
- [ ] `e2e-guest.mjs` 5/5 against the public URL
- [ ] `kwizbox-ci-required` passed for the exact release source, including disposable auth smoke; never point the burst test at the public URL
- [ ] 3D mascots render in colour (CSP allows `blob:` textures + fonts)
- [ ] Restart the Machine and confirm data persists (volume is mounted)
- [ ] Record evidence in `docs/05-testing/TEST_RESULTS.md`
- [ ] No secrets in `fly.toml`, Git, or logs; gitleaks clean
- [ ] `CHANGELOG.md` and `PROJECT_STATUS.md` updated
