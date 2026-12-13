# PROJECT_STATUS.md

> Snapshot of where the project is. Updated at the end of every working session.
> Last updated: 2026-12-13 (CI/security implementation; prior production release remains blocked)

## Current CI and security work — 2026-12-13

The owner asked to apply the earlier CI package to the repository.
[PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5) implements it from
`0cbcef288d784fcad2044809e3719dbeeeee8c22` on
`fix/rust-ci-hardening-2026-12-13`, preserving the already-merged PR #4 repairs.
The workflow adds strict shared-contract checks, full Python regressions,
Rust/npm/Python advisory scans, workflow validation and `kwizbox-ci-required`
while retaining the existing browser, Rust and actual-image gates/artifacts.
Node smoke cookie handling and process cleanup are repaired, and all mutating
smoke requests are restricted to disposable loopback services.

Dependency repairs replace Python jose with PyJWT, update the patched
FastAPI/Starlette/multipart and router/build packages, move builds to Node 24,
and retain the Capacitor 6 native project using explicitly tested CLI dependency
adapters. The unused PWA build dependency is removed; BUG-035 remains open.
No production bank or new seed is added. Current implementation and limitations:
[CI guide](docs/05-testing/RUST_CI_IMPLEMENTATION.md),
[ADR-009](docs/07-project-history/decisions/ADR-009-rust-ci-security-gates.md),
[executed results](docs/05-testing/TEST_RESULTS.md).

The full local Rust run passed 169 tests with no failures or ignored tests;
Python, frontend helpers, differential and both auth smoke targets also passed.
The first hosted run validated the browser journeys and actual Docker image,
and all three dependency scans reported zero findings. It also caught shell
warnings that local Actionlint alone did not detect because ShellCheck was
absent. Those statements are corrected, ShellCheck is now explicitly required,
and SHA-pinned Actions use their native Node 24 runtime. Read PR #5's latest
checks for the complete candidate result; the failed initial lint run is
preserved in the evidence log rather than counted as a successful pipeline.

Source/CI completion and production deployment remain separate. The previous
verified Fly registry candidate and the unresolved Machines API policy block
below are historical release evidence, not a claim that these new dependency
changes are deployed. No production database operation occurred in this work.

## Current repair status — 2026-12-13

The owner requested the next repair batch. [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4),
branch `fix/gameplay-audit-2026-12-13`, now contains application repairs for
BUG-036–051 and the Rust BUG-026 regression, building on BUG-028–034. The branch
also addresses four defects found during implementation (BUG-052–055): mobile
share-dialog overflow, the challenge request body, missing public leaderboard
routes, and the access-token default's minute/second conversion. **Merged into
main as `6e0817920f2b367bcde05e7a15cf7a4f5a589564`; not deployed.**

The owner subsequently instructed **“Apply to the live site. No mistakes”**,
authorizing the coordinated release. GitHub CI for repair commit
`eb14a762caceacff85edfa7efd11da12b5673007` passed all four jobs in
[run 49103506047](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49103506047).
Release review found BUG-056: the Rust Dockerfile copied an absent, unused seed
file, preventing a clean checkout from building. The image now omits that copy,
pins Rust 1.100.1, builds with the lockfile and includes the database maintenance
helper. All five jobs passed on `0ce4cf24ef45331ad5b3a90362a9cc3c1fd30786` in
[run 49104432143](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49104432143),
including the real container's migration, frontend/CSP, replay, backup/restore
and restart checks. Account selection was subsequently resolved: the correct
Fly account can access `kwizbox-gh`, and its existing v9 image, single Machine
and mounted volume were recorded. Fly's remote BuildKit connection returned
HTTP 502, so CI now exports the successfully verified image with its source,
identity metadata and checksums for delivery through GitHub → workspace → Fly.

That image delivery is now complete. All five jobs passed for release source
`8fe1064302f3d73d38a2dc3660382afed07776da` in
[run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581).
The exported archive's checksums and referenced content digests were verified;
its runtime configuration and all nine uncompressed layer digests match CI's
Docker inspection. The original OCI index was uploaded to
`registry.fly.io/kwizbox-gh`; its remote index, runtime
manifest and config bytes match the verified source image. The exact immutable
reference and remaining gates are in the
[release checkpoint](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

**Current blocker:** the execution workspace rejected network access to
`https://api.machines.dev:443` with a policy block. Correct Fly authentication
and target-app access are established; no new user sign-in is required. The
production preflight is incomplete, **no production database backup was
created, and no rollout occurred**. This release attempt did not migrate or
replace the live database or change the serving image; the last recorded live
release is still v9. Do not retry or route around the network-policy block.
Registry upload is complete, but it does not update the running Machine.

The repair makes WebGL optional, restores direct page URLs, implements real
cookie logout, repairs Profile/signup/badges/progress/share flows, and applies
active/revoked auth checks consistently. Normal quiz packs issue immutable,
owner-bound attempts; a transaction saves each result once and exact retries
return the stored response. Challenge answer sets must be complete and unique.
Daily selection ignores browser history. Static files stay within the document
root, and fallback responses receive security headers and a valid recovery
script/CSP hash.

Validation includes Node helper tests, isolated browser journeys, real Rust HTTP
integration tests, and a built-frontend/Rust/SQLite browser journey. The latter
commits a quiz, deliberately loses its response, retries the same request, and
checks one credit, refreshed UI progress, an official challenge result and real
cookie logout. CI now includes the Rust runtime and browser gates in addition
to the existing Python smoke and secret scan. Final executed counts and CI
state are in [TEST_RESULTS.md](docs/05-testing/TEST_RESULTS.md).

**Release considerations:** deploy the frontend/backend together; an already
open older app must fully reload and start a new quiz. The additive SQLite
migration preserves existing rows. New ordinary attempts expire for first use
after 24 hours; completed exact retries remain available. No automatic attempt
retention purge is introduced. Friend challenges still grade current question
keys, and historical pre-cutover packs do not gain immutable snapshots.
[ADR-007](docs/07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md)
documents the boundaries and paired rollback.

**Still open:** BUG-035, web offline cold-start/app-shell caching. Actual Android
and iOS device acceptance, production release verification, and a whole-bank
content review were not part of these isolated repairs. The original audit
remains as historical evidence; use the [bug tracker](docs/05-testing/BUG_TRACKER.md)
for current per-item state. Older Python-era status below is historical where
it conflicts with the December 11 Rust cutover.

## Current development status (2026-11-14)

**KwizBox is live at <https://kwizbox-gh.fly.dev>.** The owner explicitly
requested a Fly.io deployment on 2026-11-14, superseding the earlier M2
hosting deferral. The app runs as a single Fly Machine in Johannesburg (`jnb`)
with a 1 GB persistent volume at `/data` (SQLite). The image is a multi-stage
Docker build: Vite builds the frontend same-origin, Python 3.12 runs FastAPI on
port 8080, and an entrypoint installs the sanitized questions-only seed only
when the volume database is absent. All secrets are Fly secrets, not
`fly.toml`.

**Rust backend production cutover (2026-12-11):** production is on the Rust
(Axum/SQLx) image (`fly-rust.toml`, `/data` SQLite volume), latest release v9
(Rust v5 image). The image ships `nacca_manifest.json` + `CURRICULUM_MANIFEST_PATH`
(fixing `/curriculum/manifest` returning `{"subjects":[]}`), serves the SPA/media
statics, and passes live smoke: `/health` 200, manifest 140,138/13, user
register/login/pack/submit (graded) and admin token/settings/dashboard/export/audit
200. The v3 image incident (manifest empty) was rolled back to Python v4 and
fixed in v5. `backend/` (FastAPI) is retained for parity/differential tests and
rollback; the Python v4 image is the rollback target.

All owner-approved engagement upgrades are implemented, tested and pushed to
`main`:

| Group | What shipped | Commit |
|---|---|---|
| A | Friend-challenge flow repaired end to end (join = deterministic pack, full challenge Quiz, server-authoritative submit, refresh recovery) | `dfb915b` |
| B | XP levels, weekly leagues, streak calendar, lifetime best streak, Schools leaderboard | `175bbb0`, `92c9fa0` |
| — | Full E2E pass + same-origin dev cookie auth + Playwright fix | `289d31b` |
| — | BUG-013 Profile hook-order crash | `1cc6599` |
| C | 3D mascot clip playback fixed, 3D/2D + gender pickers, 1080×1350 PNG share card | `3a3e087` |
| D | Live duel WebSocket room (display-only), lobby + in-quiz rival strip, BUG-016 challenge-creation fix | `e80a951` |
| — | Restore `models/` + `scripts/`; BUG-017 hardcoded admin password removed | `db1da79`, `98b69b9` |
| E | Offline practice: `POST /quiz/offline-pack`, saved device pack, local grading, practice-only Summary | (offline-practice commit) |

Verification at `e80a951`: backend pytest **7/7**, duel browser e2e **13/13**,
engagement **18/18**, mascot/share **18/18**, routes **13/13**, register
**15/15**, production build OK (`npm run build`). Evidence is append-only in
`docs/05-testing/TEST_RESULTS.md`; bugs BUG-009/012/013/014/015/016 are resolved.

Post-offline full regression (2026-11-13): **11/11 suites green** — backend
**8/8**, offline unit **4/4**, build OK, routes **13/13**, offline e2e
**19/19**, register **15/15**, guest **5/5**, engagement **18/18**, mascot/share
**18/18**, duel **13/13**, full API **37/37**.

**Next:** M3 (Android APK) when the owner approves. The public backend URL is
now `https://kwizbox-gh.fly.dev`; `frontend/.env.production` is intentionally
empty (same-origin web build), so the Capacitor build needs an explicit
`VITE_API_URL=https://kwizbox-gh.fly.dev`. M1 (Postgres) stays rejected — the
app runs on SQLite. M2 is now **done** (Fly.io).

## Current phase

**Initialization COMPLETE. PR #2 merged & pushed. CI green. Sensitive history
PURGED. Credentials RESET. Production DEPLOYED (Fly.io, 2026-11-14).** The
owner approved the initialization, PR #2 merge + push, BUG-007 history purge,
credential resets, and host-platform teardown. M1 (Postgres) remains rejected
(2026-11-10/11) — the app stays on SQLite. M2 (hosting) was previously
deferred/rejected and was **reopened by the owner's explicit Fly.io request on
2026-11-14**; the deployment is live. Release scope APPROVED: public web +
Android (Capacitor) + Play Store; M3–M5 continue. **No new work should start
without the owner's go-ahead.**
The owner approved the initialization (2026-11-10), the PR #2 merge + push,
the BUG-007 history purge ("remove password from public" — executed),
the credential resets (JWT rotated, admin passwords reset after confirming
"unchanged"), and the host-platform teardown ("delete the host platforms
not working" — stale Fly app destroyed, 76 platform files removed, Pages /
flyio branches deleted). M1 remains deferred. **No new work should start
without the owner's go-ahead.**

## Content QA — 2026-12-11

Working bank `backend/trivia.db` corrected and re-verified:

- **111 rows changed** across 112 patch entries (row 34 was restored to its
  original `2/8` distractor after a false duplicate flag).
- **85 rows / 92 slots**: removed `(alt N)` generator artifacts, replacing each
  duplicate of the keyed answer with a plausible wrong distractor.
- **6 math content rows**: 449/242 answer keys corrected; 305/36945173
  explanations rebuilt; 234/281 duplicate-option distractors replaced.
- **9 math relevels**: 419→B9, 429→B7, 431→B9, 440→S2, 463→S1, 464→S3,
  468→S3, 469→S2, 422→S1.
- **5 science content rows**: 413 ramp→inclined plane, 201 placeholder replaced,
  447/451/671 converted to true_false with two options.
- **6 science relevels**: 292→B9, 417→B9, 433→B8, 470/471/472→S3.
- Final counts: **7,922 rows / 7,858 active** (MCQ 7,761 / image 80 /
  true-false 17); B9 633, S1 810, S2 362, S3 418.
- Dedupe: 43 same-class content groups → 64 retired rows deactivated
  (earliest id kept; 32 probe fixtures untouched). Production seed rebuilt to
  **7,826** active questions (7,858 − 32 probes), with inactive/probe filtering
  added to `scripts/build_production_seed.py`.
- Verification: all 112 patch entries applied (111 effective changes), 0
  duplicate options, 0 semantic alt duplicates, backend pytest **19/19**, API
  smoke confirms the three True/False rows pack as two-option questions, and
  active-only recomputation finds **0 same-class content duplicates**.
- Duplicate report (pre-dedupe read-only): 157 groups / 929 rows / 772 excess,
  mostly cross-class; 48 same-class groups; no genuine key conflicts.
  Same-class content duplicates are now retired; cross-class duplicates remain
  by design.
- Note: `backend/trivia.db` is gitignored; these fixes are in the working bank,
  not committed. Local seed rebuilt to 7,826; production deploy still pending.

## Repository state (verified 2026-11-10)

- **Location:** `/media/stephen/FILES/My Projects/KwizBox` (authoritative working copy)
- **Remote:** `github.com/AmoakoBarnie/KwizBox` — local `main` **in sync** with
  `origin/main` (fast-forward pushes only since the purge). **History rewritten
  2026-11-10** (BUG-007 purge,
  owner-approved force-push): every pre-purge commit has a new SHA (map kept
  locally at `.git/filter-repo/commit-map`); safety bundle off-repo
  (`KwizBox-pre-purge-20261110.bundle`, md5-verified). Working tree: no pending
  tracked changes (untracked scratch: `frontend/debug-*.mjs`,
  `INITIALIZATION_REPORT.md`, root `.env.example`).
- **CI: green.** The gitleaks full-history scan now scans the clean,
  post-purge history (the sensitive blobs are unreachable).
- **Fly Deploy workflow (GitHub Actions): still absent** — deployment is manual
  (`flyctl deploy`) and no `FLY_API_TOKEN` is stored in GitHub. The old stale
  app `kwizbox-still-bush-3080` remains destroyed and must not be reused.
- **New production deployment (2026-11-14):** app `kwizbox-gh`, URL
  <https://kwizbox-gh.fly.dev>, region `jnb`, Machine `867653ce026d28`,
  volume `kwizbox_data` (1 GB). Config: `Dockerfile`, `fly.toml`,
  `.dockerignore`, `deploy/entrypoint.sh`; sanitized seed generated by
  `scripts/build_production_seed.py`. Runtime secrets live in Fly only.
- `frontend/.env.production` is now `VITE_API_URL=` (same-origin). The old Fly
  URL is gone from the production bundle.
- PR #2: **closed as Merged on GitHub** (merge commit recognized).
- `backend/trivia.db`: **7,922 rows / 7,858 active** (64 retired duplicates;
  7,710 + 180 from PR #2, plus 32 later added), gitignored, untouched by the
  purge. Pre-import backup md5-verified.
- **JWT_SECRET rotated** in the live `backend/.env` (old value was public in
  a committed tarball since ~2026-10-08).
- **Admin passwords RESET** (all 4 accounts; live hashes had been identical
  to the leak). New password in
  `/media/stephen/FILES/KwizBox-admin-credentials-20261110.txt`; pre-reset
  backup md5-recorded.

## Milestones

| ID | Milestone | Status |
|---|---|---|
| M0 | Project initialization & governance | ✅ Done & **approved** 2026-11-10 |
| M0.5 | PR #2 merge + question import | ✅ Done 2026-11-10 (merged, imported, pushed; CI green) |
| M0.7 | BUG-007 purge (sensitive history removal) | ✅ **Executed 2026-11-10** — 5 paths purged from all branches; JWT rotated; GitHub residue cleanup pending (owner) |
| M1 | SQLite → Postgres (Supabase) migration | ❌ **Rejected by owner** (confirmed 2026-11-11) — removed from scope; no migration planned |
| M2 | Backend deployment (hosting) | ✅ **Done 2026-11-14** — live at <https://kwizbox-gh.fly.dev> (Fly Machines, `jnb`, SQLite volume). The 2026-11-11 deferral was superseded by the owner's explicit request. |
| M3 | Android APK rebuild against public backend | Not started — target `https://kwizbox-gh.fly.dev`; owner approval required |
| M4 | Play Store submission | Not started; needs $25 developer account + identity verification |
| M5 | Post-launch stabilization & feature work | Not started |

## Completed this session (2026-11-10)

1. ✅ Discovery audit; identified `~/Desktop/KwizBoz Andriod` as the
   authoritative superset; migrated repo (history + branches) to
   `/media/stephen/FILES/My Projects/KwizBox`; gitignored essentials copied
   and md5-verified; NTFS mitigations applied.
2. ✅ Governance/documentation system established (commit `70bbd75`):
   AGENTS/STATUS/HANDOFF/CHANGELOG/CONTRIBUTING + `docs/01`–`07` tree +
   ADR-001…005 + traceability matrix.
3. ✅ **Initialization report approved by owner** (five decisions recorded).
4. ✅ **PR #2 QA**: 180/180 structurally valid (answer letters ↔ indices, 4
   distinct options, explanations, B4–B9 × Math/Science/Computing × 60);
   0 intra-batch duplicates; **0 of 180 already in the live DB**; 12-question
   sample content review passed.
5. ✅ **PR #2 merged** locally as `40e155d` (clean 'ort' merge, no conflicts).
6. ✅ **180 questions imported into the live DB**: 7,710 → **7,890** via new
   `scripts/import_pr2_180.py` (idempotent, normalized-text duplicate guard);
   pre-import backup taken + md5 recorded; post-import spot-check passed.
7. ✅ **BUG-007 privacy cleanup planned** (plan only, per owner): Option C —
   full history purge via `git-filter-repo` + credential rotation, documented
   in `docs/02-architecture/SECURITY_ARCHITECTURE.md`; execution deferred until
   push authorization + explicit approval. Prevention in place: `.gitignore`
   excludes `backend/trivia.db.bak_*`.
8. ✅ All documentation synchronized to the new reality (7,890 questions,
   PR #2 merge, BUG-007 plan, evidence log, changelog, project log).
9. ✅ **Pushed to GitHub** (owner-authorized): 9 commits fast-forward
   `9077758..e0366a9`; no secrets/DB files in the pushed set (verified
   pre-push); PR #2 auto-marked Merged on GitHub.
10. ✅ **Diagnosed and fixed the first-ever CI failures** (both latent
    workflow bugs, not PR #2 regressions): gitleaks download URL used a
    nonexistent `linux_amd64` asset (→ `linux_x64`); smoke job lacked
    `ADMIN_PASSWORD` so `seed_super_admin()` exited the backend at startup
    (→ throwaway value added). Also upgraded the secret-scan checkout to
    `fetch-depth: 0` — the default shallow clone would have scanned only the
    latest commit. Local full-history gitleaks scan first confirmed the
    pushed history is clean (52 commits, 0 leaks).
11. ✅ **Gated Fly Deploy to manual-only** (`workflow_dispatch`) per the
    owner's hosting deferral; verified pushes no longer trigger it.
12. ✅ **BUG-007 purge EXECUTED** (owner: "remove password from public"):
    pre-flight scan found 5 sensitive paths (not just the 1 documented —
    including a 50 MB tarball holding the **live JWT secret**, invisible to
    gitleaks as a compressed binary); safety bundle taken; all 6 branches
    rewritten with `git-filter-repo`; force-pushed; verified 0 commits touch
    any purged path (locally and via the GitHub API); **live `JWT_SECRET`
    rotated** (old value public since ~2026-10-08).
13. ✅ **Fly Deploy workflow deleted** (owner: "delete the deployment not
    working") — it never worked and hosting is deferred (deployment configs
    were kept at this point; removed later in item 15).
14. ✅ **Admin passwords RESET** (owner confirmed "unchanged" → all 4 were
    compromised): verified all 4 live admin hashes were identical to the
    leaked initial-commit DB (and `mod1`/`qm1` also matched the Aug backup),
    backed up the DB first (md5 recorded), reset all 4 accounts with bcrypt
    4.0.1 (the pinned version, rounds 12), verified with `bcrypt.checkpw`;
    credentials stored off-repo at
    `/media/stephen/FILES/KwizBox-admin-credentials-20261110.txt`.
15. ✅ **Host platforms torn down** (owner: "delete the host platforms not
    working"): discovered the Fly app `kwizbox-still-bush-3080` was **still
    live** (deployed 2026-11-04, running pre-relocation code with the leaked
    JWT secret — actively exploitable until now) and **destroyed it** via
    flyctl (URL verified dead); removed 76 host-platform files from the repo
    (fly.toml, both Dockerfiles, .dockerignore, railway.toml, .htaccess,
    dead InfinityFree `_backup/php-backend/`, Vercel configs, stale env
    backups); deleted the remote `gh-pages` (stale Pages site) and
    `flyio-new-files` branches (local copies retained); synced all docs.
16. ✅ **Owner decisions recorded (2026-11-10, confirmed 2026-11-11)**:
    **M1 (Postgres migration) REJECTED**, **M2 (hosting) REJECTED** — both
    removed from scope. **Release scope APPROVED**: public web app + Android
    (Capacitor) + Play Store; M3–M5 continue.
17. ✅ **Dev environment rebuilt** (second working session, 2026-11-10):
    `backend/venv` + `frontend/node_modules` regenerated; CORS opened for the
    Vite dev ports (5173/5174); `e2e-guest.mjs` stale-locator bug fixed.
    Guest-form submit bug investigated; flow verified working via debug scripts
    (`[POST /auth/guest] -> 200` + nav to `/play`). No app code defect found.

## Completed this session (2026-11-11) — docs sync + E2E verification

1. ✅ **E2E test suite run**: route-smoke 13/13 ✅, auth-smoke 28/28 ✅
   full-e2e 37/37 ✅ (auth, quiz, admin, challenge, security).
2. ✅ **Core E2E tests pass**: offlinePractice.test.js, all route tests,
   auth tests, quiz tests all passing.
3. ✅ **Playwright UI tests**: guest/register tests time out on Playwright
   version (browser `chromium_headless_shell-1254` not installed — only
   `chromium_headless_shell-1243` and `-1248` exist). This is a test-harness
   limitation, not an app defect. Verified via debug scripts that the guest
   flow works.
4. ✅ **Docs updated**: AGENTS.md (removed deleted-file references),
   README.md (question count 7,890; corrected stale facts), PROJECT_STATUS.md
   (2026-11-11 update), SYSTEM_ARCHITECTURE.md (M1/M2 removed),
   TECHNOLOGY_STACK.md (M1/M2 removed), TEST_STRATEGY.md (removed M1 test
   env), docs/README.md (updated to point to current docs).
5. ✅ **GitHub sync**: remote `origin` confirmed (git@github.com:AmoakoBarnie/
   KwizBox.git); working tree changes committed and pushed (see COMMITS).
6. ✅ **Cleanup verified**: backend/venv, frontend/node_modules, models/,
   scripts/, _backup/, promo_10s/, promo_6s/, debug scripts all removed.
   App code (backend/src/, frontend/src/, docs/) intact and verified.
7. ✅ **Five memory layers confirmed**: project identity (README/AGENTS/
   PROJECT_STATUS), technical (docs/02-architecture), decision history
   (docs/07-project-history + decisions/), development history
   (CHANGELOG.md), session continuity (SESSION_HANDOFF.md).

## Outstanding tasks (all gated on owner decisions)

- [ ] **M3 start** — Android APK rebuild against the public backend
      `https://kwizbox-gh.fly.dev` (Capacitor). Owner approval required for
      Capacitor rebuild + local APK build.
- [ ] **M4 start** — Play Store submission ($25 developer account + identity
       verification).
- [ ] **M5 start** — Post-launch stabilization & feature work.
- [ ] **Decide stale-copy handling** (~6 legacy copies; archival recommended).
- [ ] **Optional cleanups** (owner-approved): debug scripts + INITIALIZATION_
       REPORT.md + root .env.example (untracked scratch).

- [ ] **Send the GitHub Support request** (owner approved this; only the owner
      can submit) — paste-ready draft at
      `/media/stephen/FILES/GitHub-support-request-20261110.md`; submit at
      https://support.github.com/request. It asks GitHub to drop
      `refs/pull/1/head` (which still pins the old lineage, keeping the DB
      backup + tarball downloadable at old SHAs) and garbage-collect the
      unreachable commits. The rotated JWT + reset admin passwords already
      defang the leaks; remaining residue is bcrypt hashes without contact
      PII. After sending, verify residue is gone (checks in TEST_RESULTS).
- [ ] **M3 start** — Android APK rebuild against the public backend (Capacitor). Owner approval required for Capacitor rebuild + local APK build.
- [ ] **M4 start** — Play Store submission ($25 developer account + identity verification).
- [ ] **M5 start** — Post-launch stabilization & feature work.
- [ ] Decide stale-copy handling (~6 legacy copies; nothing touched). Note: the frozen `~/Desktop/KwizBoz Andriod` copy contains the PRE-PURGE history — keep private, never republish.
- [ ] App-level tests of the 180 imported questions — none run yet (a dev
      environment now exists — built 2026-11-10 — so this is runnable; only
      DB-level verification done so far). Includes resolving the guest-form
      submit bug under investigation since 2026-11-10.
- [ ] (Optional, cosmetic) GitHub repo description is stale — owner can update.

## Known bugs / issues (see `docs/05-testing/BUG_TRACKER.md`)

- **BUG-007: RESOLVED 2026-11-10** — sensitive history purged (5 paths, all
  branches force-pushed), JWT secret rotated, **all 4 admin passwords reset**
  (live hashes had been identical to the leak). Remaining follow-up: GitHub
  residue cleanup (owner sends the drafted support request).
- **BUG-024/025/026: RESOLVED 2026-11-14** during the Fly deployment — per-user
  rate limits behind the Fly proxy (`FlyClientIPMiddleware`), curriculum
  manifest path made container-relative, and production CSP/cache-busting
  tightened. See `docs/05-testing/BUG_TRACKER.md`.
- Password reset flow retired as a documented dead-end (P0-3, commit `de496c2`);
  `security_question` columns remain in the schema.
- `bcrypt` must stay pinned at 4.0.1 (passlib incompatibility).
- No KVM: emulator TCG only; Android 14 WebView crashes (use Android 11 AVD).
- Legacy stale copies of the project exist on this machine (see PROJECT_DISCOVERY).

## Technical blockers

- **Current — 2026-12-13:** workspace network policy blocks the Fly Machines
  API at `https://api.machines.dev:443`. The verified release image is already
  in the app's Fly registry, but production backup and rollout have not happened.
  Authentication is resolved. See the
  [release checkpoint](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

**Historical 2026-11-14 entry (superseded for this release):**

- **None.** M2 hosting is deployed on Fly.io with SQLite; M1 (Postgres)
  remains rejected, so there is no Supabase connection-string blocker. The app
  runs on a single Machine with a persistent volume.

## Pending decisions (owner)

1. GitHub residue cleanup: send the drafted support request (recommended)
   vs delete-and-recreate the repo vs accept the residue (JWT rotated; only
   bcrypt hashes without contact PII remain downloadable at old SHAs).
2. Stale-copy handling (~6 legacy copies; archival recommended).
3. M3 — Android APK rebuild (Capacitor): target the new public backend
   `https://kwizbox-gh.fly.dev` (`VITE_API_URL` must be set explicitly for the
   native build) before building.
4. M4 — Play Store submission: approve and confirm $25 developer account
   + identity verification.
5. Production test accounts: the deployment verification created a small
   number of test users/guests. Approve deleting them (with an md5-verified
   backup) if a pristine public launch is wanted.

## Next recommended actions

1. Owner sends the GitHub Support request — paste-ready message at
   `/media/stephen/FILES/GitHub-support-request-20261110.md` (submit at
   https://support.github.com/request); old SHAs in
   `/media/stephen/FILES/KwizBox-prepurge-info-20261110.txt`.
2. Owner picks today's work (e.g. the unresolved guest-form submit bug from
   2026-11-10, or M3 planning).
3. Owner approves M3: Android APK rebuild via Capacitor (update
   `frontend/android`, set `VITE_API_URL=https://kwizbox-gh.fly.dev`), build
   APK, test on device.
4. Owner approves M4: Play Store submission — $25 developer account, identity
   verification, app listing + APK upload.
5. Owner approves M5: post-launch stabilization & feature work.
