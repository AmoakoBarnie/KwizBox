# ADR-004: Migrate SQLite to Postgres on Supabase

- **Date:** 2026-11-10 (decision pre-dates this session; recorded now)
- **Status:** Rejected by the owner on 2026-11-11. The app stays on SQLite. In deployment terms it is superseded by ADR-006, Fly Machines with a SQLite volume.

## 1. Context

The app runs on a single SQLite file, `backend/trivia.db`, holding both the question bank and live user data. The release path needs a networked database that handles concurrent writes safely: a public backend on Fly.io, Play Store scale, and concurrent users. A Supabase project already exists, `gfjcoowxijvmmkdwciwq` in Europe on the free tier, and a proven migration script exists, `migrate_sqlite_to_pg.py`, which was validated on 9,276 rows with 3 bug fixes.

## 2. Requirements

Preserve all data: 13 tables, 7,710 questions, 38 users and 141 sessions. Keep the SQLAlchemy code portable. Keep costs low. Make rollback possible.

## 3. Options considered

1. Keep SQLite, which is adequate for tens of users.
2. Managed Postgres on Supabase (chosen).
3. Other managed Postgres, such as Neon or Railway, or a self-hosted option.

## 4. Advantages and disadvantages

Option 1 costs no work, but it is single-writer and tied to one file on one host. There is no point-in-time recovery, and it fits Fly.io multi-region or multi-instance deploys poorly.

Option 2 is free tier, uses standard Postgres with no lock-in, and comes with pooling and backups. The project was already created and the migration script is proven. The disadvantages are free-tier connection and compute limits, one more vendor, and a migration that must be executed carefully.

Option 3 offers equivalent capability with more setup, and nothing was already provisioned.

## 5. Security implications

The connection URI is a secret. Keep it in `backend/.env` or Fly secrets, never in the repo. Use the direct port 5432 for the migration, because 6543 is the transaction pooler. Postgres on a public host raises exposure, so rely on Supabase's network controls, keep a strong database password, and never commit the URI.

## 6. Performance implications

Positive at scale: concurrent writes and real indexes over HTTP traffic. There is a slight latency added compared with a local file, which is acceptable for a web API.

## 7. Cost implications

Free tier now. Paid tier if limits are exceeded, around $25 per month. That is an acceptable scale-up.

## 8. Decision

Adopt Supabase Postgres as the production database through `migrate_sqlite_to_pg.py`, with a mandatory pre-migration backup of `trivia.db` and full row-count verification.

## 9. Justification

It unblocks the entire deployment milestone. The script is proven, and vendor risk is minimal because this is standard Postgres with a portable DSN.

## 10. Trade-offs accepted

An extra dependency on a third-party host, free-tier limits, and a migration downtime window. The window is brief and happens before launch, so there is zero user impact.

## 11. Consequences

`DATABASE_URL` becomes a required production secret. SQLite remains the local-dev default, and both backends must be tested for schema changes until the SQLite path is retired in M5. The backup story shifts to Supabase's managed backups plus the frozen SQLite snapshot.

## 12. Reversibility

High until the SQLite path is deleted. Rollback means repointing `DATABASE_URL` at the SQLite file, which stays intact and read-only until M5.

## 13. Review conditions

Reconsider if Supabase free-tier limits are hit early, if region latency to Ghana proves problematic, or if Play Store scale suggests dedicated compute.