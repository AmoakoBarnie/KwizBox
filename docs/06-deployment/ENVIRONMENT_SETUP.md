# Local development

Install rustup, Node.js 22.12 or newer, npm, Python 3 and curl. The [Rust toolchain](../../backend-rust/rust-toolchain.toml) pins Rust 1.100.1. Use a clean shell in the repository root for each terminal. The commands below assume Bash on Linux or macOS.

## Local demo

Run this block together in the first terminal. It builds both binaries, creates a fresh SQLite database in a new temporary directory and loads **12 Basic 6 English questions**. The maintenance command first checks for existing IDs, then creates a backup before inserting the batch. Leave the database URL and backup path as shown. Stop at any error.

```bash
cd backend-rust
cargo build --locked --bins
demo=$(mktemp -d)
export DATABASE_URL="sqlite://$demo/kwizbox.db"
export JWT_SECRET="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
export ENABLE_FOREIGN_KEYS=true
export FRONTEND_DIST=../frontend/dist
export STATIC_QUESTIONS_DIR=../backend/static/questions

tool=./target/debug/kwizbox-db-maintenance
batch=2026-12-25-b6-english-reviewed
"$tool" init "$DATABASE_URL"
"$tool" install-reviewed-authored "$DATABASE_URL?mode=ro" "$batch"
"$tool" install-reviewed-authored "$DATABASE_URL?mode=rw" "$batch" \
  --apply --backup "$demo/before.db"
KWIZBOX_REVIEWED_ONLY=1 ./target/debug/kwizbox-backend
```

The check should report 12 planned inserts, followed by 12 inserted rows. Rust starts on port 8001 by default. Leave the process running. From another terminal, check the service and the demo content.

```bash
curl -fsS http://localhost:8001/health
curl -fsS http://localhost:8001/ready
curl -fsS http://localhost:8001/quiz/challenge/subjects
```

Expect status `ok`, status `ready` and `{"B6":["English"]}`. Continue to the [frontend](#frontend). For an API-only check, this request should return 12 public questions.

```bash
curl -fsS -H 'Content-Type: application/json' \
  -d '{"class_level":"B6","subject":"English","practice_catalogue":true}' \
  http://localhost:8001/quiz/pack
```

Stop with Ctrl+C. To reuse the same temporary database in the same shell, repeat only the final server command. Each full run creates another temporary directory. Use synthetic accounts only. Close the shell when done so the exported demo settings do not affect other commands.

## Rust startup and data

Startup creates or verifies the [schema](../02-architecture/DATABASE_SCHEMA.md). It does not seed questions or administrators. A fresh clone contains the reviewed catalogue but no live database. You do not need production credentials or a copy of learner data.

Run the binary from `backend-rust/` so it can locate migrations. The demo sets asset paths relative to that directory. Build the frontend to test static serving and the web worker on port 8001. See [runtime settings](../../backend-rust/README.md#environment) for reviewed mode and Daily rotation.

## Python backend for reference tests

Use a separate shell and stop Rust first if both would use port 8001. Keep Python on a separate disposable database. For rollback, use a previously verified matching image and configuration.

```bash
cd backend
python3 -m venv venv            # create fresh — NEVER copy a venv between machines/locations
./venv/bin/pip install --upgrade pip
./venv/bin/pip install -r requirements.txt
cp -n .env.example .env         # edit local JWT_SECRET and DATABASE_URL before startup
ADMIN_PASSWORD='<choose-one>' ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001
```

`JWT_SECRET` and `ADMIN_PASSWORD` are both required — startup seeds the
super-admin and refuses to run without them.

Check: `curl http://localhost:8001/health` → `{"status":"ok","service":"KwizBox"}`.
On startup the app runs idempotent SQLite migrations and seeds the super-admin
account if missing.

## Try the 60-question batch

For a disposable pilot, follow the local demo above with `batch=2026-12-26-free-play-60` in place of the English batch. The dry run and installation should each report 60 rows. The demo database contains only the pilot. The older example request and duel availability expectations do not apply. In the app, open Free Play and choose BS4–BS6 and Mathematics, English or Science. To check the new client contract directly, use the following command.

```bash
curl -fsS -H 'Content-Type: application/json' \
  -d '{"class_level":"B4","subject":"Science","practice_catalogue":true,"mixed_formats":true}' \
  http://127.0.0.1:8001/quiz/pack
```

Expect six picture questions. Use `node tests/e2e-learning.mjs` from `frontend/` after building both applications to exercise all 60 with isolated data. Production installation is separate and follows the [backup and release procedure](RUST_CUTOVER_RUNBOOK.md).

## Try the 90-question batch

For an isolated demo follow the local demo above, replacing its batch with `batch=2026-12-27-interactive-90`. Use an empty database and a fresh backup path. Expect 90 inserts planned, then 90 vetted rows inserted. This example returns five questions of each type when only that batch is installed.

```bash
curl -fsS -H 'Content-Type: application/json' \
  -d '{"class_level":"B4","subject":"Science","practice_catalogue":true,"mixed_formats":true,"interactive_formats":true}' \
  http://127.0.0.1:8001/quiz/pack
```

After building both applications, run `node tests/e2e-learning.mjs` in `frontend/` to test both batches against disposable SQLite. For a later approved production release follow the [cutover runbook](RUST_CUTOVER_RUNBOOK.md). Deploy the paired build with reviewed mode enabled before seeding. Check for ID and text collisions and verify a restore first. Keep a separate pre-install backup. Confirm both formats through all nine class and subject combinations after seeding. Older reviewed builds lack the new catalogue, so they cannot serve these rows. Avoid rolling back a populated database or losing learner activity just to withdraw a batch.

## Try matching and diagrams

Follow the local demo with a fresh database and `batch=2026-12-27-visual-90`. Expect 90 planned and then 90 inserted rows. Keep the static question directory configured. Use the preceding pack example with `"pair_formats":true` added to the JSON. BS4 Science returns five matching and five diagram questions in this isolated fixture.

From `frontend/` after both builds, run `node tests/e2e-visual.mjs`. The test starts a separate Rust server with disposable SQLite, submits all 90 items, verifies every served SVG and exercises mobile practice. For production follow the [cutover runbook](RUST_CUTOVER_RUNBOOK.md) after release approval. Verify the backup and paired build first. Confirm 3,066 active reviewed questions only after installing this batch over the v56 inventory.

## Try reading comprehension

In the [local demo](#local-demo), use a fresh temporary database and replace the batch assignment with `batch=2026-12-27-reading-90`. Expect 90 planned and 90 inserted rows. After starting the server, request four complete passages.

```bash
curl -fsS http://localhost:8001/quiz/pack -H 'Content-Type: application/json' \
  -d '{"class_level":"B4","subject":"English","practice_catalogue":true,"reading_passages":true,"count":12}'
```

Each set of three questions should share its title and text with positions 1–3. The pack must omit the evidence and key. To exercise all three classes, build both Rust binaries and the frontend with an empty `VITE_API_URL`, install the browser test dependencies as below and run `node tests/e2e-reading.mjs` from `frontend`. The test starts its own temporary server and database. From the repository root run `python3 -m unittest scripts.tests.test_upgrade_four` to check the [review record](../05-testing/UPGRADE_4_REVIEW.json).

## Try mathematical calculations

Use a fresh temporary database in the [local demo](#local-demo). Set `batch=2026-12-28-calculations-120` before the maintenance steps. Expect 120 planned inserts and 120 installed rows. With the server running, request a standard calculation round.

```bash
curl -fsS http://localhost:8001/quiz/pack -H 'Content-Type: application/json' \
  -d '{"class_level":"B5","subject":"Mathematics","practice_catalogue":true,"calculations":true,"count":12}'
```

Check for empty options, two hints and a unit and format on every item. Run `python3 -m unittest scripts.tests.test_upgrade_five` from the repository root and `cargo test --locked --test calculations` in `backend-rust`. After building both binaries and the same-origin frontend and installing Chromium, run `node tests/e2e-calculations.mjs` from `frontend`. This creates a disposable database.

## Frontend

```bash
cd frontend
npm ci
npm run dev -- --port 5174 --strictPort
```

`.env.development` deliberately sets `VITE_API_URL=` **empty**, so requests are
same-origin and Vite proxies the API routes + `/ws` to `:8001`. That keeps the
HttpOnly session cookie first-party; calling `http://localhost:8001` directly
makes Chrome drop it. Open `http://localhost:5174` (not `127.0.0.1`).
Production web build: `npm run build` → `dist/`. The tracked
`.env.production` uses an empty `VITE_API_URL` so the built app calls its own
origin. A separate Android build needs its own reviewed API configuration.

Optional `VITE_PUBLIC_APP_URL` controls the destination in shared result text,
images and public link previews. It defaults to `https://kwizbox-gh.fly.dev/`.
If the application moves, supply the new public URL at build time. The host
must serve `/kwizbox-quiz-book.png` at its root. Keep API configuration separate.

## Tests

Run in a clean terminal from the repository root. Build before the Node tests because the service worker suite reads `dist/sw.js`.

```bash
cd backend-rust
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --all-targets
cargo build --locked --bin kwizbox-backend
cd ../frontend
npm ci
npm run build
node --test tests/*.test.js
npx playwright install chromium
node tests/run-gameplay-browser.mjs
node tests/e2e-rust-gameplay.mjs
node tests/e2e-offline-start.mjs
```

The first browser runner starts its own local Vite instance with isolated API
fixtures. The second starts the built Rust binary against a new temporary
SQLite database and serves the actual `dist/`; it cannot be pointed at a
deployed application. The third checks offline startup against a production build. The Rust browser
runner also requires Python 3 to create the temporary seed. Developers with a
separately installed Chromium may set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`;
CI uses Playwright's downloaded browser. The default Rust binary is
`backend-rust/target/debug/kwizbox-backend`, overridable with
`KWIZBOX_RUST_BINARY` for another local build location.

Run Python unit tests in a separate shell after setting up the reference backend.

```bash
cd backend
./venv/bin/python -m pytest tests/ -q
```

Keep auth smoke tests on disposable loopback services. They create accounts and exercise rate limits.

## Android (optional)

- Capacitor project in `frontend/android/` (`com.kwizbox.app`).
- Emulator: Android 11 AVD `kwizbox_a11` (TCG software mode — this host has
  no KVM; Android 14 WebView crashes under TCG).
- Builds via Gradle from `frontend/android/`.

## Private data for legacy tools

Use disposable copies outside the working tree. Legacy authoring and repair scripts that need SQLite expect `KWIZBOX_TOOL_DB` to point to an existing working copy. Some change it immediately. Review a script before invoking it.

The optional legacy PostgreSQL utility takes `KWIZBOX_MIGRATION_SOURCE` (an existing SQLite snapshot) and `KWIZBOX_MIGRATION_DSN` (a private destination connection string) from the process environment. It writes to the destination. Keep values in a private secret store and out of shell history, Git and logs. Running it is unnecessary for local setup or the current SQLite service.

## Public support contact

The About and policy pages default to the published KwizBox address. To change it for a build, set `VITE_SUPPORT_EMAIL` to a monitored public inbox. The Rust Dockerfile accepts the same build argument. Blank or invalid overrides retain the default. Vite exposes this value to visitors, so keep credentials and private addresses out of it.

Open About and the privacy, cookie and terms pages on the candidate build. Verify that each email link opens the intended address. Public release requires a working contact for privacy requests.
