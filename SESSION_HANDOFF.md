# SESSION_HANDOFF

> Written so that a completely fresh AI agent, or developer, can continue this project without any previous conversation.
> Last updated: 2026-12-11 (question-bank content QA). The Fly.io production deployment has been live since 2026-11-14.

## Read first

`AGENTS.md`, then `PROJECT_STATUS.md`, then this file, then `brain.md`.

## Latest session (2026-12-11): question-bank content QA

- Working bank `backend/trivia.db` was corrected: 111 rows, made up of 85 `(alt N)` artifact rows across 92 slots, 6 math content rows, 9 math relevels, 5 science content rows, and 6 science relevels. Row 34 was restored to its original `2/8` distractor.
- Final bank: 7,922 rows / 7,858 active (MCQ 7,761 / image 80 / true-false 17).
- Dedupe: 64 same-class duplicates were retired across 43 groups, keeping the earliest id. The 32 probe fixtures were untouched. The production seed was rebuilt to 7,826.
- Verification: all patch entries were applied, with 0 duplicate options, 0 semantic alt duplicates, backend pytest 19/19, an API smoke test confirming the three true_false rows pack as two-option questions, and an active-only recomputation finding 0 same-class content duplicates.
- Docs were synced: README, PROJECT_STATUS, CHANGELOG, SESSION_HANDOFF, APP_DOCUMENTATION, DEPLOYMENT_GUIDE, and the seed builder.
- Important: `backend/trivia.db` is gitignored, so these fixes are not in git. The local seed was rebuilt to 7,826, and production deploy is still pending. The working branch `feat/rust-backend-migration` is 36 commits ahead of `origin/main` and is still unpushed.

## Owner's standing decisions (updated 2026-11-11, do not override without asking)

1. **Initialization report: APPROVED** (2026-11-10).
2. **Push to GitHub: DONE.** History was rewritten on 2026-11-10 (BUG-007 purge, owner instruction "remove password from public"), and all branches were force-pushed. Pre-purge SHAs are dead. The old-to-new map is `.git/filter-repo/commit-map` (local only). Do not force-push again without a new explicit reason.
3. **M1 (Postgres/Supabase migration): REJECTED** (recorded 2026-11-10, owner-confirmed 2026-11-11), and removed from scope. The app stays on SQLite. Do no migration work.
4. **M2 (hosting): REOPENED and DEPLOYED 2026-11-14.** The owner explicitly requested Fly.io hosting (`https://fly.io/agent-ready.md`), superseding the earlier deferral. The live app is `kwizbox-gh` at <https://kwizbox-gh.fly.dev> (personal org, region `jnb`, 1 GB volume, single Machine). The old app `kwizbox-still-bush-3080` remains destroyed. Never reuse it. Deployment is manual (`flyctl deploy`), with no GitHub deploy workflow and no `FLY_API_TOKEN`.
5. **Release scope: APPROVED**, covering the public web app, Android (Capacitor), and Play Store. M3–M5 continue.
6. **BUG-007: EXECUTED and CLOSED 2026-11-10** (history purge, JWT rotation, and admin-password reset, all done and verified). The remaining follow-up is for the owner to send the GitHub support request (paste-ready draft off-repo). Never re-publish the old history; the frozen `~/Desktop/KwizBoz Andriod` copy and the pre-purge bundle contain it.

## Latest session (2026-11-14): Fly.io production deployment

The owner asked to be set up on Fly.io and launch the project in the `stephen-amoako` organization, following `https://fly.io/agent-ready.md`. KwizBox is now live at **<https://kwizbox-gh.fly.dev>**.

**What was built**

1. `Dockerfile`, a multi-stage build: Node 20 builds the Vite app same-origin, then Python 3.12-slim installs `backend/requirements.txt` (bcrypt stays at `4.0.1`) and runs `uvicorn` on `0.0.0.0:8080`.
2. `fly.toml`: app `kwizbox-gh`, `primary_region = "jnb"`, `internal_port = 8080`, a single Machine (`shared-cpu-1x`, 512 MB), volume `kwizbox_data` at `/data`, an HTTP health check at `/health`, and `strategy = "immediate"` (one volume means one Machine).
3. `deploy/entrypoint.sh`: copies the sanitized seed to `/data/trivia.db` only when the volume database is missing, then starts uvicorn.
4. `scripts/build_production_seed.py`: builds a questions-only SQLite seed from `backend/trivia.db`, with **7,890 questions**, two safe settings, and no users, admins, sessions, audit logs, school codes, progress, or probe questions. `deploy/trivia-seed.db` is generated and gitignored, but it is included in the Docker build context.
5. `.dockerignore`: excludes secrets, dev databases, venvs, `node_modules`, and docs.

**Runtime configuration** is in Fly secrets only: `JWT_SECRET`, `ADMIN_USERNAME=Pblack`, `ADMIN_PASSWORD` (the owner holds it), `ADMIN_FULLNAME`, and `DATABASE_URL=sqlite:////data/trivia.db`. Nothing sensitive is in `fly.toml` or Git. The super-admin is seeded on first boot by `seed_super_admin()`. The password is not recorded in the repo.

**Deployment-time fixes**

- **BUG-024:** the Fly Proxy made every visitor share one rate-limit bucket. New `backend/src/middleware.py` trusts the edge-set `Fly-Client-IP` and `X-Forwarded-Proto` (validated), so rate limits and `last_ip` are per client.
- **BUG-025:** the curriculum manifest used an absolute development path (`/media/stephen/...`). It is now relative to the backend and copied into the image. The public manifest returns 13 subjects.
- **BUG-026:** asset cache-busting hard-coded two old filenames, and the injected service-worker-kill script was blocked by CSP. The backend now rewrites every built JS and CSS URL with `?v=...`, and CSP includes the script hash.

**Verified (public URL, 2026-11-14)**

- `/health` 200. Admin login 200 (`super_admin`). Dashboard: 7,890 questions and 0 registered users. Policies and `/admin` return 200. Manifest: 13 subjects.
- Routes **13/13**, guest journey **5/5**, security smoke **30/30**.
- Full API e2e was **35/37** on the first run. The only two failures were admin-credential checks because `KWIZBOX_ADMIN_PASSWORD` was not exported (admin login was independently verified as 200). Rerunning with the environment variable gives **37/37**.
- Playwright: both mascots animate (`walk`, two canvases) in full colour. The only console error is the expected 401 from `/auth/me` for a signed-out visitor.
- Machine restart: the volume persisted (3 test users and 7,890 questions before and after), with no re-seed, and health returned 200.

**State and caveats**

- Deployment verification created a few test users and guests in production. They are harmless. Deleting them needs owner approval and an md5-verified backup (see `PROJECT_STATUS.md` pending decisions).
- `frontend/.env.production` is now `VITE_API_URL=` (same origin). The old dead Fly URL is gone from the bundle.
- Local dev still runs on `:5174` / `:8001`. Production runs on `:8080` in the container.
- Deployment docs: `docs/06-deployment/DEPLOYMENT_GUIDE.md`. Evidence: `docs/05-testing/TEST_RESULTS.md` (2026-11-14 Fly section).

**Next exact actions**

1. The owner tests <https://kwizbox-gh.fly.dev> and supplies any UI feedback.
2. Admin UI: BUG-027 is fixed (the Bearer header was dropped, so every admin request after login returned 401) and was redeployed on 2026-11-14.
3. Decide whether to delete the small set of deployment test users (approval and backup required).
4. M3: rebuild the Capacitor APK against `https://kwizbox-gh.fly.dev`, setting `VITE_API_URL` explicitly for the native build.
5. Commit and push the deployment artifacts and documentation updates.

## Previous session (2026-11-13): offline practice

The owner selected **offline practice** as the next upgrade. It is implemented, committed, and verified by a full regression.

1. **Backend**: `POST /quiz/offline-pack` returns a practice pack **with** `answer_index` and `explanation` (the documented REQ-QUIZ-002 exception), reuses `_pool_ids`, is rate-limited to 20/min, and creates no session, seen, or progress rows. Daily challenge packs are refused with HTTP 400 so live answers cannot be downloaded ahead of play. `/quiz/pack` still hides both fields.
2. **Frontend**: an offline card on `/choose-quiz` (save up to 12 questions, start, remove, and a live online or offline state). `/quiz?offline=true` loads the saved pack from IndexedDB (`kwizbox-offline-practice`), grades locally, caches diagrams in `kwizbox-offline-media`, and makes no quiz, auth, or duel requests. Summary shows a device-only banner, skips badges and XP, hides the leaderboard action, and offers "Practise again".
3. **Tests**: backend 8/8 (including the new offline test), offline unit 4/4, production build OK, and offline browser e2e 19/19 (download, `setOffline(true)`, play the whole pack, Summary; zero quiz or auth API calls offline).
4. **Docs**: ADR `docs/adr/0003-offline-practice-answer-keys.md`. README, APP and API docs, CHANGELOG, PROJECT_STATUS, and this handoff were updated.
5. **Web caveat**: the PWA service worker is disabled, so an offline reload needs a connection. Native or Capacitor bundles include the app shell.

**How to run the dev stack**

- Backend (needs `ADMIN_PASSWORD`): from `backend/`, run `./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001`.
- Frontend: from `frontend/`, run `npm run dev -- --port 5174` (keep `VITE_API_URL=` empty in `.env.development` so cookies stay first-party).
- Node is only on PATH via `/home/stephen/.hermes/node/bin`.
- Restart the backend after route changes and Vite after `vite.config.js` changes. The `/ws` proxy must be active.

**Verification evidence**: `docs/05-testing/TEST_RESULTS.md`: the offline full regression (2026-11-13) is **11/11 suites green** (backend 8/8, offline unit 4/4, build OK, routes 13/13, offline e2e 19/19, register 15/15, guest 5/5, engagement 18/18, mascot/share 18/18, duel 13/13, full API 37/37). The previous post-restore full pass (9/9) is above it in the same file.

**Still open**

- ~~`frontend/.env.production` still targets the retired Fly URL~~: resolved 2026-11-14. It is now `VITE_API_URL=` for a same-origin production build.
- M3 (Android APK) waits for owner approval. The public backend is now `https://kwizbox-gh.fly.dev`. M1 (Postgres) remains rejected.

**Resolved earlier this session (2026-11-13)**

- The owner chose to restore `models/` and `scripts/` from before `e013937`. 70 files are back (26 MB plus 2.4 MB), and the unrelated `.agents/skills` deletions stay.
- BUG-017: hardcoded admin credentials were removed from eight `backend/curriculum/` scripts. They now read environment variables.
- Docs were synced: README, `docs/README.md`, `docs/00-getting-started.md`, API and APP docs, and deployment guides now describe cookie auth, the same-origin proxy plus `/ws`, `ADMIN_PASSWORD`, the live duel, and the restored paths.
- `models/manifest.json` now checksum-matches all 26 committed assets. The four masters keep `source_md5` and `source_bytes` for their original exports.

## Previous session (2026-11-12): engagement upgrades Groups A through D

`main` is at `e80a951` (pushed). All six owner-approved engagement upgrades are delivered.

1. **Group A (`dfb915b`)**: friend challenges work end to end.
2. **Group B (`175bbb0`, `92c9fa0`)**: XP, levels, and leagues, streak calendar, lifetime best streak, and the Schools leaderboard.
3. **Full E2E (`289d31b`, `1cc6599`)**: same-origin dev cookie auth, the Playwright headless shell, and the BUG-013 Profile hook-order fix.
4. **Group C (`3a3e087`)**: 3D mascot clips actually play, Profile 3D/2D and gender pickers, and a Summary PNG share card (`shareCard.js`, 1080×1350).
5. **Group D (`e80a951`)**: the live duel room `/ws/duel/{code}` (display-only; scores still go through challenge submit), the Challenge lobby and Quiz rival strip, and the BUG-016 challenge-creation fix.

## What the previous session accomplished

**Session goal:** professional initialization of KwizBox (relocation plus a governance system, with no app development), then, after the owner's five decisions, full QA, merge of PR #2, and a privacy-cleanup plan.

1. Audited about 6 project copies and identified `~/Desktop/KwizBoz Andriod` as the authoritative superset (4 commits ahead of GitHub plus 5 loose changes).
2. Cloned the full repo to `/media/stephen/FILES/My Projects/KwizBox`, re-pointed origin to `git@github.com:AmoakoBarnie/KwizBox.git`, fixed `main` tracking, copied the gitignored essentials (`backend/trivia.db` md5-verified as `510732c3...`, `backend/.env`, `frontend/.env`), committed the loose changes as `cf1d9be`, and set NTFS git mitigations. The old repo was left untouched.
3. Built the governance system (commit `70bbd75`): AGENTS, STATUS, HANDOFF, CHANGELOG, and CONTRIBUTING, the `docs/01`–`07` tree, ADR-001 through ADR-005, traceability, and `frontend/.env.example`. Stale README facts were corrected.
4. Ran the initialization audit (all files non-empty, no secrets in the new commits, old repo unchanged). The owner approved it.
5. **PR #2 QA** (`origin/manus/add-180-questions-546-725`): the 180 questions use a different JSON schema (`options` list plus `answer` letter), mapped to DB columns `option_a` through `option_d` plus `answer_index`. 180/180 were structurally valid, with consistent letters and indices, 0 intra-batch duplicates, and **0 of 180 already in the live DB** (normalized text against all 7,710). A 12-question sample review passed (correct answers, curriculum alignment, Ghanaian context).
6. **Merged PR #2** locally: `40e155d` (clean 'ort' merge, 3,241 insertions in `scripts/questions.json`; `main` had not touched the file since the branch point, so no conflicts were possible).
7. **Imported the 180 questions into the live DB** with new `scripts/import_pr2_180.py` (idempotent, normalized-text duplicate guard): a pre-import backup was taken first (`trivia.db.bak_20261110_110311_pre_pr2`, md5-verified), then 7,710 grew to **7,890** questions. All 180 were verified present, with a distribution of B4–B9 × 30 and Math/Science/Computing × 60. New row ids run 36948846–36949025 (the sequence was already far past the row count, which is harmless). A post-import spot check passed (options in order, answer_index 0 = "7,402").
8. **BUG-007 privacy finding and plan of record** (Option C, not executed): `backend/trivia.db.bak_20260819_081244` is tracked and public on GitHub, with 22 users (19 bcrypt password hashes, 1 security-answer hash, and school codes; **0 emails, phones, or full names**; the repo has 0 forks). The plan was to bundle the backup, run `git-filter-repo --path ... --invert-paths`, force-push all branches in one window, and rotate credentials. It is documented in `docs/02-architecture/SECURITY_ARCHITECTURE.md`, with a BUG_TRACKER entry BUG-007 and prevention in place (`.gitignore` excludes `backend/trivia.db.bak_*`).
9. Synced all documentation to the new state (counts, PR #2, BUG-007) and committed everything (import script and doc updates) as one commit.

### Continuation session (same day): push and CI repair

10. **Pushed to GitHub** after owner authorization: pre-flight showed *ahead 9 / behind 0* and no `.env` or DB files in the diff. The fast-forward was `9077758..e0366a9`. PR #2 was auto-marked **Merged** on GitHub (closed).
11. **Diagnosed the first-ever CI run's failure** (run `42805071620` on `e0366a9`): the frontend job passed, but two latent workflow bugs failed. First, the secret scan downloaded a nonexistent `linux_amd64` gitleaks asset (404; the real asset is `linux_x64`). Second, the smoke job set only `DATABASE_URL` and `JWT_SECRET`, so `seed_super_admin()` (which hard-exits without `ADMIN_PASSWORD`) killed the backend at startup and the 40-second health poll failed. Neither was a PR #2 regression: the workflows had never run before, and nothing reads `questions.json` at startup.
12. **Pre-verified locally, then fixed** (commit `b2dd269`): ran gitleaks 8.18.0 (sha256-verified binary) against the full 52-commit history and found **0 leaks**; proved that a depth-1 checkout would scan only 1 commit, so added `fetch-depth: 0`; fixed the asset name; and added a throwaway `ADMIN_PASSWORD` to the smoke environment (the smoke test only asserts that `/admin/token` rejects bad credentials, so no real credential is in CI).
13. **Gated Fly Deploy to manual-only** (commit `a3a32b2`) after its only ever run failed at 14s (`FLY_API_TOKEN` was never configured, and nothing was deployed) and the owner deferred hosting.
14. **Verified green**: CI run #2 (`42805908080` on `a3a32b2`) had all three jobs pass in 32 seconds, and the push of `a3a32b2` triggered no Fly Deploy run. All evidence is in `docs/05-testing/TEST_RESULTS.md`.

### Purge session (same day): BUG-007 execution and deploy removal

Owner instructions: "remove password from public" and "delete the deployment not working".

15. **Pre-flight scan expanded the scope from 1 to 5 paths**: a full-history name-only scan plus a large-blob listing found `_backup/backend/trivia.db` (users plus 4 admin hashes, 1,701 audit rows), a `_backup/` duplicate of the August backup, and `backend_deploy.tar.gz` (50 MB, committed 2026-10-08) containing a `backend/.env` **byte-identical to the live one**. The live `JWT_SECRET` had been public for about a month, and gitleaks could not see it because the tarball is a compressed binary. All other `.env*` blobs in history verified as templates or URL-only.
16. **Safety first**: took a full bundle of all refs (`KwizBox-pre-purge-20261110.bundle`, 85 MB, md5 `7f9f31d5e242430fe10f0f6479f553cd`, kept off-repo) plus an info file with pre-purge SHAs and the exposed-secret record. Deleted the Fly Deploy workflow (committed and pushed first, so `main` matched `origin` and filter-repo's safety fetch would not prompt).
17. **Rewrote all 6 branches** with `git-filter-repo v2.47.0 --sensitive-data-removal --invert-paths` over the 5 paths. 63 commits were preserved. Verified locally: 0 commits touch any purged path, all 3 sensitive blobs are unreachable, and the live `trivia.db` and `.env` are untouched on disk.
18. **Force-pushed all branches** (owner-approved rewrite). New heads: `main` `5d906a1`, `feature/question-types-tf-image` `2d7fd7b`, `flyio-new-files` `d29729a`, `gh-pages` `4ee8059` (unchanged, clean lineage), `manus/add-180-questions-546-725` `d23a339`, and `mascot-3d-and-models` `1d61b55`. The GitHub API confirms 0 commits on the purged path.
19. **Rotated the live `JWT_SECRET`** in the gitignored `backend/.env` (the old value is recorded only in the off-repo info file). There was no user impact because nothing was deployed.
20. **Verified and documented the residue**: `refs/pull/2/head` is clean (404 on the purged paths), but `refs/pull/1/head` (`8ec1f3a`) still pins the old lineage. The database backup and tarball remain downloadable at old SHAs (raw HTTP 200 verified at `8c0dd77`). A GitHub Support request is needed (draft below) or repo deletion plus recreation.

### Continuation session (same day): admin reset and host-platform teardown

Owner instructions: "1 yes 2 unchanged 3 delete the host platforms not working".

21. **Support request: APPROVED** ("1 yes"). A paste-ready draft was written off-repo at `/media/stephen/FILES/GitHub-support-request-20261110.md` (submit at https://support.github.com/request; only the owner can submit it).
22. **Admin passwords RESET** (owner confirmed "unchanged", so all 4 were compromised): verified all 4 live admin hashes were byte-identical to the leaked initial-commit DB (`mod1`/`qm1` also matched the August backup), backed up the DB first (`trivia.db.bak_20261110_114608_pre_admin_reset`, md5 `07ae3e4669ab1d7b808f88d83c1e9a22`), reset all 4 accounts to one new strong password (bcrypt 4.0.1, rounds 12), and verified with `bcrypt.checkpw` against the on-disk DB. Credentials are stored off-repo at `/media/stephen/FILES/KwizBox-admin-credentials-20261110.txt`.
23. **Host platforms torn down**: the Fly app `kwizbox-still-bush-3080` was discovered **still live** (deployed 2026-11-04, running pre-relocation code with the leaked JWT secret, actively exploitable) and **destroyed** via flyctl (URL verified dead; no volumes, no data lost). 76 host-platform files were removed from the repo (fly.toml, both Dockerfiles, .dockerignore, railway.toml, .htaccess, `_backup/php-backend/`, the dead InfinityFree platform whose domain no longer resolves, Vercel configs, and stale env backups). Remote `gh-pages` (stale Pages site) and `flyio-new-files` branches were deleted, with local copies retained. All are recoverable from git history. Docs were synced the same day.

### Second working session (2026-11-10, separate from this conversation)

24. A separate session worked on the repo from about 11:57 to 13:28 after this session was interrupted mid-docs-sync. It recorded the owner's **M1/M2 rejections** and **release-scope approval** in PROJECT_STATUS and CHANGELOG; rebuilt the dev environment (`backend/venv`, `frontend/node_modules`); opened CORS for the Vite dev ports in `backend/src/main.py`; fixed a stale-locator bug in `frontend/tests/e2e-guest.mjs`; and wrote 5 debug scripts (`frontend/debug-*.mjs`) investigating a **guest-form submit bug** (the form fills correctly, submit fails, outcome unrecorded). The owner confirmed all those decisions on 2026-11-11 ("Yes: all final"). A leftover `fly-builder-*` suspended app remains on the Fly account (harmless infrastructure).

### This session (2026-11-11)

25. The entry protocol was executed (the full read-first chain plus git state). The interrupted commit (teardown plus docs) and the second session's uncommitted work were found. All documentation was reconciled to the confirmed decisions, and the teardown plus docs and the dev fixes were committed as separate commits and pushed. CI was verified green, and the dead GitHub Pages site was re-checked.

### This session (2026-11-11, continued): e2e attempt and concurrent-agent incident

26. The owner requested end-to-end testing. The owner's **Hermes** desktop agent (session `local-2302862...`, also yesterday's "second session") was found working the repo concurrently. The owner said "run parallel and check on each other." Hermes executed a mass purge (08:52–08:57, 4 batches: venv and node_modules plus both DB backups, then `_backup models scripts`, then root docs including brain, CLAUDE, README, and SESSION_HANDOFF, then `.agents .hermes .vite`). It then re-ran the purge at 09:01–09:21 after the first restore. It also broke the host system Python's fastapi with a system-wide `pip3.12 --break-system-packages --force-reinstall`. The owner confirmed the purge was an intended cleanup that "shouldn't affect the important files listed in the master prompt", but the scope overstepped. The working tree was restored to `89cbee7` twice (`git restore .`). The DB backup was regenerated (`trivia.db.bak_20261111_091514_pre_e2e`, md5 `c22ca0788cae366550f7ab3fbbb54952`), the venv was rebuilt properly (fastapi 0.115.0, bcrypt 4.0.1), and the backend was up on 8001. The audit verdict (owner-requested, against the master-prompt file "Master P") is that Hermes is **NOT** master-prompt compliant: it deletes memory and governance files, records nothing, commits nothing, exceeds approved scope, and damages the host Python (BUG-008). Full evidence is in TEST_RESULTS.md for 2026-11-11.
27. e2e testing was **paused at owner request** mid-suite. The early finding was recorded as **BUG-009** (P1): `/quiz/pack` and `/quiz/submit` return 401 to anonymous callers (pytest 4/4 fail), probably the root of the 2026-11-10 guest-form submit bug. The live DB was verified intact throughout (7,890 questions, 4 admin accounts; Hermes' `ADMIN_PASSWORD` environment could not clobber them because the seed is create-if-missing).

## Files modified or created (2026-11-10 sessions, committed 2026-11-11)

- **Repo:** history was rewritten via `git-filter-repo` (all pre-purge SHAs are dead; the map is in `.git/filter-repo/commit-map`, local only). Post-rewrite commits: Fly Deploy deletion, purge docs sync, then on 2026-11-11 the host-platform teardown plus docs, and the dev fixes (CORS and e2e) from the second session.
- **Deleted from the repo:** `.github/workflows/fly-deploy.yml` (owner instruction; recoverable from git history) and, in the teardown commit, 76 host-platform files (fly.toml, both Dockerfiles, .dockerignore, railway.toml, .htaccess, `_backup/php-backend/`, `_backup/vercel.json`, and stale `frontend/.env.production.*bak*`).
- **Purged from all history (never re-add, never re-publish):** `backend/trivia.db.bak_20260819_081244`, `_backup/backend/trivia.db`, `_backup/backend/trivia.db.bak_20260819_081244`, `backend_deploy.tar.gz`, and the root `trivia.db`.
- **Off-repo artifacts (keep private):** `KwizBox-pre-purge-20261110.bundle` (full pre-rewrite history, which contains the sensitive files by design), `KwizBox-prepurge-info-20261110.txt` (pre-purge SHAs plus the exposed-secret record), `GitHub-support-request-20261110.md` (paste-ready support request), and `KwizBox-admin-credentials-20261110.txt` (the new admin password). All are at `/media/stephen/FILES/`.
- **Rotated or reset:** `JWT_SECRET` in the gitignored `backend/.env`, and all 4 admin passwords in the live `backend/trivia.db`.
- **Second session's untracked scratch (kept out of the commits):** `frontend/debug-*.mjs` (5 guest-form debugging scripts), `INITIALIZATION_REPORT.md`, and the root `.env.example`.
- **Not touched:** `~/Desktop/KwizBoz Andriod` (a frozen snapshot containing PRE-PURGE history; keep it private) and live user data beyond the admin reset.

## Current implementation state

- Application code: **unchanged by the security work** (relocation, docs, merge, DB import, workflow repairs, history purge, and teardown only). The second session's changes were CORS origins for localhost:5173 and 5174 in `backend/src/main.py`, plus the e2e-guest locator fix.
- Live DB: **7,890 questions** (16 subjects, 12 class levels). Admin passwords were reset. Users and session data were untouched by the import.
- **Dev environment EXISTS again** (second session, 2026-11-10): `backend/venv` and `frontend/node_modules` were regenerated. Nothing is currently running (ports 8001, 5173, and 5174 are dead). Start per `docs/06-deployment/ENVIRONMENT_SETUP.md`.
- **Known unresolved bug under investigation: guest-form submit.** The second session was debugging guest creation failing on submit (5 debug scripts in `frontend/`, no recorded outcome). Verify before building on the guest flow.
- Local `main` is in sync with `origin/main`. CI is green on the clean history.

## Tests performed

- All repository-level, CI, purge, admin-reset, and teardown verifications are recorded in `docs/05-testing/TEST_RESULTS.md` (evidence tables, including GitHub-side API checks and residue verification).
- **No full local app test run is recorded.** The dev environment was rebuilt late on 2026-11-10, but the guest-flow debugging did not conclude. The 180 imported questions were verified at DB level only.

## Outstanding problems

1. **Concurrent-agent protocol gap:** the owner runs multiple AI agents on this repo (OpenCode here, and the Hermes desktop agent). Hermes does **not** follow AGENTS.md (it deleted memory files, recorded nothing, and committed nothing). Before further parallel work, the owner should require every agent to follow the AGENTS.md entry and exit protocol, or assign one agent per task.
2. **BUG-008 (host environment):** system-Python fastapi is broken in `~/.local` by Hermes' `--break-system-packages --force-reinstall`. It needs repair or uninstallation. The repo venv is unaffected.
3. **BUG-009 (P1, app):** `/quiz/pack` and `/quiz/submit` return 401 for anonymous callers, so pytest fails 4/4. This is probably the root cause of the guest-form submit bug. Full e2e was paused mid-suite at owner request.
4. **Guest-form submit bug (UNRESOLVED, pre-dates the BUG-009 finding):** see BUG-009. It is likely the same root cause.
5. **GitHub residue (BUG-007 follow-up):** `refs/pull/1/head` pins old commits, so the DB backup and tarball are still downloadable at old SHAs. The owner should send the support request (paste-ready draft below) or delete and recreate the repo. The JWT is rotated and admin passwords were reset, so the residue is bcrypt hashes without contact PII.
6. **Cleanup scope undefined:** the owner wants a repo cleanup, but the junk-versus-protected list was never written down. If cleanup resumes, it must be a documented, owner-approved commit with a CHANGELOG entry. Never use silent `rm` batches. Note: `INITIALIZATION_REPORT.md`, the 5 `frontend/debug-*.mjs` files, and the two original database backups were lost permanently in Hermes' purge (they were untracked). A fresh database backup exists.
7. **`Master P` (the master-prompt file) sits untracked at the repo root.** Decide whether to track it under `docs/01-project-planning/` (which fits the documentation system) or keep it out of the repo.
8. Stale legacy copies are undecided (archival recommended; nothing was touched; the frozen old repo must never be republished as-is).
9. The GitHub repo description is stale (cosmetic; the owner action is in Settings).
10. `frontend/.env.production` still points at the now-dead Fly URL. Update it before any production build (M3 or M4).

## Draft: GitHub Support request (owner to send, residue cleanup)

> **Paste-ready version with submission instructions:**
> `/media/stephen/FILES/GitHub-support-request-20261110.md`
> (submit at https://support.github.com/request). A short form is below.
>
> Subject: Remove cached commits after sensitive-data history rewrite
>
> Hi. I rewrote the history of my public repo `AmoakoBarnie/KwizBox` on 2026-11-10 with git-filter-repo to remove accidentally committed sensitive files (SQLite database backups containing bcrypt password hashes, and a deployment archive containing a JWT secret, which I have since rotated). All branches were force-pushed to the rewritten history. However, the old commits remain accessible, for example through the immutable pull request ref `refs/pull/1/head` (commit `8ec1f3a090f47bdad88038e100c0b54476835f54`) and by direct SHA (for example `8c0dd77`, which still serves the sensitive files). Could you please garbage-collect or remove the unreachable old commits and the `refs/pull/1/head` reference so the removed files are no longer downloadable? The repo has 0 forks. Thank you.
>
> (Full list of old SHAs: `/media/stephen/FILES/KwizBox-prepurge-info-20261110.txt`.)

## Next exact actions (for the next session)

1. **Standing gates:** no force-push, no deploy automation, no Postgres migration (M1 rejected), and no hosting work (M2 rejected). The owner decisions are final until they say otherwise.
2. The owner sends the GitHub Support request (paste-ready draft off-repo), then verifies that the residue is gone through the API checks in TEST_RESULTS.md.
3. **Reproduce and fix the guest-form submit bug** (debug scripts in `frontend/debug-*.mjs`; record the bug and fix in BUG_TRACKER; run `e2e-guest.mjs` green).
4. Then run an app-level smoke (`smoke-auth.mjs`, `route-smoke.mjs`, and a quiz-pack spot check that includes the PR #2 questions) and record it in TEST_RESULTS.
5. When the owner approves M3, decide the APK's target backend (no hosting exists, because M2 was rejected), then do the Capacitor rebuild per `docs/06-deployment/DEPLOYMENT_GUIDE.md`.
6. Optional cleanups: the stale repo description (Settings), the failed Fly Deploy run (Actions tab), and the debug scripts plus `INITIALIZATION_REPORT.md` and root `.env.example` (untracked scratch, so delete or commit deliberately).

## Relevant documentation to read before continuing

- `PROJECT_STATUS.md`: current state and pending decisions.
- `docs/02-architecture/SECURITY_ARCHITECTURE.md`: the BUG-007 execution record (purge scope, steps, residue, and follow-ups).
- `docs/05-testing/TEST_RESULTS.md`: the evidence log (merge, import, CI, purge, admin reset, and teardown).
- `docs/06-deployment/BACKUP_AND_RECOVERY.md`: the pre-purge bundle location.
- `docs/06-deployment/DEPLOYMENT_GUIDE.md`: the host-removal record and M3 notes.
- `docs/01-project-planning/ROADMAP.md`: the milestone plan (M1 and M2 are rejected; M3–M5 are active).
- `scripts/import_pr2_180.py`: the import tool (idempotent; safe to re-run).