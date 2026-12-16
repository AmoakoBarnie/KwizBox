# BUG-035 — secure offline cold-start implementation and handoff

## Current main reconciliation — 13 December 2026

Draft head `9528557f7ed751dffd096e3e2010f1d137399e01` passed all 11 jobs in
[run 49119053528](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528).
Main then advanced to `b003e811f8cee49d753ba04bb1823c9a25a7b99b`, recording the
separate v11 security release. Its application, tests and workflow are unchanged
from the initial main base. The draft incorporates both documentation histories;
check the PR's CI on the reconciled revision before merging or releasing.
V11 does not include BUG-035. Publication approval still excludes merge/deployment.

## Verified implementation checkpoint

The owner approved commit, push and draft PR creation after reviewing the local
package. Its exact tree `21c1d92c1d37c51436c1e799db3c2f1164d8eb8c` is published
as commit `544ac4c994108abefca31a3a0a9b9d9e0a6349c8` in
[draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6).
Implementation/test head `2c4cc78883cc92b8d4113aceea3bd35f09288146` passed
**all 11 jobs** in [run 49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870),
through test merge `438eb94ed788fb615b7a8b8090b9fb3f661b26d5`. The offline browser
suite passed **9/9**, auth races **7/7**, existing real Rust browser **4/4**,
Rust **173**, Node **42**, verifier **9**, and the actual image's seven groups.
The image is artifact `16677543484`; exact identity and the two earlier failed
runs remain in [the evidence record](TEST_RESULTS.md).

The first run's no-pack defect was corrected without relaxing its assertion.
The second run's migration test had checked only an installed/waiting worker.
The corrected protocol verifies connected activation, the new active version,
no waiting worker, complete precache, ready state and scoped cleanup, then fully
closes again and passes strict offline cold restart. Runtime code was unchanged
for this test correction. The earlier immediate waiting-to-offline failure's
exact cause remains unproven because no worker-state inventory was captured.
Offline restart is supported after ready while browser storage is retained; physical Android/iOS acceptance
remains unrun. This checkpoint records tested head `2c4cc788`, not a later
documentation-only commit.
**Merge and deployment are not authorized.** The original review
and local-execution limits below remain historical evidence, not a statement
that publication still requires approval.

## Original local review checkpoint

**Review candidate, 13 December 2026.** Implemented in an isolated checkout on
`fix/bug-035-secure-offline-start`, based on current main
`291453e016211f51b23cf7406915592e87cc322a` (PR #5 merge). Main was rechecked during
the work and still had this exact SHA. No commit, push, PR, merge or deployment
was performed at that checkpoint. The publication approval recorded above
supersedes the original push/PR hold; merge and deployment remain separate.

## Outcome and acceptance status

The three confirmed blockers have been removed in this candidate: Vite now
builds a real offline worker, React registers it rather than unregistering all
workers, and Rust serves the real worker and unmodified entry document rather
than injecting worker-removal JavaScript. The existing downloaded-practice path
remains separate from official account scoring.

Local build, worker semantics, registration/readiness, Rust HTTP/auth/scoring,
and image-verifier unit checks passed. Chromium and Docker were unavailable
locally; the final hosted run passed the complete browser/image/aggregate gates.
**BUG-035 is source/CI verified in draft PR #6; merge/release remain pending.**
Nothing in these results establishes deployment or physical-device acceptance.

The existing December 13 CI success belongs to the previous main/PR #5 source.
It is not a CI result for this candidate. The candidate's hosted runs are identified
above. The separate v11 release record now supersedes v10 as production status
and explicitly excludes BUG-035.

## Changes by responsibility

| Files | Behavior and reason |
|---|---|
| `frontend/vite.config.js`, `frontend/build/offlineShellPlugin.js` | Build a manifest and service worker without restoring the removed PWA dependency. Compute SHA-256 integrity from final files on disk, after Vite finishes rewriting chunks. |
| `frontend/src/service-worker.js` | Cache only exact emitted HTML/JS/CSS, favicon and manifest. Use anonymous integrity-checked downloads; fail installation on incomplete/mixed bytes; isolate cleanup to the app's versioned shell and exact old root Workbox precache. |
| `frontend/src/main.jsx`, `frontend/src/offlineShell.js` | Stable root registration, honest cache-readiness status, safe waiting updates and bounded recovery after cache eviction. Skip web workers in Vite development and native Capacitor. |
| `backend-rust/src/static_files.rs`, `backend-rust/src/app.rs` | Serve exact build bytes with existing no-store/security headers and correct MIME; remove only the obsolete injected-script CSP hash. Retain path containment and reject missing resources, API/WS descendants and unsupported methods. |
| `frontend/src/auth.jsx`, `frontend/src/api.js` | Never restore identity from device storage. Skip offline identity requests, clear displayed identity on disconnect, revalidate online, prevent stale responses from undoing login/logout, and request API responses with `cache: 'no-store'`. |
| Landing, chooser, Quiz and offline-practice helper | Provide a Saved practice entry and actual readiness text; allow saved questions to load independently of pending authentication; prevent mixed offline/challenge links from opening duel sockets; read diagrams only from their dedicated media cache. |
| Privacy/Cookie policy and Settings copy | Explain the public app cache and saved practice accurately. Clearing practice retains public app files; clearing browser site data removes them. |
| Worker/registration/HTTP/auth/browser tests, image verifier and CI | Add regression coverage, preserve existing gameplay checks and enforce new browser gates with five-minute step limits. |
| Project status, evidence, handoff and ADR-010 | Record the implementation, remaining acceptance work, lifecycle and rollback boundaries. |

## Security and integrity contract

### Public application files only

The cache namespace is `kwizbox-shell-v1-<build digest>`. The digest incorporates
the worker template and every selected file's SHA-256 integrity value. The
worker precaches the exact generated files, not arbitrary URLs under `/assets`.
Large model binaries and external fonts are not downloaded for offline use;
the existing visual fallback keeps the app usable when those optional resources
are unavailable.

Install requests omit credentials, reload HTTP cache entries, reject redirects,
require successful same-origin responses and verify integrity. Installation
awaits all downloads and all writes; failure removes only the candidate cache.
In particular, a deployment change between fetching the worker and fetching
`index.html` cannot silently install mismatched HTML and bundles.

Navigation fallback uses an explicit page allowlist. Query parameters and
fragments remain in the browser URL, so `/quiz?offline=true&topic=...` is preserved.
API/auth/admin-data/media/WebSocket endpoints, unknown files, non-GET requests,
Authorization-bearing requests and Range requests never receive cached app
HTML. The admin page itself is not an offline navigation fallback. API requests
also bypass the browser HTTP cache. There is no score upload queue, background
sync or automatic retry of a mutation.

### Authentication and official scores

The app shell is public. Having it cached is not proof of a login. On offline
startup the displayed user remains null; no JWT, cookie or account response is
copied into the shell cache. A later `/auth/me` response must pass the existing
server session/revocation checks before restoring identity. Request generations
prevent older responses from replacing a newer identity or undoing confirmed
logout, including disconnect/reconnect while logout is pending. Failed logout
continues to show its error and requires server confirmation when connected.

Saved practice still uses IndexedDB `kwizbox-offline-practice`, its existing
localStorage fallback, and `kwizbox-offline-media`. Its results remain
`offline: true`, `session_id: 0`; they do not call check/submit/challenge APIs,
award account badges/XP, change seen history or enter leaderboards. Reconnection
does not synchronize them. Normal packs, immutable attempts, owner binding,
official grading, stored-response replay and daily-pack exclusions remain
server-authoritative. No database migration, seed, user data or dependency
lockfile is changed.

### Lifecycle, migration and eviction

There is no forced `skipWaiting`, `clients.claim`, page reload or blanket
unregistration. A replacement worker waits until all old controlled tabs close.
This keeps an open quiz and its lazy chunks on one build. The first successful
install supports the next navigation/reopening; the UI says when the complete
shell is actually ready. A waiting update asks the learner to finish, close all
KwizBox tabs, and reopen while connected.

Activation deletes only older `kwizbox-shell-v1-*` caches and the exact legacy
`workbox-precache-v2-<registration scope>` cache. Downloaded packs/media,
unrelated caches and unrelated service-worker registrations remain intact.
Old clients must connect and receive the new worker before offline restart can
work; this cannot retrofit a device that has never downloaded the new shell.

Browsers may evict cache entries but retain a registration. A same-byte worker
update does not rerun install. The client therefore supports one explicit repair
per active worker per startup/online event. It fetches only missing pinned public
entries, coalesces concurrent requests, aborts network work after 30 seconds and
preserves surviving entries on failure. Readiness is recomputed afterwards.
There is no general runtime-response cache. Device storage can still be cleared
or denied; unsupported/unready states remain visible instead of promising
offline access.

## Executed verification

The exact final evidence and command output summary are recorded in
`docs/05-testing/TEST_RESULTS.md`. The review archive includes available logs.

| Check | Local outcome |
|---|---:|
| Vite production build | Passed |
| Node helper/worker/registration tests | 42 passed, 0 failed/skipped |
| Targeted real Rust routes/security/auth/gameplay/challenge/offline-pack tests | 67 passed, 0 failed/ignored |
| Image-verifier unit/failure-path tests | 9 passed |
| Updated frontend verifier against actual built files and disposable Rust HTTP | Passed; fixture data unchanged |
| Rust formatting, JavaScript runner syntax, patch whitespace | Passed |
| New production-worker browser suite (9 scenario groups) | Authored; browser assertions not executed locally |
| New real React AuthProvider race suite (7 scenarios) | Authored; browser assertions not executed locally |
| Existing browser suites and actual Docker/container gate for this candidate | Not run in this environment |
| Hosted CI, merge and deployment at the original local checkpoint | Not attempted then; publication and the initial hosted run are recorded above. Merge/deployment remain unauthorized. |

The frontend used the already installed dependencies from the clean main
checkout after verifying its lockfile was byte-identical. `npm ci --offline`
failed because a package was not in the package cache; no package changes were
made. The coding agent/CI must perform a clean locked installation. A local
Chromium wrapper existed but its executable did not; a normal Playwright
download was denied. No alternative download route, policy bypass or production
testing was attempted.

One regression initially failed: hashing an intermediate generated JavaScript
chunk produced a digest different from the final file. The build hook was moved
to hash the written output; the actual-output integrity test then passed.
Review also found and repaired the mixed offline/challenge socket path, a
pending-logout/connectivity race, and the need for scoped cache-eviction repair.

## Apply the patch in a new worktree

For the current implementation, fetch the reviewed feature branch into an
isolated worktree. It contains the runtime corrections, accepted regression
protocol and current-main documentation reconciliation. Inspect the remote and
status first; preserve any existing working tree.

```bash
git fetch origin main fix/bug-035-secure-offline-start
git rev-parse origin/main
git worktree add -b review/bug-035-offline ../KwizBox-bug035 origin/fix/bug-035-secure-offline-start
cd ../KwizBox-bug035
git diff --check
git status --short
git diff --stat origin/main...HEAD
```

The reconciled main is `b003e811f8cee49d753ba04bb1823c9a25a7b99b`. If main
advances again, inspect its changes and resolve integration before rerunning
the required gates. Do not replace newer files wholesale or force-push.
The original downloadable review patch/archive targets `291453e` and preserves
the initial pre-publication checkpoint; it does not include later CI fixes.
Use the current PR branch or its current diff for continued implementation.

## Complete the remaining gates

Use Node 24 and the repository-pinned Rust toolchain. From the patched root:

```bash
cd frontend
npm ci --no-audit --no-fund
VITE_API_URL='' npm run build
node --test tests/*.test.js
npx playwright install chromium
cd ../backend-rust
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --all-targets --no-fail-fast
cargo build --locked --bins
cd ../frontend
node tests/run-gameplay-browser.mjs
node tests/auth-offline.mjs
node tests/e2e-rust-gameplay.mjs
node tests/e2e-offline-start.mjs
cd ..
python3 -m unittest discover -s scripts/tests -p 'test_verify_rust_image.py' -v
docker build --platform linux/amd64 --file backend-rust/Dockerfile --tag kwizbox-rust:bug035 .
python3 scripts/verify_rust_image.py --image kwizbox-rust:bug035
git diff --exit-code -- frontend/package-lock.json backend-rust/Cargo.lock
```

Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` only for an actual installed executable;
use `KWIZBOX_RUST_BINARY` if the local binary is outside the default target
directory. The new runners create their own loopback services, synthetic data,
temporary profiles and private dist copies; they do not accept a deployed URL.
The workflow also retains dependency/security/differential/Python gates and its
aggregate required check. Their unchanged historical passes are not a substitute
for a full green run on the exact candidate commit.

The production browser suite downloads through the real chooser, closes the
browser process and reopens the same profile offline; it verifies diagrams,
query preservation, no cached identity/API replay, database/badge invariance,
held-auth behavior, revocation, official attempts, waiting updates, legacy-worker
migration, cache repair and no-pack recovery. The auth suite exercises deliberately
reordered responses. Do not convert missing-browser errors or skipped assertions
into passing results. Test a physical target Android/browser and iOS/Safari
offline restart before claiming support for those devices.

## Approval, deployment and rollback

**Publication is approved and draft PR #6 exists.** Inspect its checks and require
all CI gates on the final candidate commit, then present the exact tested
commit/image. Do not repeat the original request for push/PR approval.
**Merge and deployment still require separate explicit approval.** Do not use
the previous main CI result for this candidate's acceptance or release.

A release must pair this frontend with the Rust static-serving change using
`fly-rust.toml`. The retained Python server still implements the historical
worker-removal path and is not this feature's supported deployment target.
Preserve the existing single Machine/SQLite volume and established backup/restore
release procedure. This task authorizes no production database writes.

An already active cache-first worker can continue serving its cached shell after
a server image rollback. Rolling back to the old worker-removal code, or calling
unregister alone, is not a complete browser rollback. Keep a compatible paired
frontend/Rust rollback build with a deliberate worker lifecycle strategy, and
exercise connected recovery with old clients closed and account state freshly
revalidated. Preserve saved packs/media; do not instruct users to erase all site
data as the normal update mechanism. ADR-010 records the detailed tradeoffs.

## References

- `docs/07-project-history/decisions/ADR-010-secure-offline-cold-start.md`
- `docs/adr/0003-offline-practice-answer-keys.md`
- `docs/07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md`
- [W3C Service Workers specification](https://www.w3.org/TR/service-workers/)
- [Service worker lifecycle](https://web.dev/articles/service-worker-lifecycle)
- [Registration updateViaCache](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/updateViaCache)
