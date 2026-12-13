# KwizBox — additional bug audit, 13 December 2026

> **Repair update (December 13):** This document preserves the original audit
> and its evidence limits. The subsequent implementation addresses BUG-036–051
> and the Rust BUG-026 regression on unmerged PR #4; BUG-052–055 were discovered
> during repair. Current per-item state is in [BUG_TRACKER.md](BUG_TRACKER.md),
> and executed Rust/browser evidence is in [TEST_RESULTS.md](TEST_RESULTS.md).
> An “Open” label below describes the original audit, not the current branch.
> No production deployment or data mutation was performed by these repairs.


## Result and scope

This second pass records **16 additional issues (BUG-036–051)** and a **Rust regression of BUG-026**. They are **open findings, not fixes**. BUG-047 has a confirmed missing path-containment check, but production exploitability is unverified; BUG-048 still needs response-header integration verification. Earlier fixes BUG-028–034 remain in draft [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4); BUG-035 (offline web cold start) remains open.

Source reviewed: main `ae0c9aa5959b3e55e4e3aefbff98a0330692cd9e` and PR head `a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7`. The linked files pin the reviewed revision. No code fix, merge, deployment, production scoring request, account creation, user-record inspection, or production database modification was performed in this second pass.

The live homepage failed before gameplay could begin in the audit browser. The homepage compatibility failure was reproduced on reload; bare `/quiz` and `/admin` were separately observed returning HTTP 404. Remaining findings come from source inspection, execution of extracted frontend logic, exact SQL on synthetic in-memory fixtures, or explicitly identified source-derived algorithms. Those are useful evidence, but are not substitutes for a Rust HTTP or full browser regression suite.

## Prioritized register

P1 means urgent access, account, security, or scoring-integrity impact; P2 means a functional defect; P3 means a presentation defect. Severity is a triage recommendation, not a claim of production exploitation.

| ID | Priority | Finding | Evidence |
|---|---|---|---|
| BUG-036 | P1 | Homepage crashes when WebGL is unavailable | Live reproduction twice, plus source trace |
| BUG-037 | P1 | Direct quiz and admin page URLs return JSON 404 | Live HTTP 404 observed for both page URLs |
| BUG-038 | P1 | The Log out button leaves the server session active | Source trace and actual AuthProvider body with hook/API stubs |
| BUG-039 | P1 | Profile crashes after a newly earned badge | Actual badge evaluator and extracted Profile effect executed |
| BUG-040 | P2 | Guest account-creation button never opens signup | Deterministic frontend control-flow trace |
| BUG-041 | P2 | Subject and lifetime badge rules use only the latest quiz | Actual evaluateBadges function executed with synthetic results |
| BUG-042 | P1 | Optional authentication ignores account disablement and token revocation | Source guards checked; Rust HTTP acceptance still pending |
| BUG-043 | P1 | Friend-challenge submissions accept duplicate question answers | Source-derived validation/scoring probe with synthetic data |
| BUG-044 | P1 | A normal quiz retry can credit the same result twice | Exact Rust SQL on the repository schema with synthetic in-memory data |
| BUG-045 | P2 | Daily questions depend on the browser's recent history | Source trace and equivalent deterministic hash-selection probe |
| BUG-046 | P2 | An older guest nickname can block a registered account's login | Exact nickname SQL executed on the repository schema |
| BUG-047 | P1 | Static-file lookup lacks directory containment | Source plus isolated filesystem fixture; production reachability unverified |
| BUG-048 | P2 | Security-header middleware omits the static fallback | Router construction plus official Axum semantics; response-header test pending |
| BUG-049 | P2 | Profile progress is stale after quiz completion | Frontend state-lifecycle trace; browser regression test pending |
| BUG-050 | P3 | Share output uses the day streak as the best answer streak | Actual share-text execution plus source trace |
| BUG-051 | P3 | Shared text advertises the legacy application destination | Actual share-text execution plus source trace |

## Detailed findings

### BUG-036 — Homepage crashes when WebGL is unavailable

**Priority:** P1. **Status:** Open. **Evidence:** Live reproduction twice, plus source trace.

A fresh visit to https://kwizbox-gh.fly.dev/ displayed “React Error” and “Error creating WebGL context.” Reloading reproduced the same error. Console evidence explicitly reported WebGL disabled in this browser. This is a compatibility failure on environments where a WebGL context cannot be created; it is not evidence that all visitors fail.

Fresh preferences default to 3D, the homepage renders 3D mascots, and the Canvas has no local error recovery. The top-level boundary replaces every application control with a stack trace. The existing 2D setting is inside Profile, so it cannot rescue this first visit.

**Reproduce / acceptance:** Open the production build in a test browser without WebGL or force context creation to fail in an isolated browser test. The current result is the global error screen. The corrected behavior must keep login and play usable with the existing 2D mascot. Use capability detection and a local error boundary; Suspense alone does not catch this failure.

**Source:** [frontend/src/mascotPrefs.js:14-19](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/mascotPrefs.js#L14-L19); [frontend/src/components/Mascot3D.jsx:134-147](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/components/Mascot3D.jsx#L134-L147); [frontend/src/main.jsx:15-33](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/main.jsx#L15-L33).

### BUG-037 — Direct quiz and admin page URLs return JSON 404

**Priority:** P1. **Status:** Open. **Evidence:** Live HTTP 404 observed for both page URLs.

Direct navigation to https://kwizbox-gh.fly.dev/quiz and https://kwizbox-gh.fly.dev/admin returned HTTP 404 with `{"detail":"Not Found"}`. These are React page routes, but the Rust fallback classifies the bare names as API paths. Refreshing an in-app page uses the same server route and therefore fails.

**Reproduce / acceptance:** Open each URL directly, and refresh after client navigation. Serve the SPA document for the bare page routes while retaining JSON 404 for unknown API descendants. Run this test through the production Rust server; a Vite-only route test cannot establish correctness.

**Source:** [backend-rust/src/static_files.rs:80-97](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/static_files.rs#L80-L97); [frontend/src/App.jsx:47-63](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/App.jsx#L47-L63).

### BUG-038 — The Log out button leaves the server session active

**Priority:** P1. **Status:** Open. **Evidence:** Source trace and actual AuthProvider body with hook/API stubs.

The UI calls `persist(null, null)` without calling `/auth/logout`. It clears React state while leaving the HttpOnly cookie and server token valid. On the next mount, `/auth/me` restores the user. The backend logout endpoint exists, but its response also does not expire the browser cookie.

An isolated execution of the actual provider body with stub hooks/API recorded zero logout API calls, two mount-time me calls, and the account restored after remount. This was not a live cookie test.

**Reproduce / acceptance:** On an isolated account, sign in, log out, reload, and check that `/auth/me` is rejected. Call the server endpoint, expire the cookie, and handle logout failure visibly before claiming the session ended. Coordinate with BUG-042; clearing UI state alone does not revoke access.

**Source:** [frontend/src/auth.jsx:12-40](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/auth.jsx#L12-L40); [backend-rust/src/routes/auth.rs:794-802](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/routes/auth.rs#L794-L802).

### BUG-039 — Profile crashes after a newly earned badge

**Priority:** P1. **Status:** Open. **Evidence:** Actual badge evaluator and extracted Profile effect executed.

Profile destructures `newEarned` from `evaluateBadges()`, which returns `newBadges`. Its next access, `newEarned.length`, throws. Summary sets the globals consumed by this effect when a registered learner earns a new badge.

The extracted effect with the real evaluator reproduced `TypeError: Cannot read properties of undefined (reading 'length')`.

**Reproduce / acceptance:** Complete a first quiz with a synthetic registered account and empty badge storage, view Summary, then open My Progress. Use one consistent return contract and verify the page stays usable and award/toast behavior is correct. This is distinct from the earlier BUG-013 hook-order defect.

**Source:** [frontend/src/pages/Profile.jsx:67-82](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Profile.jsx#L67-L82); [frontend/src/badges.js:119-130](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/badges.js#L119-L130); [frontend/src/pages/Summary.jsx:321-329](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Summary.jsx#L321-L329).

### BUG-040 — Guest account-creation button never opens signup

**Priority:** P2. **Status:** Open. **Evidence:** Deterministic frontend control-flow trace.

“Create account & continue” navigates to the homepage with `openTab: 'signup'`, but the guest remains in AuthContext. Landing renders its greeting whenever any user exists, including a guest; the signup form is in the opposite branch.

**Reproduce / acceptance:** Complete a guest quiz, click the account-creation button, and observe that the greeting replaces signup. Make explicit signup intent reachable for a guest. Define whether the operation upgrades the guest or creates a separate account, and test the resulting score/history behavior rather than silently discarding it.

**Source:** [frontend/src/pages/Summary.jsx:581-595](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Summary.jsx#L581-L595); [frontend/src/pages/Landing.jsx:27-30](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Landing.jsx#L27-L30); [frontend/src/pages/Landing.jsx:84-101](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Landing.jsx#L84-L101).

### BUG-041 — Subject and lifetime badge rules use only the latest quiz

**Priority:** P2. **Status:** Open. **Evidence:** Actual evaluateBadges function executed with synthetic results.

Subject counters start at zero on every evaluation and inspect only the current feedback. The badge threshold is 20 correct answers, while the normal UI asks for 12 questions. Correct answers do not accumulate across quizzes. Scholar and Master promise lifetime-point thresholds, but compare the latest quiz's `score`, even though `lifetime_score` is available.

Ten perfect 12-question synthetic Math results totaling 1,500 lifetime points awarded `level_5`, but not `subject_math`, `score_500`, or `score_1000`.

**Acceptance:** Derive subject achievements from accumulated authoritative progress and lifetime awards from lifetime points. Replaying a stored Summary must not double-count progress. Test crossings over multiple quizzes, not just one high-score result.

**Source:** [frontend/src/badges.js:5-12](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/badges.js#L5-L12); [frontend/src/badges.js:60-130](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/badges.js#L60-L130).

### BUG-042 — Optional authentication ignores account disablement and token revocation

**Priority:** P1. **Status:** Open. **Evidence:** Source guards checked; Rust HTTP acceptance still pending.

`optional_user()` decodes the token and fetches the account but does not check `is_active` or call `ensure_token_active()`. Mandatory AuthSession does both. An otherwise unexpired old credential can therefore still be associated with a disabled/revoked account on optional-auth paths. Normal quiz submit uses that identity for progress writes.

Affected paths include quiz pack/offline-pack/submit and challenge questions/compare. `GET /quiz/progress` uses mandatory authentication and is not included in this finding.

**Acceptance:** In an isolated Rust integration test, revoke token A, change its account epoch, and deactivate its account in separate cases. Mandatory and optional paths must never resolve A as an authenticated active account. Share validation logic; preserve legitimate anonymous play. No production credential was tested.

**Source:** [backend-rust/src/auth.rs:434-450](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/auth.rs#L434-L450); [backend-rust/src/auth.rs:477-485](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/auth.rs#L477-L485); [backend-rust/src/auth.rs:255-270](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/auth.rs#L255-L270).

### BUG-043 — Friend-challenge submissions accept duplicate question answers

**Priority:** P1. **Status:** Open. **Evidence:** Source-derived validation/scoring probe with synthetic data.

The challenge route checks membership in the challenge's question set but does not require each ID to appear once or require the complete expected set. Its scoring loop credits every submitted entry. A synthetic 12-entry submission containing copies of one valid Hard answer passed the membership condition and calculated 300 points. Empty and partial arrays also pass that membership check.

This probe executed the source-derived loop, not the full Rust route, and did not submit to production.

**Acceptance:** Before writes, validate the expected question set, uniqueness, option bounds, and the contract for unanswered questions. Reject duplicate/missing/extra entries consistently and verify no session/progress writes occur on rejection.

**Source:** [backend-rust/src/routes/challenge.rs:483-528](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/routes/challenge.rs#L483-L528).

### BUG-044 — A normal quiz retry can credit the same result twice

**Priority:** P1. **Status:** Open. **Evidence:** Exact Rust SQL on the repository schema with synthetic in-memory data.

SubmitRequest has no server session identity or idempotency key. The handler selects the latest active session, creating one if none exists, and increments progress on every accepted request. A retry after a lost response can therefore record the same result again. With two open quizzes, the latest-active lookup can also attach completion to the wrong pack.

The isolated exact-SQL/control-flow reproduction created session IDs 1 and 2 and changed lifetime points to 30 for two copies of one 15-point result. This was not a Rust HTTP test.

**Acceptance:** Bind submission to a server-issued session and its immutable question set, finalize once in a transaction, and return the stored outcome for repeated requests. Test lost responses, sequential retries, simultaneous retries, and two open quiz tabs. Related non-transactional/read-modify-write concurrency risk remains to be exercised in the actual runtime.

**Source:** [backend-rust/src/routes/quiz.rs:89-103](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/routes/quiz.rs#L89-L103); [backend-rust/src/routes/quiz.rs:716-781](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/routes/quiz.rs#L716-L781); [backend-rust/src/routes/quiz.rs:833-856](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/routes/quiz.rs#L833-L856).

### BUG-045 — Daily questions depend on the browser's recent history

**Priority:** P2. **Status:** Open. **Evidence:** Source trace and equivalent deterministic hash-selection probe.

The client sends `sessionSeen` exclusions for daily mode. The backend removes them before deterministic daily selection. The same date and selection can therefore yield different packs for a fresh browser and a browser that has already played.

For one UTC date and 24 synthetic IDs, excluding the first daily pack gave a second 12-question pack with zero overlap.

**Acceptance:** Daily selection must ignore per-browser/per-player exclusions if its documented contract is the same ordered questions for the same date and filters. Test fresh and returning histories and small pools; keep free-play repeat avoidance separate.

**Source:** [frontend/src/pages/Quiz.jsx:122-132](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Quiz.jsx#L122-L132); [backend-rust/src/routes/quiz.rs:317-388](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/routes/quiz.rs#L317-L388).

### BUG-046 — An older guest nickname can block a registered account's login

**Priority:** P2. **Status:** Open. **Evidence:** Exact nickname SQL executed on the repository schema.

Registration checks only registered users for nickname collisions, permitting a registered account to share a guest's nickname. Login queries `WHERE nickname = ? LIMIT 1` without excluding guests, then rejects the row if it is a guest.

With a synthetic guest at ID 10 and registered account at ID 11 sharing a nickname, the exact query returned ID 10. The registered account's valid password never reaches verification in that case.

**Acceptance:** Query the intended registered account explicitly. Test guest-first, registered-first, and multiple-guest histories. Review historical duplicates before adding uniqueness constraints; do not alter a production database as part of a test.

**Source:** [backend-rust/src/auth.rs:70-76](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/auth.rs#L70-L76); [backend-rust/src/routes/auth.rs:277-286](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/routes/auth.rs#L277-L286); [backend-rust/src/routes/auth.rs:317-332](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/routes/auth.rs#L317-L332).

### BUG-047 — Static-file lookup lacks directory containment

**Priority:** P1. **Status:** Open. **Evidence:** Source plus isolated filesystem fixture; production reachability unverified.

The fallback joins an incoming path to `frontend_dist` and reads the resulting file without rejecting parent-directory components or verifying containment. A harmless temporary fixture reproduced a candidate resolving outside dist that passed the file check and returned an isolated marker.

**Limit:** This establishes missing containment in the source and filesystem algorithm. It does not establish that a crafted path reaches the production handler through Fly, nor that any real data has leaked. No production traversal request, database read, or secret access was attempted.

**Acceptance:** Use a safe static-file service or validate/canonicalize containment, including symlinks as appropriate. Test traversal variants against a disposable Rust server with sentinel files outside its document root. Do not probe real application or data files.

**Source:** [backend-rust/src/static_files.rs:119-129](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/static_files.rs#L119-L129).

### BUG-048 — Security-header middleware omits the static fallback

**Priority:** P2. **Status:** Open. **Evidence:** Router construction plus official Axum semantics; response-header test pending.

The app applies `security_headers` before installing `static_files::fallback`. Axum's layer API wraps routes/fallbacks that already exist; a fallback installed afterward does not receive the earlier layer. The intended CSP and other headers therefore do not cover that HTML/static handler.

Reference: [Axum 0.8.4 layer documentation](https://github.com/tokio-rs/axum/blob/axum-v0.8.4/axum/src/docs/routing/layer.md). Actual production response headers were not inspected in this audit.

**Acceptance:** Apply common middleware after the fallback is installed and assert headers on the root document, a client page, an asset, and an unknown API route. Fix the BUG-026 script and hash together: applying CSP alone would expose the existing hash mismatch.

**Source:** [backend-rust/src/app.rs:74-85](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/app.rs#L74-L85).

### BUG-049 — Profile progress is stale after quiz completion

**Priority:** P2. **Status:** Open. **Evidence:** Frontend state-lifecycle trace; browser regression test pending.

AuthProvider fetches `/auth/me` on initial mount. Profile reads the stored `user.progress`; successful quiz submission navigates to Summary without refreshing that context. The provider stays mounted between routes, so opening Profile can show totals, XP, and calendar values from before the quiz.

**Acceptance:** After an online result, invalidate/refetch account progress or update it from an authoritative response. Verify Profile immediately reflects the completed result without reload. Test this after BUG-039 is repaired, or with no new badge, so its separate crash does not mask the stale data.

**Source:** [frontend/src/auth.jsx:12-26](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/auth.jsx#L12-L26); [frontend/src/pages/Profile.jsx:96-104](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Profile.jsx#L96-L104); [frontend/src/pages/Quiz.jsx:339-342](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Quiz.jsx#L339-L342).

### BUG-050 — Share output uses the day streak as the best answer streak

**Priority:** P3. **Status:** Open. **Evidence:** Actual share-text execution plus source trace.

The main Summary computes `best_streak ?? streak`, but the share modal/text still consumes raw `streak`, which a normal submit uses for consecutive days. A synthetic result with day streak 1 and best answer streak 12 produced `STREAK: 1` in copied text.

**Acceptance:** Use the same explicit best-answer/day-streak mapping across Summary, modal, copied text, and PNG, including challenge and offline result shapes.

**Source:** [frontend/src/pages/Summary.jsx:110-145](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Summary.jsx#L110-L145); [frontend/src/pages/Summary.jsx:237-238](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Summary.jsx#L237-L238); [frontend/src/pages/Summary.jsx:334-338](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Summary.jsx#L334-L338).

### BUG-051 — Shared text advertises the legacy application destination

**Priority:** P3. **Status:** Open. **Evidence:** Actual share-text execution plus source trace.

Copied/shared result text hard-codes `ghana-stem-trivia.app` instead of the project's documented public destination, `https://kwizbox-gh.fly.dev/`. The probe returned the old value. The old domain's availability/ownership was not checked; this report does not claim it is dead.

**Acceptance:** Use the configured canonical public application URL consistently and assert it in a share-output test.

**Source:** [frontend/src/pages/Summary.jsx:110-134](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/frontend/src/pages/Summary.jsx#L110-L134).

## BUG-026 — Rust service-worker recovery regression

**Status:** Reopened for the Rust implementation; the historical Python fix remains recorded. **Priority:** P2.

The exact inline `SW_KILL` script in [backend-rust/src/static_files.rs:22](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/static_files.rs#L22) fails `node --check` with `SyntaxError: Unexpected token ';'`. Its actual SHA-256 base64 hash is `OfD+ZYv7L91KUSPSW5X8mGHJsvlgOUCEucXFzxAv8Jo=`; the CSP in [backend-rust/src/app.rs:30-35](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/backend-rust/src/app.rs#L30-L35) still allows `laK5M79dU2kmEnu28ZXHl2GAeyZFGa7Je8au6HKNqpk=`.

The intended early stale-worker/cache recovery cannot execute. The frontend still contains a later unregister path, so this does not mean every stale client is necessarily stuck. This is different from BUG-035, which is about providing offline startup. Repair emitted JavaScript and calculate the CSP hash from the same exact bytes; verify recovery and API behavior together with BUG-048.

## Verification performed

| Check | Actual result | Interpretation |
|---|---|---|
| Live fresh homepage + reload | React error both times; WebGL context creation failed | Confirms the failure when WebGL is unavailable in this browser |
| Live direct `/quiz` and `/admin` | Both HTTP 404, JSON Not Found | Confirms server-side page-route regression |
| `node --test tests/quizRules.test.js tests/offlinePractice.test.js` from fetched PR frontend snapshot | **7 passed, 0 failed** | Earlier helper/offline unit tests execute successfully |
| Actual AuthProvider body with stub hooks/API | 0 logout API calls; user restored on remount | Isolated provider logic, not a live-cookie test |
| Actual Profile badge effect + evaluator | TypeError on undefined `length` | Reproduces BUG-039 |
| Actual badge evaluator, 10 synthetic results | Expected cumulative awards absent | Reproduces BUG-041 |
| Actual share-text builder | Wrong streak and legacy destination | Reproduces BUG-050/051 |
| Exact Rust SQL + baseline schema in memory | Identical 15-point submissions yielded sessions 1/2 and 30 points | Isolated SQL/control-flow proof for BUG-044 |
| Source-derived challenge/daily logic + optional-auth guard check | Duplicate-answer credit, different daily pack, missing auth guards | Requires Rust route integration tests before repair acceptance |
| Exact nickname lookup SQL | Earlier guest selected instead of registered account | Reproduces database precondition for BUG-046 |
| Static path algorithm in a temporary fixture | Harmless marker outside dist could be read | Missing containment; no production exploit test |
| Extracted inline script `node --check` | Exit 1, Unexpected token ';' | Reproduces BUG-026 Rust syntax regression |
| [GitHub CI run 49100148040](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49100148040) at `a44a89a` | Frontend build, Python smoke, and gitleaks **all passed** | Does not establish deployed Rust correctness |

Local diagnostic probes used temporary source snapshots and synthetic fixtures. Commands run included `node frontend_audit/probe.mjs`, `node logout-probe.mjs`, `python3 backend_audit/probes.py`, `python3 routing_audit/path-containment-probe.py`, and `node --check routing_audit/sw-kill.js`. These diagnostic scripts are not shipped regression tests and are not CI gates. Their methods and observed outputs are recorded here; each issue specifies the integration acceptance test that must replace source-only evidence.

## Coverage gaps and next repair sequence

The current [.github/workflows/ci.yml](https://github.com/AmoakoBarnie/KwizBox/blob/a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7/.github/workflows/ci.yml) builds the frontend and tests a Python smoke instance. It does not run Rust tests or the newly added gameplay browser script. Rust tooling was unavailable in this audit runtime, and the WebGL failure prevented a complete live journey. There was no full question-bank correctness audit, mobile-device run, authenticated browser run, or production security exploitation.

1. Restore reliable entry: BUG-036/037/039. Test WebGL failure, direct URLs, refresh, and first-earned-badge Profile.
2. Repair account/session integrity: BUG-038/042/046; validate logout, password/epoch revocation, account deactivation, and guest-to-registered naming.
3. Repair submission integrity: BUG-043/044; bind/finalize sessions once and validate challenge answer sets before transactional writes.
4. Resolve static-server protections: BUG-047/048 and the BUG-026 Rust regression in one coordinated test pass, using sentinel fixtures only.
5. Complete guest conversion, daily consistency, progress refresh, badge accumulation, and share-output corrections.
6. Run real Rust integration and production-build browser tests, record exact outputs, and only then advance issue statuses. A green Python smoke/build does not close these findings.

## Documentation discrepancies

`brain.md`, required by AGENTS.md, was absent at the reviewed revision (404). A new dated technical-memory file accompanies this audit; it does not reconstruct missing history. The architecture/security documents and older handoff still contain Python-era claims. Dated notices distinguish those historical sections from the December 11 Rust cutover and these currently open findings. No full local checkout was available: the remote main ref and recent ten commits were read through GitHub; the owner's local uncommitted work was not inspected.
