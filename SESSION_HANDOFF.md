# SESSION_HANDOFF.md

> Written so that a completely fresh AI agent (or developer) can continue this
> project **without access to any previous conversation**.
> Last updated: 2026-12-13 (M3 signed candidate built and inspected; device execution blocked; v10 release record preserved)

## Read first

`AGENTS.md` → `PROJECT_STATUS.md` → this file → `brain.md`.

## Latest session — M3 Android continuation on current main, 2026-12-13

The current task is the Android rebuild, explicitly **without deployment or
publication**. Historical deployment authorization/checkpoints below describe
another task; do not use them to override this task's restriction.

Current source base is `291453e016211f51b23cf7406915592e87cc322a` (merged PR #5),
local branch `feat/m3-android-rebuild-continued` in a separate checkout. The
original M3 bundle was recovered and its patch applied with a three-way merge.
Preserve Node 24, Vite 6.4.6, React Router 7.18.7, the patch-package Capacitor CLI
adapter, current lockfile/overrides and all existing CI/security gates. The old
M3 base `0cbcef288d784fcad2044809e3719dbeeeee8c22` and its original passing tests/APK remain
historical evidence; current-base execution must be recorded separately.

Recovered M3 findings are BUG-063–068; continuation fixes are BUG-069/070 and
the Android decision is ADR-010. Existing
release/CI BUG-057–062 and ADR-009 keep their meanings. No remote branch or PR
was created by this M3 continuation and no production write was made.

Implemented bundled config, explicit Android build mode/metadata/CSP, private
native HTTP+WSS session transport, identity sequencing, complete offline media
activation/rollback, offline landing entry, WebSocket credential/origin fixes,
signing/version gates, debug package separation, APK inspection and a debug-only
Android CI job. Existing server-issued quiz attempts and exact submission retry
behavior remain intact. Optional WebGL/WASM capabilities now fall back to 2D.
The continuation adds a separate anonymous native public-image method with exact
origin/path rules, no cookies/auth/caller headers, no redirects, a 5 MiB decoded
limit and a 20-second deadline. This Android path does not require production
CORS changes; browser cross-origin downloads still do.

Read [M3_ANDROID_REBUILD.md](docs/06-deployment/M3_ANDROID_REBUILD.md) for complete
commands, architecture comparison, signing and device matrix. Read
[ADR-010](docs/07-project-history/decisions/ADR-010-bundled-android-native-session.md)
for the decision, and [TEST_RESULTS](docs/05-testing/TEST_RESULTS.md) for executed
evidence, including the final build status. Signing/package inspection passed;
this session does not establish device, Keystore runtime or production acceptance.

The owner clarified that **no production APK has ever been distributed**. The
initial identity has now been generated and retained separately as
`KwizBox_Android_Release_2026.p12`, alias `kwizbox-release-2026`; the public
certificate pin is in the M3 guide. **Reuse it; do not generate another key.**
The first candidate is versionCode `1`, previous `0`, versionName `1.0.0`.
The encrypted key and separate password record stay outside source/APK archives.
The initial signed build and package/certificate inspection passed;
previous-install upgrade testing is N/A for this first release. Future updates
must preserve this identity and use a larger verified versionCode.

Next steps: use a healthy authorized Android test device for the compiled
instrumentation and manual matrix; preserve the current source/artifact receipts.
Keep private recovery material out of source/APK archives. Do not
enable generic cookie patches, weaken SameSite, add token query parameters, or
restore legacy unbound quiz submissions. Backend deployment remains outside
this task. Read-only `lever.svg` at 13:24 UTC was 200/valid SVG without native-
origin CORS; this is compatible with the anonymous native GET and is not a
reason to require a production change for offline image downloads.

Final fresh passes: Node 45, browser fixtures 22, Android bundle 21 (6 fallback /
8 real 3D / 7 forced WASM denial), native JVM 35, Rust 38, real Rust/browser 4,
APK-inspector regressions 5 and Actionlint/ShellCheck. Final Android sync and
debug/release/androidTest builds passed; lint for each main build had 0 errors /
14 warnings. Both package inspections and four signing rejection cases passed.
BUG-069 fixes the decorative mascot pointer-manager lifecycle; BUG-070 resolves
the actual manifest backup-resource ID after release shrinking, with five
regressions. Their repaired output is in the final APKs.

Primary file: `KwizBox_M3_Release_Candidate_1.0.0.apk`, `com.kwizbox.app`, code 1 /
name 1.0.0, 5,960,182 bytes, SHA-256
`6b8278e8dbda13d2f2ec4b8b0716115b5cd190cc3c16cef6a402dcfd83db9734`.
The bundle also includes `KwizBox_M3_Debug_Current.apk` and
`KwizBox_M3_Debug_Instrumentation.apk`.

The emulator was stopped after the initial Package Manager broken pipe and a
180-second non-streaming install timeout. Final diagnostics lacked Package
Manager, WebView update and system_server. There is no positive installation
evidence: **zero instrumentation/UI tests ran**, although eight instrumentation
tests compiled. This is an environment failure before app execution, not an app
runtime defect diagnosis. Physical-device and actual offline force-stop/session
acceptance remain unverified; the prepared UI harness was never enqueued.

## Earlier CI/security session — 2026-12-13 (now merged as PR #5)

The following run chronology is retained. PR #5 subsequently merged as
`291453e016211f51b23cf7406915592e87cc322a`; it is the current M3 starting point.

- Owner instruction: “I mean use what you write to fix everything.” Implement the earlier CI proposal against current source, rather than returning another archive.
- Starting main was `0cbcef288d784fcad2044809e3719dbeeeee8c22`; working branch is `fix/rust-ci-hardening-2026-12-13`. The old package targeted `ae0c9aa` and must not overwrite the newer PR #4 coverage or restore an unused production-seed COPY.
- Repository implementation is [PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5). Local Rust validation completed with 169 tests passed, 0 failed/ignored, and both binary builds. The first hosted run passed the browser and actual-image checks and all dependency scans, but failed ShellCheck. The follow-up fixes those shell statements, explicitly requires ShellCheck and updates all four pinned Actions to native Node 24 versions. Use the latest PR checks for final acceptance; do not treat the initial run as fully passing.
- The second hosted run passed nine independent jobs but stalled in Python pytest. A bounded scheduling probe reproduced cancellation dropping a duel departure notification. BUG-062 repairs awaited finalization with a one-second shielded deadline after synchronous state removal and retains cancellation propagation. New deterministic cancellation/stalled-peer tests supplement the original suite. CI prints test names, dumps stacks after 30 seconds and fails a test process exceeding 120 seconds (10-second kill grace); the stalled run is not a pass.
- Current workflow preserves frontend helpers/browser journeys, Rust routes/built-app browser integration, actual-image verification/export and Python smoke. New jobs cover shared-contract differential checks, Python regressions, all three dependency ecosystems, Actionlint and an always-run aggregate. Actions/scanner artifacts are pinned; builds use Node 24.
- Node auth smoke now parses cookies correctly, bounds rate probes, omits JWT fields/credential diagnostics and refuses non-loopback URLs. Historical public smoke commands were corrected; do not run account-creating/rate-exhausting tests against the live site.
- The differential harness uses the real Rust attempt capability and issued order, verifies known grade/account totals, rejects matching error responses and checks Python/Rust user/admin HS256 credentials in both directions. It preserves intentionally different replay/ownership semantics.
- Python uses PyJWT instead of jose/ecdsa; the bcrypt 4.0.1 pair remains. Frontend security updates retain React 18 and the Capacitor 6 native project. The CLI's scoped tar/glob overrides and import patch have extraction/cleanup tests; copy `frontend/patches` before Docker's `npm ci`. The unused PWA plugin dependency/import is removed without enabling a worker.
- Image verification now includes actual admin success/denial, exact cookie/media/manifest/security contracts and an independent empty-volume schema test. That test explicitly does not certify question-bank/admin provisioning.
- [ADR-009](docs/07-project-history/decisions/ADR-009-rust-ci-security-gates.md) records these decisions; [CI guide](docs/05-testing/RUST_CI_IMPLEMENTATION.md), [dependency register](docs/04-development/DEPENDENCY_REGISTER.md) and [TEST_RESULTS](docs/05-testing/TEST_RESULTS.md) record commands, versions and actual evidence. Read the final GitHub checks for the exact candidate commit before release.
- The execution workspace can now clone/build/test the source, unlike the old package-authoring environment. Docker and a usable local Chromium remain unavailable; their actual acceptance runs belong to GitHub Actions. Local Rust test linking initially exhausted scratch disk; only reproducible target output was cleaned and local test debuginfo disabled for the rerun. No source tests were skipped.
- Production is already **v10 from source `8fe10643`**, deployed in the separate authorized release session with health passing at **12:14:18 UTC on December 13**. Normal Fly access resolved the earlier Machines API block without a workaround; the production backup, restore rehearsal and scoped live acceptance are complete and preserved below. **PR #5's newer CI/dependency changes are not yet deployed.** This CI session performed no production database operation or rollout. Keep the tested PR candidate separate from the currently serving v10 image.

## Production release session — 2026-12-13: v10 deployed and verified

- Subsequent owner instruction: **“Apply to the live site. No mistakes”**. PR #4 was merged as `6e0817920f2b367bcde05e7a15cf7a4f5a589564`, and the authorized coordinated release is now deployed as **v10** on `kwizbox-gh`. The initial account mismatch was resolved; no new sign-in was needed. The same `jnb` Machine `867653ce026d28` and `/data` volume `vol_vp20l98md2w9mqw4` remain in use.
- **Current release checkpoint:** [RELEASE_CHECKPOINT_2026-12-13.md](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md). The earlier workspace block on `https://api.machines.dev:443` was followed by successful normal Fly CLI/API access, without override, proxy or bypass. A real production backup and local restore rehearsal passed before rollout. The deploy command exited 0, release v10 is complete, and its health check was passing at **12:14:18 UTC** on December 13.
- Repair commit `eb14a762caceacff85edfa7efd11da12b5673007` passed all four jobs in [CI run 49103506047](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49103506047). Application/image repair head `0ce4cf24ef45331ad5b3a90362a9cc3c1fd30786` then passed all five jobs in [run 49104432143](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49104432143), including the actual container and built-app/Rust browser integration. Later changes added release-record corrections and the CI image export; they did not alter application code.
- Latest tested release source: `8fe1064302f3d73d38a2dc3660382afed07776da`, all five jobs green in [run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581), artifact `16672812577`. The archive and metadata checksums, exact runtime configuration and all nine uncompressed layer digests were independently verified. OCI delivery preserved the original tested index `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`; read-back from Fly confirmed the index, runtime manifest and config bytes match the source. The serving-image and post-deployment evidence are recorded separately below.
- Fly resolved that index to the verified Linux/amd64 child, `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca`, now recorded as the serving image. Both `/app/kwizbox-backend` and `/app/kwizbox-db-maintenance` hashes match the image. Do not treat the platform manifest differing from the index digest as an untested rebuild.
- Real data preservation passed: the 3,051,520-byte pre-deployment backup restored into a separate local destination with all 13 legacy tables' schema and rows equal. The 3,072,000-byte post-deployment snapshot retained all legacy rows and 49 existing schema objects, adding exactly the five reviewed attempt-table/index objects. Integrity/foreign-key checks passed, no SQLx ledger appeared, and comparison left the input snapshots unchanged. This snapshot comparison was taken before browser acceptance; subsequent legitimate user/test writes must be preserved.
- **15/15 public GET checks passed at 12:16:21 UTC:** `/health`, `/ready`, five SPA routes, the four emitted app bundles against image bytes, recovery inline CSP, MIME/security/cache headers and both leaderboard routes plus `/api` aliases at `limit=3`. Player responses contained two rows; school responses were valid empty arrays.
- **Scoped live browser guest acceptance passed:** one clearly named QA guest completed all nine available questions in B4 → Mathematics → Algebraic Expressions → General. Answer checks/progression worked and answer selection froze the timer. Summary showed **297 points, 9/9 correct and best answer streak 9**; the breakdown `20 + 22 + 25 + 30 + (5 × 40)` equals 297. The share dialog showed the same points/streak and Close worked; Summary reload retained the result.
- Guest “Create account & continue” reached registration with the separate-progress notice; Back returned to the same guest and no registered account was created. Profile showed 297 total points, nine questions and nine correct, remained usable and explicitly explained the 2D fallback when 3D was unavailable. Homepage logout was confirmed; after reload and settling, Play as Guest was present and Log out was absent.
- One QA guest and its result remain; registered public leaderboards exclude guests. This production browser check covered the guest journey and navigation to signup, not registered-account signup/login, physical Android/iOS hardware or deliberate production lost-response injection. The earlier post-deployment database snapshot comparison preceded the intentional guest writes.
- **New P3 wording follow-ups, separate from the deployed repair batch:** BUG-057 is the [chooser](frontend/src/pages/ChooseQuiz.jsx) footer's fixed promise of 12 questions when the sparse selected topic supplied nine; quiz progression, denominator and scoring correctly used nine. BUG-058 is [Settings](frontend/src/pages/Settings.jsx) displaying “JHS B4” for the B4 primary-class guest. Both are copy issues, not data/scoring failures. No application change or further release for these findings is part of the completed v10 deployment.
- Release preparation removes an absent, unused seed COPY (BUG-056), pins Rust 1.100.1, includes the locked-build maintenance helper and excludes local Rust targets from the build context. `rust-image` builds `backend-rust/Dockerfile` and exercises migration preservation, actual emitted frontend/CSP, one-credit retries, backup/restore and restart against temporary data.
- Deployment must use **`fly-rust.toml`**; the default `fly.toml` selects the old Python backend. Keep one Machine and the existing `/data` volume. Do not rely on `maintenance_mode` to stop Rust writes.
- Correction to the release-preparation claim published in `0ce4cf24`: the current maintenance helper's **backup, verify and restore all support a valid legacy 13-table database**. [`verify_schema`](backend-rust/src/schema.rs) validates `quiz_attempts` only when that table is present; server startup's separate `ensure_schema` installs and requires it. Preserve the original pre-upgrade backup and rehearse the helper's restore into a new, nonexistent destination. Do not migrate the live database merely to validate a backup, or overwrite newer user writes with a stale rollback copy.
- Earlier implementation checkpoint: the owner said “Next”, continuing online code fixes and document updates on `fix/gameplay-audit-2026-12-13`, then-draft [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4). The later merge and completed v10 deployment are recorded above.
- Starting remote head was `13b27daca65762267ba9807c9bba245e6465afda`; main was `ae0c9aa5959b3e55e4e3aefbff98a0330692cd9e`. The first repair was `a44a89a`; the second commit was the audit. Fetch current remote refs before making further changes.
- Implemented BUG-036–051 and the Rust BUG-026 regression. Additional BUG-052–055 cover the mobile share dialog, challenge wire body, missing public leaderboards, and default login lifetime. Current evidence/status: [BUG_TRACKER.md](docs/05-testing/BUG_TRACKER.md) and [TEST_RESULTS.md](docs/05-testing/TEST_RESULTS.md).
- Full source and Rust 1.100.1 were available for this repair. Real router tests use disposable SQLite. Automated browser checks include local mocked API flows and a separate built-frontend/real-Rust journey; those isolated tests did not create production accounts or scores. The current live browser acceptance is recorded separately above.
- Server attempt contract: pack returns the same array plus `X-Quiz-Attempt-Id`; normal check/submit send it. Submit freezes one payload for retry. The server binds owner, session, settings and question snapshot, then atomically credits once. Complete identical retries return stored results, including after initial expiry.
- The new table is installed additively on verified legacy schemas. Account deletion and guest cleanup remove owned attempts even with foreign keys disabled. Maintenance recognizes attempts and supports legacy read-only inspection. No automated retention purge.
- Challenge submissions use an array, require every expected question exactly once, validate option bounds, and serialize finalization. Challenge keys are still read from the current question bank; do not claim that this change resolves every historical stale-pack scenario.
- Logout is confirmed by the server before UI identity clears. Progress refresh runs independently after saving a result; Profile has its own visible retry. WebGL failure falls back locally to 2D.
- The recovery script must remain synchronized with its CSP hash. `staticRecovery.test.js` parses and hashes the emitted bytes and checks async cleanup/query preservation. This is worker removal/recovery, not offline app-shell support.
- Newly issued user sessions default to 30 days after correcting the Rust minutes arithmetic. Already signed tokens retain their original expiry; no secret rotation or global logout occurred.
- New CI gates exercise Rust and browser journeys; Python smoke remains a separate parity/rollback check. Two historical admin test fixtures now follow the current UTC date; the historical oracle data and expected scores remain unchanged. See the evidence log for exact final results.

### Next actions

1. Treat the v10 release, data-preservation comparison, 15 public GET checks and scoped live guest acceptance as completed. Use the [release checkpoint](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md) and test results as the baseline for future work. Track the two new P3 wording issues, BUG-057/058, separately; no additional release has begun. Keep registered-account production tests, physical-device tests and deliberate production fault injection separate from the evidence actually gathered.
2. Preserve the verified pre/post snapshots and local restoration evidence privately. Keep the original backup unchanged and reconcile any newer user/test writes before a database rollback. The [release runbook](docs/06-deployment/RUST_CUTOVER_RUNBOOK.md) and checkpoint record the paired previous image; do not substitute the older historical Python rollback target for this v10 release.
3. Old open quizzes need a full reload and a fresh pack after the coordinated frontend/Rust update. Keep one Machine and the existing volume. Physical Android/iOS acceptance and whole-bank content review remain separate work.
4. Keep BUG-035 open until service-worker migration, auth/API bypass, application-shell caching and airplane-mode cold-start are designed and tested. Define attempt retention separately, preserving the promised retry window.

## Latest session (2026-12-11) — question-bank content QA

- Working bank `backend/trivia.db` corrected: 111 rows (85 `(alt N)` artifact
  rows / 92 slots; 6 math content; 9 math relevels; 5 science content; 6
  science relevels). Row 34 restored to its original `2/8` distractor.
- Final bank: 7,922 rows / 7,858 active (MCQ 7,761 / image 80 / true-false 17).
- Dedupe: 64 same-class duplicates retired across 43 groups (earliest id kept);
  32 probe fixtures untouched. Production seed rebuilt to 7,826.
- Verification: all patch entries applied, 0 duplicate options, 0 semantic alt
  duplicates, backend pytest 19/19, API smoke confirms the three true_false
  rows pack as two-option questions, and active-only recomputation finds 0
  same-class content duplicates.
- Docs synced: README, PROJECT_STATUS, CHANGELOG, SESSION_HANDOFF,
  APP_DOCUMENTATION, DEPLOYMENT_GUIDE, and the seed builder.
- Important: `backend/trivia.db` is gitignored, so these fixes are not in git.
  Local seed rebuilt to 7,826; production deploy still pending. The working branch
  `feat/rust-backend-migration` is 36 commits ahead of `origin/main` and is
  still unpushed.

## Owner's standing decisions (updated 2026-11-11 — do not override without asking)

1. **Initialization report: APPROVED** (2026-11-10).
2. **Push to GitHub: DONE.** History was rewritten 2026-11-10 (BUG-007 purge,
   owner: "remove password from public") — all branches were force-pushed;
   pre-purge SHAs are dead; the old→new map is `.git/filter-repo/commit-map`
   (local only). Do NOT force-push again without a new explicit reason.
3. **M1 (Postgres/Supabase migration): REJECTED** (recorded 2026-11-10,
   owner-confirmed 2026-11-11) — removed from scope; the app stays on
   SQLite. Do no migration work.
4. **M2 (hosting): REOPENED & DEPLOYED 2026-11-14.** The owner explicitly
   requested Fly.io hosting (`https://fly.io/agent-ready.md`), superseding the
   earlier deferral. Live app: `kwizbox-gh` → <https://kwizbox-gh.fly.dev>
   (personal org, region `jnb`, 1 GB volume, single Machine). The old app
   `kwizbox-still-bush-3080` remains destroyed; never reuse it. Deployment is
   manual (`flyctl deploy`); no GitHub deploy workflow or `FLY_API_TOKEN`.
5. **Release scope: APPROVED** — public web app + Android (Capacitor) +
   Play Store; M3–M5 continue.
6. **BUG-007: EXECUTED & CLOSED 2026-11-10** (history purge, JWT rotation,
   admin-password reset — all done and verified). Remaining follow-up: the
   owner sends the GitHub support request (paste-ready draft off-repo).
   Never re-publish the old history (the frozen `~/Desktop/KwizBoz Andriod`
   copy and the pre-purge bundle contain it).

## Latest session (2026-11-14) — Fly.io production deployment

The owner asked to be set up on Fly.io and launch the project in the
`stephen-amoako` organization, following `https://fly.io/agent-ready.md`.
KwizBox is now live at **<https://kwizbox-gh.fly.dev>**.

**What was built**
1. `Dockerfile` — multi-stage: Node 20 builds the Vite app same-origin; Python
   3.12-slim installs `backend/requirements.txt` (bcrypt stays `4.0.1`) and runs
   `uvicorn` on `0.0.0.0:8080`.
2. `fly.toml` — app `kwizbox-gh`, `primary_region = "jnb"`, `internal_port =
   8080`, single Machine (`shared-cpu-1x`, 512 MB), volume `kwizbox_data` at
   `/data`, HTTP health check `/health`, `strategy = "immediate"` (one volume =
   one Machine).
3. `deploy/entrypoint.sh` — copies the sanitized seed to `/data/trivia.db`
   only when the volume database is missing, then starts uvicorn.
4. `scripts/build_production_seed.py` — builds a questions-only SQLite seed
   from `backend/trivia.db`: **7,890 questions**, two safe settings, no users,
   admins, sessions, audit logs, school codes, progress, or probe questions.
   `deploy/trivia-seed.db` is generated and gitignored, but included in the
   Docker build context.
5. `.dockerignore` — excludes secrets, dev DBs, venvs, `node_modules`, docs.

**Runtime configuration** is in Fly secrets only: `JWT_SECRET`,
`ADMIN_USERNAME=Pblack`, `ADMIN_PASSWORD` (owner holds it), `ADMIN_FULLNAME`,
and `DATABASE_URL=sqlite:////data/trivia.db`. Nothing sensitive is in
`fly.toml` or Git. The super-admin is seeded on first boot by
`seed_super_admin()`; the password is not recorded in the repo.

**Deployment-time fixes**
- **BUG-024:** Fly Proxy made every visitor share one rate-limit bucket. New
  `backend/src/middleware.py` trusts the edge-set `Fly-Client-IP` and
  `X-Forwarded-Proto` (validated), so rate limits and `last_ip` are per client.
- **BUG-025:** curriculum manifest used an absolute dev path
  (`/media/stephen/...`). It is now relative to the backend and copied into the
  image; the public manifest returns 13 subjects.
- **BUG-026:** asset cache-busting hard-coded two old filenames, and the
  injected service-worker-kill script was blocked by CSP. The backend now
  rewrites every built JS/CSS URL with `?v=…` and CSP includes the script hash.

**Verified (public URL, 2026-11-14)**
- `/health` 200; admin login 200 (`super_admin`); dashboard **7,890 questions,
  0 registered users**; policies + `/admin` 200; manifest 13 subjects.
- Routes **13/13**, guest journey **5/5**, security smoke **30/30**.
- Full API e2e **35/37** on the first run — the only two failures were the
  admin-credential checks because `KWIZBOX_ADMIN_PASSWORD` was not exported
  (admin login was independently verified 200). Rerun with the env var:
  **37/37**.
- Playwright: both mascots animate (`walk`, two canvases) in full colour; only
  console error is the expected 401 from `/auth/me` for a signed-out visitor.
- Machine restart: volume persisted (3 test users and 7,890 questions before
  and after); no re-seed; health returned 200.

**State / caveats**
- Deployment verification created a few test users/guests in production. They
  are harmless; deleting them needs owner approval + an md5-verified backup
  (see `PROJECT_STATUS.md` pending decisions).
- `frontend/.env.production` is now `VITE_API_URL=` (same-origin). The old dead
  Fly URL is gone from the bundle.
- Local dev still runs on `:5174` / `:8001`; production is `:8080` in the
  container.
- Deployment docs: `docs/06-deployment/DEPLOYMENT_GUIDE.md`. Evidence:
  `docs/05-testing/TEST_RESULTS.md` (2026-11-14 Fly section).

**Next exact actions**
1. Owner tests <https://kwizbox-gh.fly.dev> and supplies any UI feedback.
2. Admin UI: BUG-027 fixed (Bearer header was dropped, so every admin request
   after login returned 401) and redeployed 2026-11-14.
3. Decide whether to delete the small set of deployment test users (approval +
   backup required).
4. M3: Capacitor APK rebuild against `https://kwizbox-gh.fly.dev` (set
   `VITE_API_URL` explicitly for the native build).
5. Commit + push the deployment artifacts and doc updates.

## Previous session (2026-11-13) — offline practice

The owner selected **offline practice** as the next upgrade. It is implemented,
committed and verified by a full regression:

1. **Backend** — `POST /quiz/offline-pack` returns a practice pack **with**
   `answer_index` + `explanation` (the documented REQ-QUIZ-002 exception), reuses
   `_pool_ids`, is rate limited to 20/min, and creates no session/seen/progress
   rows. Daily challenge packs are refused (HTTP 400) so live answers cannot be
   downloaded ahead of play. `/quiz/pack` still hides both fields.
2. **Frontend** — offline card on `/choose-quiz` (save up to 12 questions, start,
   remove, live online/offline state); `/quiz?offline=true` loads the saved pack
   from IndexedDB (`kwizbox-offline-practice`), grades locally, caches diagrams
   in `kwizbox-offline-media`, and makes no quiz/auth/duel requests; Summary
   shows a device-only banner, skips badges/XP, hides the leaderboard action and
   offers “Practise again”.
3. **Tests** — backend 8/8 (new offline test), offline unit 4/4, production
   build OK, offline browser e2e 19/19 (download → `setOffline(true)` → play the
   whole pack → Summary; zero quiz/auth API calls offline).
4. **Docs** — ADR `docs/adr/0003-offline-practice-answer-keys.md`; README,
   APP/API docs, CHANGELOG, PROJECT_STATUS and this handoff updated.
5. **Web caveat** — the PWA service worker is disabled, so an offline reload
   needs a connection; native/Capacitor bundles the app shell.

**How to run the dev stack**
- Backend (needs `ADMIN_PASSWORD`): from `backend/`,
  `./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001`.
- Frontend: from `frontend/`, `npm run dev -- --port 5174` (keep
  `VITE_API_URL=` empty in `.env.development` so cookies stay first-party).
- Node is only on PATH via `/home/stephen/.hermes/node/bin`.
- Restart the backend after route changes and Vite after `vite.config.js`
  changes (the `/ws` proxy must be active).

**Verification evidence** — `docs/05-testing/TEST_RESULTS.md`: offline full
regression (2026-11-13) is **11/11 suites green** — backend 8/8, offline unit
4/4, build OK, routes 13/13, offline e2e 19/19, register 15/15, guest 5/5,
engagement 18/18, mascot/share 18/18, duel 13/13, full API 37/37. The previous
post-restore full pass (9/9) is above it in the same file.

**Still open**
- ~~`frontend/.env.production` still targets the retired Fly URL~~ — resolved
  2026-11-14: it is now `VITE_API_URL=` (same-origin production build).
- M3 (Android APK) waits for owner approval; the public backend is now
  `https://kwizbox-gh.fly.dev`. M1 (Postgres) remains rejected.

**Resolved earlier this session (2026-11-13)**
- Owner chose to restore `models/` + `scripts/` from before `e013937`; 70 files
  are back (26 MB + 2.4 MB), the unrelated `.agents/skills` deletions stay.
- BUG-017: hardcoded admin credentials removed from eight
  `backend/curriculum/` scripts (env vars now).
- Docs synced: README, `docs/README.md`, `docs/00-getting-started.md`,
  API/APP docs and deployment guides now describe cookie auth, the same-origin
  proxy + `/ws`, `ADMIN_PASSWORD`, the live duel and the restored paths.
- `models/manifest.json` now checksum-matches all 26 committed assets; the four
  masters keep `source_md5`/`source_bytes` for their original exports.

## Previous session (2026-11-12) — engagement upgrades Groups A–D

`main` is at `e80a951` (pushed). All six owner-approved engagement upgrades are
delivered:

1. **Group A (`dfb915b`)** — friend challenges work end to end.
2. **Group B (`175bbb0`, `92c9fa0`)** — XP/levels/leagues, streak calendar,
   lifetime best streak, Schools leaderboard.
3. **Full E2E (`289d31b`, `1cc6599`)** — same-origin dev cookie auth, Playwright
   headless shell, BUG-013 Profile hook-order fix.
4. **Group C (`3a3e087`)** — 3D mascot clips actually play; Profile 3D/2D +
   gender pickers; Summary PNG share card (`shareCard.js`, 1080×1350).
5. **Group D (`e80a951`)** — live duel room `/ws/duel/{code}` (display-only;
   scores still via challenge submit), Challenge lobby + Quiz rival strip,
   BUG-016 challenge-creation fix.

## What the previous session accomplished

**Session goal:** professional initialization of KwizBox (relocation +
governance system, no app development), then — after the owner's five
decisions — full QA and merge of PR #2 and a privacy-cleanup plan.

1. Audited ~6 project copies; identified `~/Desktop/KwizBoz Andriod` as the
   authoritative superset (4 commits ahead of GitHub + 5 loose changes).
2. Cloned the full repo to `/media/stephen/FILES/My Projects/KwizBox`,
   re-pointed origin to `git@github.com:AmoakoBarnie/KwizBox.git`, fixed
   `main` tracking, copied gitignored essentials (`backend/trivia.db` —
   md5-verified `510732c3…`, `backend/.env`, `frontend/.env`), committed the
   loose changes as `cf1d9be`, set NTFS git mitigations. Old repo untouched.
3. Built the governance system (commit `70bbd75`): AGENTS/STATUS/HANDOFF/
   CHANGELOG/CONTRIBUTING, `docs/01`–`07`, ADR-001…005, traceability,
   `frontend/.env.example`; corrected stale README facts.
4. Initialization audit performed (all files non-empty, no secrets in the new
   commits, old repo unchanged). Owner approved.
5. **PR #2 QA** (`origin/manus/add-180-questions-546-725`): the 180 questions
   use a different JSON schema (`options` list + `answer` letter) — mapped to
   DB columns `option_a..d` + `answer_index`. 180/180 structurally valid;
   letters ↔ indices consistent; 0 intra-batch duplicates; **0 of 180 already
   in the live DB** (normalized text vs all 7,710); 12-question sample review
   passed (correct answers, curriculum-aligned, Ghanaian context).
6. **Merged PR #2** locally: `40e155d` (clean 'ort' merge, 3,241 insertions in
   `scripts/questions.json` — `main` had not touched the file since the branch
   point, so no conflicts were possible).
7. **Imported the 180 questions into the live DB** with new
   `scripts/import_pr2_180.py` (idempotent, normalized-text duplicate guard):
   pre-import backup taken first (`trivia.db.bak_20261110_110311_pre_pr2`,
   md5-verified), then 7,710 → **7,890** questions. All 180 verified present;
   distribution B4–B9 × 30, Math/Science/Computing × 60; new row ids
   36948846–36949025 (sequence was already far past row count — harmless);
   post-import row spot-check passed (options in order, answer_index 0 =
   "7,402" ✓).
8. **BUG-007 privacy finding + plan of record** (Option C, not executed):
   `backend/trivia.db.bak_20260819_081244` is tracked & public on GitHub with
   22 users (19 bcrypt password hashes, 1 security-answer hash, school codes;
   **0 emails/phones/full names**; repo has 0 forks). Plan: bundle backup →
   `git-filter-repo --path … --invert-paths` → force-push all branches in one
   window → credential rotations. Documented in
   `docs/02-architecture/SECURITY_ARCHITECTURE.md`; BUG_TRACKER entry BUG-007;
   prevention done (`.gitignore` excludes `backend/trivia.db.bak_*`).
9. Synced all documentation to the new state (counts, PR #2, BUG-007) and
   committed everything (import script + doc updates) as one commit.

### Continuation session (same day): push + CI repair

10. **Pushed to GitHub** after owner authorization: pre-flight verified
    ahead 9 / behind 0 and no `.env`/DB files in the diff; fast-forward
    `9077758..e0366a9`. PR #2 auto-marked **Merged** on GitHub (closed).
11. **Diagnosed the first-ever CI run's failure** (run `42805071620` on
    `e0366a9`): frontend job passed; two latent workflow bugs failed —
    (a) secret-scan downloaded a nonexistent `linux_amd64` gitleaks asset
    (404; real asset is `linux_x64`), (b) the smoke job set only
    `DATABASE_URL`+`JWT_SECRET`, so `seed_super_admin()` (which hard-exits
    without `ADMIN_PASSWORD`) killed the backend at startup and the 40s
    health poll failed. Verified neither was a PR #2 regression (workflows
    had never run before; nothing reads `questions.json` at startup).
12. **Pre-verified locally, then fixed** (commit `b2dd269`): ran gitleaks
    8.18.0 (sha256-verified binary) against the full 52-commit history —
    **0 leaks**; proved a depth-1 checkout would scan only 1 commit → added
    `fetch-depth: 0`; fixed the asset name; added a throwaway
    `ADMIN_PASSWORD` to the smoke env (the smoke test only asserts
    `/admin/token` rejects bad creds — no real credential in CI).
13. **Gated Fly Deploy to manual-only** (commit `a3a32b2`) after its only
    ever run failed at 14s (`FLY_API_TOKEN` never configured; nothing was
    deployed) and the owner deferred hosting.
14. **Verified green**: CI run #2 (`42805908080` on `a3a32b2`) — all three
    jobs pass in 32s; the push of `a3a32b2` triggered no Fly Deploy run.
    All evidence recorded in `docs/05-testing/TEST_RESULTS.md`.

### Purge session (same day): BUG-007 execution + deploy removal

Owner instructions: "remove password from public" and "delete the deployment
not working".

15. **Pre-flight scan expanded the scope 1 → 5 paths**: full-history
    name-only scan + large-blob listing found `_backup/backend/trivia.db`
    (user + 4 admin hashes, 1,701 audit rows), a `_backup/` duplicate of the
    Aug backup, and `backend_deploy.tar.gz` (50 MB, committed 2026-10-08)
    which contained a `backend/.env` **byte-identical to the live one** —
    the live `JWT_SECRET` had been public for ~a month, invisible to
    gitleaks because the tarball is a compressed binary. All other `.env*`
    blobs in history verified as templates/URL-only.
16. **Safety first**: full bundle of all refs
    (`KwizBox-pre-purge-20261110.bundle`, 85 MB, md5
    `7f9f31d5e242430fe10f0f6479f553cd`, kept off-repo) + info file with
    pre-purge SHAs and the exposed-secret record. Deleted the Fly Deploy
    workflow (committed + pushed first, so `main` matched `origin` and
    filter-repo's safety fetch would not prompt).
17. **Rewrote all 6 branches** with `git-filter-repo v2.47.0
    --sensitive-data-removal --invert-paths` over the 5 paths; 63 commits
    preserved; verified locally: 0 commits touch any purged path, all 3
    sensitive blobs unreachable, live `trivia.db`/`.env` untouched on disk.
18. **Force-pushed all branches** (owner-approved rewrite). New heads:
    `main` `5d906a1`, `feature/question-types-tf-image` `2d7fd7b`,
    `flyio-new-files` `d29729a`, `gh-pages` `4ee8059` (unchanged — clean
    lineage), `manus/add-180-questions-546-725` `d23a339`,
    `mascot-3d-and-models` `1d61b55`. GitHub API confirms 0 commits on the
    purged path.
19. **Rotated the live `JWT_SECRET`** in the gitignored `backend/.env`
    (old value recorded only in the off-repo info file). No user impact —
    nothing is deployed.
20. **Residue verified and documented**: `refs/pull/2/head` is clean (404 on
    the purged paths), but `refs/pull/1/head` (`8ec1f3a`) still pins the old
    lineage — the DB backup and tarball remain downloadable at old SHAs
    (raw HTTP 200 verified at `8c0dd77`). Needs a GitHub Support request
    (draft below) or repo deletion + recreation.

### Continuation session (same day): admin reset + host-platform teardown

Owner instructions: "1 yes 2 unchanged 3 delete the host platforms not working".

21. **Support request: APPROVED** ("1 yes") — paste-ready draft written
    off-repo at `/media/stephen/FILES/GitHub-support-request-20261110.md`
    (submit at https://support.github.com/request; only the owner can).
22. **Admin passwords RESET** (owner confirmed "unchanged" → all compromised):
    verified all 4 live admin hashes were byte-identical to the leaked
    initial-commit DB (`mod1`/`qm1` also matched the Aug backup); backed up
    the DB first (`trivia.db.bak_20261110_114608_pre_admin_reset`, md5
    `07ae3e4669ab1d7b808f88d83c1e9a22`); reset all 4 accounts to one new
    strong password (bcrypt 4.0.1, rounds 12); verified with
    `bcrypt.checkpw` against the on-disk DB. Credentials stored off-repo at
    `/media/stephen/FILES/KwizBox-admin-credentials-20261110.txt`.
23. **Host platforms torn down**: the Fly app `kwizbox-still-bush-3080` was
    discovered STILL LIVE (deployed 2026-11-04, running pre-relocation code
    with the leaked JWT secret — actively exploitable) and **destroyed** via
    flyctl (URL verified dead; no volumes, no data lost). 76 host-platform
    files removed from the repo (fly.toml, both Dockerfiles, .dockerignore,
    railway.toml, .htaccess, `_backup/php-backend/` — the dead InfinityFree
    platform whose domain no longer resolves — Vercel configs, stale env
    backups). Remote `gh-pages` (stale Pages site) and `flyio-new-files`
    branches deleted (local copies retained). All recoverable from git
    history. Docs synced the same day.

### Second working session (2026-11-10, separate from this conversation)

24. A separate session worked on the repo ~11:57–13:28 after this session
    was interrupted mid-docs-sync. It: recorded the owner's **M1/M2
    rejections** and **release-scope approval** in PROJECT_STATUS/CHANGELOG;
    rebuilt the dev environment (`backend/venv`, `frontend/node_modules`);
    opened CORS for the Vite dev ports in `backend/src/main.py`;
    fixed a stale-locator bug in `frontend/tests/e2e-guest.mjs`; and wrote
    5 debug scripts (`frontend/debug-*.mjs`) investigating a **guest-form
    submit bug** (form fills correctly, submit fails — outcome unrecorded).
    The owner confirmed all those decisions on 2026-11-11 ("Yes — all
    final"). A leftover `fly-builder-*` suspended app remains on the Fly
    account (harmless infrastructure).

### This session (2026-11-11)

25. Entry protocol executed (full read-first chain + git state). Found the
    interrupted commit (teardown + docs) and the second session's work
    sitting uncommitted; reconciled all documentation to the confirmed
    decisions; committed the teardown + docs and the dev fixes as separate
    commits and pushed both. CI verified green. Re-checked the dead
    GitHub Pages site.

### This session (2026-11-11, continued) — e2e attempt + concurrent-agent incident

26. Owner requested end-to-end testing. Discovered the owner's **Hermes**
    desktop agent (session `local-2302862…` — also yesterday's "second
    session") working the repo concurrently. Owner: "run parallel and check
    on each other." Hermes executed a mass purge (08:52–08:57, 4 batches:
    venv/node_modules + both DB backups → `_backup models scripts` →
    root docs incl. brain/CLAUDE/README/SESSION_HANDOFF → `.agents .hermes
    .vite`), then **re-ran it at 09:01–09:21 after the first restore**,
    and broke the host system Python's fastapi via system-wide
    `pip3.12 --break-system-packages --force-reinstall`. Owner confirmed
    the purge was an intended cleanup that "shouldn't affect the important
    files listed in the master prompt" — the scope overstepped. Working
    tree restored to `89cbee7` **twice** (`git restore .`); DB backup
    regenerated (`trivia.db.bak_20261111_091514_pre_e2e`, md5
    `c22ca0788cae366550f7ab3fbbb54952`); venv rebuilt properly
    (fastapi 0.115.0, bcrypt 4.0.1); backend UP on 8001. **Audit verdict
    (owner-requested, vs the master-prompt file "Master P"): Hermes is NOT
    master-prompt compliant** — deletes memory/governance files, records
    nothing, commits nothing, exceeds approved scope, damages the host
    Python (BUG-008). Full evidence in TEST_RESULTS.md 2026-11-11.
27. e2e testing **paused at owner request** mid-suite. Early finding
    recorded as **BUG-009** (P1): `/quiz/pack` + `/quiz/submit` return
    401 to anonymous callers (pytest 4/4 fail) — probable root of the
    2026-11-10 guest-form submit bug. Live DB verified intact throughout
    (7,890 questions, 4 admin accounts; Hermes' `ADMIN_PASSWORD` env could
    not clobber them — seed is create-if-missing).

## Files modified / created (2026-11-10 sessions, committed 2026-11-11)

- **Repo:** history rewritten via `git-filter-repo` (all pre-purge SHAs dead;
  map in `.git/filter-repo/commit-map`, local only). Post-rewrite commits:
  Fly Deploy deletion, purge docs sync, then (2026-11-11) the host-platform
  teardown + docs, and the dev fixes (CORS + e2e) from the second session.
- **Deleted from the repo:** `.github/workflows/fly-deploy.yml` (owner
  instruction; recoverable from git history) and, in the teardown commit,
  76 host-platform files (fly.toml, both Dockerfiles, .dockerignore,
  railway.toml, .htaccess, `_backup/php-backend/`, `_backup/vercel.json`,
  stale `frontend/.env.production.*bak*`).
- **Purged from all history (never re-add, never re-publish):**
  `backend/trivia.db.bak_20260819_081244`, `_backup/backend/trivia.db`,
  `_backup/backend/trivia.db.bak_20260819_081244`, `backend_deploy.tar.gz`,
  root `trivia.db`.
- **Off-repo artifacts (keep private):**
  `KwizBox-pre-purge-20261110.bundle` (full pre-rewrite history — contains
  the sensitive files by design),
  `KwizBox-prepurge-info-20261110.txt` (pre-purge SHAs + exposed-secret
  record), `GitHub-support-request-20261110.md` (paste-ready support
  request), `KwizBox-admin-credentials-20261110.txt` (new admin password) —
  all at `/media/stephen/FILES/`.
- **Rotated/reset:** `JWT_SECRET` in the gitignored `backend/.env`; all 4
  admin passwords in the live `backend/trivia.db`.
- **Second session's untracked scratch (kept out of the commits):**
  `frontend/debug-*.mjs` (5 guest-form debugging scripts),
  `INITIALIZATION_REPORT.md`, root `.env.example`.
- **Not touched:** `~/Desktop/KwizBoz Andriod` (frozen snapshot — contains
  PRE-PURGE history, keep private); live user data beyond the admin reset.

## Current implementation state

- Application code: **unchanged by the security work** (relocation, docs,
  merge, DB import, workflow repairs, history purge, teardown only). The
  second session's changes: CORS origins for localhost:5173/5174 in
  `backend/src/main.py` + the e2e-guest locator fix.
- Live DB: **7,890 questions** (16 subjects, 12 class levels); admin
  passwords reset. Users/sessions data untouched by the import.
- **Dev environment EXISTS again** (second session, 2026-11-10):
  `backend/venv` + `frontend/node_modules` regenerated. Nothing is
  currently running (ports 8001/5173/5174 dead). Start per
  `docs/06-deployment/ENVIRONMENT_SETUP.md`.
- **Known unresolved bug under investigation: guest-form submit** — the
  second session was debugging guest creation failing on submit (5 debug
  scripts in `frontend/`, no recorded outcome). Verify before building on
  the guest flow.
- Local `main` in sync with `origin/main`; CI green on the clean history.

## Tests performed

- All repository-level, CI, purge, admin-reset, and teardown verifications
  are recorded in `docs/05-testing/TEST_RESULTS.md` (evidence tables,
  including GitHub-side API checks and residue verification).
- **No full local app test run is recorded** — the dev env was rebuilt late
  on 2026-11-10 but the guest-flow debugging did not conclude. The 180
  imported questions are verified at DB level only.

## Outstanding problems

1. **Concurrent-agent protocol gap:** the owner runs multiple AI agents on
   this repo (OpenCode here; Hermes desktop). Hermes does **not** follow
   AGENTS.md (it deleted memory files, recorded nothing, committed nothing).
   Before further parallel work, the owner should require every agent to
   follow the AGENTS.md entry/exit protocol, or assign one agent per task.
2. **BUG-008 (host env):** system-Python fastapi broken in `~/.local` by
   Hermes' `--break-system-packages --force-reinstall` — needs repair or
   uninstall; repo venv unaffected.
3. **BUG-009 (P1, app):** `/quiz/pack` + `/quiz/submit` 401 for anonymous
   callers — pytest 4/4 fail; probable root of the guest-form submit bug;
   full e2e paused mid-suite at owner request.
4. **Guest-form submit bug (UNRESOLVED, pre-dates BUG-009 finding)** —
   see BUG-009; likely the same root cause.
5. **GitHub residue (BUG-007 follow-up):** `refs/pull/1/head` pins old
   commits — DB backup + tarball still downloadable at old SHAs. Owner
   action: send the support request (paste-ready draft below) or repo
   delete + recreate. JWT is rotated and admin passwords reset, so the
   residue is bcrypt hashes without contact PII.
6. **Cleanup scope undefined:** the owner wants a repo cleanup, but the
   junk-vs-protected list was never written down. If the cleanup resumes,
   it must be a documented, owner-approved commit (CHANGELOG entry) —
   never silent `rm` batches. Note: `INITIALIZATION_REPORT.md`, the 5
   `frontend/debug-*.mjs`, and the two original DB backups were lost
   permanently in Hermes' purge (untracked); a fresh DB backup exists.
7. **`Master P` (the master-prompt file) sits untracked at the repo
   root** — decide: track it under `docs/01-project-planning/` (fits the
   documentation system) or keep it out of the repo.
8. Stale legacy copies undecided (archival recommended; nothing touched;
   the frozen old repo must never be republished as-is).
9. GitHub repo description is stale (cosmetic; owner action in Settings).
10. `frontend/.env.production` still points at the now-dead Fly URL — update
    before any production build (M3/M4).

## Draft: GitHub Support request (owner to send — residue cleanup)

> **Paste-ready version with submission instructions:**
> `/media/stephen/FILES/GitHub-support-request-20261110.md`
> (submit at https://support.github.com/request). Short form below.

> Subject: Remove cached commits after sensitive-data history rewrite
>
> Hi — I rewrote the history of my public repo `AmoakoBarnie/KwizBox` on
> 2026-11-10 with git-filter-repo to remove accidentally committed
> sensitive files (SQLite DB backups containing bcrypt password hashes and
> a deployment archive containing a JWT secret, which I have since
> rotated). All branches were force-pushed to the rewritten history.
> However, the old commits remain accessible, e.g. via the immutable pull
> request ref `refs/pull/1/head` (commit `8ec1f3a090f47bdad88038e100c0b54476835f54`)
> and by direct SHA (e.g. `8c0dd77`, which still serves the sensitive
> files). Could you please garbage-collect / remove the unreachable old
> commits and the `refs/pull/1/head` reference so the removed files are no
> longer downloadable? The repo has 0 forks. Thank you!

(Full list of old SHAs: `/media/stephen/FILES/KwizBox-prepurge-info-20261110.txt`.)

## Next exact actions (for the next session)

1. **Standing gates:** no force-push, no deploy automation, no Postgres
   migration (M1 rejected), no hosting work (M2 rejected) — owner
   decisions are final until they say otherwise.
2. Owner sends the GitHub Support request (paste-ready draft off-repo);
   then verify residue is gone via the API checks in TEST_RESULTS.md.
3. **Reproduce and fix the guest-form submit bug** (debug scripts in
   `frontend/debug-*.mjs`; record the bug + fix in BUG_TRACKER; run
   `e2e-guest.mjs` green).
4. Then: app-level smoke (`smoke-auth.mjs`, `route-smoke.mjs`, quiz-pack
   spot check incl. PR #2 questions) and record in TEST_RESULTS.
5. When the owner approves M3: decide the APK's target backend (no hosting
   exists — M2 rejected), then Capacitor rebuild per
   `docs/06-deployment/DEPLOYMENT_GUIDE.md`.
6. Optional cleanups: stale repo description (Settings), failed Fly Deploy
   run (Actions tab), debug scripts + `INITIALIZATION_REPORT.md` +
   root `.env.example` (untracked scratch — delete or commit deliberately).

## Relevant documentation to read before continuing

- `PROJECT_STATUS.md` — current state + pending decisions.
- `docs/02-architecture/SECURITY_ARCHITECTURE.md` — BUG-007 execution record
  (purge scope, steps, residue, follow-ups).
- `docs/05-testing/TEST_RESULTS.md` — evidence log (merge, import, CI,
  purge, admin reset, teardown).
- `docs/06-deployment/BACKUP_AND_RECOVERY.md` — pre-purge bundle location.
- `docs/06-deployment/DEPLOYMENT_GUIDE.md` — host-removal record + M3 notes.
- `docs/01-project-planning/ROADMAP.md` — milestone plan (M1/M2 now
  rejected; M3–M5 active).
- `scripts/import_pr2_180.py` — the import tool (idempotent; safe to re-run).
