# KwizBox project log

> Append-only record of what was asked, decided and shipped. Newest entries at
> the bottom. Git history and `CHANGELOG.md` hold the detailed diff.

## 2026-11-14 — Fly.io production launch

- Owner request: “Set me up on Fly.io and launch this project as an app in the
  stephen-amoako organization: https://fly.io/agent-ready.md”.
- Decision: use **Fly Machines** (not Sprites), a single Machine with a 1 GB
  persistent volume, SQLite (no Postgres migration), and a sanitized
  questions-only seed. All secrets via `fly secrets`; none in `fly.toml`/Git.
- Created app `kwizbox-gh` in the owner's Fly personal org (display name
  “Stephen Amoako”), region `jnb`, volume `kwizbox_data`.
- Added Dockerfile, fly.toml, .dockerignore, deploy/entrypoint.sh and
  scripts/build_production_seed.py; fixed BUG-024 (Fly client IP), BUG-025
  (manifest path) and BUG-026 (cache-busting + CSP hash).
- Deployed and verified publicly: health/admin/policies/manifest, routes
  13/13, guest 5/5, security smoke 30/30, full API 37/37, register UI 15/15,
  duel 13/13. Machine restart preserved the volume.
- Live URL: <https://kwizbox-gh.fly.dev>.
- Open: 26 test users created by verification need owner-approved cleanup
  (md5-verified backup first); M3 Capacitor APK can now target the public URL.

## 2026-12-13 — gameplay repairs and additional audit

- Owner requested live gameplay/bug discovery, then online fixes and documentation, then “Ok check for other bugs”.
- Earlier repair commit `a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7` is on `fix/gameplay-audit-2026-12-13` in draft PR #4. BUG-028–034 have source changes; BUG-035 remains open. Main was not merged or deployed.
- Second-pass live browser observed a homepage React error when WebGL creation failed, reproduced once on reload, and direct `/quiz` / `/admin` JSON 404s.
- Recorded BUG-036–051 as open and reopened BUG-026 for the Rust recovery-script regression. Source-only and isolated evidence is labeled separately from live observations; production path exploitation and response-header verification remain untested.
- Ran prior repair Node helper/offline tests: 7 passed, 0 failed. Confirmed existing GitHub CI run 49100148040: frontend build, Python smoke and gitleaks passed. Gameplay browser and Rust integration acceptance remain open.
- Updated audit report, bug tracker, append-only test evidence, changelog, project status, session handoff and architecture notices. Created dated brain.md because the referenced file was absent at the reviewed commit; no old memory was reconstructed.
- This follow-up changes documentation only. No application repair, merge, deployment, production account creation, score submission, database write or security exploitation occurred.
