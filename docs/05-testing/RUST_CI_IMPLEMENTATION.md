# Rust production CI and dependency checks

Updated December 13, 2026. This is the implemented repository workflow, adapted
from the earlier CI package to the repairs already merged in PR #4. Executed
results belong in [TEST_RESULTS.md](TEST_RESULTS.md); design decisions and
dependency compatibility are in
[ADR-009](../07-project-history/decisions/ADR-009-rust-ci-security-gates.md).

## What is required

The workflow runs for pull requests and pushes to `main`, manual dispatches,
and Mondays at 04:23 UTC. Existing check names and coverage are retained.

| Job | Required evidence |
|---|---|
| `frontend` | Locked install, same-origin production build, Node helper/security tests and isolated browser journeys. |
| `android` | Node 24 locked install and Android-mode sync; actual bundled-shell browser checks in 2D, working WebGL/WASM and blocked-WASM fallback; JDK 17 native JVM tests, debug assembly/lint, five Python APK-inspector regressions and packaged APK verification. No release signing secret or publication. |
| `rust` | Repository-pinned compiler, formatting, Clippy with warnings rejected, all Rust targets, server/maintenance builds, and the built frontend against actual Rust/SQLite. |
| `rust-image` | Actual Linux/amd64 production Dockerfile, verifier failure-path tests, disposable legacy migration, packaged assets, admin/player authentication, one-credit quiz/retry, backup/restore, restart and a separate empty-volume schema check. |
| `smoke` | Full Python regression suite followed by the repaired 37-check authentication/security smoke on a separate temporary database. |
| `rust-python-differential` | Harness failure-path tests and 14 live shared-contract comparisons on independently initialized fixture databases. |
| `dependency-audit (rust)` | Cargo audit against current RustSec advisories and the committed Cargo lockfile. |
| `dependency-audit (npm)` | npm audit of runtime and development/build dependencies; high and critical findings fail the job. Lower-severity findings remain visible. |
| `dependency-audit (python)` | Strict pip-audit resolution of runtime and regression requirements, including transitive dependencies. |
| `secret-scan` | Checksum-pinned Gitleaks scans the complete reachable Git history with redacted output. |
| `workflow-lint` | Checksum-pinned Actionlint validates workflow syntax, expressions and shell scripts. |
| `kwizbox-ci-required` | Always runs; fails if any prerequisite failed, was cancelled or was skipped. All matrix entries must succeed. |

The aggregate check does not itself change GitHub branch protection. Repository
rules can require `kwizbox-ci-required`; do not describe that enforcement as
enabled unless the live repository settings have been verified. There are no
`continue-on-error` audit exceptions. A scanner/network failure does not count
as a clean audit.

The local M3 continuation adds `android` to the aggregate prerequisites while
preserving PR #5's existing jobs. Its full-SHA-pinned `setup-java` v6.3.0 uses
the current action runtime. The updated workflow is source state, not a new
hosted-run pass; current-base execution and APK receipts belong in TEST_RESULTS.
See the [M3 guide](../06-deployment/M3_ANDROID_REBUILD.md) for native-media,
first-release signing and device boundaries.

Actions are pinned to observed full commit SHAs with a native Node 24 action
runtime, independent of the Node version used to build the frontend. Gitleaks 8.30.1 and Actionlint
1.7.12 archive SHA-256 values are checked before execution. The lint job also
requires ShellCheck to be installed, so missing shell validation cannot silently
pass. Cargo audit 0.23.0
and pip-audit 2.10.1 are version-pinned. Refresh these deliberately, reviewing
the upstream release and checksum. The application uses Node 24 in CI and both
Docker frontend stages, while Rust remains 1.100.1. `contents: read`, checkout
without persisted credentials, bounded jobs and PR-run concurrency limit the
workflow's permissions and resource usage.

## Database and release boundaries

The earlier package's proposed tracked seed requirement is obsolete. Current
Rust startup uses the mounted database; its Dockerfile intentionally omits the
missing, unused `deploy/trivia-seed.db` COPY. This workflow never retrieves a
production database or requires one to be committed. The synthetic legacy
fixture has 13 tables, one known synthetic administrator, one legacy player,
one historical session and twelve questions. Startup must preserve every row
while adding `quiz_attempts`.

A second container starts with an empty temporary directory and must create
the current schema and successful SQLx migration history, with zero application
rows. **Schema readiness does not establish question-bank or administrator
provisioning.** Fresh-volume content recovery remains a separate product and
operational decision.

The image job freezes the built image ID, tests that ID, then exports the same
image with source identity and checksums for three days. Its artifact is usable
as a release candidate only after the complete required CI check passes. An
image artifact or registry upload does not prove deployment. The workflow has
no Fly credential, deploy action, production database operation or live test.

The [v10 release checkpoint](../06-deployment/RELEASE_CHECKPOINT_2026-12-13.md)
records the separately completed v10 deployment from source `8fe10643`, with
production backup/restore, data preservation and live acceptance. That release
resolved the earlier access interruption through normal permitted access;
PR #5's later CI/dependency changes were not part of that image.

PR #5 is now merged. All **11 jobs**, including `kwizbox-ci-required`, passed
for main commit `291453e016211f51b23cf7406915592e87cc322a` in
[run 49111491652](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652).
Its tested image was subsequently deployed as **Fly v11** to the same Machine
and volume; health was passing at **13:53:58.857 UTC on December 13, 2026**.
The serving Linux/amd64 manifest is
`sha256:e1bea68f231eea7b619f410948b58b379d899a2ca7cd4777e72396489c2f7b92`.
The production snapshot comparison preserved every row in all 14 application
tables and all 54 schema objects; **15/15 public HTTP checks passed**. These
checks preceded browser QA. Browser acceptance status is tracked separately in
the [v11 release record](../06-deployment/RELEASE_2026-12-13_CI_SECURITY.md).
The image still serves Rust. This release does not include offline cold-start,
3D mascot changes or question-bank synchronization.

For a future release, verify the actual target and candidate, make a consistent
production backup, rehearse restoration into a new destination and deploy a
matching frontend/backend image using the current runbook. Historical Python
images are paired rollback artifacts; do not combine the new attempt-dependent
frontend with the historical Python submission API.

## Differential checks respect intentional API differences

Both fixture servers must return the expected successful status and meaningful
fixture data. Two identical HTTP 500 responses cannot pass. Comparisons detect
extra keys in either direction, reject booleans substituted for numbers and
compare the entire shipped 13-subject curriculum manifest.

Rust keeps the pack's JSON array and issues `X-Quiz-Attempt-Id`. The harness uses
that capability and the original question order when submitting. A singleton
Easy mathematics fixture makes score and streak order deterministic across the
two implementations. It checks the known score and persisted account totals,
and separately verifies that Rust rejects an unbound legacy submission. It
does not weaken Rust's replay or ownership rules to imitate historical Python.

The test also accepts Python-issued user/admin HS256 tokens in Rust and
Rust-issued tokens in Python. This verifies the PyJWT library change against
the deployed token format without printing tokens. The retained unbound
`/quiz/check` practice/challenge API is tested separately from bound normal
submissions. Full Rust gameplay/replay coverage remains in the existing route,
browser and image tests.

Fixture secrets are random, HTTP clients reject redirects and proxy inheritance,
process cleanup is registered immediately, and both fixed differential ports
must be free before launch. Each process gets bounded termination and kill
handling. Failure logs are bounded; auth smoke diagnostics omit credentials.

## Cancellation and test completion

The retained Python duel relay removes the disconnected socket from room state
before notifying peers. Its awaited final notifications use a one-second
shielded deadline, and cancellation still propagates after cleanup. This
preserves departure/presence delivery during AnyIO task cancellation while a
stalled peer cannot keep finalization waiting indefinitely. Deterministic
cancellation and stalled-peer regression tests accompany the original Python
suite. This follows [AnyIO's bounded finalization guidance](https://anyio.readthedocs.io/en/stable/cancellation.html#finalization).

CI runs pytest with individual test names and `faulthandler_timeout=30`, so a
stalled test emits thread stacks. GNU `timeout` bounds the process at 120
seconds, followed by a 10-second termination grace period. Timeout is a failure
of the required Python job; increasing the timeout or retrying a stalled test
is not a substitute for resolving its cause.

## Run the checks locally

Use a clean checkout and Node 24, Python 3.11 or newer, and the pinned Rust
toolchain. Commands below create only disposable test data. Do not substitute a
production database or public URL.

```bash
python3 -m venv backend/venv
backend/venv/bin/python -m pip install -r backend/requirements-dev.txt

cd backend-rust
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --all-targets --no-fail-fast
cargo build --locked --bins
cd ..

cd frontend
npm ci
VITE_API_URL='' npm run build
node --test tests/*.test.js
npx playwright install chromium
node tests/run-gameplay-browser.mjs
node tests/e2e-rust-gameplay.mjs
cd ..

python3 -m unittest discover -s scripts/tests -p 'test_verify_rust_image.py' -v
python3 -m unittest discover -s backend-rust/tests/differential -p 'test_*.py' -v
backend/venv/bin/python backend-rust/tests/differential/run_differential.py
```

For pytest, run from `backend` with a throwaway `JWT_SECRET` and
`ADMIN_PASSWORD`; `tests/conftest.py` installs its own temporary database before
application imports. The workflow shows the exact shell invocation and the
separate Python smoke lifecycle. For an already-running disposable loopback
server, the smoke command is:

```bash
KWIZBOX_TEST_URL=http://127.0.0.1:8001 node frontend/tests/smoke-auth.mjs
```

It intentionally creates synthetic accounts and exhausts two rate-limit
buckets. It now refuses non-loopback targets, credentials, extra paths and
implicit ports before issuing a request. Historical instructions to run it
against the public Fly URL are superseded. Real-browser cookie behavior is
tested separately; Node's explicit Cookie header is not a browser cookie-jar
simulation.

With a local Docker Engine:

```bash
docker build --pull --platform linux/amd64 -f backend-rust/Dockerfile -t kwizbox-rust:ci .
python3 scripts/verify_rust_image.py --image kwizbox-rust:ci
```

The verifier accepts only an already-built image and a local Docker endpoint.
It creates its own loopback-only containers and temporary bind mounts, and
removes them on exit, including failed or uncertain starts. It never accepts a
user-supplied database path, production URL or Fly credentials.

## Dependency maintenance

Security updates preserve React 18, the SQLite schema and the Capacitor 6 native
project. Python uses PyJWT in place of python-jose while retaining HS256 claim
shape, explicit algorithm validation and the passlib/bcrypt 4.0.1 pair. The
router upgrade keeps the existing declarative React routes; browser acceptance
must cover direct page access, navigation, account and quiz flows.

Capacitor CLI 6.2.2 has a scoped `tar` 8.0.2 override and a checked-in
`patch-package` compatibility patch for the changed CommonJS import shape.
`npm ci` applies it with `--error-on-fail`; both Dockerfiles copy the patch
before installing. The regression test extracts the actual bundled Android
and Cordova templates. This is a narrowly tested dependency adapter, not an
Android SDK/Gradle migration or device certification. Remove it after a
separately validated native-stack upgrade no longer needs it. Exact dependency
versions and audit outcomes are recorded in the
[dependency register](../04-development/DEPENDENCY_REGISTER.md).

The unused `vite-plugin-pwa` import/dependency is removed: its plugin had already
been disabled, and the backend's existing recovery worker remains unchanged.
This removes an unused vulnerable build tree without adding offline cold-start.
The CLI's `rimraf` retains its version/API with a scoped patched `glob` override;
literal-path and explicit-glob deletion are verified on temporary directories.
