# KwizBox project log

> Append-only record of what was asked, decided, and shipped. Newest entries sit at the bottom. Git history and `CHANGELOG.md` carry the detailed diff.

## 2026-11-14 — Fly.io production launch

- Owner request: set up on Fly.io and launch this project as an app in the stephen-amoako organization, following `https://fly.io/agent-ready.md`.
- Decision: use **Fly Machines** (not Sprites), one Machine with a 1 GB persistent volume, SQLite (no Postgres migration), and a sanitized questions-only seed. All secrets go through `fly secrets`; none in `fly.toml` or Git.
- Created app `kwizbox-gh` in the owner's Fly personal org (display name “Stephen Amoako”), region `jnb`, volume `kwizbox_data`.
- Added `Dockerfile`, `fly.toml`, `.dockerignore`, `deploy/entrypoint.sh`, and `scripts/build_production_seed.py`. Fixed BUG-024 (Fly client IP), BUG-025 (manifest path), and BUG-026 (cache-busting plus CSP hash).
- Deployed and verified publicly: health, admin, policies, and manifest; routes 13/13; guest 5/5; security smoke 30/30; full API 37/37; register UI 15/15; duel 13/13. A machine restart preserved the volume.
- Live URL: <https://kwizbox-gh.fly.dev>
- Open: 26 test users created by verification still need owner-approved cleanup, with an md5-verified backup first. M3 Capacitor APK can now target the public URL.