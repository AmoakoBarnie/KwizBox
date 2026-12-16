# TEST_RESULTS.md

> Part of `docs/05-testing/`. Evidence log: commands run, date, actual outcome. Never record an expectation as a result. Append only.

## 2026-11-10: Initialization session

No application tests were run this session. The runtime environment (`backend/venv`, `frontend/node_modules`) was deliberately not carried to the new repository home, so it has to be regenerated per ENVIRONMENT_SETUP.md before the first run. What the session did verify was repository-level:

| Check | Command | Result |
|---|---|---|
| Local vs GitHub divergence | `git fetch origin && git log origin/main..main` | local ahead 4, behind 0 (pre-migration) |
| Repo clone integrity | `git clone` (608 files) | success, working tree clean |
| Question bank copy integrity | `md5sum` both copies | identical: `510732c34ee9893b65723a218d121bb9` |
| Branch tracking fix | `git branch --set-upstream-to=origin/main main` | success |
| NTFS symlink risk | `find . -type l` | none found |
| DB facts for docs | `python3 -c "import sqlite3 …"` | 7,710 questions; 38 users; 141 sessions; 16 subjects; 12 class levels; 13 model classes in `models.py` |
| Loose work capture | `git add … && git commit` | `cf1d9be`, 5 files, tree clean |

## 2026-11-10: PR #2 review, merge, and question import

| Check | Command | Result |
|---|---|---|
| PR branch structural QA (180 questions) | `python3` analysis of extracted branch JSON | 180/180 valid: answer letters match `answer_index`, 4 distinct options, explanations present, classes B4–B9, subjects Math/Science/Computing |
| Intra-batch duplicates | normalized-text comparison | 0 duplicates |
| Cross-DB duplicates (vs live bank) | normalized text vs all DB questions | 0 of 180 already present (bank was 7,710) |
| Content sample review | 12 random questions read | all correct and curriculum-aligned; explanations match answers; Ghanaian context present |
| Merge PR #2 | `git merge --no-ff origin/manus/add-180-questions-546-725` | clean merge (commit `40e155d`), 3,241 insertions in `scripts/questions.json`, no conflicts |
| Pre-import backup (mandatory) | `cp trivia.db trivia.db.bak_20261110_110311_pre_pr2` + `md5sum` | identical hashes `510732c34ee9893b65723a218d121bb9` |
| Import into live DB | `python3 scripts/import_pr2_180.py` | before 7,710, added 180, skipped 0, after 7,890; all 180 verified present; distribution B4–B9 ×30, Math/Science/Computing ×60 |
| Post-import spot-check | direct row query (id 36948846) | options mapped in order, `answer_index` 0 = "7,402", explanation intact, `is_active`=1, `question_type`='mcq' |
| New bank totals | DB queries | 7,890 questions: mcq 7,816 + image_mcq 74; Math 3,395, Science 1,415, Computing 724; B4 559, B5 586, B6 595, B7 900, B8 574, B9 644 |

Note: app-level tests, meaning the backend serving the new questions, were not run. No runtime environment exists yet (M1 deferred by owner), so this was DB-level verification only. Run `smoke-auth.mjs` and a quiz-pack spot check when M1 environment setup is authorized.

## 2026-11-10: First GitHub push, first CI run, CI repair

| Check | Command / method | Result |
|---|---|---|
| Push 9 local commits to GitHub | `git push origin main` (after pre-flight: ahead 9 / behind 0, no `.env`/DB files in diff) | fast-forward `9077758..e0366a9`; local `main` = `origin/main` |
| PR #2 state on GitHub | PR page check | auto-marked Merged (closed) once `40e155d` landed, so no manual close was needed |
| CI run #1 (first-ever run of `ci.yml`) | Actions run `42805071620` on `e0366a9` | failure: `frontend` build passed; `secret-scan` failed at "Install gitleaks" (0s); `smoke` failed at "Start backend" (~41s health-poll timeout) |
| gitleaks asset name | GitHub release API for v8.18.0 | no `linux_amd64` asset exists, so the download 404s; the actual asset is `linux_x64` |
| smoke root cause | code read: `seed_admin.py` plus the `ci.yml` env block | `seed_super_admin()` calls `sys.exit(1)` when `ADMIN_PASSWORD` is unset. The job set only `DATABASE_URL` and `JWT_SECRET`, so the backend exited at startup and the health poll exhausted its 40×1s |
| Local gitleaks full-history scan | `/tmp/opencode/gitleaks detect --source . -v` (binary sha256 `6e19050a…` verified against official checksums; v8.18.0) | 52 commits scanned, no leaks found, exit 0. The pushed history contains no gitleaks-detectable secrets |
| Shallow-checkout scan coverage | depth-1 clone plus the same gitleaks command | only 1 commit scanned, so CI needs `fetch-depth: 0` (now added) or the gate covers just the latest commit |
| Fly Deploy run #1 (first-ever run) | Actions run `42805071750` | failed after 14s because the `FLY_API_TOKEN` repo secret was never configured. Nothing was deployed; it failed at auth, before deploy |
| Workflow YAML validity after edits | `python3 -c "yaml.safe_load(…)"` | both `ci.yml` and `fly-deploy.yml` valid |
| CI run #2 (fix commits `b2dd269` + `a3a32b2`) | Actions run `42805908080` | success in 32s, all 3 jobs green: frontend build, smoke (backend started with a throwaway `ADMIN_PASSWORD`, all smoke checks passed), secret-scan (gitleaks installed and full scan clean) |
| Fly Deploy gate effective | Actions API: runs of `fly-deploy.yml` | push of `a3a32b2` triggered no deploy run, because the workflow is now manual-only (`workflow_dispatch`) |

Fixes shipped as `b2dd269` (ci.yml: `linux_x64` asset name, `fetch-depth: 0`, throwaway `ADMIN_PASSWORD` for the smoke job) and `a3a32b2` (fly-deploy.yml gated to `workflow_dispatch`, with hosting deferred by the owner). Both CI failures were latent workflow bugs, not regressions from the PR #2 merge. These workflows had never run before this push, and nothing reads `scripts/questions.json` at backend startup, as a code read confirmed.

## 2026-11-10: BUG-007 history purge (owner-approved "remove password from public")

| Check | Command / method | Result |
|---|---|---|
| Full-history sensitive-path scan (pre-flight) | `git log --all --name-only` filtered for db/bak/env plus large-blob listing | found 5 sensitive paths, not 1: the known Aug backup, `_backup/backend/trivia.db` (user plus 4 admin hashes, 1,701 audit rows), a `_backup/` duplicate of the Aug backup, `backend_deploy.tar.gz` (50 MB), and root `trivia.db` (empty) |
| Tarball content inspection | `git cat-file blob` then `tar tzf` / extract | the tarball contains `backend/.env` with `JWT_SECRET` byte-identical to the live secret (md5 match) plus a copy of the Aug DB backup. It was committed 2026-10-08, and gitleaks never saw it because it is a compressed binary |
| Other env files in history | `git cat-file blob` on every `.env*` blob | all templates or `VITE_API_URL`-only (public URLs); no other secrets |
| Secret-in-text check | `git grep <JWT value> $(git rev-list --all)` | no matches, so the secret existed only inside the tarball |
| Safety bundle | `git bundle create … --all` plus `git bundle verify` plus md5 | complete history, 85 MB, md5 `7f9f31d5e242430fe10f0f6479f553cd` (off-repo) |
| History rewrite | `git filter-repo v2.47.0 --sensitive-data-removal --replace-refs delete-no-add --invert-paths --path ×5` | completed; 63 commits preserved; 6 branches rewritten (gh-pages kept its SHA, so the lineage stays clean) |
| Local post-purge verification | `git log --all --oneline -- <5 paths>`; `git cat-file -e <3 blobs>` | all empty and all blobs unreachable; live `trivia.db` plus `backend/.env` untouched on disk |
| Force-push (approved) | `git push origin --force --all` | all 5 rewritten branches landed: `main` `d0dd420`→`5d906a1`, feature/question-types-tf-image→`2d7fd7b`, flyio-new-files→`d29729a`, manus/…→`d23a339`, mascot…→`1d61b55`; gh-pages was a no-op |
| GitHub-side verification | API `commits?path=backend/trivia.db.bak_20260819_081244` | 0 commits touch the purged path |
| JWT rotation | new 256-bit hex in gitignored `backend/.env` (temp copy removed) | the old secret, public for about a month, is now invalid; format validated; `git status` confirms .env untracked |
| Residue check | raw.githubusercontent at old SHAs plus API commit lookups | `refs/pull/2/head` is clean (404 on purged paths), but `refs/pull/1/head` still pins the old lineage, so the DB backup and tarball are downloadable at `8c0dd77` (HTTP 200). GitHub Support request pending (owner) |

Also this session: the Fly Deploy workflow was deleted, at the owner's direction to "delete the deployment not working". The file never worked, because `FLY_API_TOKEN` was never configured and nothing ever deployed. Hosting is deferred. Deployment configs (`Dockerfile`, `fly.toml`) were kept for M2.

## 2026-11-10: Admin password reset and host-platform teardown (owner directives)

| Check | Command / method | Result |
|---|---|---|
| Compromise confirmation (live vs leaked) | direct hash comparison of the live DB against both leaked DB blobs, extracted from the pre-purge bundle | all 4 live admin hashes (`admin`, `mod1`, `qm1`, `Pblack`) identical to the leaked initial-commit DB, and `mod1`/`qm1` also identical to the Aug backup, so all 4 were compromised |
| Pre-reset backup (mandatory) | `cp trivia.db trivia.db.bak_20261110_114608_pre_admin_reset` + `md5sum` | identical `07ae3e4669ab1d7b808f88d83c1e9a22`, so the pre-reset state is preserved. The file is gitignored |
| Password reset | sqlite UPDATE via python plus system bcrypt 4.0.1 (the pinned version), rounds=12 | 4 accounts reset to one new strong password, and `bcrypt.checkpw` was verified against the on-disk DB for all 4 |
| Credentials stored off-repo | `/media/stephen/FILES/KwizBox-admin-credentials-20261110.txt` | written, not committed. The DB itself is gitignored |
| Stale Fly deployment discovered | `curl https://kwizbox-still-bush-3080.fly.dev/health` | 200: a live KwizBox backend was still running, deployed 2026-11-04 with pre-relocation code and the pre-rotation JWT secret, so tokens were forgeable. No volumes, so no data was at risk |
| Fly app destroyed (owner: "delete the host platforms not working") | `flyctl apps destroy kwizbox-still-bush-3080 --yes` (flyctl authenticated as owner) | "Destroyed app kwizbox-still-bush-3080", and the URL is dead now (curl 000). A suspended `fly-builder-*` app remains, which is harmless Fly infrastructure |
| Host-platform artifacts removed from repo | `git rm` (76 files) | `fly.toml`, root `Dockerfile`, `backend/Dockerfile`, `.dockerignore`, `railway.toml`, root `.htaccess`, `_backup/php-backend/` (dead InfinityFree/PHP platform, its domain no longer resolves), `_backup/vercel.json`, `frontend/.env.production.bak_kwizbox`, `frontend/.env.production.lan_bak` |
| Dead-platform URL checks | curl | infinityfree.io returns 000 (dead); fly.dev is destroyed, it was 200 before |
| Host-platform remote branches deleted | `git push origin --delete gh-pages flyio-new-files` | both deleted, with local copies retained. gh-pages had served a stale pre-rename "KwizBoz" build through GitHub Pages |
| Docs synced to removal | DEPLOYMENT_GUIDE, brain.md, CLAUDE.md updated | no doc still claims Fly or Railway configs exist |

## Historical results (from git and brain.md evidence, not re-run today)

| Claim | Evidence | Date |
|---|---|---|
| Full E2E flow (guest, quiz, submit, leaderboard) verified | commit `59cae97` "Add full-app end-to-end smoke test" plus roadmap Done | 2026 (pre-relocation) |
| Mascot locomotion: traverse span, facing flips, bob amplitude measured | `measure-locomotion.mjs` (asserts in script) | 2026 |
| Reduced-motion: mascots hold still | `verify-reduced-motion.mjs` | 2026 |
| SQLite to Postgres migration script proven (9,276 rows, 3 bugs fixed) | roadmap Done plus `migrate_sqlite_to_pg.py` | 2026 |
| Emulator full guest, quiz, submit flow (Android 11, TCG) | roadmap Done | 2026 |
| CI green with smoke plus gitleaks | `.github/workflows/ci.yml` (verify the last run on GitHub before relying on it) | n/a |

Rule for future sessions: every test run gets a row here with the exact command, the date, and the real outcome, including failures. Screenshots and logs for release milestones may be committed under `docs/05-testing/artifacts/`.

## 2026-11-11: Environment repair, concurrent-agent audit, early e2e findings

| Check | Command | Result |
|---|---|---|
| Dev env rebuilt (after a concurrent agent deleted venv/node_modules) | `backend/venv/bin/pip install -r requirements.txt` | OK, with fastapi 0.115.0 and the bcrypt 4.0.1 pin honored |
| Backend started | `ADMIN_PASSWORD=<throwaway> ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001` | UP on 8001, and `/health` returned `{"status":"ok","service":"KwizBox"}`. Docs record "kwizbox", a case mismatch that is cosmetic |
| DB backup before e2e | `cp trivia.db trivia.db.bak_20261111_091514_pre_e2e`, then md5 | md5 `c22ca0788cae366550f7ab3fbbb54952`, matching the live DB: 3,489,792 bytes, 7,890 questions, 4 admin accounts verified present |
| Backend pytest | `ADMIN_PASSWORD=<throwaway> ./venv/bin/python -m pytest tests/ -q` | 4/4 FAILED. `/quiz/pack` and `/quiz/submit` return 401 "Not authenticated" to cookie-less callers, and a live curl confirms submit 401. One response-shape mismatch (`KeyError: 'correct'`). The tests also need `pytest` and `httpx` installed manually, because they are absent from requirements.txt. This is a probable link to the 2026-11-10 guest-form submit bug, BUG-009. Full e2e paused at the owner's request |
| Concurrent agent (Hermes) audit | `~/.hermes/logs/process-results/*.json`, `git status`, `stat` | Purge ran 08:52–08:57 (284 tracked files in 4 batches: venv/node_modules/DB backups, then `_backup models scripts`, then root docs, then `.agents .hermes .vite`). It re-executed 09:01–09:21 after restore. It deleted both DB safety backups plus the untracked `INITIALIZATION_REPORT.md` and 5 `frontend/debug-*.mjs`, and broke host system-Python fastapi by stamping user-site files at 09:09:23. The working tree was restored to `89cbee7` twice via `git restore .`, recovering all 281–284 tracked deletions, and it committed nothing |
| System Python integrity | `/usr/bin/python3 -c "import fastapi"` | BROKEN: `ImportError: cannot import name 'PYDANTIC_V2'` from `~/.local/lib/python3.12/site-packages` (BUG-008). The repo venv was unaffected |
| Protected-files verification | `for f in README.md AGENTS.md … scripts/questions.json models/README.md _backup/preview …` | all OK after the second restore |

## 2026-11-11: Engagement upgrade session (owner approved all 6), Group A challenge-flow fix

The owner approved all six engagement upgrades. A pre-flight DB backup was taken before any backend change, with md5 verified. The Playwright browser was still unavailable because of a version mismatch (BUG-012), so verification was live-server curl chains plus `npm run build` plus synthetic unit checks.

| Check | Command | Result |
|---|---|---|
| DB backup before engagement work | `cp backend/trivia.db backend/trivia.db.bak_20261111_115214_pre_engagement`, then `md5sum` both | md5 `445abb45c02fbf8b511ff6971efddf5b`, matching the live DB at 3,489,792 bytes |
| Frontend production build (all Group A client edits) | `npm run build` (frontend/) | OK: 1058 modules, built in 19.77 s, with the pre-existing >500 kB chunk warning unchanged |
| Backend imports with Group A edits | `venv/bin/python -c "import src.main"` | OK |
| Challenge chain e2e, pack determinism | curl: `POST /auth/register` ×2 users, `POST /quiz/challenge/create` (B4/Science, code `73MSSD`), `GET /quiz/challenge/{code}/questions` as both users | both players get the same 12 question IDs in the same order, with no `answer_index` leak in the payload; 12 questions returned |
| Challenge chain e2e, server-authoritative grading and duplicate guard | curl: `/quiz/check` per question (client flow), `POST /quiz/challenge/73MSSD/submit` ×2 players, resubmit | B scored 12/12 for 150 points (session 480); A scored 7/12 for 95 points (session 481); a second submit by the same player returned HTTP 409; `GET /compare` ranks both, 150 over 95 |
| Challenge completion flip (autoflush bug fix) | curl chain on fresh code `746MAV` after the `db.flush()` fix; DB inspected with `python3 -c "import sqlite3 …"` | before the fix, 2 players completed but `challenges.status` stayed `open`, because the pending `existing_cs.status` was invisible to the count query with `autoflush=False`. After the fix, a second submit flips the status to `completed` in the DB and in `/compare` |
| Challenge T/F option packing | synthetic `Question(question_type='true_false', option_c='', option_d='')` through `q_to_public_dict` | returns `['True','False']`, 2 options, matching `/quiz/pack` packing; mcq returns 4 options. The live DB has 0 T/F rows (BUG-004), so this was verified synthetically |
| Backend pytest regression check | `git stash`, then `pytest tests/ -q`, then `git stash pop` | 4 errors both with and without the changes (TestClient lifespan `CancelledError`, environment-level), pre-existing and not caused by Group A. `pytest` and `httpx` were installed into the venv for this check only; requirements.txt was untouched |
| System Python (BUG-008 recheck) | `/usr/bin/python3 -c "import fastapi, pydantic"` | OK now: fastapi 0.162.4 and pydantic 2.9.2 import cleanly. The broken user-site install was repaired by the concurrent session, so BUG-008 is marked Resolved |
| Test-users cleanup | admin status endpoint | Two `e2e-chal-a/b-*` users and 4 quiz sessions (480–483) were left in the dev DB. This is dev-only data and harmless; the admin users screen can delete them if the owner wants them gone |

## 2026-11-12: Full end-to-end test pass (owner request: "test the app end to end")

Group B (XP, levels, leagues, streak calendar, school leaderboard, avatar fix) was code-complete but unverified in a browser. Playwright was unblocked by installing the matching headless-shell build. Dev API access moved to the same-origin Vite proxy (`VITE_API_URL=` empty), because Chrome drops the cross-site `Secure` cookie between `localhost:5174` and `127.0.0.1:8001`, which made the app appear to register but leave it with no session.

| Check | Command | Result |
|---|---|---|
| Backend test suite | `backend/venv/bin/python -m pytest tests/ -q` | 4 passed (5 warnings). BUG-009 regression coverage is now green |
| Frontend production build | `npm run build` (frontend/) | OK, 1,371.13 kB JS and 38.91 kB CSS, with only the pre-existing >500 kB chunk warning |
| Route smoke, all pages render with no fatal errors | `node tests/route-smoke.mjs http://localhost:5174` | 13/13 routes: landing, chooser, play, challenge, quiz, summary, leaderboard, profile, settings, admin, and 3 policy pages |
| UI journey, register through play to summary | `node tests/e2e-register.mjs http://localhost:5174` | 15/15 PASS: sign-up with class, age and sex, `/auth/me` cookie session, 9 questions answered, summary rendered |
| UI journey, guest | `node tests/e2e-guest.mjs http://localhost:5174` | 5/5 PASS: guest session, age and gender persisted, `is_guest` |
| UI journey, engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | 18/18 PASS: Best-streak card plus day-streak chip; Profile XP bar at `20 / 100 pts → Level 2`; Bronze league chip; 56-cell streak calendar with today lit; new badges listed; avatar PATCH 200 with `skin=deep` persisted and selected after reload; 5 leaderboard tabs; Schools board rows; 0 page errors |
| API end-to-end | `KWIZBOX_ADMIN_USERNAME=Pblack KWIZBOX_ADMIN_PASSWORD=… node tests/full-e2e.mjs` | 37/37 PASS: register and login cookies (HttpOnly, Secure, SameSite=Strict), `/auth/me`, guest, anonymous 401 guard, 7 security headers, register rate-limit 429, quiz pack and check, admin token with good and bad credentials, and a full challenge create, questions, submit and compare |
| Dev-cookie origin fix | `curl -X POST http://localhost:5174/auth/register` | 200 through the Vite proxy with `Set-Cookie: ***; HttpOnly; SameSite=strict; Secure`, so the session is stored first-party and the browser `/auth/me` returns 200 |
| New bug found during the pass | Playwright page-error capture | BUG-013: `/profile` crashed with "Rendered more hooks than during the previous render" because `useState` calls sat below the `if (!user) return` early exit. The fix hoisted avatar state above the return and synced it from `user.avatar`. The engagement suite was re-run at 18/18 |
| Suite re-run after the fix | route-smoke plus all 4 UI/API suites plus build plus pytest | all green, as recorded above |

Notes:

- Admin credentials are no longer hardcoded in `full-e2e.mjs`. Supply `KWIZBOX_ADMIN_USERNAME` and `KWIZBOX_ADMIN_PASSWORD`. The dev DB's `admin` account has an older local password, so the run used the `Pblack` super-admin account from the 2026-11-10 reset.
- Rate-limited suites need a quiet window of about 60 s before re-running, because the register limit is 10/min and the admin token limit is 5/min.
- Test users created this session were `e2e_mwdo…`, `e2e_eng_…`, `dbg…` and `proxytest_…` in the dev DB. They are harmless and dev-only.

## 2026-11-12: Engagement Group C, mascot animation, style and gender plus the PNG share card

The GLB clips were inspected directly before coding. The exports name clips `idle_youth_Mascot_Rig`, `celebrate_shs_Mascot_Rig`, and so on, while only `walk` is bare. That explains why every non-walking 3D mascot was T-posed (BUG-015).

| Check | Command | Result |
|---|---|---|
| Clip-name resolver unit checks | `node tests/verify-mascot-clips.mjs` | 9/9 PASS: exact `walk`, suffix `idle`, `celebrate` and `encourage`, the `Armature\|idle` style, case-insensitivity, and null/empty safety |
| GLB clip inventory | GLB JSON-chunk parse | `walk`; `idle_*_Mascot_Rig`; `celebrate_*`; `encourage_*`; and `blink_*` in all four models, youth and shs, male and female |
| Group C browser e2e | `node tests/e2e-mascot-share.mjs http://localhost:5174` | 18/18 PASS: 3D resolves `idle_youth_Mascot_Rig`; the 2D toggle unmounts canvases and persists `kwiz_mascot_style=2d` across reload; switching back to 3D works; a gender PATCH returns 200 with server `female`, and reload uses `data-model="female"`; the Summary walking clip is `walk`; Save PNG downloads `kwizbox-<nick>-2026-11-12.png`, 658,479 bytes, a valid PNG signature, 1080×1350; Share Image falls back to download where File Share is unsupported; 0 page errors |
| Summary refresh fallback (new bug BUG-014) | browser repro plus rerun | After seeding `kwizbox_last_result` and opening `/summary`, the page previously rendered "No results to show." because the component called `setTriedStorage()` during render, which discarded the tree, and its effects sat below the early return. The fix uses a lazy `useState` read plus unconditional effects. The page now renders, and the PNG test above passes |
| Regression, engagement UI | `node tests/e2e-engagement.mjs` | 18/18 PASS |
| Regression, routes | `node tests/route-smoke.mjs` | 13/13 PASS |
| Regression, register journey | `node tests/e2e-register.mjs` | 15/15 PASS |
| Regression, backend | `./venv/bin/python -m pytest tests/ -q` | 4 passed |
| Production build | `npm run build` | OK, with the same pre-existing chunk warning |

## 2026-11-12: Engagement Group D, live duel room with a display-only WebSocket

A duel reuses the existing challenge code and the deterministic question pack. The new `/ws/duel/{code}` relay carries presence, progress and finish only. Scores remain server-authoritative through `/quiz/challenge/{code}/submit`, as `docs/adr/0002-live-duel-relay.md` describes.

| Check | Command | Result |
|---|---|---|
| Duel relay backend tests | `./venv/bin/python -m pytest tests/test_duel_ws.py -q` | 3/3 PASS: two clients share presence; progress and finished are relayed to the rival only; numeric fields are clamped; a late `progress` cannot un-finish a player; the `joined` snapshot includes peers' last progress; `<script> Ada` sanitises to `script Ada`; an invalid room code closes with 1008 |
| Full backend suite | `./venv/bin/python -m pytest tests/ -q` | 7 passed (4 existing plus 3 duel) |
| Two-player browser e2e | `node tests/e2e-duel.mjs http://localhost:5174` | 13/13 PASS: two isolated contexts register; the creator makes code `39EJQE`; the creator lobby goes live and waits; the joiner sees the creator; the creator sees the joiner arrive; 2 lobby avatars; both enter the quiz and see each other in `.duel-strip`; the rival advance reads `1/12`; after the joiner answers all 12 and reaches Summary, the creator sees the finish banner reading `Finished · 8/12`; 0 page errors |
| Dev transport | Vite proxy `/ws` to `ws://127.0.0.1:8001` with `ws: true` | the handshake is same-origin, so the HttpOnly `kwizbox_access` cookie authenticates the room, and the nickname comes from the account rather than the query string |
| New bug found (BUG-016) | browser repro | the creator page showed "Not signed in" despite a valid cookie session, because `Challenge.jsx` still checked the now-always-null `token` state. The guard was removed, and the creator flow is green in the e2e above |
| Regression, engagement UI | `node tests/e2e-engagement.mjs` | 18/18 PASS |
| Regression, mascot and share UI | `node tests/e2e-mascot-share.mjs` | 18/18 PASS |
| Regression, routes | `node tests/route-smoke.mjs` | 13/13 PASS |
| Regression, register journey | `node tests/e2e-register.mjs` | 15/15 PASS, exit 0 |
| Production build | `npm run build` | OK, with the same pre-existing >500 kB chunk warning |

Notes:

- Restart the backend after deploying. The relay lives in process memory and is registered in `main.py`. Restart Vite after editing `vite.config.js` so the `/ws` proxy is active.
- Rooms are single-worker by design. A multi-worker deployment would need a shared pub/sub layer, as documented in the ADR.
- Test users from this pass were `e2e_duel_a_…`, `e2e_duel_b_…` and `dbg_duel_…`. They are dev-only and harmless.

## 2026-11-13: Restore `models/` and `scripts/` and documentation sync

The owner decided to restore the two documented source libraries from before `e013937`, while leaving the unrelated `.agents/skills` deletions deleted.

| Check | Command | Result |
|---|---|---|
| Restored file count | `git checkout e013937^ -- models scripts` | 70 files (26 MB of models plus 2.4 MB of scripts), staged as additions, with no other paths touched |
| Manifest integrity | `models/README.md` verification one-liner | 26/26 assets OK, after recording the committed md5 and bytes for the four masters and preserving the export checksums as `source_md5` and `source_bytes` |
| Runtime copy parity | `cmp models/models/<slug>.glb frontend/public/assets/mascots-v2/animated/<shipped>` | 4/4 identical (`shs_male`, `shs_female`, `youth_male`, `youth_female`) |
| Docs reference check | grep for `models/`, `scripts/`, `VITE_API_URL`, `localStorage` auth and the Fly URL | all restored paths resolve. Dev guides now describe cookie auth and the same-origin proxy. Only the known `.env.production` Fly URL remains, flagged for M3/M4 |
| Code impact | none, assets and docs only | no backend or frontend source changed, so the earlier Group A–D results remain valid |

Notes:

- `scripts/seed.py` was never at the repo root. It lives at `backend/scripts/seed.py` and resolves `../scripts/questions.json`, which is back.
- `frontend/.env.production` still points at the retired Fly URL. Replacing it requires an approved production backend URL.

### Follow-up: hardcoded admin password scrub (BUG-017)

| Check | Command | Result |
|---|---|---|
| Hardcoded password gone | `grep -rn "Admin@1234" backend/curriculum` | no matches. 8 scripts now use `admin_auth.admin_token()` or `ADMIN_PASSWORD`, and the docs table was replaced with a no-credentials note. The value appears only in BUG-017's description |
| Helper compiles | `python -m py_compile admin_auth.py check_*.py update_topics.py push_questions.py` | OK, 9 files |
| Graceful failure | inspect `admin_auth.admin_token()` | raises `SystemExit("Set KWIZBOX_ADMIN_PASSWORD…")` when the env var is missing, with no default secret |
| Docs | `docs/APP_DOCUMENTATION.md`, `docs/UPGRADE_PLAN_AVATAR_CHALLENGE.md` | plaintext test-account passwords removed |

The `password123` string still appears as a distractor option inside a quiz question (`scripts/incoming_204_303.json`). It is question content, not a credential.

## 2026-11-13: Full end-to-end regression after the restore

Environment: the dev stack at `98b69b9`, with the backend on `:8001` against the SQLite dev DB and Vite on `:5174` with the same-origin proxy and `/ws`. Suites ran sequentially with 65 s gaps so the register rate limit of 10/min reset between them. Admin checks used `KWIZBOX_ADMIN_USERNAME=Pblack` plus `KWIZBOX_ADMIN_PASSWORD` from the local credentials file.

| # | Check | Command | Result |
|---|---|---|---|
| 1 | Backend unit and relay tests | `./venv/bin/python -m pytest tests/ -q` | 7 passed (3.61 s) |
| 2 | Production build | `npm run build` | OK (17.04 s, only the pre-existing >500 kB chunk warning) |
| 3 | Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | 13/13 routes, no fatal errors |
| 4 | Register, quiz and summary | `node tests/e2e-register.mjs http://localhost:5174` | 15/15 PASS, 0 page errors |
| 5 | Guest journey | `node tests/e2e-guest.mjs http://localhost:5174` | 5/5 PASS: cookie session, age and gender persisted, `is_guest` |
| 6 | Engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | 18/18 PASS, 0 page errors |
| 7 | Mascot and PNG share | `node tests/e2e-mascot-share.mjs http://localhost:5174` | 18/18 PASS, 0 page errors |
| 8 | Live duel with two contexts | `node tests/e2e-duel.mjs http://localhost:5174` | 13/13 PASS; challenge `8YJZ7S`; lobby presence, rival strip `1/12`, `Finished`; 0 page errors |
| 9 | Full API e2e | `KWIZBOX_TEST_URL=http://127.0.0.1:8001 node tests/full-e2e.mjs` | 37 passed, 0 failed, printing "FULL APP END-TO-END PASSED" across auth and cookie handling, headers, rate limits, quiz, admin and challenge compare |

Outcome: 9/9 suites green, with no new bugs. BUG-017 remains the only change since the last full pass. Test users created during this run were `e2e_mwestgyd`, `e2e_eng_mwesxmou`, `e2e_mascot_mwet07ud`, the duel pair `e2e_duel_*`, and full-e2e `fullci_*`. All are in the dev DB only and harmless.

Raw log: `/tmp/opencode/e2e-2026-11-13.log` (local, not committed).

## 2026-11-13: Offline practice with device-local packs and local grading

Environment: the dev stack with the offline changes, backend on `:8001` against the SQLite dev DB and Vite on `:5174` with the same-origin proxy including `/quiz/offline-pack`. The backend test suite uses an isolated temp SQLite DB, so the live dev DB is untouched.

| Check | Command | Result |
|---|---|---|
| Backend suite including the new offline test | `./venv/bin/python -m pytest tests/ -q` | 8 passed (5.94 s on the first run, 2.06 s in the regression) |
| Answer key only on the offline endpoint | `test_offline_pack_returns_answer_key_without_side_effects` | `/quiz/pack` has no `answer_index` or `explanation`; `/quiz/offline-pack` returns `answer_index=2` plus an explanation and 4 options |
| No live side effects | same test, with DB assertions | 0 `QuizSession` rows and 0 `UserQuestionSeen` rows after an authenticated download |
| Daily challenge refusal | same test with `daily: true` | HTTP 400 |
| Frontend unit tests | `node --test tests/offlinePractice.test.js` | 4/4 pass: scoring parity (base, speed and streak), result shape, unknown-question rejection and storage fallback |
| Production build | `npm run build` | OK (7.55 s on the first run, 5.25 s in the regression, only the pre-existing >500 kB chunk warning) |
| Offline browser e2e | `node tests/e2e-offline.mjs http://127.0.0.1:5174` | 19/19 PASS |
| Live endpoint spot check | `curl POST /quiz/offline-pack` | 200, with keys including `answer_index` and `explanation`; `/quiz/pack` still leaks neither |

The offline e2e ran in headless Chromium at 412×915 with one context:

1. `/choose-quiz` renders the offline card, and saving downloads exactly one pack.
2. The selected topic, B4 Mathematics on Algebraic Expressions, had 9 questions, so the test asserts against the actual pack size rather than a hardcoded 12.
3. `context.setOffline(true)` switches the card status to offline. The saved pack starts at `/quiz?offline=true` and shows the device-only banner.
4. All 9 questions are answered and graded locally. Summary shows the offline banner, lists all 9 reviews, shows a score (a sample run returned 20 pts), hides the leaderboard action, and stores `offline: true`, `session_id: 0` and `total: 9`.
5. Zero `/quiz/*` or `/auth/*` requests were made after going offline, and there were no uncaught page errors.

Notes:

- Storage: IndexedDB `kwizbox-offline-practice` with store `packs` and key `active`, a `localStorage` fallback named `kwizbox_offline_practice_pack`, and a media cache named `kwizbox-offline-media` that "Remove" clears.
- Pack size is capped at 12 but depends on the pool, so a topic may yield fewer.
- Web caveat: with the PWA service worker disabled, an offline page reload needs a connection even though an open app keeps working. Native and Capacitor bundles include the shell.
- No product bugs were found. The first e2e run failed only because the test assumed 12 questions; the assertion now uses the real pack size.

## 2026-11-13: Full end-to-end regression for offline practice

Environment: the dev stack with the offline changes, backend on `:8001` against the SQLite dev DB, and Vite on `:5174` with the same-origin proxy including `/quiz/offline-pack` and `/ws`. Suites ran sequentially with 65 s gaps so the register rate limit of 10/min reset. Admin checks used `KWIZBOX_ADMIN_USERNAME=Pblack` plus `KWIZBOX_ADMIN_PASSWORD` from the local credentials file.

| # | Check | Command | Result |
|---|---|---|---|
| 1 | Backend unit, relay and offline tests | `./venv/bin/python -m pytest tests/ -q` | 8 passed (2.06 s) |
| 2 | Offline unit tests | `node --test tests/offlinePractice.test.js` | 4/4 pass (63 ms) |
| 3 | Production build | `npm run build` | OK (5.25 s, only the pre-existing >500 kB chunk warning) |
| 4 | Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | 13/13 routes, no fatal errors |
| 5 | Offline practice e2e | `node tests/e2e-offline.mjs http://localhost:5174` | 19/19 PASS: download, `setOffline(true)`, a 9-question pack played, a Summary device-only banner, and zero quiz or auth requests offline |
| 6 | Register, quiz and summary | `node tests/e2e-register.mjs http://localhost:5174` | 15/15 PASS, 0 page errors (`e2e_mweulfm2`) |
| 7 | Guest journey | `node tests/e2e-guest.mjs http://localhost:5174` | 5/5 PASS: cookie session, age and gender persisted, `is_guest` |
| 8 | Engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | 18/18 PASS, 0 page errors (`e2e_eng_mweupll7`) |
| 9 | Mascot and PNG share | `node tests/e2e-mascot-share.mjs http://localhost:5174` | 18/18 PASS, 0 page errors (`e2e_mascot_mweus9k1`) |
| 10 | Live duel with two contexts | `node tests/e2e-duel.mjs http://localhost:5174` | 13/13 PASS; challenge `AAGXHE`; lobby presence, rival strip and `Finished`; 0 page errors |
| 11 | Full API e2e | `KWIZBOX_TEST_URL=http://127.0.0.1:8001 node tests/full-e2e.mjs` | 37 passed, 0 failed, printing "FULL APP END-TO-END PASSED" |

Outcome: 11/11 suites green, with no new bugs. Test users created this run were `e2e_mweulfm2`, `e2e_eng_mweupll7`, `e2e_mascot_mweus9k1`, the duel pair `e2e_duel_*`, and full-e2e `fullci_*`. All are dev DB only and harmless.

Raw log: `/tmp/opencode/e2e-offline-2026-11-13.log` (local, not committed).

## 2026-11-14: Extra verification suites for policy, storage and mascot

Environment: the dev stack (backend on `:8001`, Vite on `:5174`) after the BUG-018, 019, 020 and 021 fixes. Playwright Chromium with SwiftShader, and each script run from `frontend/`.

| Check | Command | Result |
|---|---|---|
| Policy pages render | `node tests/policy-check.mjs` | 3/3 pages: 10, 11 and 14 sections, 886, 840 and 748 words, Back button present, 0 page errors |
| Policy claims match code | `node tests/policy-facts.mjs` | 30/30 PASS: cookie name, flags and expiry, real localStorage keys, offline IndexedDB and Cache Storage, SQLite, B4–S3, minors |
| Policy Back buttons | `node tests/back-button.mjs` | 3/3 PASS: each policy returns to `/`, and footer links are correct |
| Settings, clear cache | `node tests/settings-clear.mjs` | 6/6 PASS: guest session, with 9 localStorage keys plus an IndexedDB pack and media cache seeded, all removed, and a success toast shown |
| 3D mascot render | `node tests/mascot-render-check.mjs` | PASS: 2 WebGL2 canvases, 4 GLBs returning HTTP 200, 143 of 1123 sampled pixels non-blank, and no failed requests |
| Walk clip playing | `node tests/verify-walk-plays.mjs` | 2/2 canvases ANIMATING, with 25 distinct frames each |
| Reduced motion | `node tests/verify-reduced-motion.mjs` | 2/2 mascots STILL, with the `no-motion` class applied |
| Stride geometry | `node tests/stride-geometry.mjs` | PASS: male leg band 7px plus silhouette 113.3 cells; female silhouette 108.8 cells, because the dress hides leg width |
| Stride silhouette | `node tests/stride-shape.mjs` | PASS: 140 frames, with 16.0% of silhouette changes over half a cycle |
| Mascot clip resolver | `node tests/verify-mascot-clips.mjs` | 9/9 PASS |

Two test-script corrections were needed. `mascot-render-check.mjs` now reads the WebGL framebuffer directly, because the old `drawImage()` path returned a blank bitmap. `stride-geometry.mjs` accepts either a leg-band swing or a silhouette deformation, because the female model's dress masks leg width. Both were false failures, and app code was not changed. See BUG-021.

Raw logs: `/tmp/opencode/{policy-check,policy-facts,back-button,settings-clear,mascot-render-check,verify-walk-plays,verify-reduced-motion,stride-geometry,stride-shape,verify-mascot-clips}.log` (local, not committed).

## 2026-11-14: Final full end-to-end regression, all green

Environment: the dev stack (backend on `:8001`, Vite on `:5174`) with Playwright Chromium and SwiftShader, 65 s between suites so IP rate limits reset. Admin checks used `KWIZBOX_ADMIN_USERNAME=Pblack` plus `KWIZBOX_ADMIN_PASSWORD` from the local credentials file.

The first run that day was 10/11. The duel journey failed 9/10 while waiting for the rival strip to advance to `1/12`. The root cause was a duplicate WebSocket, from reconnect or StrictMode, resetting the opponent's progress, which is BUG-022. After the relay fix, backend tests passed 9/9, the duel journey passed 13/13 on three consecutive runs, and the full regression was rerun clean.

| # | Check | Command | Result |
|---|---|---|---|
| 1 | Backend unit, relay and offline tests | `./venv/bin/python -m pytest tests/ -q` | 9 passed (1.62 s), including the new reconnect test |
| 2 | Offline unit tests | `node --test tests/offlinePractice.test.js` | 4/4 pass |
| 3 | Production build | `npm run build` | OK, only the pre-existing >500 kB chunk warning |
| 4 | Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | 13/13 routes, no fatal errors |
| 5 | Offline practice e2e | `node tests/e2e-offline.mjs http://localhost:5174` | 19/19 PASS |
| 6 | Register, quiz and summary | `node tests/e2e-register.mjs http://localhost:5174` | 15/15 PASS, 0 page errors (`e2e_mwg1x8rv`) |
| 7 | Guest journey | `node tests/e2e-guest.mjs http://localhost:5174` | 5/5 PASS |
| 8 | Engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | 18/18 PASS, 0 page errors |
| 9 | Mascot and PNG share | `node tests/e2e-mascot-share.mjs http://localhost:5174` | 18/18 PASS, 0 page errors |
| 10 | Live duel with two contexts | `node tests/e2e-duel.mjs http://localhost:5174` | 13/13 PASS; challenge `FULGM4`; 0 page errors |
| 11 | Full API e2e | `KWIZBOX_TEST_URL=http://127.0.0.1:8001 node tests/full-e2e.mjs` | 37 passed, 0 failed, printing "FULL APP END-TO-END PASSED" |
| 12 | Security smoke, run last because it trips limits | `node tests/smoke-auth.mjs` | 28 passed, 0 failed: cookie flags, `/auth/me`, headers, 429s and bad admin credentials |

Outcome: 11/11 regression suites plus 12/12 including the security smoke. All the extra policy, storage and mascot suites recorded above are green on the same code, and no product failures remain.

Test isolation: backend pytest ran against its throwaway SQLite DB. The live dev DB question count stayed at 7,922, including the 32 probe rows from the earlier isolation bug, and probe users stayed at 4. E2E journeys added test accounts to the dev DB as expected, leaving 270 users total after the runs.

Raw logs: `/tmp/opencode/e2e-final-2026-11-14.log`, `/tmp/opencode/e2e-full-2026-11-14.log` (the first 10/11 run), `/tmp/opencode/smoke-auth.log` and `/tmp/opencode/duel-rerun*.log`, all local and not committed.

## 2026-11-14: Static-build CSP fix (BUG-023)

The backend-served build on `:8001` showed both hero mascots as untextured gray figures. The diagnosis was that GLTFLoader decodes embedded textures to `blob:` URLs, but the API's CSP allowed only `img-src 'self' data:` and `connect-src 'self'`, so the browser blocked every texture, along with the Google Fonts stylesheets. Vite dev on `:5174` was unaffected because it does not send the API CSP.

The fix allows `blob:` for `img-src`, `connect-src` and `worker-src`, and allows `fonts.googleapis.com` and `fonts.gstatic.com`. Verification:

| Check | Result |
|---|---|
| Backend tests | 9 passed |
| Mascot colours on `:8001` | Restored: the screenshot shows skin tones, a white and blue uniform, a brown bag and striped socks, with no blob or connect CSP errors and no failed requests |
| Routes on `:8001` | 13/13 |
| Guest journey on `:8001` | 5/5 |
| Security smoke | 30 passed, 0 failed, including new assertions that CSP allows blob textures and Google Fonts |

Raw logs: `/tmp/opencode/smoke-auth-csp.log`, `/tmp/opencode/route-smoke-8001.log` and `/tmp/opencode/guest-8001.log`. Screenshots: `/tmp/opencode/mascot-5174.png` (correct dev), `mascot-8001.png` (gray before the fix) and `mascot-csp-fixed.png` (correct after the fix).

## 2026-11-14: Fly.io production deployment

Result: LIVE at <https://kwizbox-gh.fly.dev>. Fly Machine `867653ce026d28` in `jnb`, `shared-cpu-1x` with 512 MB, volume `kwizbox_data` (1 GB) mounted at `/data`, image 75 MB, and a health check passing 1/1. The deployment command was `flyctl deploy --app kwizbox-gh --remote-only --ha=false`.

### Sanitized seed

`scripts/build_production_seed.py` built `deploy/trivia-seed.db` from `backend/trivia.db`:

| Check | Result |
|---|---|
| Questions in seed | 7,890, with the 32 probe rows excluded |
| Probe topics remaining | 0 |
| Users, admins, sessions, audit logs and school codes | 0 each |
| Settings | `maintenance_mode=false`, `max_class_level=B9` |
| Answer counters | reset to 0 |
| SQLite integrity | ok |
| Seed size | 2.9 MiB |

The entrypoint installs this seed only when `/data/trivia.db` is absent. Startup then seeds the super-admin from Fly secrets. The public dashboard after first boot showed 7,890 questions and 0 registered users.

### Pre-deploy simulation (local, `:8090`, production seed)

| Check | Result |
|---|---|
| Backend pytest, including 3 new middleware tests | 12 passed |
| Admin login | 200, role `super_admin` |
| Curriculum manifest | 13 subjects |
| Routes, production build | 13/13 |
| Guest journey | 5/5 |
| Rate limits with 11 distinct `Fly-Client-IP` values | 11 × 200, and `last_ip` matched each header |
| Playwright | both mascots animate, with full colours and no CSP or font errors |

### Public verification

| Check | Result |
|---|---|
| `GET /health` | 200, returning `{"status":"ok","service":"KwizBox"}` |
| `/admin` and policies | 200, 200, 200 and 200 |
| Admin login (`Pblack`) | 200, role `super_admin` |
| `/curriculum/manifest` | 13 subjects |
| Security headers | CSP, HSTS, XFO, COOP and COEP all present |
| Routes | 13/13 |
| Guest journey | 5/5 |
| Security smoke (`smoke-auth.mjs`) | 30 passed, 0 failed |
| Full API e2e | 37/37. The first run was 35/37 only because `KWIZBOX_ADMIN_PASSWORD` was unset; the rerun with it passed 37/37 |
| Register UI e2e | 15/15 |
| Duel WebSocket e2e | 13/13 (challenge `8TPQTM`) |
| Playwright home page | 2 canvases, both mascots on `walk`, full colour, with only the expected signed-out `/auth/me` 401 |
| Machine restart | volume persisted, 26 test users and 7,890 questions before and after, with no re-seed and health 200 |

Deployment fixes found during verification:

- BUG-024: `FlyClientIPMiddleware` restores per-client rate limits and `last_ip` behind the Fly proxy.
- BUG-025: the curriculum manifest path was container-relative, so the manifest is copied into the image.
- BUG-026: asset cache-busting now rewrites every built JS and CSS URL, and the CSP includes the inline SW-kill script hash.

### Test data note

The verification suites intentionally create accounts, because the full e2e fires a 15-call register burst to prove rate limiting. The public dashboard after all runs showed 26 registered test users and 5 games played. They are test artifacts. Removing them requires owner approval plus an md5-verified SQLite backup, as described in `PROJECT_STATUS.md`.

Raw logs: `/tmp/opencode/fly-deploy.log`, `/tmp/opencode/uvicorn_8090.log`, `/tmp/opencode/route-smoke-8090.log`, `/tmp/opencode/guest-8090.log`, `/tmp/opencode/public-route-smoke.log`, `/tmp/opencode/public-guest.log`, `/tmp/opencode/public-smoke-auth.log`, `/tmp/opencode/public-full-e2e-2.log`, `/tmp/opencode/public-e2e-register-2.log`, `/tmp/opencode/public-e2e-duel-2.log` and `/tmp/opencode/public-dashboard-after.json` (all local, not committed). Screenshots: `/tmp/opencode/prod-sim-home.png` and `/tmp/opencode/public-home.png`.

## 2026-11-14: Admin UI token fix (BUG-027)

The owner reported that the production admin login was not working. The API was healthy (`POST /admin/token` returned 200), but the browser returned to the login screen:

- `GET /admin/me` with the freshly issued token returned 401 Not authenticated.
- Cause: `frontend/src/api.js` had stopped sending its `token` argument after user auth moved to the HttpOnly cookie, so admin requests carried no `Authorization` header.
- Fix: send `Authorization: Bearer <token>` when a token is passed, while the backend still prefers the user cookie. Download CSVs with an authenticated `fetch` and a Blob instead of an `<a href>`.

Verification, with Playwright on `:5174` and admin and API requests forwarded to the live backend:

| Check | Result |
|---|---|
| Admin login to dashboard | Pass: 26 registered users and 7,890 questions |
| Admin tabs (Users, Questions, Schools, Leaderboards, Monitor, Settings, Audit, Admins) | 8/8 load |
| Leaderboard CSV export | Pass: `leaderboard-global.csv`, 65 bytes |
| Only HTTP errors | the expected signed-out `/auth/me` 401 |
| Production build | Pass (`vite build`, exit 0) |

The app was redeployed to Fly (`kwizbox-gh`, image `deployment-01M7CT6JANFVJSKH6CZKGZ8PAG`) and re-verified against <https://kwizbox-gh.fly.dev> with a real browser:

- Admin login reaches the dashboard: 26 registered users and 7,890 questions.
- All 8 admin tabs load, and the audit log records the `Pblack` login.
- Leaderboard Export CSV downloads `leaderboard-global.csv`, 65 bytes.
- Volume data survived the redeploy, with the same 26 test users and no re-seed.