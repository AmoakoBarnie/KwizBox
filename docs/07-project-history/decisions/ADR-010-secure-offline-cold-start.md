# ADR-010 — Cache the public app shell for secure offline cold-start

- **Date:** 2026-12-13
- **Status:** Implemented at the owner's request and published with approval in
  [draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6), initial head
  `544ac4c994108abefca31a3a0a9b9d9e0a6349c8`. Implementation/test head `2c4cc788`
  is source/CI verified: all 11 jobs passed in run `49118239870`, including
  offline browser 9/9. Merge/release and physical-device acceptance are pending;
  merge and deployment remain unauthorized. This decision does not claim deployment.
- **Initial baseline:** `main` at
  `291453e016211f51b23cf7406915592e87cc322a`; local branch
  `fix/bug-035-secure-offline-start`.
- **Main reconciliation:** `b003e811f8cee49d753ba04bb1823c9a25a7b99b` records
  the separate v11 release without application/test/workflow changes. Draft
  head `9528557` passed all 11 jobs in `49119053528` before reconciliation;
  require current PR checks on the combined revision. V11 excludes BUG-035.
- **Scope:** web app-shell installation and lifecycle, offline authentication
  presentation, and regression coverage. No database schema, official scoring
  contract, dependency version or production deployment changes.

## Context

Downloaded practice already stores its answer-bearing pack on the device and
grades it without awarding account progress, as accepted in
[ADR 0003](../../adr/0003-offline-practice-answer-keys.md). The web app could not
reopen offline: Vite emitted no worker, React startup unregistered workers, and
Rust injected a second removal script while serving a network-only `/sw.js`.
Passing the December 13 gameplay/CI gates did not test this missing capability.

The owner requested implementation against current main in an isolated working
copy, preserving authentication, CSP, downloaded practice and official scoring,
and explicitly required approval before pushing or deploying. The previously
verified v10 release remains separate evidence; its source is `8fe10643`.

## Decision

### 1. Generate only the public shell, without restoring a removed dependency

The small build-only
[`offlineShellPlugin`](../../../frontend/build/offlineShellPlugin.js) emits the
manifest and worker. It uses existing Vite hooks and Node's standard library;
it does not reinstall `vite-plugin-pwa`, Workbox, or another dependency.

After Vite writes the final output, the plugin reads the actual emitted
`index.html`, top-level built `assets/*.js` and `assets/*.css`, `favicon.svg`,
and `manifest.webmanifest`. It creates a SHA-256 integrity entry for every
resource and derives the cache version from those entries and the worker
template. Hashing intermediate bundle text is insufficient because Vite can
still rewrite bytes before writing. The build requires the same-origin root
base `/` and fails if a required resource is missing.

The manifest has stable `id`, `scope` and `start_url` values of `/`, standalone
display, and the existing SVG favicon as an install icon. Physical Android/iOS
install appearance is still an acceptance task. GLB models, large public
libraries, Google Fonts and question diagrams are not automatically downloaded
as part of the shell. The existing 2D/system-font fallbacks keep optional
presentation separate from saved practice.

### 2. Install a complete, versioned shell; never build a general API cache

[`service-worker.js`](../../../frontend/src/service-worker.js) uses
`kwizbox-shell-v1-<version>` as its application-owned cache. Installation fetches
each listed resource with credentials omitted, fetch integrity, reload cache
mode and redirects rejected. Only nonredirected same-origin basic responses
with HTTP 200 are accepted. Downloads finish before cache writes begin; all
writes settle before a failed installation deletes its partial cache. A failed
new installation leaves the previous version and downloaded practice intact.

At runtime, a navigation allowlist maps only known public SPA paths to that
version's cached `/index.html`. It preserves the address bar's query and
fragment; query variants are not new cache entries. Exact precached asset paths
without query parameters may use the same cache. Cache lookup is confined to
that version, never a search across every cache on the origin.

Every non-GET request, request carrying Authorization or Range, cross-origin
request, private/API path, media path, WebSocket endpoint and unknown path
bypasses the worker. `/admin` is not an offline navigation route. There is no
general runtime response caching, request queue, background sync, submission replay or
offline authentication response. If a listed cache entry is evicted, network
fallback does not turn the response into a new runtime cache entry.

### 3. Preserve open quizzes during updates and clean only known caches

Registration is asynchronous and never blocks React rendering or account
validation. It uses `/sw.js`, scope `/`, and `updateViaCache: 'none'` only in a
secure production web context. Vite development and native Capacitor skip web
registration; Capacitor already bundles its shell.

The worker deliberately has no `skipWaiting`, `clients.claim` or forced reload.
An update waits for all tabs controlled by the previous worker to close, so an
open quiz retains its current code and lazy chunks. The UI tells the learner to
finish, close all KwizBox tabs and reopen while connected when an update waits.
Registration failure while offline may still use the existing registration.

The UI advertises offline reopening only after the active worker confirms all
precache entries exist. It reports waiting, preparing, unavailable, unsupported
and native states separately. A stale asynchronous status response cannot hide
a newly waiting update. Browser storage can still be cleared or evicted; a
readiness check is not a guarantee that storage will persist forever.

Cache eviction can leave a registration installed with incomplete contents;
registering identical worker bytes does not rerun installation. An explicit
`KWIZBOX_SHELL_REPAIR` message therefore repairs only missing entries from that
worker's fixed, integrity-pinned public list. It uses the same omitted
credentials and redirect/integrity checks as installation, aborts repair fetches
after 30 seconds, and preserves surviving active-cache entries on failure.
The client attempts repair once per active worker per page startup/online event,
coalesces concurrent checks and bounds its repair reply wait to 35 seconds.
This is a narrow shell-repair operation, not arbitrary runtime caching or a
background retry queue. Completeness is checked again before advertising ready.

Activation deletes only older `kwizbox-shell-v1-*` caches and the exact legacy
Workbox cache `workbox-precache-v2-${registration.scope}`. It preserves unrelated
Workbox/runtime caches, `kwizbox-offline-media`, IndexedDB practice packs and
localStorage. The application no longer enumerates and unregisters workers.

### 4. Keep the saved shell distinct from an authenticated session

[`AuthProvider`](../../../frontend/src/auth.jsx) starts without an identity.
Known offline startup clears loading without calling `/auth/me` or restoring a
cached identity. Offline events clear in-memory account state and invalidate
older identity reads. Reconnection validates the HttpOnly cookie with the
server without resetting an active quiz through the initial loading state.

Session generations and refresh sequencing stop older `/auth/me` responses
from undoing a newer login, successful logout, or offline transition. A pending
server-confirmed logout remains a distinct mutation; changing connectivity
does not cancel it. Failed logout remains a visible failure. Hiding identity
while offline does not revoke the cookie or claim that server logout occurred.
User JWTs remain HttpOnly; admin credentials retain their existing separate
contract. The shared API client uses `cache: 'no-store'` in addition to the
worker's API bypass.

Landing offers a Saved practice entry without requiring a cached account.
The existing saved pack remains the source for `/quiz?offline=true`; it is not
a copy of an official quiz attempt.

### 5. Preserve the practice/official-scoring boundary

The worker never caches `/quiz/pack`, `/quiz/check`, `/quiz/submit`, challenge
responses, account progress or leaderboard responses. It does not create or
upload a result after reconnecting. Offline practice continues to read its
separate IndexedDB/localStorage pack and explicit media cache, grade locally,
mark results as practice-only, and award no account XP, badges, seen-history or
leaderboard credit. Daily challenge answer packs remain refused.

[ADR-007](ADR-007-server-issued-quiz-attempts.md)'s server-issued attempts,
owner/session binding, immutable grading snapshot, transactionality and
identical-request retry behavior are unchanged. Offline mode also disables
challenge/duel activity even if a URL or route state contains conflicting
challenge data. No schema or official grading-rule changes are part of this
decision.

### 6. Serve the build exactly and keep its security headers

The Rust fallback serves emitted worker, manifest, index and asset bytes
without injecting scripts or timestamps. Worker/manifest/index responses retain
the existing no-store/revalidation headers; the worker has JavaScript MIME and
`Service-Worker-Allowed: /`. Missing assets and PWA files return JSON 404, never
a fake worker or HTML substitute. The fallback accepts GET/HEAD only and
preserves canonical containment, symlink protection, and API/WebSocket error
boundaries, including decoded prefixes.

The obsolete inline-script hash is removed from CSP. All other existing
directives remain, including the current renderer permissions; this work does
not add `unsafe-inline` to script policy. Cached shell responses retain their
response headers. Local HTTP checks verify emitted bytes and policy headers;
actual browser CSP execution remains a separate gate.

## Alternatives and trade-offs

| Alternative | Reason not selected |
|---|---|
| Only register a worker | Rust still removed or replaced it, and no complete shell existed to serve offline. |
| Restore a broad PWA/Workbox default configuration | Adds a dependency and potentially broad route/runtime caching for a small, explicit static-shell requirement. |
| Cache all successful GET responses | Risks retaining account, admin, official quiz or challenge data and confusing cached data with current authorization. |
| Use cached account identity while offline | A cached object cannot establish a valid, active, unrevoked server session. |
| Activate every update immediately | Can replace code beneath an open quiz and break its matching lazy chunks. |
| Delete all workers/caches during recovery | Destroys offline availability and risks removing unrelated caches or downloaded practice. |
| Sync practice scores on reconnect | Introduces a new integrity protocol beyond the approved practice-only design. |

The custom worker deliberately has a small feature set but becomes maintained
application code. Route changes and asset-layout changes must update the
allowlist/build rules and their tests. Its first usable installation requires
an online visit, sufficient storage, a complete shell and a previously saved
practice pack. First-ever offline visits cannot be supported by a worker that
has never been downloaded.

## Verification and acceptance status

Executed in the isolated working copy: 67 relevant Rust static/security/auth/
gameplay/challenge/quiz tests, nine image-verifier unit/failure-path tests, Rust
format checking, and the new frontend verification helper against the real
generated dist and a disposable Rust server. That HTTP verification compared
served bytes and confirmed the synthetic application data was unchanged.

New browser suites cover offline process cold-start and worker lifecycle
(`frontend/tests/e2e-offline-start.mjs`) and authentication response races
(`frontend/tests/auth-offline.mjs`). They are authored but **not executed** in
this environment: Chromium is unavailable and its download returned HTTP 403.
Docker is unavailable, so the updated actual-image gate was not run locally.
Node worker/build/registration test results and any final reruns belong in
[TEST_RESULTS.md](../../05-testing/TEST_RESULTS.md); do not infer browser,
container or physical-device success from those unit or HTTP checks. Browser
commands have explicit CI time limits so missing progress cannot hang a gate
indefinitely.

The original isolated review performed no remote or production operations.
After reviewing that package, the owner approved commit, push and draft PR
creation; the exact reviewed tree was published as `544ac4c` in draft PR #6.
[CI run 49116756969](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49116756969)
failed in the new offline suite's no-pack recovery navigation. Core cold-start,
auth-race, Rust and actual-image checks passed, but the pipeline did not; the
legacy-worker migration scenario was not reached. The direct `/choose-quiz`
correction passed the unchanged assertion in second run `49117484183` on
`3a61b2b`. Legacy migration then failed with `net::ERR_FAILED` before the test
checked the new active version and readiness. The test-protocol follow-up adds
those connected-reopen preconditions and diagnostics before retaining a full
second shutdown/offline restart. Runtime code is unchanged for this follow-up;
the precise failure cause is unproven and outside the ready-state guarantee.
The corrected protocol then passed in
[run 49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870)
on implementation/test head `2c4cc788`: **all 11 jobs**, including **9/9** offline
browser cases and the required aggregate. BUG-035 is **source/CI verified in
the draft PR; merge/release pending**. Exact evidence identifies the tested head
in TEST_RESULTS; a later documentation commit is not attributed to that run.
Physical Android/iOS acceptance remains unrun. Merge, deployment and production
operations remain unauthorized and unperformed.

## Deployment and rollback constraints

Deploy the reviewed frontend and Rust server together after the browser and
image gates pass and the owner authorizes the action. Preserve the existing
single-Machine SQLite and backup/restore release procedure. The retained Python
static path still implements historical worker removal and is not the supported
PWA-serving path for this candidate; changing it requires separate validation.

A server rollback does not immediately replace an already active cache-first
worker. Unregistering a worker alone also does not immediately detach existing
controlled tabs. Do not claim recovery merely because a server image changed
or `unregister()` resolved. Keep a compatible worker/frontend/server pairing,
require a connected browser, finish active quizzes, and close controlled tabs
before validating the replacement. Validate the public signed-out entry first,
then revalidate the account with the server; an offline identity must never be
treated as recovered authentication.

If a rollback cannot serve the new worker contract, prepare and test an explicit
worker retirement/recovery release before deployment. Its cleanup must remain
confined to this application's shell caches and preserve saved packs and media.
Neither an untested retirement script nor deleting all browser data is an
approved automatic rollback step. Offline-only devices may continue to use
their installed practice shell until they reconnect. Any older backend rollback
must also respect ADR-007's frontend/attempt compatibility and preserve newer
user writes.
