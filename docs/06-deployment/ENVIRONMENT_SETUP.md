# ENVIRONMENT_SETUP.md

> Part of `docs/06-deployment/`. Standing up a working KwizBox environment
> from a fresh clone of this repository.

## What a clone gives you (and what it doesn't)

`git clone` provides all tracked code and history. **It does not provide:**
`backend/trivia.db` (gitignored live data), `backend/.env`, `frontend/.env`
(secrets/local config), `backend/venv/`, `frontend/node_modules/` (regenerable).

If you are working from the canonical machine, the first two already exist in
the repo directory (copied and checksum-verified 2026-11-10). On a new machine
you must obtain a copy of `trivia.db` and create the `.env` files (values from
the owner — never commit them).

## Rust backend (current production implementation)

Install rustup and use the repository's `backend-rust/rust-toolchain.toml`
(Rust 1.100.1, rustfmt and clippy). From the repository root:

```bash
cd backend-rust
cargo build --locked --bin kwizbox-backend
JWT_SECRET='<development-only-secret>' DATABASE_URL=sqlite:///./trivia.db cargo run --locked --bin kwizbox-backend
```

Use a disposable development database or a reviewed sanitized seed. Startup
creates the schema for an empty database; a verified existing schema receives
the additive `quiz_attempts` migration. It does not populate a question bank.
The default port is 8001. Set `FRONTEND_DIST` to the built frontend directory
when testing page routes through Rust; `../frontend/dist` is correct when the
working directory is `backend-rust/`. This runtime does not use the Python
super-admin startup seeder described below.

`ACCESS_TOKEN_EXPIRE_MINUTES` is a duration in minutes. Its implicit default is
43,200 minutes (30 days); the Rust configuration converts this to seconds once.
The correction affects newly issued credentials, not the expiry already signed
into existing tokens. No credential rotation is part of this repair branch.

## Python backend (parity tests and rollback)

```bash
cd backend
python3 -m venv venv            # create fresh — NEVER copy a venv between machines/locations
./venv/bin/pip install --upgrade pip
./venv/bin/pip install -r requirements.txt
cp .env.example .env            # then set JWT_SECRET (required) and DATABASE_URL
ADMIN_PASSWORD='<choose-one>' ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001
```

`JWT_SECRET` and `ADMIN_PASSWORD` are both required — startup seeds the
super-admin and refuses to run without them.

Check: `curl http://localhost:8001/health` → `{"status":"ok","service":"KwizBox"}`.
On startup the app runs idempotent SQLite migrations and seeds the super-admin
account if missing.

## Frontend

```bash
cd frontend
npm ci                          # use ci (lockfile-exact), not install
npm run dev -- --port 5174 --strictPort
```

`.env.development` deliberately sets `VITE_API_URL=` **empty**, so requests are
same-origin and Vite proxies the API routes + `/ws` to `:8001`. That keeps the
HttpOnly session cookie first-party; calling `http://localhost:8001` directly
makes Chrome drop it. Open `http://localhost:5174` (not `127.0.0.1`).
Production web build: `npm run build` → `dist/`. The tracked
`.env.production` uses an empty `VITE_API_URL` so the built app calls its own
origin. A separate Android build needs its own reviewed API configuration.

Optional `VITE_PUBLIC_APP_URL` controls the destination in shared result text;
it defaults to `https://kwizbox-gh.fly.dev/`. This is a public sharing URL, not
the API base. Set it at build time only when the public application moves.

## Tests

The gameplay repair gates run against disposable data. From the repository root:

```bash
cd backend-rust
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --all-targets
cargo build --locked --bin kwizbox-backend
cd ../frontend
npm ci
node --test tests/*.test.js
npm run build
npx playwright install --with-deps chromium
node tests/run-gameplay-browser.mjs
node tests/e2e-rust-gameplay.mjs
```

The first browser runner starts its own local Vite instance with isolated API
fixtures. The second starts the built Rust binary against a new temporary
SQLite database and serves the actual `dist/`; it cannot be pointed at a
deployed application. Both close their servers after testing. The Rust browser
runner also requires Python 3 to create the temporary seed. Developers with a
separately installed Chromium may set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`;
CI uses Playwright's downloaded browser. The default Rust binary is
`backend-rust/target/debug/kwizbox-backend`, overridable with
`KWIZBOX_RUST_BINARY` for another local build location.

Historical Python smoke/legacy browser commands:

```bash
# backend unit
cd backend && ./venv/bin/python -m pytest tests/ -q
# browser scripts (backend must be running on :8001)
cd frontend && node tests/smoke-auth.mjs
cd frontend && node tests/route-smoke.mjs
```

## Android (optional; only for M3 / release work)

- Capacitor project in `frontend/android/` (`com.kwizbox.app`).
- Emulator: Android 11 AVD `kwizbox_a11` (TCG software mode — this host has
  no KVM; Android 14 WebView crashes under TCG).
- Builds via Gradle from `frontend/android/`.

## Host-specific notes (this machine)

- Repo lives on NTFS (`/media/stephen/FILES`) — installs are slower; git has
  `core.fileMode=false` + `core.untrackedCache=true` (already configured).
- Ports 8000 & 5173 are often taken by another project (MusicApp).
- `sqlite3` CLI absent — use `python3 -c "import sqlite3; …"`.

## Verification (prove the environment works)

1. `/health` returns ok.
2. `node frontend/tests/smoke-auth.mjs` passes.
3. `node frontend/tests/route-smoke.mjs` passes.
4. Record all three in `docs/05-testing/TEST_RESULTS.md`.
