# KwizBox Rust backend — Phase 1

Phase 1 delivers the Rust process skeleton: configuration, SQLite access,
structured logging, HTTP hardening, health/readiness probes, graceful shutdown
and tests. It intentionally contains **no business routes yet**; the Python
backend remains the live implementation until a feature passes parity testing.

## Quick start

```bash
cd backend-rust
cp .env.example .env
# Set a long random JWT_SECRET before starting.
cargo run
```

Default: `0.0.0.0:8001` (`PORT` overrides; Fly sets `PORT=8080`).

```bash
curl -s localhost:8001/health
# {"status":"ok","service":"KwizBox"}

curl -s localhost:8001/ready
# {"status":"ready","service":"KwizBox"}
```

`/health` is the exact Python contract. `/ready` additionally checks SQLite
and returns HTTP 503 when the database is unavailable.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `JWT_SECRET` | required | Shared signing secret; no default is accepted |
| `PORT` | `8001` | TCP bind port |
| `DATABASE_URL` | `sqlite:///./trivia.db` | Existing SQLite database |
| `ALLOWED_ORIGINS` | Python allow-list | Comma-separated CORS origins |
| `REQUEST_TIMEOUT_SECS` | `15` | Total request timeout |
| `MAX_BODY_BYTES` | `2097152` | Request body limit |

## Hardening in this phase

- CORS allow-list with credentials (matches the Python configuration).
- Global request timeout and request body size limit.
- Security headers: CSP, HSTS, nosniff, frame denial, referrer policy,
  permissions policy, COOP, COEP.
- Structured `tracing` logs with an `RUST_LOG`/env filter.
- Graceful shutdown on SIGINT/SIGTERM; in-flight requests are allowed to finish.
- SQLite WAL and a 5-second busy timeout. Foreign-key enforcement is deliberately
  **off** until the legacy orphan cleanup is rehearsed (Phase 2); the current
  database contains historical sentinel/orphan rows.

## Tests and quality gates

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
cargo build --release
cargo audit
```

`tests/health.rs` covers the `/health` contract, `/ready`, JSON 404s and CORS
preflight.

## Deliberately not in Phase 1

Authentication, JWT issuance, quiz scoring, challenges, admin routes, WebSockets,
OpenAPI, static file hosting, migrations and the PostgreSQL compatibility path
are later phases. See
`docs/04-development/RUST_MIGRATION_INVESTIGATION.md` and
`docs/04-development/RUST_MIGRATION_TRACKER.md` for the phase plan and
acceptance criteria.

This scaffold is not a production replacement by itself. Rollback remains the
Python backend until Rust passes the full parity suite.