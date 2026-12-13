# TEST_RESULTS.md

> Part of `docs/05-testing/`. **Evidence log** — commands run, date, actual
> outcome. Never record an expectation as a result. Append only.

## 2026-11-10 — Initialization session

*No application tests were run this session* — the runtime environment
(`backend/venv`, `frontend/node_modules`) was deliberately not carried to the
new repository home (regenerate per ENVIRONMENT_SETUP.md before first run).
The session's verifications were repository-level:

| Check | Command | Result |
|---|---|---|
| Local vs GitHub divergence | `git fetch origin && git log origin/main..main` | local ahead 4, behind 0 (pre-migration) |
| Repo clone integrity | `git clone` (608 files) | success, working tree clean |
| Question bank copy integrity | `md5sum` both copies | identical: `510732c34ee9893b65723a218d121bb9` |
| Branch tracking fix | `git branch --set-upstream-to=origin/main main` | success |
| NTFS symlink risk | `find . -type l` | none found |
| DB facts for docs | `python3 -c "import sqlite3 …"` | 7,710 questions; 38 users; 141 sessions; 16 subjects; 12 class levels; 13 model classes in `models.py` |
| Loose work capture | `git add … && git commit` | `cf1d9be`, 5 files, tree clean |

## 2026-11-10 — PR #2 review, merge, and question import

| Check | Command | Result |
|---|---|---|
| PR branch structural QA (180 questions) | `python3` analysis of extracted branch JSON | 180/180 valid: answer letters match `answer_index`, 4 distinct options, explanations present, classes B4–B9, subjects Math/Science/Computing |
| Intra-batch duplicates | normalized-text comparison | 0 duplicates |
| Cross-DB duplicates (vs live bank) | normalized text vs all DB questions | 0 of 180 already present (bank was 7,710) |
| Content sample review | 12 random questions read | all correct & curriculum-aligned; explanations match answers; Ghanaian context present |
| Merge PR #2 | `git merge --no-ff origin/manus/add-180-questions-546-725` | clean 'ort' merge (commit `40e155d`), 3,241 insertions in `scripts/questions.json`, no conflicts |
| Pre-import backup (mandatory) | `cp trivia.db trivia.db.bak_20261110_110311_pre_pr2` + `md5sum` | identical hashes `510732c34ee9893b65723a218d121bb9` |
| Import into live DB | `python3 scripts/import_pr2_180.py` | before 7,710 → added 180, skipped 0 → after **7,890**; all 180 verified present; distribution B4–B9 ×30, Math/Science/Computing ×60 |
| Post-import spot-check | direct row query (id 36948846) | options mapped in order, `answer_index` 0 = "7,402" ✓, explanation intact, `is_active`=1, `question_type`='mcq' |
| New bank totals | DB queries | **7,890 questions** — mcq 7,816 + image_mcq 74; Math 3,395 · Science 1,415 · Computing 724; B4 559 · B5 586 · B6 595 · B7 900 · B8 574 · B9 644 |

> Note: app-level tests (backend serving the new questions) were **not** run —
> no runtime environment exists yet (M1 deferred by owner). DB-level
> verification only. Run `smoke-auth.mjs` + a quiz-pack spot check when M1
> environment setup is authorized.

## 2026-11-10 — First GitHub push, first CI run, CI repair

| Check | Command / method | Result |
|---|---|---|
| Push 9 local commits to GitHub | `git push origin main` (after pre-flight: ahead 9 / behind 0, no `.env`/DB files in diff) | fast-forward `9077758..e0366a9`; local `main` = `origin/main` |
| PR #2 state on GitHub | PR page check | auto-marked **Merged** (closed) once `40e155d` landed — no manual close needed |
| CI run #1 (first-ever run of `ci.yml`) | Actions run `42805071620` on `e0366a9` | **failure** — `frontend` ✅ build; `secret-scan` ❌ at "Install gitleaks" (0s); `smoke` ❌ at "Start backend" (~41s health-poll timeout) |
| gitleaks asset name | GitHub release API for v8.18.0 | no `linux_amd64` asset exists → download 404; actual asset is `linux_x64` |
| smoke root cause | code read: `seed_admin.py` + `ci.yml` env block | `seed_super_admin()` calls `sys.exit(1)` when `ADMIN_PASSWORD` unset; job set only `DATABASE_URL` + `JWT_SECRET` → backend exited at startup, health poll exhausted its 40×1s |
| Local gitleaks full-history scan | `/tmp/opencode/gitleaks detect --source . -v` (binary sha256 `6e19050a…` verified against official checksums; v8.18.0) | **52 commits scanned, no leaks found**, exit 0 — pushed history contains no gitleaks-detectable secrets |
| Shallow-checkout scan coverage | depth-1 clone + same gitleaks command | only **1 commit** scanned → CI checkout needs `fetch-depth: 0` (added) or the gate covers just the latest commit |
| Fly Deploy run #1 (first-ever run) | Actions run `42805071750` | failed after 14s — `FLY_API_TOKEN` repo secret never configured; **nothing was deployed** (failed at auth, pre-deploy) |
| Workflow YAML validity after edits | `python3 -c "yaml.safe_load(…)"` | both `ci.yml` and `fly-deploy.yml` valid |
| CI run #2 (fix commits `b2dd269` + `a3a32b2`) | Actions run `42805908080` | **success** in 32s — all 3 jobs green: frontend build ✅; smoke ✅ (backend started with throwaway `ADMIN_PASSWORD`, all smoke checks passed); secret-scan ✅ (gitleaks installed + full scan clean) |
| Fly Deploy gate effective | Actions API: runs of `fly-deploy.yml` | push of `a3a32b2` triggered **no** deploy run (workflow is now manual-only, `workflow_dispatch`) |

> Fixes shipped as `b2dd269` (ci.yml: `linux_x64` asset name, `fetch-depth: 0`,
> throwaway `ADMIN_PASSWORD` for the smoke job) and `a3a32b2` (fly-deploy.yml
> gated to `workflow_dispatch` — hosting deferred by owner). Both CI failures
> were **latent workflow bugs, not regressions from the PR #2 merge**: these
> workflows had never run before this push, and nothing reads
> `scripts/questions.json` at backend startup (verified by code read).

## 2026-11-10 — BUG-007 history purge (owner-approved "remove password from public")

| Check | Command / method | Result |
|---|---|---|
| Full-history sensitive-path scan (pre-flight) | `git log --all --name-only` filtered for db/bak/env + large-blob listing | found 5 sensitive paths, not 1: the known Aug backup, `_backup/backend/trivia.db` (user + 4 admin hashes, 1,701 audit rows), a `_backup/` duplicate of the Aug backup, `backend_deploy.tar.gz` (50 MB), root `trivia.db` (empty) |
| Tarball content inspection | `git cat-file blob` → `tar tzf` / extract | tarball contains `backend/.env` with `JWT_SECRET` **byte-identical to the live secret** (md5 match) + a copy of the Aug DB backup; committed 2026-10-08 — gitleaks never saw it (compressed binary) |
| Other env files in history | `git cat-file blob` on every `.env*` blob | all templates or `VITE_API_URL`-only (public URLs); no other secrets |
| Secret-in-text check | `git grep <JWT value> $(git rev-list --all)` | no matches — the secret existed only inside the tarball |
| Safety bundle | `git bundle create … --all` + `git bundle verify` + md5 | complete history, 85 MB, md5 `7f9f31d5e242430fe10f0f6479f553cd` (off-repo) |
| History rewrite | `git filter-repo v2.47.0 --sensitive-data-removal --replace-refs delete-no-add --invert-paths --path ×5` | completed; 63 commits preserved; 6 branches rewritten (gh-pages kept its SHA — clean lineage) |
| Local post-purge verification | `git log --all --oneline -- <5 paths>`; `git cat-file -e <3 blobs>` | all empty / all blobs unreachable; live `trivia.db` + `backend/.env` untouched on disk |
| Force-push (approved) | `git push origin --force --all` | all 5 rewritten branches landed (`main` `d0dd420`→`5d906a1`, feature/question-types-tf-image→`2d7fd7b`, flyio-new-files→`d29729a`, manus/…→`d23a339`, mascot…→`1d61b55`; gh-pages no-op) |
| GitHub-side verification | API `commits?path=backend/trivia.db.bak_20260819_081244` | **0 commits** touch the purged path |
| JWT rotation | new 256-bit hex in gitignored `backend/.env` (temp copy removed) | old secret (public ~1 month) now invalid; format validated; `git status` confirms .env untracked |
| Residue check | raw.githubusercontent at old SHAs + API commit lookups | `refs/pull/2/head` clean (404 on purged paths); **`refs/pull/1/head` still pins old lineage — DB backup + tarball downloadable at `8c0dd77` (HTTP 200)** → GitHub Support request pending (owner) |

> Also this session: Fly Deploy workflow deleted (owner: "delete the
> deployment not working") — the file never worked (FLY_API_TOKEN never
> configured; nothing ever deployed) and hosting is deferred. Deployment
> configs (`Dockerfile`, `fly.toml`) kept for M2.

## 2026-11-10 — Admin password reset + host-platform teardown (owner directives)

| Check | Command / method | Result |
|---|---|---|
| Compromise confirmation (live vs leaked) | direct hash comparison live DB vs both leaked DB blobs (extracted from the pre-purge bundle) | ALL 4 live admin hashes (`admin`, `mod1`, `qm1`, `Pblack`) **identical to the leaked initial-commit DB**; `mod1`/`qm1` also identical to the Aug backup → all 4 compromised |
| Pre-reset backup (mandatory) | `cp trivia.db trivia.db.bak_20261110_114608_pre_admin_reset` + `md5sum` | identical `07ae3e4669ab1d7b808f88d83c1e9a22` (pre-reset state preserved; gitignored) |
| Password reset | sqlite UPDATE via python + system bcrypt **4.0.1** (the pinned version), rounds=12 | 4 accounts reset to one new strong password; `bcrypt.checkpw` verified against the on-disk DB for all 4 |
| Credentials stored off-repo | `/media/stephen/FILES/KwizBox-admin-credentials-20261110.txt` | written (not committed; DB itself is gitignored) |
| Stale Fly deployment discovered | `curl https://kwizbox-still-bush-3080.fly.dev/health` | **200 — a live KwizBox backend was still running**, deployed 2026-11-04 (pre-relocation code, pre-rotation JWT secret → forgeable tokens); no volumes (no data at risk) |
| Fly app destroyed (owner: "delete the host platforms not working") | `flyctl apps destroy kwizbox-still-bush-3080 --yes` (flyctl authenticated as owner) | "Destroyed app kwizbox-still-bush-3080"; URL now dead (curl 000). A suspended `fly-builder-*` app remains (harmless Fly infrastructure) |
| Host-platform artifacts removed from repo | `git rm` (76 files) | `fly.toml`, root `Dockerfile`, `backend/Dockerfile`, `.dockerignore`, `railway.toml`, root `.htaccess`, `_backup/php-backend/` (dead InfinityFree/PHP platform — its domain no longer resolves), `_backup/vercel.json`, `frontend/.env.production.bak_kwizbox`, `frontend/.env.production.lan_bak` |
| Dead-platform URL checks | curl | infinityfree.io: 000 (dead); fly.dev: destroyed (was 200) |
| Host-platform remote branches deleted | `git push origin --delete gh-pages flyio-new-files` | both deleted (local copies retained; gh-pages served a stale pre-rename "KwizBoz" build via GitHub Pages) |
| Docs synced to removal | DEPLOYMENT_GUIDE, brain.md, CLAUDE.md updated | no doc still claims Fly/Railway configs exist |

## Historical results (from git/brain.md evidence — not re-run today)

| Claim | Evidence | Date |
|---|---|---|
| Full E2E flow (guest → quiz → submit → leaderboard) verified | commit `59cae97` "Add full-app end-to-end smoke test" + roadmap Done | 2026 (pre-relocation) |
| Mascot locomotion: traverse span, facing flips, bob amplitude measured | `measure-locomotion.mjs` (asserts in script) | 2026 |
| Reduced-motion: mascots hold still | `verify-reduced-motion.mjs` | 2026 |
| SQLite→Postgres migration script proven (9,276 rows, 3 bugs fixed) | roadmap Done + `migrate_sqlite_to_pg.py` | 2026 |
| Emulator full guest→quiz→submit flow (Android 11, TCG) | roadmap Done | 2026 |
| CI green with smoke + gitleaks | `.github/workflows/ci.yml` (verify last run on GitHub before relying on it) | — |

> **Rule for future sessions:** every test run gets a row here with the exact
> command, the date, and the real outcome (including failures). Screenshots/
> logs for release milestones may be committed under `docs/05-testing/artifacts/`.

## 2026-11-11 — Environment repair, concurrent-agent audit, early e2e findings

| Check | Command | Result |
|---|---|---|
| Dev env rebuilt (after concurrent agent deleted venv/node_modules) | `backend/venv/bin/pip install -r requirements.txt` | OK — fastapi 0.115.0, **bcrypt 4.0.1 pin honored** |
| Backend started | `ADMIN_PASSWORD=<throwaway> ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001` | UP on 8001; `/health` → `{"status":"ok","service":"KwizBox"}` (docs record `"kwizbox"` — case mismatch, cosmetic) |
| DB backup before e2e | `cp trivia.db → trivia.db.bak_20261111_091514_pre_e2e`; md5 | md5 `c22ca0788cae366550f7ab3fbbb54952` (matches live DB; 3,489,792 bytes; 7,890 questions, 4 admin accounts verified present) |
| Backend pytest | `ADMIN_PASSWORD=<throwaway> ./venv/bin/python -m pytest tests/ -q` | **4/4 FAILED** — `/quiz/pack` and `/quiz/submit` return **401 "Not authenticated"** to cookie-less callers (live curl confirms submit 401); one response-shape mismatch (`KeyError: 'correct'`); tests also need `pytest`+`httpx` installed manually (absent from requirements.txt). Probable link to the 2026-11-10 guest-form submit bug → BUG-009. Full e2e paused at owner request |
| Concurrent agent (Hermes) audit | `~/.hermes/logs/process-results/*.json`, `git status`, `stat` | Purge 08:52–08:57 (284 tracked files in 4 batches: venv/node_modules/DB backups → `_backup models scripts` → root docs → `.agents .hermes .vite`); **re-executed 09:01–09:21 after restore**; deleted both DB safety backups + untracked `INITIALIZATION_REPORT.md` + 5 `frontend/debug-*.mjs`; broke host system-Python fastapi (user-site files stamped 09:09:23). Working tree restored to `89cbee7` **twice** via `git restore .` (all 281–284 tracked deletions recovered; nothing committed by it) |
| System Python integrity | `/usr/bin/python3 -c "import fastapi"` | **BROKEN** — `ImportError: cannot import name 'PYDANTIC_V2'` from `~/.local/lib/python3.12/site-packages` (BUG-008). Repo venv unaffected. |
| Protected-files verification | `for f in README.md AGENTS.md … scripts/questions.json models/README.md _backup/preview …` | All OK after second restore |

## 2026-11-11 — Engagement upgrade session (owner approved all 6): Group A challenge-flow fix

Context: owner approved all six engagement upgrades. Pre-flight DB backup taken before any
backend change (md5 verified). Playwright browser still unavailable (version mismatch —
BUG-012), so verification = live-server curl chains + `npm run build` + synthetic unit checks.

| Check | Command | Result |
|---|---|---|
| DB backup before engagement work | `cp backend/trivia.db backend/trivia.db.bak_20261111_115214_pre_engagement`; `md5sum` both | md5 `445abb45c02fbf8b511ff6971efddf5b` — **matches live DB** (3,489,792 bytes) |
| Frontend production build (all Group A client edits) | `npm run build` (frontend/) | **OK** — 1058 modules, built in 19.77 s (pre-existing >500 kB chunk warning, unchanged) |
| Backend imports with Group A edits | `venv/bin/python -c "import src.main"` | OK |
| Challenge chain e2e — pack determinism | curl: `POST /auth/register` ×2 users, `POST /quiz/challenge/create` (B4/Science → code `73MSSD`), `GET /quiz/challenge/{code}/questions` as both users | Both players get the **same 12 question IDs in the same order**; no `answer_index` leak in payload; 12 questions returned |
| Challenge chain e2e — server-authoritative grading + duplicate guard | curl: `/quiz/check` per question (client flow), `POST /quiz/challenge/73MSSD/submit` ×2 players, resubmit | B: 12/12 correct → **150 pts** (session 480); A: 7/12 → **95 pts** (session 481); second submit by same player → **HTTP 409**; `GET /compare` ranks both (150 > 95) |
| Challenge completion flip (autoflush bug fix) | curl chain on fresh code `746MAV` after `db.flush()` fix; DB inspected via `python3 -c "import sqlite3 …"` | Before fix: 2 players completed but `challenges.status` stayed `open` (pending `existing_cs.status` invisible to the count query — `autoflush=False`). After fix: second submit flips status → **`completed`** in DB and `/compare` |
| Challenge T/F option packing | synthetic `Question(question_type='true_false', option_c='', option_d='')` through `q_to_public_dict` | `['True','False']` (2 options) — matches `/quiz/pack` packing; mcq → 4 options. Live DB has 0 T/F rows (BUG-004), so verified synthetically |
| Backend pytest regression check | `git stash` → `pytest tests/ -q` → `git stash pop` | **4 errors both with and without my changes** (TestClient lifespan `CancelledError`, environment-level) — pre-existing, not caused by Group A. `pytest`+`httpx` were installed into the venv for this check only (requirements.txt untouched) |
| System Python (BUG-008 recheck) | `/usr/bin/python3 -c "import fastapi, pydantic"` | **OK now** — fastapi 0.162.4 / pydantic 2.9.2 imports clean (the broken user-site install was repaired by the concurrent session; BUG-008 marked Resolved) |
| Test-users cleanup | admin status endpoint | Two `e2e-chal-a/b-*` users + 4 quiz sessions (480–483) left in dev DB — dev-only data, harmless; delete via admin users screen if the owner wants them gone |

## 2026-11-12 — Full end-to-end test pass (owner request: "test the app end to end")

Context: Group B (XP/levels/leagues, streak calendar, school leaderboard, avatar fix) was
code-complete but unverified in a browser. Playwright was unblocked by installing the
matching headless-shell build. Dev API access moved to the **same-origin Vite proxy**
(`VITE_API_URL=` empty) because Chrome drops the cross-site `Secure` cookie between
`localhost:5174` and `127.0.0.1:8001` — the app appeared to register but had no session.

| Check | Command | Result |
|---|---|---|
| Backend test suite | `backend/venv/bin/python -m pytest tests/ -q` | **4 passed** (5 warnings) — BUG-009 regression coverage now green |
| Frontend production build | `npm run build` (frontend/) | **OK**, 1,371.13 kB JS / 38.91 kB CSS (pre-existing >500 kB chunk warning only) |
| Route smoke — all pages render, no fatal errors | `node tests/route-smoke.mjs http://localhost:5174` | **13/13 routes** (landing, chooser, play, challenge, quiz, summary, leaderboard, profile, settings, admin, 3 policy pages) |
| UI journey — register → play → summary | `node tests/e2e-register.mjs http://localhost:5174` | **15/15 PASS** — sign-up with class/age/sex, `/auth/me` cookie session, 9 questions answered, summary rendered |
| UI journey — guest | `node tests/e2e-guest.mjs http://localhost:5174` | **5/5 PASS** — guest session, age/gender persisted, `is_guest` |
| UI journey — engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | **18/18 PASS** — Best-streak card + day-streak chip; Profile XP bar (`20 / 100 pts → Level 2`), Bronze league chip, 56-cell streak calendar with today lit; new badges listed; avatar PATCH 200 + persisted `skin=deep` + selected after reload; 5 leaderboard tabs; Schools board rows; **0 page errors** |
| API end-to-end | `KWIZBOX_ADMIN_USERNAME=Pblack KWIZBOX_ADMIN_PASSWORD=… node tests/full-e2e.mjs` | **37/37 PASS** — register/login cookies (HttpOnly/Secure/SameSite=Strict), `/auth/me`, guest, anonymous 401 guard, 7 security headers, register rate-limit 429, quiz pack/check, admin token (good + bad creds), full challenge create→questions→submit→compare |
| Dev-cookie origin fix | `curl -X POST http://localhost:5174/auth/register` | 200 through the Vite proxy with `Set-Cookie: kwizbox_access=…; HttpOnly; SameSite=strict; Secure` — session stored first-party, browser `/auth/me` 200 |
| New bug found during the pass | Playwright page-error capture | **BUG-013**: `/profile` crashed with *"Rendered more hooks than during the previous render"* — `useState` calls sat below the `if (!user) return` early exit. Fixed by hoisting avatar state above the return and syncing it from `user.avatar`; re-ran the engagement suite 18/18 |
| Suite re-run after the fix | route-smoke + all 4 UI/API suites + build + pytest | All green as recorded above |

Notes:
- Admin credentials are no longer hardcoded in `full-e2e.mjs`; supply `KWIZBOX_ADMIN_USERNAME` / `KWIZBOX_ADMIN_PASSWORD`. The dev DB's `admin` account has an older local password, so the run used the `Pblack` super-admin account from the 2026-11-10 reset.
- Rate-limited suites need a ~60 s quiet window before re-running (register 10/min, admin token 5/min).
- Test users created this session: `e2e_mwdo…`, `e2e_eng_…`, `dbg…`, `proxytest_…` in the dev DB (harmless; dev-only).

## 2026-11-12 — Engagement Group C: mascot animation/style/gender + PNG share card

Context: the GLB clips were inspected directly before coding — the exports name
clips `idle_youth_Mascot_Rig`, `celebrate_shs_Mascot_Rig`, … while only `walk`
is bare — confirming why every non-walking 3D mascot T-posed (BUG-015).

| Check | Command | Result |
|---|---|---|
| Clip-name resolver unit checks | `node tests/verify-mascot-clips.mjs` | **9/9 PASS** — exact `walk`, suffix `idle`/`celebrate`/`encourage`, `Armature|idle` style, case-insensitivity, null/empty safety |
| GLB clip inventory | GLB JSON-chunk parse | `walk`; `idle_*_Mascot_Rig`; `celebrate_*`; `encourage_*`; `blink_*` in all four models (youth/shs × male/female) |
| Group C browser e2e | `node tests/e2e-mascot-share.mjs http://localhost:5174` | **18/18 PASS** — 3D resolves `idle_youth_Mascot_Rig`; 2D toggle unmounts canvases, persists `kwiz_mascot_style=2d` across reload; back to 3D; gender PATCH 200 + server `female` + reload uses `data-model="female"`; Summary walking clip = `walk`; **Save PNG** downloads `kwizbox-<nick>-2026-11-12.png`, 658,479 bytes, signature PNG, **1080×1350**; **Share Image** falls back to download where File Share is unsupported; 0 page errors |
| Summary refresh fallback (new bug BUG-014) | browser repro + rerun | Seeded `kwizbox_last_result` then opened `/summary`: previously rendered “No results to show.” because the component called `setTriedStorage()` during render (tree discarded) and its effects sat below the early return. Fixed with a lazy `useState` read + unconditional effects. Now renders and the PNG test above passes |
| Regression — engagement UI | `node tests/e2e-engagement.mjs` | **18/18 PASS** |
| Regression — routes | `node tests/route-smoke.mjs` | **13/13 PASS** |
| Regression — register journey | `node tests/e2e-register.mjs` | **15/15 PASS** |
| Regression — backend | `./venv/bin/python -m pytest tests/ -q` | **4 passed** |
| Production build | `npm run build` | **OK** (same pre-existing chunk warning) |



## 2026-11-12 — Engagement Group D: live duel room (display-only WebSocket)

Context: a duel reuses the existing challenge code and deterministic question
pack. The new `/ws/duel/{code}` relay carries presence/progress/finish only;
scores remain server-authoritative via `/quiz/challenge/{code}/submit` (see
`docs/adr/0002-live-duel-relay.md`).

| Check | Command | Result |
|---|---|---|
| Duel relay backend tests | `./venv/bin/python -m pytest tests/test_duel_ws.py -q` | **3/3 PASS** — two clients share presence; progress/finished relayed to the rival only; numeric fields clamped; a late `progress` cannot un-finish a player; `joined` snapshot includes peers' last progress; `<script> Ada` sanitises to `script Ada`; invalid room code closes with 1008 |
| Full backend suite | `./venv/bin/python -m pytest tests/ -q` | **7 passed** (4 existing + 3 duel) |
| Two-player browser e2e | `node tests/e2e-duel.mjs http://localhost:5174` | **13/13 PASS** — two isolated contexts register; creator makes code `39EJQE`; creator lobby goes live and waits; joiner sees creator; creator sees joiner arrive; 2 lobby avatars; both enter the quiz and see each other in `.duel-strip`; rival advance reads `1/12`; after the joiner answers all 12 and reaches Summary the creator sees `🏁 … Finished · 8/12`; **0 page errors** |
| Dev transport | Vite proxy `/ws → ws://127.0.0.1:8001` (`ws: true`) | Handshake is same-origin so the HttpOnly `kwizbox_access` cookie authenticates the room; nickname comes from the account, not the query string |
| New bug found (BUG-016) | browser repro | Creator page showed **“Not signed in”** despite a valid cookie session: `Challenge.jsx` still checked the now-always-null `token` state. Guard removed; creator flow green in the e2e above |
| Regression — engagement UI | `node tests/e2e-engagement.mjs` | **18/18 PASS** |
| Regression — mascot/share UI | `node tests/e2e-mascot-share.mjs` | **18/18 PASS** |
| Regression — routes | `node tests/route-smoke.mjs` | **13/13 PASS** |
| Regression — register journey | `node tests/e2e-register.mjs` | **15/15 PASS**, exit 0 |
| Production build | `npm run build` | **OK** (same pre-existing >500 kB chunk warning) |

Notes:
- Restart the backend after deploying: the relay lives in process memory and is
  registered in `main.py`. Restart Vite after editing `vite.config.js` so the
  `/ws` proxy is active.
- Rooms are single-worker by design; a multi-worker deployment would need a
  shared pub/sub layer (documented in the ADR).
- Test users from this pass: `e2e_duel_a_…`, `e2e_duel_b_…`, `dbg_duel_…`
  (dev-only, harmless).

## 2026-11-13 — Restore `models/` + `scripts/` and documentation sync

Owner decision: restore the two documented source libraries from before
`e013937` (the unrelated `.agents/skills` deletions stay deleted).

| Check | Command | Result |
|---|---|---|
| Restored file count | `git checkout e013937^ -- models scripts` | **70 files** (26 MB models + 2.4 MB scripts), staged as additions; no other paths touched |
| Manifest integrity | `models/README.md` verification one-liner | **26/26 assets OK** — after recording the committed md5/bytes for the four masters and preserving the export checksums as `source_md5`/`source_bytes` |
| Runtime copy parity | `cmp models/models/<slug>.glb frontend/public/assets/mascots-v2/animated/<shipped>` | **4/4 identical** (`shs_male`, `shs_female`, `youth_male`, `youth_female`) |
| Docs reference check | grep for `models/`, `scripts/`, `VITE_API_URL`, `localStorage` auth, Fly URL | All restored paths resolve; dev guides now describe cookie auth + same-origin proxy; only the known `.env.production` Fly URL remains, flagged for M3/M4 |
| Code impact | none — assets/docs only | No backend/frontend source changed; earlier Group A–D test results remain valid |

Notes:
- `scripts/seed.py` was never at the repo root; it lives at `backend/scripts/seed.py`
  and resolves `../scripts/questions.json`, which is back.
- `frontend/.env.production` still points at the retired Fly URL; replacing it
  requires an approved production backend URL.

### Follow-up — hardcoded admin password scrub (BUG-017)

| Check | Command | Result |
|---|---|---|
| Hardcoded password gone | `grep -rn "Admin@1234" backend/curriculum` | **No matches** — 8 scripts now use `admin_auth.admin_token()` / `ADMIN_PASSWORD`; docs table replaced with a no-credentials note (the value appears only in BUG-017's description) |
| Helper compiles | `python -m py_compile admin_auth.py check_*.py update_topics.py push_questions.py` | **OK** (9 files) |
| Graceful failure | inspect `admin_auth.admin_token()` | Raises `SystemExit("Set KWIZBOX_ADMIN_PASSWORD…")` when the env var is missing; no default secret |
| Docs | `docs/APP_DOCUMENTATION.md`, `docs/UPGRADE_PLAN_AVATAR_CHALLENGE.md` | Plaintext test-account passwords removed |

The `password123` string still appears as a distractor option inside a quiz
question (`scripts/incoming_204_303.json`); it is question content, not a
credential.

## 2026-11-13 — Full end-to-end regression (post-restore)

Environment: dev stack at `98b69b9` — backend `:8001` (SQLite dev DB), Vite
`:5174` with the same-origin proxy and `/ws`. Suites were run sequentially with
65 s gaps so the register rate limit (10/min) reset between them. Admin checks
used `KWIZBOX_ADMIN_USERNAME=Pblack` + `KWIZBOX_ADMIN_PASSWORD` from the local
credentials file.

| # | Check | Command | Result |
|---|---|---|---|
| 1 | Backend unit/relay tests | `./venv/bin/python -m pytest tests/ -q` | **7 passed** (3.61 s) |
| 2 | Production build | `npm run build` | **OK** (17.04 s; only the pre-existing >500 kB chunk warning) |
| 3 | Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | **13/13 routes**, no fatal errors |
| 4 | Register → quiz → summary | `node tests/e2e-register.mjs http://localhost:5174` | **15/15 PASS**, 0 page errors |
| 5 | Guest journey | `node tests/e2e-guest.mjs http://localhost:5174` | **5/5 PASS** (cookie session, age/gender persisted, `is_guest`) |
| 6 | Engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors |
| 7 | Mascot + PNG share | `node tests/e2e-mascot-share.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors |
| 8 | Live duel (two contexts) | `node tests/e2e-duel.mjs http://localhost:5174` | **13/13 PASS**; challenge `8YJZ7S`; lobby presence, rival strip `1/12`, `Finished`; 0 page errors |
| 9 | Full API e2e | `KWIZBOX_TEST_URL=http://127.0.0.1:8001 node tests/full-e2e.mjs` | **37 passed, 0 failed** — “FULL APP END-TO-END PASSED” (auth/cookie, headers, rate limits, quiz, admin, challenge compare) |

**Outcome:** 9/9 suites green, no new bugs found (BUG-017 remains the only
change since the last full pass). Test users created during this run:
`e2e_mwestgyd`, `e2e_eng_mwesxmou`, `e2e_mascot_mwet07ud`, duel pair
`e2e_duel_*`, plus full-e2e `fullci_*` (dev DB only, harmless).

Raw log: `/tmp/opencode/e2e-2026-11-13.log` (local, not committed).

## 2026-11-13 — Offline practice (device-local packs + local grading)

Environment: dev stack with the offline changes — backend `:8001` (SQLite dev
DB), Vite `:5174` (same-origin proxy incl. `/quiz/offline-pack`). The backend
test suite uses an isolated temp SQLite DB, so the live dev DB is untouched.

| Check | Command | Result |
|---|---|---|
| Backend suite (incl. new offline test) | `./venv/bin/python -m pytest tests/ -q` | **8 passed** (5.94 s first run; 2.06 s in the regression) |
| Answer key only on the offline endpoint | `test_offline_pack_returns_answer_key_without_side_effects` | `/quiz/pack` has no `answer_index`/`explanation`; `/quiz/offline-pack` returns `answer_index=2` + explanation + 4 options |
| No live side effects | same test, DB assertions | **0** `QuizSession` and **0** `UserQuestionSeen` rows after an authenticated download |
| Daily challenge refusal | same test, `daily: true` | **HTTP 400** |
| Frontend unit tests | `node --test tests/offlinePractice.test.js` | **4/4 pass** — scoring parity (base/speed/streak), result shape, unknown-question rejection, storage fallback |
| Production build | `npm run build` | **OK** (7.55 s first run; 5.25 s in the regression; only the pre-existing >500 kB chunk warning) |
| Offline browser e2e | `node tests/e2e-offline.mjs http://127.0.0.1:5174` | **19/19 PASS** |
| Live endpoint spot check | `curl POST /quiz/offline-pack` | 200; keys include `answer_index` + `explanation`; `/quiz/pack` still leaks neither |

Offline e2e details (headless Chromium, 412×915, one context):
1. `/choose-quiz` renders the offline card; save downloads exactly one pack.
2. The selected topic (B4 Mathematics / Algebraic Expressions) had **9**
   questions, so the test asserts against the actual pack size, not a hardcoded
   12.
3. `context.setOffline(true)` switches the card status to offline; the saved
   pack starts at `/quiz?offline=true` and shows the device-only banner.
4. All 9 questions are answered and graded locally; Summary shows the offline
   banner, lists all 9 reviews, shows a score (sample run: 20 pts), hides the
   leaderboard action, and stores `offline: true` / `session_id: 0` / `total: 9`.
5. **Zero** `/quiz/*` or `/auth/*` requests were made after going offline; no
   uncaught page errors.

Notes:
- Storage: IndexedDB `kwizbox-offline-practice` / store `packs` / key `active`;
  localStorage fallback `kwizbox_offline_practice_pack`; media cache
  `kwizbox-offline-media` (removed by “Remove”).
- Pack size is capped at 12 but depends on the pool; a topic may yield fewer.
- Web caveat: with the PWA service worker disabled, an offline page reload needs
  a connection even though an open app keeps working. Native/Capacitor bundles
  the shell.
- No product bugs found. The first e2e run failed only because the test assumed
  12 questions; the assertion now uses the real pack size.

## 2026-11-13 — Full end-to-end regression (offline practice)

Environment: dev stack with the offline changes — backend `:8001` (SQLite dev
DB), Vite `:5174` with the same-origin proxy incl. `/quiz/offline-pack` and
`/ws`. Suites ran sequentially with 65 s gaps so the register rate limit
(10/min) reset. Admin checks used `KWIZBOX_ADMIN_USERNAME=Pblack` +
`KWIZBOX_ADMIN_PASSWORD` from the local credentials file.

| # | Check | Command | Result |
|---|---|---|---|
| 1 | Backend unit/relay/offline tests | `./venv/bin/python -m pytest tests/ -q` | **8 passed** (2.06 s) |
| 2 | Offline unit tests | `node --test tests/offlinePractice.test.js` | **4/4 pass** (63 ms) |
| 3 | Production build | `npm run build` | **OK** (5.25 s; only the pre-existing >500 kB chunk warning) |
| 4 | Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | **13/13 routes**, no fatal errors |
| 5 | Offline practice e2e | `node tests/e2e-offline.mjs http://localhost:5174` | **19/19 PASS** — download, `setOffline(true)`, 9-question pack played, Summary device-only banner, zero quiz/auth requests offline |
| 6 | Register → quiz → summary | `node tests/e2e-register.mjs http://localhost:5174` | **15/15 PASS**, 0 page errors (`e2e_mweulfm2`) |
| 7 | Guest journey | `node tests/e2e-guest.mjs http://localhost:5174` | **5/5 PASS** (cookie session, age/gender persisted, `is_guest`) |
| 8 | Engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors (`e2e_eng_mweupll7`) |
| 9 | Mascot + PNG share | `node tests/e2e-mascot-share.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors (`e2e_mascot_mweus9k1`) |
| 10 | Live duel (two contexts) | `node tests/e2e-duel.mjs http://localhost:5174` | **13/13 PASS**; challenge `AAGXHE`; lobby presence, rival strip, `Finished`; 0 page errors |
| 11 | Full API e2e | `KWIZBOX_TEST_URL=http://127.0.0.1:8001 node tests/full-e2e.mjs` | **37 passed, 0 failed** — “FULL APP END-TO-END PASSED” |

**Outcome:** 11/11 suites green; no new bugs. Test users created this run:
`e2e_mweulfm2`, `e2e_eng_mweupll7`, `e2e_mascot_mweus9k1`, duel pair
`e2e_duel_*`, plus full-e2e `fullci_*` (dev DB only, harmless).

Raw log: `/tmp/opencode/e2e-offline-2026-11-13.log` (local, not committed).

## 2026-11-14 — Extra verification suites (policy, storage, mascot)

Environment: dev stack (backend `:8001`, Vite `:5174`) after BUG-018/019/020/021
fixes. Playwright Chromium with SwiftShader; each script run from `frontend/`.

| Check | Command | Result |
|---|---|---|
| Policy pages render | `node tests/policy-check.mjs` | **3/3 pages** — 10/11/14 sections, 886/840/748 words, Back button present, 0 page errors |
| Policy claims match code | `node tests/policy-facts.mjs` | **30/30 PASS** — cookie name/flags/expiry, real localStorage keys, offline IndexedDB/Cache Storage, SQLite, B4–S3, minors |
| Policy Back buttons | `node tests/back-button.mjs` | **3/3 PASS** — each policy returns to `/`; footer links correct |
| Settings → Clear Cache | `node tests/settings-clear.mjs` | **6/6 PASS** — guest session; 9 localStorage keys + IndexedDB pack + media cache seeded, all removed, success toast shown |
| 3D mascot render | `node tests/mascot-render-check.mjs` | **PASS** — 2 WebGL2 canvases, 4 GLBs HTTP 200, 143/1123 sampled pixels non-blank; no failed requests |
| Walk clip playing | `node tests/verify-walk-plays.mjs` | **2/2 canvases ANIMATING** (25 distinct frames each) |
| Reduced motion | `node tests/verify-reduced-motion.mjs` | **2/2 mascots STILL**, `no-motion` class applied |
| Stride geometry | `node tests/stride-geometry.mjs` | **PASS** — male leg band 7px + silhouette 113.3 cells; female silhouette 108.8 cells (dress hides leg width) |
| Stride silhouette | `node tests/stride-shape.mjs` | **PASS** — 140 frames; 16.0% of silhouette changes over half a cycle |
| Mascot clip resolver | `node tests/verify-mascot-clips.mjs` | **9/9 PASS** |

**Test-script corrections:** `mascot-render-check.mjs` now reads the WebGL
framebuffer directly (the old `drawImage()` path returned a blank bitmap), and
`stride-geometry.mjs` accepts either a leg-band swing or silhouette deformation
(the female model's dress masks leg width). Both were false failures; app code
was not changed. Details: BUG-021.

Raw logs: `/tmp/opencode/{policy-check,policy-facts,back-button,settings-clear,mascot-render-check,verify-walk-plays,verify-reduced-motion,stride-geometry,stride-shape,verify-mascot-clips}.log` (local, not committed).

## 2026-11-14 — Final full end-to-end regression (all green)

Environment: dev stack (backend `:8001`, Vite `:5174`), Playwright Chromium
with SwiftShader, 65 s between suites so IP rate limits reset. Admin checks used
`KWIZBOX_ADMIN_USERNAME=Pblack` + `KWIZBOX_ADMIN_PASSWORD` from the local
credentials file.

First run this day was **10/11**: the duel journey failed 9/10 while waiting for
the rival strip to advance to `1/12`. Root cause was a duplicate WebSocket
(reconnect/StrictMode) resetting the opponent's progress — **BUG-022**. After
the relay fix, backend tests passed **9/9**, the duel journey passed **13/13 on
three consecutive runs**, and the full regression was rerun clean:

| # | Check | Command | Result |
|---|---|---|---|
| 1 | Backend unit/relay/offline tests | `./venv/bin/python -m pytest tests/ -q` | **9 passed** (1.62 s) — includes the new reconnect test |
| 2 | Offline unit tests | `node --test tests/offlinePractice.test.js` | **4/4 pass** |
| 3 | Production build | `npm run build` | **OK** (only the pre-existing >500 kB chunk warning) |
| 4 | Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | **13/13 routes**, no fatal errors |
| 5 | Offline practice e2e | `node tests/e2e-offline.mjs http://localhost:5174` | **19/19 PASS** |
| 6 | Register → quiz → summary | `node tests/e2e-register.mjs http://localhost:5174` | **15/15 PASS**, 0 page errors (`e2e_mwg1x8rv`) |
| 7 | Guest journey | `node tests/e2e-guest.mjs http://localhost:5174` | **5/5 PASS** |
| 8 | Engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors |
| 9 | Mascot + PNG share | `node tests/e2e-mascot-share.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors |
| 10 | Live duel (two contexts) | `node tests/e2e-duel.mjs http://localhost:5174` | **13/13 PASS**; challenge `FULGM4`; 0 page errors |
| 11 | Full API e2e | `KWIZBOX_TEST_URL=http://127.0.0.1:8001 node tests/full-e2e.mjs` | **37 passed, 0 failed** — “FULL APP END-TO-END PASSED” |
| 12 | Security smoke (last, trips limits) | `node tests/smoke-auth.mjs` | **28 passed, 0 failed** — cookie flags, `/auth/me`, headers, 429s, bad admin creds |

**Outcome:** 11/11 regression suites + 12/12 including the security smoke; all
extra policy/storage/mascot suites recorded above are green on the same code.
No product failures remain.

**Test isolation:** backend pytest ran against its throwaway SQLite DB.
Live dev DB question count stayed **7,922** (including the 32 probe rows from
the earlier isolation bug); probe users stayed at **4**. E2E journeys added
test accounts to the dev DB as expected (270 users total after the runs).

Raw logs: `/tmp/opencode/e2e-final-2026-11-14.log`,
`/tmp/opencode/e2e-full-2026-11-14.log` (first 10/11 run),
`/tmp/opencode/smoke-auth.log`, `/tmp/opencode/duel-rerun*.log` (local, not
committed).

## 2026-11-14 — Static-build CSP fix (BUG-023)

The backend-served build at `:8001` showed both hero mascots as untextured gray
figures. Diagnosis: GLTFLoader decodes embedded textures to `blob:` URLs, but
the API's CSP allowed only `img-src 'self' data:` / `connect-src 'self'`; the
browser blocked every texture (and the Google Fonts stylesheets). Vite dev at
`:5174` was unaffected because it does not send the API CSP.

Fix: allow `blob:` for `img-src`, `connect-src`, and `worker-src`, and allow
`fonts.googleapis.com` / `fonts.gstatic.com`. Verified:

| Check | Result |
|---|---|
| Backend tests | **9 passed** |
| Mascot colours at `:8001` | **Restored** — screenshot shows skin tones, white/blue uniform, brown bag, striped socks; no blob/connect CSP errors, no failed requests |
| Routes at `:8001` | **13/13** |
| Guest journey at `:8001` | **5/5** |
| Security smoke | **30 passed, 0 failed** — includes new assertions that CSP allows blob textures and Google Fonts |

Raw logs: `/tmp/opencode/smoke-auth-csp.log`,
`/tmp/opencode/route-smoke-8001.log`, `/tmp/opencode/guest-8001.log`;
screenshots `/tmp/opencode/mascot-5174.png` (correct dev), `mascot-8001.png`
(gray before fix), `mascot-csp-fixed.png` (correct after fix).

## 2026-11-14 — Fly.io production deployment

**Result: LIVE at <https://kwizbox-gh.fly.dev>.** Fly Machine
`867653ce026d28` in `jnb`, `shared-cpu-1x` / 512 MB, volume
`kwizbox_data` (1 GB) mounted at `/data`, image 75 MB, health check 1/1
passing. Deployment command:
`flyctl deploy --app kwizbox-gh --remote-only --ha=false`.

### Sanitized seed

`scripts/build_production_seed.py` built `deploy/trivia-seed.db` from
`backend/trivia.db`:

| Check | Result |
|---|---|
| Questions in seed | **7,890** (32 probe rows excluded) |
| Probe topics remaining | **0** |
| Users / admins / sessions / audit logs / school codes | **0 each** |
| Settings | `maintenance_mode=false`, `max_class_level=B9` |
| Answer counters | reset to 0 |
| SQLite integrity | **ok** |
| Seed size | 2.9 MiB |

The entrypoint installs this seed only when `/data/trivia.db` is absent.
Startup then seeds the super-admin from Fly secrets. Public dashboard after
first boot: **7,890 questions, 0 registered users**.

### Pre-deploy simulation (local, `:8090`, production seed)

| Check | Result |
|---|---|
| Backend pytest (incl. 3 new middleware tests) | **12 passed** |
| Admin login | **200**, role `super_admin` |
| Curriculum manifest | **13 subjects** |
| Routes (production build) | **13/13** |
| Guest journey | **5/5** |
| Rate limits with 11 distinct `Fly-Client-IP` values | **11 × 200**; `last_ip` matched each header |
| Playwright | both mascots animate; full colours; no CSP/font errors |

### Public verification

| Check | Result |
|---|---|
| `GET /health` | **200** `{"status":"ok","service":"KwizBox"}` |
| `/admin` + policies | **200 / 200 / 200 / 200** |
| Admin login (`Pblack`) | **200**, role `super_admin` |
| `/curriculum/manifest` | **13 subjects** |
| Security headers | CSP, HSTS, XFO, COOP, COEP all present |
| Routes | **13/13** |
| Guest journey | **5/5** |
| Security smoke (`smoke-auth.mjs`) | **30 passed, 0 failed** |
| Full API e2e | **37/37** (first run 35/37 only because `KWIZBOX_ADMIN_PASSWORD` was unset; rerun with it passed 37/37) |
| Register UI e2e | **15/15** |
| Duel WebSocket e2e | **13/13** (challenge `8TPQTM`) |
| Playwright home page | 2 canvases, both mascots `walk`, full colour; only expected signed-out `/auth/me` 401 |
| Machine restart | volume persisted: **26 test users / 7,890 questions** before and after; no re-seed; health 200 |

### Deployment fixes found during verification

- **BUG-024:** `FlyClientIPMiddleware` restores per-client rate limits and
  `last_ip` behind the Fly proxy.
- **BUG-025:** curriculum manifest path made container-relative; manifest
  copied into the image.
- **BUG-026:** asset cache-busting now rewrites every built JS/CSS URL; CSP
  includes the inline SW-kill script hash.

### Test data note

The verification suites intentionally create accounts (the full e2e fires a
15-call register burst to prove rate limiting). Public dashboard after all
runs: **26 registered test users, 5 games played**. They are test artifacts;
removing them requires owner approval plus an md5-verified SQLite backup (see
`PROJECT_STATUS.md`).

Raw logs: `/tmp/opencode/fly-deploy.log`,
`/tmp/opencode/uvicorn_8090.log`, `/tmp/opencode/route-smoke-8090.log`,
`/tmp/opencode/guest-8090.log`, `/tmp/opencode/public-route-smoke.log`,
`/tmp/opencode/public-guest.log`, `/tmp/opencode/public-smoke-auth.log`,
`/tmp/opencode/public-full-e2e-2.log`,
`/tmp/opencode/public-e2e-register-2.log`,
`/tmp/opencode/public-e2e-duel-2.log`,
`/tmp/opencode/public-dashboard-after.json` (local, not committed).
Screenshots: `/tmp/opencode/prod-sim-home.png`, `/tmp/opencode/public-home.png`.

## 2026-11-14 — Admin UI token fix (BUG-027)

The owner reported that the production admin login “not working”. The API was
healthy (`POST /admin/token` 200), but the browser returned to the login screen:

- `GET /admin/me` with the freshly issued token → **401 Not authenticated**
- Cause: `frontend/src/api.js` had stopped sending its `token` argument after
  user auth moved to the HttpOnly cookie, so admin requests carried no
  `Authorization` header.
- Fix: send `Authorization: Bearer <token>` when a token is passed (the backend
  still prefers the user cookie), and download CSVs with an authenticated
  `fetch` + Blob instead of an `<a href>`.

Verification (Playwright, frontend on `:5174`, admin/API requests forwarded to
the live backend):

| Check | Result |
|---|---|
| Admin login → dashboard | **Pass** — 26 registered users, 7,890 questions |
| Admin tabs (Users, Questions, Schools, Leaderboards, Monitor, Settings, Audit, Admins) | **8/8 load** |
| Leaderboard CSV export | **Pass** — `leaderboard-global.csv` (65 bytes) |
| Only HTTP errors | expected signed-out `/auth/me` 401 |
| Production build | **Pass** (`vite build`, exit 0) |

Redeployed to Fly (`kwizbox-gh`, image `deployment-01M7CT6JANFVJSKH6CZKGZ8PAG`)
and re-verified against <https://kwizbox-gh.fly.dev> with a real browser:

- Admin login reaches the dashboard: **26 registered users, 7,890 questions**.
- All 8 admin tabs load; the audit log records the `Pblack` login.
- Leaderboard **Export CSV** downloads `leaderboard-global.csv` (65 bytes).
- Volume data survived the redeploy (same 26 test users; no re-seed).


## 2026-12-13 — Gameplay audit repair (review branch)

Base: `ae0c9aa5959b3e55e4e3aefbff98a0330692cd9e`. No production database writes, deployment or live gameplay performed by this change.

| Check | Outcome |
|---|---|
| Pure shared scoring vectors | 14/14 assertions passed in the editing JavaScript runtime using the exact helper functions emitted into quizRules.js (including Rust half-even ties). |
| Curriculum selection vectors | 5/5 passed in the same runtime, including empty curriculum. |
| Node repository regression tests | Added quizRules.test.js; existing offlinePractice.test.js retained; not executed in repository runtime (GitHub clone unavailable in this environment). |
| Browser regression | Added e2e-gameplay-audit.mjs with mocked local API failure, retry, frozen timer, two-answer submit and deep-link selection; not run. |
| Build / full suite | Not run locally; require CI and real Rust-backed browser tests before merge. |

Acceptance commands from frontend/: `node --test tests/quizRules.test.js tests/offlinePractice.test.js`, `npm run build`, `node tests/e2e-gameplay-audit.mjs http://127.0.0.1:5174`, and existing `e2e-offline.mjs`, `e2e-guest.mjs`, `e2e-duel.mjs` against an isolated test instance. Run with supported Node/npm dependencies and installed Playwright Chromium. Verify no quiz check failure can change question index, point preview matches final feedback in normal and challenge modes, and offline practice is device-local. Full browser-offline cold start remains open (BUG-035); separately verify service-worker migration, auth/API bypass, asset caching, and Rust/Python rollback before implementing it.

## 2026-12-13 — second audit and follow-up validation

Source: main `ae0c9aa5959b3e55e4e3aefbff98a0330692cd9e`; earlier repair head `a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7`. Full methods, reproduction and limits: [GAMEPLAY_AUDIT_2026-12-13.md](GAMEPLAY_AUDIT_2026-12-13.md).

- Live browser: homepage returned a global React error for failed WebGL context creation, reproduced on one reload. This is conditional on WebGL failure, not a claim that every device fails.
- Live direct routes: `/quiz` and `/admin` each returned HTTP 404 with `{"detail":"Not Found"}`.
- Actual command in fetched PR frontend snapshot: `node --test tests/quizRules.test.js tests/offlinePractice.test.js` — **7 passed, 0 failed**, exit 0. This supersedes the earlier “Node test runner not run” status for those two files.
- [CI run 49100148040](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49100148040) completed successfully: frontend build, Python authentication smoke and gitleaks. The earlier “build not run” referred to this editing runtime; GitHub has now built the exact repair commit successfully.
- `node frontend_audit/probe.mjs` — exit 0, reproduced actual Profile effect TypeError; actual badge evaluator omitted cumulative awards after 120 correct answers/1500 lifetime points; actual share-text builder used day streak 1 instead of best answer streak 12 and a legacy destination.
- `node logout-probe.mjs` — exit 0, actual AuthProvider body with hook/API stubs made zero logout API calls; remount restored the synthetic account. Not a live-cookie test.
- `python3 backend_audit/probes.py` — exit 0, five isolated source/SQL probes. Exact Rust SQL on in-memory baseline schema: identical 15-point result twice created sessions 1/2 and 30 lifetime points; exact nickname lookup chose an older guest. Equivalent challenge/daily algorithms showed duplicate answer credit and a daily pack changed by exclusions. Optional-auth source inspection confirmed missing revocation/active guards. **No Rust HTTP route was executed.**
- `python3 routing_audit/path-containment-probe.py` — exit 0, temporary synthetic marker outside dist passed the current join/file-read algorithm; production path reachability untested.
- `node --check routing_audit/sw-kill.js` — exit **1**, `SyntaxError: Unexpected token ';'`. This expected failure demonstrates the Rust BUG-026 regression; it is not a passing regression test.
- Official Axum 0.8.4 layer semantics checked against router ordering; HTML/static header verification still pending.
- Audit diagnostic runtime: Node v24.24.0. Diagnostic scripts used temporary source snapshots and are not shipped CI tests.
- **Not run:** gameplay browser regression, Rust build/integration suite, authenticated live journey, actual mobile device tests, production scoring/security probes, whole-bank content validation.
- **Changes in this follow-up:** documentation only; BUG-036–051 open, BUG-026 Rust regression reopened. No application fixes, merge, deployment, accounts, messages to users, or production data writes.

## 2026-12-13 — implemented repair batch: final local validation

Starting snapshot: `13b27daca65762267ba9807c9bba245e6465afda` on
`fix/gameplay-audit-2026-12-13`. This entry supersedes the previous audit's
“not run” status for the explicitly listed checks. Every database/browser
fixture here is isolated; production data and production accounts were not used.

### Executed gates

| Gate | Actual command / environment | Outcome |
|---|---|---|
| Rust formatting | `cd backend-rust && cargo fmt --all -- --check` | Passed, exit 0 |
| Rust static warnings | `cargo clippy --locked --all-targets -- -D warnings` | Passed, exit 0 |
| Complete Rust test targets | `cargo test --locked --all-targets` | **169 passed, 0 failed, 0 ignored**, across 20 target reports (including the zero-test main target); exit 0 |
| Rust server build | `cargo build --locked --bin kwizbox-backend` | Passed, exit 0; debug test server used below |
| Frontend helper/recovery tests | `cd frontend && node --test tests/*.test.js` | **17 passed, 0 failed**, exit 0 |
| Built frontend | `npm run build` | Passed, exit 0. Vite still reports a non-fatal large lazy 3D chunk warning. |
| Frontend browser journeys with fixture API | `node tests/run-gameplay-browser.mjs` | **14/14 scenarios passed**: seven gameplay audit and seven UI cases; exit 0 |
| Built frontend + actual Rust HTTP + temporary SQLite | `node tests/e2e-rust-gameplay.mjs` | **4/4 scenarios passed**, exit 0, including the final refresh guard, real leaderboard UI and corrected default token lifetime. |
| Patch whitespace | `git diff --check` | Clean |

Local runtime: Rust **1.100.1**, Node **24.24.0**, exact npm lockfile. Playwright's
browser download was unavailable in this environment; an external temporary
Chromium **158.0.8127.0** binary was used via
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium`. It is not a project dependency
or committed binary. Browser launch used the ordinary `--no-sandbox` option;
no disabled web-security setting was used. One scenario deliberately disabled
WebGL. CI installs Chromium from the locked Playwright package instead.

### What the Rust tests prove

The complete count includes the existing library, authentication, admin,
curriculum, duel, offline, progress, scoring/parity and maintenance targets.
The new integrity target and expanded targets exercise the actual Axum router
with disposable SQLite:

- A repeated or simultaneous identical normal submission returns the stored result and credits one bound session. Two open packs cannot complete one another's sessions. Wrong owner, altered/reordered/missing IDs, changed configuration, invalid options/times and changed replay are rejected.
- A valid issued snapshot keeps grading/feedback stable after bank edits or deletion. An injected write failure rolls back usage, session, progress, period and completion writes. Anonymous results do not credit an account; registered guests retain their existing behavior.
- Initial attempt expiry is enforced. An identical completed retry remains available after expiry. Daily packs ignore exclusions, including populated history.
- Challenge duplicate/empty/partial/extra/invalid-option sets fail before scored writes. Concurrent completions cannot create two scored sessions for one player.
- Revoked, changed-epoch and disabled credentials do not resolve an account through optional auth. Cookie logout expires the cookie and tolerates repeat/anonymous calls; registered login bypasses an older same-nickname guest. Account/guest deletion cleans owned attempts.
- Root, quiz, admin and Profile documents plus assets/API errors get the intended headers. Static lookup rejects parent/encoded/absolute/backslash/NUL and escaping-symlink fixtures. These requests target only a test-owned marker, never a production file.
- Fresh and existing schema paths preserve existing application data while adding attempts. Maintenance counts them, reports orphan references, leaves valid anonymous references alone, and can inspect a legacy database read-only without migrating it.
- Public leaderboard routes work under `/quiz` and `/api/quiz`, preserve public field/filter/period contracts and school eligibility, and share their existing alias rate quotas. The new target reports eight passes (seven new route cases plus the shared fixture check).

### What the frontend browser tests prove

The Vite runner binds loopback, disables backend proxies, pins requests to the
fixture origin and fails if an API request escapes the mock handlers. It starts
Vite and browser children in one network namespace and closes them afterwards.

- Failed/delayed answer checks do not skip a question or lose its original timing. A failed submission is retried with the identical serialized body after further time passes. Independent scoring expectations are 15+16 for the normal vector and 10+25 for the challenge vector.
- Daily mode sends no exclusions after earlier free play demonstrably populated history; chooser deep links remain selected; normal checks/submissions carry their issued attempt ID; challenge submission sends an array.
- A terminal 410 check offers restart, performs no submission, and does not offer an endless connection retry.
- A registered learner reaches a saved Summary while progress refresh is still pending, with one submission. Releasing the authoritative progress crosses the cumulative badge threshold. An older delayed refresh cannot replace newer Profile totals; the latter test reproduced 1200 reverting to 505 before the request-sequence guard and passes afterwards.
- Fresh/reloaded homepage works without WebGL; a later renderer failure is contained locally. Logout failure keeps identity visible, then retry and reload stay signed out. Guest signup failure preserves the form/guest, then success opens the signed-in flow.
- First-badge Summary-to-Profile remains usable. Share text/streak and a real PNG download are checked. At 412×915, Close is normally clickable after fixing the overflowing action row. Profile shows a refresh error and recovers on retry. Successful account deletion clears UI identity without a redundant logout of the deleted account.

### Built-app / Rust integration details

`e2e-rust-gameplay.mjs` starts the compiled Rust server with a new temporary
SQLite file, the built frontend, and test-only credentials. It does not accept
a deployed base URL. The seed begins as the legacy schema, so startup also
executes the additive upgrade path.

1. The real built homepage remains usable with WebGL disabled; its title is KwizBox. Root, quiz, admin and Profile document requests return HTML with CSP.
2. The browser receives a real 64-character attempt header. A twelve-question result commits on the server, then the test interrupts only response delivery. The UI retries the identical payload, gets the original session/score, and the account still has twelve answered questions and one quiz's points. The test observes the application's own progress response, navigates within the same SPA to Profile, deliberately fails Profile's extra refresh, and verifies that the context already contains the updated totals. The actual public player board displays the score and the school endpoint returns its expected empty fixture state.
3. The real challenge flow sends twelve unique answers as an array and receives an official 120-point result, without the unofficial fallback.
4. A real registered cookie is HttpOnly/Secure with the corrected default `Max-Age=2592000`. The Profile logout button expires it; reload stays signed out and the actual `/auth/me` returns 401.

These are controlled local fault injections around the actual Rust server,
not production tests. The two intentional faults are lost response delivery
and the later Profile refresh error.

### Verification adjustments and deliberate compatibility changes

Two existing admin parity assertions aged out because their captured seed was
fixed at December 11 while the routes use the current UTC day/week/month.
Comparison confirmed the affected production functions and seed were unchanged
from the starting snapshot; exact SQLite queries reproduced the date dependence.
Only those test setups now align period membership to today, with captured data
files and expected counts/scores preserved. A two-second auth-test timeout also
caused one bcrypt-backed test to time out under parallel load; the test fixture
now uses the existing production default of 15 seconds. Production timeout
behavior was not changed.

The recovery script intentionally has new bytes, so the strict security-parity
CSP expectation was updated to its new hash. Independent Node tests parse the
actual Rust string, compute its hash and execute cleanup/query-preservation
behavior. They retain device-local offline media and avoid reload loops on
cleanup failure.

Old unbound normal submissions and the historical partial challenge submission
are intentionally rejected. Captured Python fixtures remain unchanged; test
expectations explicitly document these stricter contracts. Historical scoring
vectors use a clearly marked disposable-snapshot ordering helper; separate
integrity tests use untouched issued order and reject client reordering. No
regression tests were ignored or removed to obtain a pass.

### Limits and remote status

This validates the checked source and isolated local runtime. It does not claim
a production rollout, real Android/iOS hardware acceptance, a container/release
image build, a whole-bank content audit, challenge-key snapshots, or web offline
cold-start support. BUG-035 remains open. The new attempt retention policy is
explicitly undefined beyond preserving stored retries; no purge was run.

The expanded workflow now adds Rust and browser gates while retaining Python
smoke and gitleaks. Remote CI for the new repair commit is pending publication;
older successful runs cover only their earlier commit snapshots. Append the
actual new run URL and result after it finishes.

## 2026-12-13 — remote repair CI and production-image preparation

Repair source: `eb14a762caceacff85edfa7efd11da12b5673007` on
`fix/gameplay-audit-2026-12-13`, [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4).
The prior entry's remote-CI-pending statement is historical.

| Check | Evidence | Actual result |
|---|---|---|
| Remote repair CI | [Run 49103506047](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49103506047) | All four jobs completed successfully: `secret-scan`, `frontend`, `rust`, `smoke`. |
| Rust job | Same run, job 151046759632 | Repository-pinned toolchain, fmt, clippy, all-target tests, server/frontend builds and built-frontend/Rust/SQLite browser integration all passed. |
| Frontend job | Same run, job 151046759612 | Locked dependencies, frontend build, helper/recovery tests and isolated browser regressions all passed. |
| Clean-checkout image review | `backend-rust/Dockerfile`, repository tree and Rust startup | Found an absent, unused `deploy/trivia-seed.db` COPY (BUG-056). Removed it; no production database or seed is added to Git or the image. |
| New verifier syntax/CLI | `python3 -m py_compile scripts/verify_rust_image.py`; `python3 scripts/verify_rust_image.py --help` | Both exited 0. The verifier accepts only an already-built local image and creates its own disposable database. |
| New verifier fixture/assertions | Synthetic 13-table fixture plus migration 0002 using local Python SQLite | Legacy rows, resulting table set, indexes and foreign-key assertions passed. This validates fixture/assertion logic, not container execution. |
| Production container execution | New `rust-image` CI job | Pending on the next published head. Docker is unavailable in the editing environment; no local container pass is claimed. |
| Live release | Owner explicitly authorized deployment | Not yet deployed. Fly sign-in, a verified production backup, final image CI and live acceptance remain required. |

The image job builds `backend-rust/Dockerfile` for `linux/amd64` with locked
dependencies, then exercises the actual runtime on loopback with a temporary
legacy database. Its intended assertions cover unchanged old rows, additive
attempt migration, built SPA routes/assets, the recovery-script CSP hash,
curriculum manifest, a real registered quiz and exact replay with one credit,
backup/verify/restore helpers and restart persistence. These are planned image
checks until the corresponding CI execution is recorded.

## 2026-12-13 — final image CI, legacy restoration and merge

**Application/image source:** `0ce4cf24ef45331ad5b3a90362a9cc3c1fd30786`.
[CI run 49104432143](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49104432143)
completed with **all five jobs successful**. This supersedes the preceding
image-CI-pending entry. PR #4 was then merged into main as
`6e0817920f2b367bcde05e7a15cf7a4f5a589564`.

| Job | ID | Result |
|---|---|---|
| Rust | 151049680517 | Passed fmt, clippy, all-target tests, builds and built-frontend/actual-Rust/SQLite browser journeys. |
| Frontend | 151049680676 | Passed build, helper/recovery tests and isolated browser journeys. |
| Secret scan | 151049680713 | Passed full-history gitleaks scan. |
| Production Rust image | 151049680813 | Passed clean linux/amd64 build and all actual-container assertions. |
| Python smoke | 151049680883 | Passed retained parity/rollback smoke checks. |

The image job's log records these actual passes: original legacy rows preserved
while adding attempts; built SPA routes, JS/CSS assets, recovery CSP hash and
manifest; real issued quiz/check/submit; identical replay, changed-replay
rejection and exactly one credit; runtime helper backup/verify/restore and
overwrite refusal; completed-result persistence after restart.
The tested CI image ID was
`sha256:ad13806d507ce700ff3e9b6e2ce8536e8dfd72c0ec037fb560a8f343815c9ac0`.
This is the isolated CI image, not a claim about the currently deployed image.

Separately, freshly built `cargo build --locked --bin kwizbox-db-maintenance`
was copied and stripped of debug sections for a potential temporary upload.
The tested copy's SHA-256 was
`fd6cf0940c348a5d5a6f09adb9779e1e64ca6e3404a3e2bbf74037c73b6e55fb`.
On a synthetic legacy WAL database, read-only-source verify and backup passed,
the original file bytes and all rows were unchanged, legacy restore preserved
all 13 tables and rows, and an existing restore destination was refused.
An independent Python SQLite backup-API restore also preserved the complete
schema and rows. **The earlier claim that legacy restore requires
`quiz_attempts` was incorrect.** `verify_schema` accepts the legacy schema;
`ensure_schema` separately installs/requires the new table on server startup.

Release access checks established that the authenticated Fly account cannot
access the requested `kwizbox-gh` app and its visible app listing identifies a
different app. No temporary helper was uploaded, no production backup was made,
and no production image/database or billing configuration was changed. The
remaining gate is correct app access, followed by the actual backup, rollout
and public-site verification. No production pass is claimed by these results.

## 2026-12-13 — target access resolved and verified artifact delivery

- Main documentation head `0d55cfa3022cf6b2e665f4a7ae3d4b1f99892b71` passed all five jobs in [run 49105084987](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49105084987). Application/image code remained identical to the previously tested release.
- The owner supplied the correct account and authentication completed. Fly inventory confirmed app `kwizbox-gh`, release v9, one started Machine `867653ce026d28` in `jnb`, and existing encrypted `kwizbox_data` volume `vol_vp20l98md2w9mqw4` at `/data`. Machine, image inventory and release history agreed on preceding image digest `sha256:d1e5ddef6ff86b135873c73c90e849188747e99b03c902dec6e43d9f3e4d53a6`.
- Read-only HTTPS Machine execution confirmed x86-64, GLIBC 2.36, a nonempty 3,047,424-byte database and adequate free volume space. The official Machines API's `command`/`stdin` round-trip passed with public probe text. This is not an integrity or backup result.
- Native Fly build-only attempts failed at the BuildKit HTTP/2 upgrade with HTTP 502. No serving image was replaced. The existing GitHub image job now freezes the built image ID, tests it, and exports that same ID plus metadata/checksums only after success. The new export/upload steps still require CI execution.
- Before pushing/deploying an exported artifact, verify its source SHA and checksums, validate archive layers, and compare actual raw config and ordered uncompressed layer digests with the tested inspect metadata. Treat the engine image ID as opaque; an index ID is not necessarily the config digest. Record the Fly destination digest separately after verification.

## 2026-12-13 — image export, registry verification and interrupted backup preparation

Release artifact source `8fe1064302f3d73d38a2dc3660382afed07776da` passed all
five jobs in [run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581).
The source application and Dockerfile remain identical to the previously tested
application release; the subsequent workflow change exports the tested image.

| Check | Actual result |
|---|---|
| `rust-image`, job 151055638158 | Actual-container verifier, immutable image export and artifact upload all passed. |
| `rust`, job 151055638314 | Formatting, clippy, tests, builds and built-app/Rust/SQLite browser integration passed. |
| `secret-scan`, job 151055638340 | Passed. |
| `smoke`, job 151055638432 | Passed retained Python smoke checks. |
| `frontend`, job 151055638512 | Build, helper/recovery and isolated browser checks passed. |
| Downloaded artifact 16672812577 | ZIP 39,870,649 bytes; SHA-256 `fd3ff881e5230ad7c90bed5f7985bcb0ac2bd59bfd6eba593ba478d1463b865e` matched GitHub metadata. Expected five files only; all four internal checksums and source SHA matched. |
| Independent archive inspection | All 15 blob hashes/sizes, Linux/amd64 platform, exact runtime config and nine decompressed layer diffIDs matched the archive and Docker inspect. Full `crane validate --tarball image.tar` passed, without `--fast`. |
| Fly registry push and read-back | Original tested OCI index `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28` uploaded. Immutable index, runtime manifest and raw config read-back matched the archive byte-for-byte. |
| Bounded transfer probe | Read-only exact stdin/output round-trip passed at 262,144 raw bytes (349,528 base64 bytes), within the utility's 512 KiB request/response caps. This was a synthetic transport probe, not database verification. |
| Temporary helper upload | 85 of 104 earlier small chunks confirmed; the resumed process reported workspace policy blocking `https://api.machines.dev:443`. Full helper assembly, verification and execution did not occur. An interrupted chunk's remote presence is unconfirmed. |
| Production backup / restore rehearsal | **Not performed.** No new production backup was created and no real database recovery result is claimed. |
| Production rollout / live acceptance | **Not performed.** The uploaded registry image is a deployment candidate, not evidence of a serving release. |

No source or Fly credentials were sent to Depot. A previous automatic approval
review rejected that optional builder; the verified image was instead delivered
through the existing GitHub workflow, workspace and Fly registry. No Fly
credential was uploaded to GitHub. The later Machines API policy block is a
separate, unresolved execution-access issue; correct account authentication is
already resolved.

Full identities, captured production baseline and remaining gates are in the
[release checkpoint](../06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

## 2026-12-13 — CI implementation and dependency repairs: pre-CI execution

Starting source: `0cbcef288d784fcad2044809e3719dbeeeee8c22`, branch
`fix/rust-ci-hardening-2026-12-13`. These results concern the revised working
tree and disposable local data, not the production site.

| Check / command | Actual result |
|---|---|
| Rust 1.100.1 `cargo fmt --all -- --check` | Passed. |
| `cargo clippy --locked --all-targets -- -D warnings` | Passed, exit 0. |
| Initial `cargo test --locked --all-targets --no-fail-fast` | Test linking stopped with “No space left on device”; not a passing test run. Only reproducible target output was cleaned. A local rerun disables debug info/incremental output and limits build jobs to 2; no source test was removed. Final result is recorded subsequently. |
| Python `python -m pytest -q tests` | **19/19 passed** with patched FastAPI/Starlette/PyJWT dependencies and conftest-owned SQLite. |
| `python backend-rust/tests/differential/run_differential.py` | **14/14 live comparisons passed**, including full manifest, populated fixtures, known score15/totals515,101,81, Rust unbound-submit rejection and bidirectional Python/Rust user/admin HS256 compatibility. |
| Differential `unittest discover` | **8/8 passed**: matching-error rejection, extra keys/types, malformed/empty/leaking packs, local-only transport and failed-start/cleanup behavior. |
| `node frontend/tests/smoke-auth.mjs` | **37/37 passed against Python and 37/37 against Rust**, each on its own disposable database. Final loopback/strict-token-field version rerun. |
| Image-verifier `unittest discover` | **5/5 passed**: preserved synthetic fixture, failed Docker create cleanup, cleanup failure behavior, token-safe diagnostics and fail-closed auth assertions. |
| Native execution of image verifier's HTTP/schema assertions | Passed actual Rust migration, admin success/denial, exact cookie, grading/replay, built frontend/assets/CSP, SVG/PWA/API404 and empty schema/migration-history checks. Uses random loopback ports and synthetic SQLite; **not Docker packaging evidence**. |
| Clean frontend `npm ci` | Passed; checked-in Capacitor compatibility patch applied successfully. |
| `VITE_API_URL= npm run build` | Passed with Vite6.4.6. Existing large-chunk warnings remain advisory; no runtime build error. |
| `node --test tests/*.test.js` | **21/21 passed**, including the real Capacitor Android/Cordova template extraction, literal and explicit-glob cleanup, and refusal of five unsafe smoke target forms. |
| Disposable `cap copy android` | Passed with current built assets and a separate copy of tracked native source; no tracked Android file was changed. No APK/signing/device acceptance is claimed. |
| cargo-audit0.23.0 | **0 vulnerabilities, no warnings**, 242 locked dependencies; RustSec revision `9af89d8dc6de67777f9d58b78106c8add835ea2b`. Cargo manifest/lock unchanged. |
| npm audit, all runtime and development dependencies | Baseline17 affected package entries (2critical/6high/8moderate/1low); final **0 at every severity**, 329 dependency entries. No advisory ignores. |
| pip-audit2.10.1 `--strict -r backend/requirements-dev.txt` | Baseline advisories in four packages; final **0 known vulnerabilities across42 resolved packages**. The baseline feed contained duplicate advisory entries, so it is not reported as36 unique vulnerabilities. |
| Gitleaks8.30.1, pinned release checksum | Baseline full reachable history: **122 commits, zero leaks**. Final candidate scan is performed after committing. |
| Actionlint1.7.12, pinned release checksum | Passed workflow syntax/expression validation. It exposed a duplicate case-insensitive NO_PROXY/no_proxy environment entry, which was removed before the successful rerun. |
| Aggregate-gate failure probes | All-success returned0; injected failed, skipped and cancelled prerequisite each returned1. Needs list covers every other job, including the dependency matrix. |
| Independent code review | Preserved previous browser/runtime/image coverage and intentional API differences; loopback guard and Docker patch ordering checked. Both Dockerfiles now copy patches before npmci. |

Local toolchain: Rust1.100.1, Node24.24.0 and Python3.12.16. Full browser and
container acceptance remain GitHub Actions gates: no local Docker daemon is
available, the local Chromium launcher has no executable, and Playwright's CDN
download returned403. No alternate route around that restriction was attempted.

The source tests did not contact Fly, use a production database, create live
accounts or submit live scores. Historical public smoke results elsewhere in
this log remain historical evidence; the repaired burst smoke now refuses
non-loopback origins. The current implementation and release boundaries are
in [RUST_CI_IMPLEMENTATION.md](RUST_CI_IMPLEMENTATION.md).

### Completed local Rust rerun and candidate scan

- With local-only `CARGO_PROFILE_DEV_DEBUG=0`, `CARGO_PROFILE_TEST_DEBUG=0`,
  `CARGO_INCREMENTAL=0` and `CARGO_BUILD_JOBS=2`, the complete
  `cargo test --locked --all-targets --no-fail-fast` run passed **169 tests**
  across 20 targets: **0 failed, 0 ignored**. `cargo build --locked --bins`
  then passed for the server and maintenance CLI. The combined command exited0.
- The standard-profile formatting and warning-denying Clippy checks had already
  passed. The reduced debug output is a local disk accommodation; the CI
  workflow retains its ordinary pinned-toolchain compilation profile.
- Gitleaks8.30.1 scanned the first complete repair candidate and its reachable
  history: **123 commits, 22.97MB, no leaks**, exit0. Git CLI push lacked an
  authenticated username; repository writes use the already-authorized GitHub
  connection instead, with no password/token requested or stored locally.

## 2026-12-13 — first hosted CI execution and shell-lint correction

Implementation [PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5) was
published at head `6ba7885fe91f86f0622f9462565ba357133d7e1e` with a Git tree
identical to the locally tested tree. GitHub [run 49109102549](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49109102549)
tests PR merge source `2520f62bba2a4fe101ce076114473b19025743a4`.

- The frontend job passed clean install, production build, 21 helper tests and
  both seven-case isolated browser journey groups.
- The Python job passed 19 pytest regressions and all 37 cookie/security smoke
  checks. The differential job passed its eight failure-path tests and all 14
  live Python/Rust shared-contract checks.
- Rust, npm and Python dependency audits passed with zero known vulnerabilities;
  full-history secret scanning also passed.
- The actual production Docker image built and passed all image-verifier
  groups: legacy preservation/migration, emitted frontend/media/PWA/security,
  admin access/export/audit, bound gameplay and replay, maintenance backup and
  restore, restart persistence and independent empty-schema startup. Export
  and upload passed; artifact `16674027370` belongs to this test-merge source.
  It is **not an approved release artifact while the full pipeline is failing**.
- Hosted Actionlint failed because ShellCheck reported two ambiguous empty
  `VITE_API_URL` assignments (SC1007) and four combined `export`/command
  substitutions (SC2155). Local Actionlint had validated syntax/expressions,
  but ShellCheck was not installed locally. The workflow now quotes the empty
  value, assigns secrets before exporting them, and explicitly checks
  `shellcheck --version` before Actionlint. No lint suppression was added.
- The hosted runner was `2.338.2`. To remove the obsolete embedded Node 20 action
  runtime, the follow-up pins checkout 7.0.1, setup-node 7.2.0, setup-python
  7.1.0 and upload-artifact 7.0.2 to independently verified commit SHAs. Each
  exact `action.yml` declares `node24`; existing used inputs and archived-image
  upload behavior are retained. See the dependency register for the versions.

This initial run is not recorded as a passing pipeline. The follow-up must
pass every job, including `kwizbox-ci-required`, before merge. Its final status
is available in PR #5's checks and review record. No production operation was
performed by either local or hosted CI.


## 2026-12-13 — production v10 deployment and acceptance completed

This entry records the completed outcome after the earlier access-blocked
checkpoint. Normal existing Fly CLI and Machines HTTPS API access resumed;
no network override, proxy, tunnel or policy bypass was used. Authentication
and the owner's deployment authorization were already established.

### Release and image identity

- Artifact source: `8fe1064302f3d73d38a2dc3660382afed07776da`; all five jobs passed
  in [run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581).
  The later documentation-only `0cbcef28` also passed all five jobs in
  [run 49107432474](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49107432474).
- Tested/uploaded OCI index:
  `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`.
- Actual serving Linux/amd64 child manifest:
  `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca`.
  Fly selected the verified child of the tested index; this was not a rebuild.
- `flyctl deploy` used `fly-rust.toml`, the immutable image, immediate strategy,
  `--ha=false`, `--update-only` and the existing Machine. It exited 0. Fly
  release **v10** completed; health passed at **12:14:18 UTC**.
- Same Machine `867653ce026d28`, region `jnb`, and volume
  `vol_vp20l98md2w9mqw4` mounted at `/data`. Both deployed Rust executable
  hashes matched the independently inspected image.
- The CLI skipped its direct DNS-resolver probe because that resolver was
  inaccessible. Subsequent public HTTPS and browser checks succeeded; the
  skipped probe itself is not counted as a pass.

### Actual production backup, restore and preservation

The live source was opened read-only, checked and backed up consistently with
SQLite `VACUUM INTO`. Fresh authoritative backups remained unchanged; helper
verification used disposable copies because its WAL initialization cannot
write to a read-only fresh DELETE-mode backup. Private downloaded bytes
matched remote hashes. No database files, credentials, account records or
response bodies are published with this evidence.

| Check | Actual result |
|---|---|
| Source integrity, foreign keys, logical orphan checks | Passed; zero violations/orphan groups. |
| Pre-deployment backup | `/data/kwizbox-predeploy-20261213-8fe10643.db`, 3,051,520 bytes; SHA-256 `e6f7379423ffa8fab812a47d6f1e741eaf1f614242bf8d9b24c482c215cfa713`. |
| Local restoration rehearsal | Restored to a new file with SQLite's backup API; integrity, foreign keys, complete schema and every row matched. Original backup bytes unchanged. |
| Post-deployment snapshot, before browser QA | `/data/kwizbox-postdeploy-20261213-8fe10643.db`, 3,072,000 bytes; SHA-256 `92e427f7c991214b34de701367796d51396d223ad95c0c47bc355517ee8615a4`. |
| All 13 legacy application tables | Every row/value/type/multiplicity unchanged, including all 7,890 question rows; not merely a count comparison. |
| Schema inventory | All 49 pre-existing objects unchanged; exactly five reviewed attempt-table/index objects added; no SQLx migration ledger. |
| New `quiz_attempts` at comparison boundary | Empty, as expected before browser acceptance. |
| Snapshot inspection | Integrity and foreign keys passed; immutable read-only inputs, hashes unchanged, no WAL/SHM/journal sidecars. |

The snapshot comparison preceded the intentional QA guest and quiz writes.
Its equal before/after counts do not imply that production has remained frozen.

### Public HTTP acceptance — 15/15 passed

At **12:16:21 UTC**, read-only checks passed for `/health`, `/ready`, five SPA
routes (`/`, `/quiz`, `/profile`, `/leaderboard`, `/admin`), all four emitted
JavaScript/CSS bundles, and both player/school leaderboard endpoints under
`/quiz` and `/api/quiz` with `limit=3`.

Verified exact health/readiness responses, deployed HTML and bundle bytes,
MIME/cache/security headers and the recovery script's exact CSP hash. Player
leaderboards each returned two schema-valid rows; school leaderboards returned
schema-valid empty arrays, so no nonempty school row was exercised live. The
checker used no cookies, authentication, redirects or writes and retained no
player names or response bodies.

### Live browser acceptance — passed within the recorded scope

One clearly named QA guest completed B4 → Mathematics → Algebraic Expressions
→ General in cloud Chrome. The selected topic supplied nine questions. Answer
feedback and progression worked, and the timer stayed frozen after selection.
The Summary showed **297 points, 9/9 correct, 100% accuracy and best answer
streak 9**. The breakdown `20 + 22 + 25 + 30 + (5 × 40)` equals 297.

- Share dialog matched the score/streak and Close worked.
- Reload retained the Summary and result.
- “Create account & continue” reached signup with the guest-progress notice;
  leaving that form preserved the same guest. No registered account was created.
- Profile showed the same 297 points, nine questions and nine correct answers.
  With 3D unavailable, its explicit 2D fallback kept the page usable.
- Logout completed; after reload and settling, guest/login/signup controls were
  present and the signed-in logout control was absent.

One QA guest and its result remain. Registered public leaderboards exclude
guests. This live check did not exercise registered-account creation/login,
physical Android/iOS hardware, production exploit attempts or deliberate
lost-response/concurrency fault injection. Those automated scenarios remain
separately described by their isolated CI evidence.

Two minor existing copy issues were found and retained as open follow-ups:
BUG-057 (chooser promises 12 when a sparse topic provides nine) and BUG-058
(Settings labels B4 as JHS). Actual gameplay/scoring and stored class values
were correct. BUG-035 offline cold-start also remains open. The live question
bank was preserved, not reseeded or content-synchronized.

Full reproducible source/image identities, snapshot counts, command, rollback
reference and boundaries are in the
[completed release record](../06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

## 2026-12-13 — completed initial run and concurrent-main reconciliation

The first CI run 49109102549 finished with **nine of ten independent job
instances passed**. The only independent failure was workflow lint; the
aggregate correctly failed with `{"workflow-lint":"failure"}`. Rust completed
**169 tests, zero failed/ignored**, formatting, Clippy, both binary builds,
lockfile preservation and **4/4 built-app/Rust/SQLite browser scenarios**.
Together with the frontend job's fourteen mocked browser scenarios, eighteen
browser scenarios passed. This does not change the initial pipeline's failure
status.

Before the follow-up could run, main advanced to
`a3b854267dd51b0c4f79944f0e3ad287829a8845`, documenting a separate successful
v10 deployment and live acceptance. GitHub could not generate a PR merge ref
until overlapping documentation was reconciled. Both evidence streams and the
complete new release checkpoint are retained. The older blocked-release status
in the initial CI session is superseded by the actual v10 evidence above.

The incoming main commit changes documentation only. V10 serves source
`8fe1064302f3d73d38a2dc3660382afed07776da`; it does not include PR #5's later
CI/dependency changes. No production test, backup or deployment was performed
by this CI reconciliation. The reconciled candidate must pass every required
job; its exact final run is recorded in PR #5's checks and review record.

## 2026-12-13 — reproduce and repair cancellation during Python duel cleanup

Reconciled PR head `1eecc6427f1b87fc2cc0ae82cce8aa004a6a4413`, test-merge
`63e7e185cf79fd2d9bdd067c1f425b596a269cce`, ran in
[49109939735](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49109939735).
Nine independent jobs passed, including hosted ShellCheck, every dependency
scan, full Rust tests/browser integration and actual image verification/export.
No deprecated Node 20 action-runtime warning appeared in those completed logs.
The Python job stalled in pytest, so neither it nor the aggregate had passed.

The earlier hosted Python suite had finished 19 tests in 2.05 seconds. One
bounded local diagnostic run also passed 19 in 3.47 seconds. A single in-memory
scheduling probe then inserted a cancellation checkpoint before the existing
Gamma departure broadcast: cleanup was interrupted by `CancelledError`, and
faulthandler showed the first duel test waiting in `alpha.receive_json()`.
The diagnostic was stopped by its 15-second process bound, exit 124. This
reproduced a real cancellation defect capable of causing the observed stall;
it does not claim that the unavailable hosted stack was captured.

| Regression / validation | Actual result |
|---|---|
| Two new deterministic tests against the old application code | **Both failed** in 0.96 seconds: missing departure notifications and no finite cleanup deadline. The failures themselves were bounded. |
| Same tests after the repair | **2/2 passed** in 0.88 seconds. |
| Complete Python suite, original 19 tests plus the two regressions | **21/21 passed** in 2.83 seconds; no skips or retries. |
| Exact CI invocation used locally | `timeout --signal=TERM --kill-after=10s 120s ./venv/bin/python -m pytest -vv -o faulthandler_timeout=30 tests` |
| Runtime used locally | Python 3.12.16, FastAPI 0.135.4, Starlette 1.3.1, AnyIO 4.16.0; hosted Python 3.11 remains a required gate. |
| Independent source/test review | No blocking finding. Synchronous room removal precedes final notifications; the shield has an aggregate one-second deadline, and cancellation still propagates. |

BUG-062 uses `anyio.move_on_after(..., shield=True)` only around final departure
and presence notifications. A stalled peer's send is actually cancelled by the
regression's shortened deadline. AnyIO 4.16.0 is now declared directly, matching
the version already resolved and audited; this is not a dependency downgrade or
an advisory exception. The workflow emits individual test names and a stack
dump after 30 seconds, and fails a process that exceeds 120 seconds plus its
10-second termination grace. The stalled run is not a successful pipeline;
the follow-up must pass every required job before merge.

## 2026-12-13 — original M3 Android implementation verification (historical)

**Scope correction for the continuation:** these passes and the APK identity
below belong to the original M3 tree on `0cbcef288d784fcad2044809e3719dbeeeee8c22`.
They were recovered with that implementation and are not tests of current main
`291453e016211f51b23cf7406915592e87cc322a` or the newly reconciled dependency tree.

Source base: `0cbcef288d784fcad2044809e3719dbeeeee8c22`; local branch
`feat/m3-android-rebuild`. Current main/branches/PRs/releases and Android-path
history were checked before changes. No source push, remote CI run, deployment,
publication or authenticated production request occurred.

| Check | Executed outcome |
|---|---|
| `npm ci`, website build and Android-mode build | Passed with repository lockfile; Node 24.24.0/npm 11.21.3. Vite emitted its existing large-chunk warning. |
| `node --test tests/*.test.js` | 35/35 passed. Includes configuration rejection, native facade/status/abort/socket behavior, identity serialization, scoring and transactional offline media failure cases. |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium node tests/run-gameplay-browser.mjs` | 22 checks passed: gameplay 7, UI/auth 9, offline 6. API traffic is fixture-only. |
| Android built-shell browser runner | 6/6 fallback, 7/7 real WebGL 3D,7/7 forced WASM-denial checks passed. Tests serve the actual Android-mode bundle/CSP, decode local model/image data and forbid unmocked external requests. They are not APK device tests. |
| `cargo test --locked --offline --test auth --test duel_relay --test security_parity` | 38/38 passed: auth 17, duel 7, security 14. Actual TCP handshakes cover untrusted origins and revoked/inactive/stale-epoch/admin credentials. Disposable SQLite only. Rust 1.100.1. |
| `node tests/e2e-rust-gameplay.mjs` with the final web build and compiled current Rust binary | 4/4 passed: emitted pages/fallback, lost-response one-credit retry/progress, challenge official score, logout/reload. The runner supports a local KWIZBOX_FRONTEND_DIST so Android output remains untouched. |
| Full ordinary Gradle debug test/assembly/lint | Passed without excluding the asset gate. JDK 17/SDK 34; `:app:testDebugUnitTest :app:assembleDebug :app:lintDebug`. |
| Android JVM XML reports | 27 tests, 0 failures/errors/skips: NativeHttpClient 6 actual local TLS/WSS tests; SessionCookies 14; TransportPolicy 6; existing example 1. |
| Android lint | 0 errors, 14 warnings. Remaining warnings are old-platform attribute applicability and existing unused/template/icon resources; no broad lint suppression was added. |
| Workflow/document/static checks | New Android CI YAML parses; no upload/deploy action or release secret. Guide Bash blocks pass bash syntax checks. git diff --check passes. Remote CI definition has not run. |

### Important failures found and corrected

- Default Playwright browser was absent and its download unavailable; the
  existing Chromium 158 at /tmp/chromium ran the isolated suites successfully.
- Actual Android CSP initially rejected Meshopt WASM. The narrow permission and
  guarded decoder probe now pass both real 3D and unavailable/blocked fallback.
- Android lint first reported seven API 23 Keystore errors in the guarded helper;
  a RequiresApi(M) annotation documents the existing guarded runtime boundary.
- A newer backup-rule example used device_* domains rejected by the pinned
  AGP 8.2 lint schema. Final rules exclude all five storage domains this app uses
  for cloud/transfer, with fullBackupContent=false. Source has no device-protected
  storage/direct-boot usage; adding that later requires reviewing backup rules.
- Early native-only compilation temporarily excluded asset validation while web
  tests used dist. The final ordinary build did not exclude it and supersedes
  that limited result.

### Evidence boundaries

No attached device was present (`adb devices -l` returned none). Actual Android
Keystore persistence, API 22 execution, WebView lifecycle, airplane-mode force
stop, release R8 behavior and a previous-install upgrade remain untested. No
production release key/certificate/version evidence was provided; a debug
certificate is not a replacement. Source CORS/WS changes are not deployed.

A read-only live GET /health with Origin: https://localhost returned 200 without
Access-Control-Allow-Origin; it exposed attempt headers but no commit identity.
That proves the observed origin gap, not a particular deployed image or full
contract. Public-media/runtime compatibility remains a release gate.

See ../06-deployment/M3_ANDROID_REBUILD.md for commands and device/signing matrix.
The final APK checksum, packaged-configuration/signature receipt and release
negative tests are recorded in the artifact handoff and checkpoint below.

### Original M3 artifact checkpoint — 2026-12-13 (historical)

Final ordinary Gradle build completed successfully in 41s; the asset gate was
not excluded. Final native XML: 27 tests, 0 failures/errors/skips. Lint: 0 errors,
14 warnings (2 older-platform attributes, 7 unused resources, 2 monochrome icons,
3 splash/icon notices). Final APK inspection verified actual compiled manifest
backup/cleartext flags and cloud/transfer rules, bundled mode/config/assets,
absence of JS source maps, zip alignment and valid single-signer signature.

- Review APK: `KwizBox_M3_Debug.apk` (source output `frontend/android/app/build/outputs/apk/debug/app-debug.apk`).
- Application ID: `com.kwizbox.app.debug`; versionCode `1`; versionName `1.0-m3-dev-debug`.
- Bytes: 9,377,621. SHA-256: `9de1dc7e9bba052201669e3a27472df115339ec73a8e6eea896e44bd08d15108`.
- Debug certificate SHA-256: `07a7b09e5f1472cb4ecfd9e6ee28d1707dc193dfe4d20375b52321d794b88990` (public certificate only; private debug key excluded from deliverables).
- `:app:assembleRelease` without required signing inputs: expected exit 1, missing-input validation.
- Release validation with the actual debug keystore, its matching certificate fingerprint and valid increasing version inputs: expected exit 1, debug key explicitly rejected.
- No release APK was produced.

Build/verification logs and receipt accompany the downloadable implementation
bundle. Generated APKs, SDK/JDK caches, private keys and machine-local paths are
not added to Git. All repository source changes remain local for review; no
push, publication or deployment was performed.


## 2026-12-13 — historical M3 recovery checkpoint (execution was pending)

The recovered M3 patch was applied with a three-way merge in a separate
`feat/m3-android-rebuild-continued` checkout based on
`291453e016211f51b23cf7406915592e87cc322a` (PR #5 merged). Current CI/dependency source,
Node 24, Vite 6.4.6, React Router 7.18.7 and the patch-package Capacitor CLI
adapter are retained. Both the completed v10 release record and the original
M3 evidence above remain intact.

Documentation collisions are reconciled: current release/CI BUG-057–062 and
ADR-009 retain their meanings; M3 uses BUG-063–068 and ADR-010. Documentation
reconciliation is not a rebuild result. **New frontend/native/Rust tests, APK
hash/signature inspection and device tests have not been certified by this
entry.** Append actual current-base results when the responsible runner reports
them; do not reuse the original APK checksum as the new artifact identity.

This M3 continuation has not deployed, published or changed production data.
The separate v10 deployment from source `8fe10643` is already recorded above.


Documentation-only reconciliation checks in the continued checkout passed:
10 M3 guide Bash blocks passed `bash -n` without execution; BUG-057 through
BUG-068 each have exactly one canonical bug-table row; Markdown contains no
merge markers or old Android ADR-009 path references. These checks do not
certify application or APK behavior.

### Historical intermediate observations and pending checks

- Read-only actual public media at **2026-12-13 13:24 UTC**:
  `/media/questions/lever.svg` returned 200 and valid SVG. The response omitted
  the allow-origin grant for `https://localhost`; the web origin was allowed.
  This confirms the browser CORS distinction, not native image/cache acceptance.
- The continued source includes the new anonymous native image operation and
  JS binary adapter; source inspection confirmed its exact-origin/path,
  no-cookie/auth/redirect, MIME/5 MiB/20-second and concurrency constraints.
  Fresh native/JS regression results must be appended after execution.
- The owner confirmed there is **no previous distributed production APK**.
  Initial signing will use a newly protected release identity, versionCode 1,
  previous versionCode 0 and versionName 1.0.0. Initial signed build, certificate
  inspection, private backup recovery and R8/device tests are pending at this
  documentation checkpoint. The previous-install upgrade test is N/A for this
  first release, not a failed or skipped required update test.
- A bounded software Android 11 / API 30 emulator attempt is planned/running;
  its outcome must be recorded separately. Physical-device acceptance remains
  unavailable. No deployment or publication was performed.

After the native-media/first-release documentation update, all **13** current
guide Bash blocks passed `bash -n` without command execution. `git diff --check`
for Markdown passed; BUG-057–068 still each have one canonical row, and active
M3 docs contain no merge markers or stale Android ADR-009 references. These are
documentation checks only, not execution of the signing or backup procedures.

### Historical intermediate continuation checkpoint — superseded by final results below

The following new results were reported by the responsible continuation runners
on the reconciled `291453e`-based tree. They supersede only the matching pending
items above; original implementation results remain historical.

| Check | Actual result and scope |
|---|---|
| Frontend Node tests | 45 passed, including the new anonymous native-media facade checks. |
| Browser fixtures | 22 passed. |
| Android-mode bundle, 2D | 6 passed. |
| Android-mode bundle, first working-3D run | Failed: R3F default pointer event manager attempted `addEventListener` after the route/style DOM ref was cleared. Captured reproduction in `android-bundle-3d-stack.log`; not counted as a pass. |
| Android-mode build and corrected working-3D run | Build passed; browser suite 8/8 after disabling only the decorative mascot's pointer manager. Includes rapid style unmount/remount, GLB animation, no uncaught errors and no unmocked requests. Receipt: `android-bundle-3d-fixed.log`. BUG-069. |
| Workflow validation | Actionlint 1.7.12 and ShellCheck 0.12.0 passed. |
| Initial signing identity | Generated and persisted outside the implementation bundle. `KwizBox_Android_Release_2026.p12`, alias `kwizbox-release-2026`, PKCS12, RSA 4096, SHA256withRSA, 10,000-day validity. Public certificate SHA-256: `2d121be3ea8c106c740a86f0f63395a0a112f5f36948a4759ced0e708c386464`. Password retained separately and not recorded here. |
| Remaining gates at this earlier checkpoint — superseded below | Fresh forced-WASM-denial result, final native tests/sync/APK rebuild, signed candidate inspection and instrumentation/device results were pending then. Eight instrumentation cases in source were not execution evidence. The final checkpoint below records subsequent passes and the blocked device attempt. |

The existing initial release key must be reused; do not regenerate it from the
guide's reference-only new-project procedure. At this intermediate checkpoint,
signed-release assembly was running and no signed-APK pass/checksum was yet
asserted. The final record below supersedes that state and includes the corrected
3D source. Browser bundle tests are not
physical-device or Keystore/lifecycle acceptance. No deployment or publication.

### Final continuation verification — signed candidate; device execution blocked

This final checkpoint supersedes the pending current-base items above while
preserving their chronology and the original M3 history. The source is current
main `291453e016211f51b23cf7406915592e87cc322a` plus the local M3 diff; the final
main recheck still matched that base. No push, deployment or publication occurred.

| Fresh check | Actual result |
|---|---|
| Frontend Node | 45/45 passed. |
| Browser fixtures | 22 passed. |
| Actual Android bundle | 21 passed: 6 fallback, 8 real 3D and 7 forced WASM denial. Isolated API fixtures; not device evidence. |
| Native JVM | 35 passed. |
| Rust auth / duel relay / security parity | 38 passed (17 + 7 + 14), no failures/ignored/filtered. |
| Built web app with real Rust/SQLite | 4 passed against disposable local data. |
| APK-inspector Python regressions | 5 passed: `python3 -m unittest discover -s scripts/tests -p 'test_verify_apk.py' -v`. |
| Final Android build | Debug, signed release and `:app:assembleDebugAndroidTest` succeeded after final sync. |
| Lint and package inspection | Debug/release each: 0 errors / 14 warnings. Both actual APKs passed the corrected inspector, including alignment, certificate, package/version, compiled backup resource, config/assets and release non-debuggable checks. |
| Fresh release rejection guards | Four passed: missing inputs, wrong certificate, non-increasing versionCode and Android debug key each returned nonzero with the expected rejection. Receipt `release-guard-results.json`. |
| Workflow checks | Actionlint 1.7.12 / ShellCheck 0.12.0 passed locally; no new hosted run claimed. |

BUG-070 was found by the real release inspection: resource shrinking renamed
the compiled backup XML. The inspector now resolves the manifest resource ID,
checks every compiled configuration, and rejects unresolved/non-XML/unsafe paths.
The five regressions include a source-filename decoy and multiple configurations;
the security checks and resource shrinking remain enabled. The final APKs also
include BUG-069's corrected 3D lifecycle behavior.

| Current delivered artifact | Identity | Bytes | SHA-256 |
|---|---|---:|---|
| `KwizBox_M3_Release_Candidate_1.0.0.apk` | `com.kwizbox.app`, code 1, name 1.0.0 | 5,960,182 | `6b8278e8dbda13d2f2ec4b8b0716115b5cd190cc3c16cef6a402dcfd83db9734` |
| `KwizBox_M3_Debug_Current.apk` | `com.kwizbox.app.debug`, code 1, name 1.0.0-debug | 9,389,694 | `9c7e15d99bccdb1ac83134779714bc5280173c4f05987b570438854043dde184` |

Release certificate SHA-256 is
`2d121be3ea8c106c740a86f0f63395a0a112f5f36948a4759ced0e708c386464`;
current debug certificate is
`515d9d3d754f9a8cdf0dd875d59550971f81dd1db897e9a5e4dd94c0628c90bd`.
The initial production key is created and privately backed up, with its password
separate. Reuse it; never regenerate it for this candidate or future updates.
`KwizBox_M3_Debug_Instrumentation.apk` contains the eight compiled default cases
and supports the documented separate write/force-stop/read persistence phases.

**Device execution did not run.** The API 30 software emulator reported boot
completion but streamed installation failed with a Package Manager broken pipe.
After bounded framework recovery, `adb install --no-streaming` timed out after
180 seconds. Final diagnostics lacked package/WebView update services and
system_server. There is no positive installation evidence; the emulator was
stopped. Zero instrumentation or UI/bridge/offline device tests executed.
Eight compiled test cases are not eight passes. The prepared UI harness passed
syntax/read-only review but was never enqueued. This is an environment failure
before application execution, not a demonstrated app runtime defect.

The device execution summary and failed-install receipts preserve that boundary.
Physical-device, real native media download, account/socket lifecycle, Keystore
runtime and genuine offline force-stop acceptance remain open. A prior-install
production upgrade is N/A for this confirmed first release. No live account or
production gameplay write was made by this M3 task.
