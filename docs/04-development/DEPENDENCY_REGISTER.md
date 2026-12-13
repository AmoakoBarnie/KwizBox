# DEPENDENCY_REGISTER.md

## 2026-12-13 Android M3 addition

The continuation is based on `291453e016211f51b23cf7406915592e87cc322a` and preserves all
current security-maintenance versions/adapters below. In particular, build with
Node 24 and retain Vite 6.4.6, React Router 7.18.7 and the patch-package
Capacitor CLI adapter; the original M3 package manifest must not replace them.
The original M3 evidence remains historical. Fresh current-base build/test and
signed-candidate receipts are now recorded in TEST_RESULTS and the M3 guide;
device execution was blocked by emulator framework failure before installation.

Android adds pinned `com.squareup.okhttp3:okhttp:4.12.0` for the restricted private
HTTP/WSS session bridge. `mockwebserver:4.12.0` and `okhttp-tls:4.12.0` are test-only
dependencies for disposable local TLS/socket integration tests. Production uses
system TLS trust. Existing Capacitor 6.2.2, AGP 8.2.1, Gradle 8.2.1 and SDK 22/34
baseline remains; JDK 17 is required for the build. The Gradle wrapper distribution
checksum and wrapper JAR were verified during the original M3 build. The
continuation's Android CI job uses Node 24 and full-SHA-pinned `setup-java` 6.3.0
with Temurin JDK 17; the existing aggregate gate includes this job and its
three built-shell rendering cases. See the M3 guide and [ADR-010](../07-project-history/decisions/ADR-010-bundled-android-native-session.md).

> Part of `docs/04-development/`. Why each dependency exists, and the rules
> for changing them. Versions from the lockstep files 2026-11-10.

## Current security maintenance — 2026-12-13

The following versions supersede the historical November tables below.
Application/runtime contracts remain subject to the actual regression gates in
[TEST_RESULTS](../05-testing/TEST_RESULTS.md) and
[ADR-009](../07-project-history/decisions/ADR-009-rust-ci-security-gates.md).

| Component | Current version / decision | Reason and compatibility check |
|---|---|---|
| Node | 24 in CI and Docker; package minimum 22.12 | Supported tooling runtime; existing React 18 application retained. |
| Rust | 1.100.1, existing Cargo.lock unchanged | Cargo audit reports zero advisories against the current lock; fmt/Clippy/routes/build remain required. |
| FastAPI / Starlette | 0.135.4 / 1.3.1 | Compatible patched HTTP stack; full Python tests, cookie smoke and differential HTTP tests. |
| AnyIO | **4.16.0 directly pinned** | Already resolved by the patched HTTP stack; now an explicit application dependency for bounded, shielded duel-disconnect notifications. BUG-062 regressions verify cancellation propagation and a finite stalled-peer cleanup deadline; all 21 Python tests pass locally, and the hosted Python regression job passed in exact-main run 49111491652. |
| PyJWT | 2.15.1 with crypto extra | Replaces python-jose/ecdsa; explicit algorithm allowlist and HS256 claims retained. Python/Rust user and admin JWTs accepted in both directions. |
| python-multipart | 0.0.34 | Patched multipart parser; Python regression coverage retained. |
| passlib / bcrypt | 1.7.4 / **4.0.1 unchanged** | Preserve existing stored bcrypt hashes and the documented compatibility pair. |
| httpx / pytest | 0.28.1 / 9.2.0 | Explicit development/test pins for clean-checkout Python regressions. |
| react / react-dom | Existing React 18 versions/ranges retained | No React major migration. |
| react-router-dom | 7.18.7 | Security update; retain declarative routes and existing UI/browser acceptance tests. |
| Vite / React plugin | 6.4.6 / 4.7.0 | Patched compatible tooling; same-origin build and existing browser target behavior retained. |
| vite-plugin-pwa | Removed in PR #5; remains absent | BUG-035 draft PR #6 uses a small local Vite build hook and browser service-worker APIs, with no package/lockfile additions. Final emitted-file integrity and lifecycle/cache-boundary tests pass; hosted offline browser 9/9 and auth-race browser 7/7 pass at head `2c4cc788`. See ADR-010 and the evidence below. |
| Capacitor CLI | **6.2.2 pinned** | Retain the existing native project. Apply checked-in import adapter through patch-package. |
| Capacitor core / android | Existing 6.2.2 range retained | No SDK/Gradle/native project migration or physical-device certification. |
| tar beneath Capacitor CLI | **8.0.2 scoped override** | CLI's old CommonJS default-import adapter is incompatible with tar 8; one-line patch, actual Android/Cordova template extraction tests. |
| glob beneath CLI's rimraf | **15.0.3 scoped override** | Retain rimraf API. Verify literal paths including braces, sync glob deletion and async glob deletion in temporary directories. |
| patch-package | **8.0.1** | Reviewed patch applied by `postinstall: patch-package --error-on-fail`. Both Dockerfiles copy patches before `npm ci`. |
| Gitleaks | 8.30.1, archive SHA-256 pinned | Redacted full reachable-history scan. |
| Actionlint | 1.7.12, archive SHA-256 pinned | Workflow syntax, expression and shell validation. |
| cargo-audit / pip-audit | 0.23.0 / 2.10.1 | Current advisories for Rust lockfile and resolved Python runtime/test dependencies. |
| GitHub Actions | checkout 7.0.1, setup-node 7.2.0, setup-python 7.1.0, upload-artifact 7.0.2; full observed commit SHAs | Each action declares the native Node 24 runtime. Existing used inputs and archive upload behavior retained; hosted runners meet the 2.327.1 minimum. No persisted checkout credentials; workflow token has contents-read only. |

Baseline npm audit reported **17 affected package entries** (2 critical,
6 high, 8 moderate and 1 low). The final tree reports **zero** at every severity,
including development dependencies. Python initially reported advisory entries
in four packages (the feed included duplicate entries); the final strict scan
reports zero vulnerable packages. Rust's unchanged 242 locked dependencies
also scan clean. These are dated advisory results, not a guarantee against
unknown vulnerabilities. Keep future audit failures visible.

Initial BUG-035 hosted checkpoint: owner-approved [draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6),
head `2c4cc78883cc92b8d4113aceea3bd35f09288146`, passed all 11 jobs in
[hosted run 49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870).
Final pre-merge head `9528557f7ed751dffd096e3e2010f1d137399e01` also passed all
11 jobs in [run 49119053528](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528).
The current reconciliation incorporates main `b003e811f8cee49d753ba04bb1823c9a25a7b99b`'s
separate v11 release documentation, without dependency or runtime changes; this
combined merge candidate awaits full CI. BUG-035 has not merged to main or
deployed and is absent from v11. Physical Android/iOS acceptance remains pending.

The tar/glob adapters are intentionally scoped to Capacitor CLI. Do not replace
them with global overrides or silently remove the regression tests. Remove the
patch/overrides after a separately validated native-stack update no longer
requires them. A normal install must apply the patch; the npm audit job can
disable lifecycle scripts because it resolves/scans dependency versions only,
while the build and frontend test jobs verify the actual patched behavior.

### Python cancellation follow-up (BUG-062)

[Hosted run 49109939735](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49109939735)
exposed a hang in the Python WebSocket regression suite after nine other jobs
had passed. The earlier successful 19-test run does not establish that teardown
was race-free. Starlette's TestClient closes a socket and cancels its AnyIO
scope; the existing awaited departure broadcast can then be cancelled before
the surviving peer receives the event it is waiting for.

The focused repair in `backend/src/routes/duel.py` removes the room member
synchronously, shields only the awaited departure/presence notifications for
at most one second, and allows the original cancellation to propagate. AnyIO
4.16.0 is pinned directly because application code now imports its timeout
scope; this records the already-installed version rather than changing the
resolved async runtime. Existing tests remain, with deterministic cancelled
disconnect and nonresponsive-peer cases added. Both new tests fail against the
original code (2 failed in 0.96 seconds) and pass with the fix (2 passed in
0.88 seconds). The full suite passes locally on Python 3.12.16 with the exact
workflow pytest command (21 passed in 2.83 seconds). PR #5 subsequently merged;
all **11 jobs** passed for main commit
`291453e016211f51b23cf7406915592e87cc322a` in
[run 49111491652](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652),
including Python regressions and the aggregate required check. See
[TEST_RESULTS](../05-testing/TEST_RESULTS.md) for executed evidence and earlier
failures; the later BUG-035 hosted passes are recorded separately above.
The approach follows AnyIO's
[cancellation and bounded-finalization guidance](https://anyio.readthedocs.io/en/stable/cancellation.html).
The Python repair remains parity/rollback coverage. The frontend dependency
updates from `291453e0` are now deployed in **Fly v11**, whose serving backend
is still Rust. The [v11 release record](../06-deployment/RELEASE_2026-12-13_CI_SECURITY.md)
tracks the separate production data and live acceptance status; the earlier
v10 record remains unchanged history. Offline cold-start, 3D mascot changes and
question-bank synchronization are not included in this release.

## Historical register — 2026-11-10

## Backend — `backend/requirements.txt` (Python)

| Dependency | Version | Why it exists | Change rule |
|---|---|---|---|
| fastapi | 0.115.0 | API framework | Minor bumps OK; test `/docs` after major bumps |
| uvicorn[standard] | 0.30.6 | ASGI server | — |
| sqlalchemy | 2.0.35 | ORM (SQLite + Postgres) | Verify against BOTH backends until M1 done |
| pydantic | 2.9.2 | Validation | FastAPI-coupled; bump together with fastapi |
| pydantic-settings | 2.5.2 | Env config | — |
| python-jose[cryptography] | 3.3.0 | JWT | Cryptography changes affect token compat |
| passlib | 1.7.4 | Password hashing framework | **Do not upgrade past pair with bcrypt** |
| **bcrypt** | **4.0.1 PINNED** | Hash backend | **NEVER bump blindly** — newer bcrypt breaks passlib at import (verified on this host); if upgrading, migrate auth.py off passlib first, then test login of an existing hash |
| python-multipart | 0.0.12 | Form/file parsing | — |
| psycopg2-binary | 2.9.13 | Postgres driver (migration + sync paths) | Needed when DATABASE_URL is postgres:// |
| slowapi | 0.1.10 | Rate limiting | Check limits still apply after upgrade |
| asyncpg | 0.30.0 | Async Postgres driver | Pair with SQLAlchemy async usage |

## Frontend — `frontend/package.json` (npm, lockfile present)

| Dependency | Version | Why it exists | Change rule |
|---|---|---|---|
| react / react-dom | 18.3.1 | UI runtime | Major bumps = coordinated migration, ADR |
| react-router-dom | 6.26.2 | Routing | v7 is a major migration — ADR required |
| vite | 5.4.8 (dev) | Build + dev server | Bump with vite-plugin-pwa compatibility check |
| @vitejs/plugin-react | 4.3.1 (dev) | JSX transform | Pair with vite |
| vite-plugin-pwa | 0.20.5 (dev) | PWA + service worker | Service worker cache strategy changes affect offline behaviour — test `offlinePractice.test.js` |
| framer-motion | 13.1.0 | Animation | Reduced-motion guards required for new usage |
| three | 0.169.0 | 3D engine | GLB/meshopt compat; test mascot rendering (`mascot-render-check.mjs`) |
| @react-three/fiber | 8.17.10 | React renderer for three | Pair with three version |
| @react-three/drei | 9.114.3 | 3D helpers (loaders etc.) | MeshoptDecoder wiring must survive |
| react-confetti | 6.4.0 | Results celebration | — |
| @capacitor/core, cli, android | 6.2.2 | Android wrapper | Android build + WebView matrix changes — rebuild APK after bump |
| playwright | 1.64.0 (dev) | Browser test scripts | Test-only; keep scripts compatible |

## Infrastructure dependencies

| Item | Version/State | Notes |
|---|---|---|
| Docker multi-stage | `Dockerfile` at root | Builds the Vite app and Python runtime for Fly |
| Fly.io app | `kwizbox-gh.fly.dev` | Live since 2026-11-14; one Machine + 1 GB volume; manual `flyctl deploy` |
| Fly volume | `kwizbox_data` (1 GB, `jnb`) | SQLite at `/data/trivia.db`; scheduled snapshots |
| Supabase project | none in use | M1 (Postgres) rejected; connection string is not a blocker |
| GitHub Actions CI | `ci.yml` | Node 20, Python 3.11 |

## Rules

1. Every dependency addition/removal/upgrade = CHANGELOG entry + this register
   updated + the relevant tests run.
2. Lockfile (`frontend/package-lock.json`) is committed; use `npm ci`, not
   `npm install`, in CI and fresh setups.
3. Security advisories: prefer patch bumps immediately; document in
   BUG_TRACKER if a fix is blocked (e.g. bcrypt pin).
