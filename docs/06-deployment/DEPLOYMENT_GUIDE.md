# Deploying KwizBox

## Current production deployment

Use the [Rust runbook](RUST_CUTOVER_RUNBOOK.md) and [Fly configuration](../../fly-rust.toml). The table describes the intended topology. Confirm the running image, Machine and volume before a release. A merged pull request alone cannot establish the deployed version.

The [31 December SHS diagram release](RELEASE_2026-12-31_SHS_DIAGRAMS.md) records the on-host restore, the two installs and the live guest check. Confirm current runtime settings separately, including rewards, before reusing a configuration.

See the [29 December Phase 1 checks](../05-testing/PHASE_1_AUDIT.md#public-production-checks) for the public comparison and remaining private release evidence.

### Content and scheduling

- The configuration enables foreign-key enforcement and reviewed questions. Compare [stored, reviewed and playable inventories](../02-architecture/DATABASE_SCHEMA.md#reviewed-content) separately.
- Check that the deployed binary contains the intended reviewed batch. Verify the backup and rehearse restoration before any approved insert. The maintenance helper checks a named batch in read-only mode and rejects existing IDs. Verify Free Play, offline packs and Duel availability after installation.
- Check Daily eligibility separately. The checked-in configuration leaves `KWIZBOX_DAILY_ROTATION_START` unset. Confirm the runtime setting separately. For an approved activation, configure the same future UTC date before midnight and retain that date across releases. Check both sides of the boundary with an unchanged pool. See [selection rules](../../backend-rust/README.md#selecting-questions).

### Fly topology

| Item | Value |
|---|---|
| Fly app | `kwizbox-gh` (personal org, display name "Stephen Amoako") |
| Public URL | <https://kwizbox-gh.fly.dev> |
| Region | `jnb` (Johannesburg, recorded region) |
| Machine | 1 × `shared-cpu-1x`, 512 MB RAM |
| Persistent volume | `kwizbox_data`, 1 GB, mounted at `/data` |
| Database | SQLite at `/data/trivia.db` |
| Container port | `8080` (declared as `internal_port` in `fly-rust.toml`) |
| Image | Multi-stage `backend-rust/Dockerfile`: Vite build → Rust runtime |
| Frontend | Built same-origin and served by Axum from `/app/frontend/dist` |
| Admin | `/admin`; existing administrator accounts preserved on the mounted database |

**One Machine only.** SQLite lives on a single volume and Fly volumes cannot
be attached to two Machines. Do not scale this app to multiple Machines while
it uses SQLite. Revisit storage and process-local state before horizontal scaling.

## Deployment artifacts in the repo

| Path | Purpose |
|---|---|
| `backend-rust/Dockerfile` | Current paired frontend/Rust runtime and database-maintenance helper |
| `fly-rust.toml` | Rust app, port, volume, health check and VM size |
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
initial production secrets were set on 2026-11-14. The admin password is not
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

Run [CI](../../.github/workflows/ci.yml) for the exact release source. Keep `smoke-auth.mjs` on disposable loopback services because it creates accounts and consumes rate limits.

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

Confirm the current volume snapshot schedule and retention. Create a snapshot before
any risky change:

```bash
flyctl volumes snapshots create <volume-id> --app kwizbox-gh
flyctl volumes list --app kwizbox-gh
flyctl volumes snapshots list <volume-id> --app kwizbox-gh
```

For a consistent SQLite backup, follow the current
[Rust backup/restore procedure](RUST_CUTOVER_RUNBOOK.md). The Rust Dockerfile includes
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
  Capture the actual preceding image before each rollout. Preserve the existing
  Machine, volume and newer user writes.
- **Database:** restore a verified snapshot only when the data recovery need
  justifies it and the owner has approved the resulting effect on newer writes.
  An additive attempts table alone does not require restoring an older database.
- Never roll back by force-pushing Git history; roll forward with a `fix:` commit.

## Local development

Use the [Rust demo and frontend instructions](ENVIRONMENT_SETUP.md#local-demo). The production web build uses the same origin for API requests.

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
