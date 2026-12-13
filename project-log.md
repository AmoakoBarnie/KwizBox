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

## 2026-12-13 — next repair batch

- Owner instruction: “Next”, continuing the online bug repairs and shared-document updates.
- Worked from the exact audit branch snapshot in an isolated source tree; installed the repository-pinned Rust toolchain and exact npm dependencies. No production database or account was used.
- Implemented the second audit's BUG-036–051 and reopened Rust BUG-026. Added BUG-052–055 for further defects reproduced/found during implementation: mobile share layout, challenge request body, public leaderboard routes, and token-duration units.
- Chose server-issued immutable normal quiz attempts and atomic stored-response replay. Added migration/cleanup/maintenance support and ADR-007 rather than relying on the previous latest-active-session lookup.
- Executed frontend helper/browser and Rust route tests. Added a built-app/Rust/temporary-SQLite browser test that deliberately discards an already-committed response, then checks one credit and successful replay, progress, challenge submission and actual cookie logout. Final commands/counts and CI links are in TEST_RESULTS.
- Fixed verification defects exposed by the expanded gates: two fixed-date admin fixtures and an unrealistically short auth fixture timeout. Historical oracle files were kept; no regression test was skipped to obtain a pass.
- Updated README, bug tracker, audit resolution notice, API/schema/security/environment references, changelog, status, handoff and technical memory. Added Rust/browser CI while preserving Python smoke and gitleaks.
- Work remains on draft PR #4. No merge, deployment, production score submission, content-bank edit, secret rotation or live security probe. BUG-035, device acceptance and release validation remain separate follow-up work.

## 2026-12-13 — authorized live release preparation

- Owner instruction: **“Apply to the live site. No mistakes”**, authorizing merge and live deployment of the repair batch. This supersedes the earlier review-only release state.
- Verified repair head `eb14a762caceacff85edfa7efd11da12b5673007` and all four successful jobs in GitHub Actions run 49103506047. No regression gate was bypassed.
- Found BUG-056 during release review: the production Rust Dockerfile referenced an absent seed file, although Rust never reads that seed. Removed the COPY; the deployment must retain and verify the existing production volume.
- Pinned Rust 1.100.1, added locked release builds for both runtime and maintenance helper, excluded local Rust target output from the Docker context and added a separate isolated production-image CI job.
- Fly.io had no authenticated CLI or connected integration in this environment. The owner selected Google sign-in; completion is pending. No permanent credential is requested in chat or recorded in the repository.
- At this entry, PR #4 is still unmerged and production is unchanged. Final image CI, actual production backup/restore rehearsal, merge, deployment and live verification remain to be recorded as they occur.

## 2026-12-13 — verified repair merge; hosting access unresolved

- All five jobs passed on `0ce4cf24ef45331ad5b3a90362a9cc3c1fd30786` in CI run 49104432143. The production container was built from a clean checkout and its migration, actual assets/CSP, quiz retry, backup/restore and restart behavior executed successfully.
- Verified the PR still had the tested head and unchanged `ae0c9aa` base; marked it ready and merged PR #4 as `6e0817920f2b367bcde05e7a15cf7a4f5a589564`. User deployment authorization was already explicit.
- Freshly built the maintenance helper and rehearsed legacy backup and restoration on synthetic data. Corrected an earlier documentation assumption: all three maintenance operations support the valid legacy schema without adding attempts. The startup migration is separate.
- Fly sign-in completed, but the authenticated account could not access `kwizbox-gh` and its dashboard listed a different app. Requested the correct account selection; did not change a similarly named app or alter billing.
- Updated the source/CI/production distinction in project status, README, handoff, bug tracker and release runbook. Production backup, deploy and live acceptance remain unfinished because target-app access is unresolved. No production change is represented as complete.

## 2026-12-13 — deployment access resolved; CI artifact delivery

- Correct account authentication resolved target-app access. Captured the actual v9 image, single Machine and existing volume; verified machine ABI and nonempty database over Fly's HTTPS management API. The app's service/resource/environment configuration matches `fly-rust.toml`.
- Native Fly build-only transport failed at an HTTP/2 upgrade with HTTP 502. Added a verified-image artifact export to the existing GitHub image job. All five gates remain required; no production credential is uploaded to GitHub.
- The export includes only the built image, source SHA, Docker inspect, tested engine ID and checksums, retained for three days. The deployment workspace will validate runtime content and push only to the existing app's Fly registry repository.
- At this record, production backup, rollout and public-site acceptance are still pending. The currently serving app has not been replaced.

## 2026-12-13 — verified image in Fly registry; execution access blocked

- All five jobs passed for artifact source `8fe1064302f3d73d38a2dc3660382afed07776da` in run 49106315581. Downloaded the tested image artifact and verified its ZIP checksum, source, internal checksums, complete blob inventory, raw runtime config and decompressed layer identities.
- Uploaded the exact tested OCI index to `registry.fly.io/kwizbox-gh`. Immutable read-back of the index, Linux/amd64 manifest and raw config matched the archive. Candidate index digest: `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`.
- The temporary maintenance-helper transfer reached 85 confirmed chunks out of 104 before workspace policy blocked `https://api.machines.dev:443`. The helper was not assembled or executed. No new production database backup, migration, repair rollout or live acceptance occurred.
- Correct Fly authentication and target-app access had already been verified; another sign-in or deployment approval is not required. The blocking issue is the authorized execution path. A plugin search did not return a relevant Fly.io integration. No network-policy bypass was attempted.
- Recorded the precise release identity, captured v9 baseline, backup/restore prerequisites, prepared deployment command and paired rollback image in `docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md`. Updated current status and append-only test evidence so maintainers can distinguish merged fixes, tested artifacts and unfinished production work.


## 2026-12-13 — live v10 deployment and documentation completion

- Owner continued: “Since everything is on @GitHub just update the deployed app on flyn.io”, referring to the existing Fly.io app `kwizbox-gh`. Deployment and documentation authorization remained valid; no further sign-in or approval was requested.
- Normal existing CLI and Machines HTTPS API access resumed after the earlier blocked checkpoint. No network override, proxy, tunnel or bypass was used. Completed and hash-verified a fresh bounded helper transfer; the earlier incomplete transfer was not executed.
- Verified the actual production database read-only, made a consistent SQLite backup and rehearsed restoration into a separate local file. Original backup bytes were retained privately and unchanged.
- Deployed the already-tested immutable OCI index from source `8fe10643` using `fly-rust.toml` to the existing Machine and volume. CLI exited 0; Fly release v10 completed with passing health. The serving Linux/amd64 child manifest is `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca`, linked to the verified index `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`. No rebuild or optional Depot service was used.
- Compared a fresh post-deployment snapshot before browser QA: all rows in the 13 legacy tables and all 49 existing schema objects were unchanged; only the five reviewed attempt-table/index objects were added. Integrity/foreign-key checks passed. Both installed Rust binary hashes matched the verified image.
- All 15 public HTTP acceptance checks passed. A live QA guest completed nine questions for 297 points and 9/9 correct; Summary reload, share/Close, guest-signup navigation, Profile/2D fallback and logout through reload passed. One QA guest and its result remain; no registered account was created.
- Updated the current release record, runbook, bug tracker, test evidence, changelog, README, status, handoff and process memory. Earlier blocked/pending log entries remain historical. BUG-035 remains open; minor wording follow-ups BUG-057/058 were documented separately. Physical-device acceptance and question-bank content synchronization were not performed.
- Complete recovery and bounded acceptance evidence: `docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md`. Preserve newer production writes if any future rollback is needed; the retained snapshot is not permission to overwrite later user data.
