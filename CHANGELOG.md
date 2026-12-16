# CHANGELOG.md

All notable changes to KwizBox are documented here, newest first.
Format based on [Keep a Changelog](https://keepachangelog.com/); the project
does not use semantic versioning yet (pre-1.0, unreleased).

> History before 2026-11-10 lives in the Git history (`git log`) and the
> append-only `project-log.md`. This changelog starts at project
> professionalization (relocation to the FILES drive plus governance system).

## [Unreleased]

### 2026-12-11: Rust backend production cutover

**Added**
- `backend-rust/` (Axum + SQLx): auth, quiz packs and submits with grading, curriculum manifest and topics, admin, challenges, duels, and security hardening. A differential harness compares against the Python oracle (13/13 matched).
- Dockerfile and `fly-rust.toml`: build the Rust image with the frontend, copy `backend/curriculum/output/nacca_manifest.json` plus `CURRICULUM_MANIFEST_PATH`, and serve SPA and media statics. This fixes `/curriculum/manifest` returning `{"subjects":[]}` on the Rust image.
- Production cutover to Rust on Fly (`jnb`, `/data` SQLite volume), latest release v9 (Rust v5 image).

**Verified**
- Live: `/health` 200, manifest 140,138/13, `/curriculum/topics` 200, user register/login/pack/submit (graded), and admin token/settings/dashboard/export/audit 200. Database counts matched the backup (no restore).
- v3 incident: the manifest was empty in the Rust image. Rolled back to Python v4, then fixed in v5 (documented in `docs/06-deployment/RUST_CUTOVER_RUNBOOK.md`).

**Note**
- `backend/` (FastAPI) remains for parity and differential tests and for rollback. The Python v4 image is the rollback target. No admin password is recorded.

### 2026-12-11: Question-bank content QA

**Fixed**
- Removed 92 `(alt N)` duplicate-option artifacts across 85 questions, replacing each with a plausible wrong distractor.
- Corrected answer keys for 449 (100−37), 242 (80−15) and 305 (5x−3=22); rebuilt the garbled explanations for 305 and 36945173.
- Replaced duplicate distractors in 234 (4/4.0) and 281 (1/2 versus 6/12).
- Replaced the `Alternative C` placeholder in 201.
- Converted 447, 451, and 671 from broken four-option True/False rows to proper two-option true_false questions (671 keeps its diagram).
- Retired 64 same-class duplicates across 43 groups, keeping the earliest id per group. The 32 probe fixtures were left intact.
- Releveled 15 out-of-scope items: 419/431/292/417 to B9, 429 to B7, 440/469 to S2, 463 to S1, 464/468/470/471/472 to S3, 433 to B8, and 422 to S1.
- Restored row 34's original `2/8` distractor after a false duplicate flag.

**Verified**
- 111 rows changed. 0 duplicate options. 0 semantic alt duplicates. Backend pytest 19/19. An API smoke test confirms the three true_false rows pack with two options.
- Active bank: 7,922 rows / 7,858 active (MCQ 7,761 / image 80 / true-false 17).
- Production seed rebuilt to **7,826** active questions after adding inactive-row filtering to `scripts/build_production_seed.py`.

**Note**
- `backend/trivia.db` is gitignored. These edits are in the working bank, not committed. The local seed was rebuilt to 7,826, and production deploy is still pending.

### 2026-11-14: Fly.io production deployment

**Added**
- Live deployment at <https://kwizbox-gh.fly.dev> (Fly Machines, personal org, region `jnb`): one `shared-cpu-1x`/512 MB Machine with a 1 GB volume `kwizbox_data` at `/data` and SQLite at `/data/trivia.db`.
- `Dockerfile` (multi-stage: Node 20 Vite build, then Python 3.12 runtime with uvicorn on `0.0.0.0:8080`), `fly.toml`, `.dockerignore`, and `deploy/entrypoint.sh` (seed once, then start).
- `scripts/build_production_seed.py`: a sanitized questions-only seed from `backend/trivia.db`, with **7,890 questions** and no users, admins, sessions, audit logs, school codes, progress, or BUG-018 probe rows. `deploy/trivia-seed.db` is generated, gitignored, and baked into the image.
- `backend/src/middleware.py` (`FlyClientIPMiddleware`) plus 3 regression tests: it trusts Fly's validated `Fly-Client-IP` and `X-Forwarded-Proto`, so rate limits and `last_ip` are per client.
- `backend/tests/test_middleware.py`.

**Changed**
- `frontend/.env.production` is now `VITE_API_URL=` (same origin). The retired Fly URL is gone from production bundles.
- The curriculum manifest resolves relative to `backend/curriculum/output/` and is copied into the image.
- `serve_frontend()` cache-busts every built JS and CSS asset (regex, not two hard-coded filenames). CSP includes the inline service-worker-kill script hash.
- The deployment guide was rewritten for Fly (secrets, volume, seed, redeploy, backups, rollback, and the one-Machine/SQLite constraint).

**Fixed**
- BUG-024 (shared rate-limit bucket behind the Fly proxy), BUG-025 (empty manifest in the container), and BUG-026 (dead cache-busting plus a CSP-blocked inline script).
- BUG-027 (the admin UI token was dropped by the API client: login returned 200 but every admin request was unauthenticated). `request()` now sends the Bearer header when a token is supplied, and CSV export uses an authenticated Blob download.

**Verified (public)**
- Health 200. Admin login 200 (`super_admin`). Dashboard shows 7,890 questions and 0 registered users at first boot. Policies and admin return 200. Manifest has 13 subjects.
- Routes 13/13, guest 5/5, smoke-auth 30/30, full API e2e 37/37, register UI 15/15, duel WebSocket 13/13.
- Playwright: both mascots animate in full colour. No CSP or font errors.
- Machine restart: the volume persisted (26 test users / 7,890 questions), with no re-seed and health 200.

**Notes**
- Deployment tests created 26 test users and 5 games. Cleanup is pending owner approval plus an md5-verified backup. Nothing is deleted automatically.
- Manual deploys only. There is no GitHub deploy workflow and no `FLY_API_TOKEN`.

### 2026-11-13: Offline practice (device-local packs and local grading)

**Added**
- `POST /quiz/offline-pack` (`backend/src/routes/quiz.py`): returns a practice pack **including** `answer_index` and `explanation` so the device can grade with no network. It uses the same filters as `/quiz/pack` (shared `_pool_ids`), supports optional cookie or Bearer auth, and has a 20/min rate limit. It creates no `QuizSession`, writes no progress, and marks no questions seen. `daily: true` is refused with HTTP 400 so live daily-challenge answers cannot be downloaded ahead of time.
- `OfflineQuestionOut` schema (`backend/src/schemas.py`), the documented exception to REQ-QUIZ-002. `/quiz/pack` still omits both fields.
- An offline practice card on `/choose-quiz`: save up to 12 questions for the selected class, subject, and topic, see the saved pack summary, start it, or remove it. The online and offline state is tracked live, and the normal Start button is disabled offline.
- `/quiz?offline=true`: loads the saved pack from IndexedDB (`kwizbox-offline-practice` / `packs` / `active`, with a `kwizbox_offline_practice_pack` localStorage fallback), grades locally with the server's base, speed, and streak rules, and makes no quiz, auth, duel, or challenge requests. Question diagrams are cached in Cache Storage (`kwizbox-offline-media`) and read back as object URLs.
- An Offline Summary with a device-only banner and no badge, XP, or leaderboard writes. The leaderboard action is hidden, and there is a "Practise again" route.
- `docs/adr/0003-offline-practice-answer-keys.md` records the answer-key exception, the no-side-effect rules, and the web reload caveat.

**Verified**
- Backend `tests/test_question_types.py` 8/8. The new offline test asserts the key is returned, `/quiz/pack` still hides it, there are no session or seen rows, and `daily` returns 400.
- `frontend/tests/offlinePractice.test.js` 4/4, and the production build passes.
- `frontend/tests/e2e-offline.mjs` 19/19: download, then `context.setOffline(true)`, then play the whole pack, then Summary, with zero quiz or auth API calls offline.
- Full regression: **11/11 suites green** (backend 8/8, offline unit 4/4, build OK, routes 13/13, offline e2e 19/19, register 15/15, guest 5/5, engagement 18/18, mascot/share 18/18, duel 13/13, full API 37/37). Evidence is in `docs/05-testing/TEST_RESULTS.md`.

### 2026-11-13: Restore `models/` and `scripts/`, documentation sync

**Restored** (owner decision; keeps the unrelated `.agents/skills` removals)
- `models/`, the 3D mascot source library: 4 masters, 10 clip GLBs, 12 preview renders, `manifest.json`, a README, and the Blender helper scripts (26 MB).
- `scripts/`, the question parsers, generators, importers, and vetting data (2.4 MB).
- `models/manifest.json` now verifies 26/26 assets against the committed files. The four masters keep `source_md5` and `source_bytes` for their original exports, and all four match `frontend/public/assets/mascots-v2/animated/` byte for byte.

**Security (BUG-017)**
- Removed the legacy hardcoded `admin` password from eight `backend/curriculum/` scripts. They now use `admin_auth.admin_token()` with `KWIZBOX_ADMIN_USERNAME` and `KWIZBOX_ADMIN_PASSWORD` (or `ADMIN_PASSWORD` for `push_questions.py`) and fail clearly when unset.
- Removed the plaintext test-credential tables from `docs/APP_DOCUMENTATION.md` and `docs/UPGRADE_PLAN_AVATAR_CHALLENGE.md`.

**Docs synced to the current architecture**
- `README.md`, `docs/README.md`, and `docs/00-getting-started.md`: cookie auth, the same-origin Vite proxy plus `/ws`, `ADMIN_PASSWORD`, `npm run dev -- --port 5174`, live duel files and endpoints, and the restored `models/` and `scripts/` paths.
- API and APP docs: cookie-first auth conventions. The production base URL is marked undecided (M2 rejected) instead of pointing at the retired Fly URL.
- Deployment guides: a required `ADMIN_PASSWORD`, a cookie-safe dev proxy, and a warning that `.env.production` still needs a real backend URL before M3 and M4.

### 2026-11-11 through 2026-11-12: Engagement upgrades (Groups A and B) plus a full end-to-end pass

**Added**
- The friend-challenge flow now works end to end (BUG-010 and BUG-011). Join fetches the deterministic question pack, Quiz plays it and submits server-authoritative scores, refresh recovery works through `?challenge=CODE`, there is a duplicate-submit guard, and challenges flip to `completed` with an explicit `db.flush()`.
- The progress payload includes an XP level (`backend/src/xp.py`, 10 levels), a weekly league (Bronze to Diamond), a 56-day activity calendar, weekly and monthly points, and a lifetime best streak. Quiz submit returns `best_streak`, `daily_streak`, and `lifetime_score`.
- Profile: an XP level bar, a league chip, and a streak heat-map. The avatar save is fixed with an explicit next-value PATCH, and new engagement badges appear (streak and day-streak, daily player, level 5 and 10).
- Leaderboard: a fifth **Schools** tab. Monthly points aggregate per `school_code` with a top player and player count (`GET /quiz/leaderboard/schools`).
- Summary: a server-computed Best-streak card plus a day-streak chip.
- Browser e2e suites: `e2e-engagement.mjs` (new), refreshed `e2e-register.mjs` and `e2e-guest.mjs` (cookie auth), environment-driven admin credentials in `full-e2e.mjs`, and the matching Playwright headless-shell build.

**Fixed**
- BUG-009: anonymous `/quiz/pack`, `/quiz/check`, `/quiz/submit`, and challenge compare no longer return 401. `optional_user` returns `None` when no session exists.
- BUG-012: the Playwright and browser version mismatch is unblocked.
- BUG-013: Profile crashed with "Rendered more hooks than during the previous render". The avatar state hooks now sit above the `!user` early return.
- Dev API calls use the same-origin Vite proxy (`VITE_API_URL=` empty), so the HttpOnly `Secure` session cookie is first-party and actually stored.

**Verified**: see `docs/05-testing/TEST_RESULTS.md` (2026-11-12). Backend pytest 4/4, production build OK, route smoke 13/13, UI register 15/15, guest 5/5, engagement 18/18, and API e2e 37/37.

### 2026-11-12: Engagement Group D, live duels (display-only WebSocket relay)

**Added**
- `GET /ws/duel/{code}` relay (`backend/src/routes/duel.py`): an in-memory room per challenge code carrying presence, per-question progress, score-so-far, and finish events. Scores never travel through the socket. Challenge submit stays server-authoritative. The account nickname comes from the HttpOnly session cookie, and guest names are sanitised. Numbers are clamped, messages are capped at 4 KB, rooms hold 32 players, and cleanup runs on disconnect.
- `frontend/src/duel.js`: a `useDuelRoom()` hook with a same-origin WebSocket URL, reconnect and backoff, and display state. The Vite `/ws` proxy handles cookie auth.
- The challenge lobby shows the live room, connected players, and avatars. Quiz shows a rival strip (`1/12 · N correct`, a mini progress bar, and `Finished`).
- ADR `docs/adr/0002-live-duel-relay.md` documents the display-only boundary, auth, the single-worker limitation, and verification.
- Tests: `backend/tests/test_duel_ws.py` (3) and `frontend/tests/e2e-duel.mjs` (two isolated browser contexts, 13 checks).

**Fixed**
- BUG-016: creating a challenge always failed with "Not signed in" because `Challenge.jsx` still required the removed client token. The cookie session is sufficient. The creator flow now works (`39EJQE` in the e2e).

**Verified**: duel e2e 13/13 and backend 7/7, plus regression: engagement 18/18, mascot/share 18/18, routes 13/13, register 15/15, and a passing build.

### 2026-11-12: Engagement Group C, mascot animation, 3D and 2D style, and a PNG share card

**Added**
- A mascot style picker on Profile (**3D** GLB and **2D** SVG), persisted per device in `kwiz_mascot_style`. A gender picker (Boy or Girl) saves to the account avatar and is reflected in both renderers.
- A PNG result card on Summary: a 1080×1350 canvas render with score, grade, accuracy bar, correct, streak, and mode tiles, plus a Ghana kente trim. **Save PNG** downloads it, and **Share Image** uses the Web Share API with a download fallback.
- `tests/e2e-mascot-share.mjs` (browser) and `tests/verify-mascot-clips.mjs` (clip resolver unit checks).

**Fixed**
- BUG-015: 3D mascots were T-posed outside walking. GLB clips are `idle_<Rig>`, `celebrate_<Rig>`, and `encourage_<Rig>`, while only `walk` is bare. Added tolerant `resolveClipName()` matching and exposed `data-anim`.
- BUG-014: Summary now restores `kwizbox_last_result` on refresh or direct navigation. The old render-phase `setState` fallback always showed "No results", and all hooks sit above the early return.

**Verified**: clip unit 9/9 and mascot/share e2e 18/18 (PNG 1080×1350), plus regression: engagement 18/18, routes 13/13, register 15/15, pytest 4/4, and a passing build.

### 2026-11-10: Project professionalization and relocation

**Added**
- A professional project home at `/media/stephen/FILES/My Projects/KwizBox` (full Git history migrated from `~/Desktop/KwizBoz Andriod`).
- A governance and documentation system: `AGENTS.md`, `PROJECT_STATUS.md`, `SESSION_HANDOFF.md`, `CONTRIBUTING.md`, `frontend/.env.example`, and the `docs/01` through `docs/07` documentation tree, including Architecture Decision Records (ADR-001 through ADR-005) and a traceability matrix.
- Pre-relocation loose work captured in commit `cf1d9be`: the Fly.io deploy workflow (`.github/workflows/fly-deploy.yml`), a Dockerfile tweak, `frontend/.env.production` pointing at the Fly backend, and promo and mascot test scripts (`promo-shots.mjs`, `record-mascots.mjs`).
- **PR #2 merged locally** (`40e155d`): 180 reviewed questions for B4–B9 added to `scripts/questions.json` (Math, Science, and Computing × 60; Easy 54, Medium 90, Hard 36).
- The live question bank grew from 7,710 to 7,890. The 180 questions were imported into `backend/trivia.db` through new `scripts/import_pr2_180.py` (idempotent, with a normalized-text duplicate guard). A pre-import backup was taken and its md5 recorded.
- A privacy remediation plan of record for BUG-007 (a tracked legacy database backup on public GitHub): a full history purge plus credential rotation. It is documented in `docs/02-architecture/SECURITY_ARCHITECTURE.md`, with execution deferred until push authorization.

**Changed**
- `README.md`: added the project organization map. Corrected stale facts. The question bank is 7,890 after PR #2, not 3,230, and run paths now point at the new repository home.
- `docs/README.md`: marked as a historical artifact. It describes the 200-question MVP era.
- `.gitignore`: excludes `backend/trivia.db.bak_*` so live-data snapshots are not committed accidentally (see BUG-007).
- Question counts were synchronized across `brain.md`, `CLAUDE.md`, and `docs/` (database schema, requirements, and traceability) to the verified post-import values.

**Fixed (repository)**
- Local `main` was mis-tracking `origin/mascot-3d-and-models`. It now correctly tracks `origin/main`.

**Fixed (CI)** on 2026-11-10, after the first-ever CI run failed:
- `ci.yml` secret scan: the gitleaks 8.18.0 download URL requested a nonexistent `linux_amd64` release asset (404). Corrected to `linux_x64`.
- `ci.yml` secret scan: checkout upgraded to `fetch-depth: 0`. The default shallow clone would have limited gitleaks to the latest commit instead of the full history (verified: a depth-1 scan covers 1 of 52 commits).
- `ci.yml` smoke: the backend exited at startup because the job set no `ADMIN_PASSWORD` and `seed_super_admin()` refuses to run without it. The job now sets a throwaway value. The smoke test only asserts that `/admin/token` rejects bad credentials, so no real credential is used.
- Result: CI run #2 is fully green (frontend build, backend smoke, and gitleaks).

**Security** on 2026-11-10: sensitive history purge (BUG-007, owner-approved).
- Executed the Option C history rewrite with `git-filter-repo` after a pre-flight scan expanded the scope from 1 to **5 paths**: the documented August database backup, two additional database copies under `_backup/`, and `backend_deploy.tar.gz` (50 MB), which contained a `backend/.env` **byte-identical to the live one**. The live `JWT_SECRET` had been public since about 2026-10-08 and was invisible to gitleaks inside the compressed archive.
- All 6 branches were rewritten and force-pushed (gh-pages kept its SHA, so its lineage stayed clean). Verified: 0 commits touch any purged path (locally and through the GitHub API), 63 commits were preserved, and the safety bundle was kept off-repo (md5-verified).
- **`JWT_SECRET` was rotated** in the live gitignored `backend/.env`. The old value invalidates any forged tokens. The backend was not deployed, so there was no user impact.
- Residue: `refs/pull/1/head` still pins old commits on GitHub. A paste-ready support request was written off-repo for the owner to submit (`/media/stephen/FILES/GitHub-support-request-20261110.md`).
- **All 4 admin passwords were reset** in a follow-up the same day. The live admin hashes were verified byte-identical to the leaked databases, backed up, and reset with bcrypt 4.0.1 (rounds 12). Credentials are stored off-repo.
- The stale live deployment was destroyed: the Fly app `kwizbox-still-bush-3080` (deployed 2026-11-04, running pre-relocation code with the leaked JWT secret) was found still live and destroyed through flyctl. No volumes, no data lost.

**Decisions** on 2026-11-10 (owner-confirmed 2026-11-11): the owner advanced the project.
- **M1 (Postgres migration) REJECTED**: no Postgres migration is planned, and the app stays on SQLite.
- **M2 (hosting and deployment) REJECTED**: no hosting deployment is planned (the workflow and configs were removed, and they remain recoverable from git history).
- **Release scope APPROVED**: the public web app plus Android (Capacitor) plus Play Store remain in scope. M3, M4, and M5 continue.

**Removed** on 2026-11-10: host platforms (owner: "delete the host platforms not working").
- `.github/workflows/fly-deploy.yml`: its only ever run failed at 14s (`FLY_API_TOKEN` was never configured, so nothing was ever deployed).
- **76 host-platform files** (all recoverable from git history): `fly.toml`, the root `Dockerfile`, `backend/Dockerfile`, `.dockerignore`, `railway.toml`, the root `.htaccess`, `_backup/php-backend/` (the dead InfinityFree platform, whose domain no longer resolves), `_backup/vercel.json`, `frontend/.env.production.bak_kwizbox`, and `frontend/.env.production.lan_bak`.
- Remote branches `gh-pages` (it served a stale pre-rename build through GitHub Pages) and `flyio-new-files` were deleted. Local copies were retained.

**Changed (deploy gating)**
- ~~`fly-deploy.yml`: deploy-on-push disabled; the workflow is manual-only~~. This was superseded the same day by full removal, as noted under Removed above.

**Fixed (dev)** on 2026-11-10, in the second working session:
- `backend/src/main.py`: CORS now allows the Vite dev origins (`http://localhost:5173`, `http://localhost:5174`) so the locally served frontend can call the API during development.
- `frontend/tests/e2e-guest.mjs`: re-query the guest-form selects after the form renders. The old script held a stale locator, which broke option selection.
- The dev environment was rebuilt in the new repository home (`backend/venv`, `frontend/node_modules`).

**Notes**
- `backend/trivia.db`, `backend/.env`, and `frontend/.env` were copied outside Git (gitignored by design, for live data and secrets) and verified by checksum.
- The old project location remains as a frozen snapshot. Nothing was deleted from it, and it contains PRE-PURGE history, so keep it private. The 2026-11-10 teardown removed only non-working host platforms: repository files are recoverable from git history, and the stale Fly app was destroyed with no data loss (no volumes).
- Push history: 9 commits fast-forwarded `9077758..e0366a9` (authorized), then `b2dd269` and `a3a32b2` (CI repair and deploy gate), then the 2026-11-10 owner-approved history rewrite (a force-push of all branches, the only force-push ever used), followed by subsequent normal pushes.
- **Commit SHAs**: every SHA quoted in pre-2026-11-10-purge documents refers to pre-rewrite history. The old-to-new map is kept locally (`.git/filter-repo/commit-map`) and in the off-repo safety bundle.