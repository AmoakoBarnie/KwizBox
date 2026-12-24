# KwizBox M3 Android rebuild — implementation and release handoff

**Prepared: 13 December 2026, Africa/Accra.**

**State:** recovered M3 implementation reconciled locally on
`feat/m3-android-rebuild-continued`, based on current main
`291453e016211f51b23cf7406915592e87cc322a` (PR #5 merged). The original implementation
and its tests used `0cbcef288d784fcad2044809e3719dbeeeee8c22`; those results are historical
evidence, not acceptance of this newer dependency/CI baseline. Fresh automated
checks, debug/instrumentation builds, the signed release build and package
inspection passed on the continued tree. Section 11 records their current receipts.
Android runtime/device acceptance remains open: the emulator could not complete
installation and no instrumentation or UI tests ran.

This is a bundled Android rebuild of the current Rust-compatible frontend. It
is not a production deployment, a published release, or proof of physical-device
acceptance. The debug APK uses a separate identity. The recovered original
APK/checksum in section 11 identify the earlier build; the current artifacts
have their own receipts. The owner confirmed that **no production APK has ever
been distributed**. The initial production signing identity is created and backed up;
reuse it for this candidate: versionCode `1`, previous versionCode `0`,
versionName `1.0.0`. The primary deliverable is
**`KwizBox_M3_Release_Candidate_1.0.0.apk`**, whose signing/package inspection
passed. Future updates must retain this key and increase the verified version
code. An APK build/signature pass does not establish runtime acceptance.

This document supersedes the earlier December 12 planning guide. The December
13 main branch already repaired logout, token lifetime, normal quiz attempts,
challenge submission and static serving. Those repairs are preserved.

## 1. Source baseline and what was checked first

The original implementation checked main, remote branches, recent commits,
pull requests, releases and Android-path history at `0cbcef2`. PR #4 had merged
the gameplay/Rust repairs as `6e08179`; no newer Android work was found in
that check. That was the original checkpoint, not a claim that main stayed fixed.

The continuation uses current main `291453e016211f51b23cf7406915592e87cc322a`, which merges
PR #5 CI and dependency security repairs. The recovered M3 patch was applied
with a three-way merge in a separate checkout; current dependency pins,
Capacitor CLI security adapters, CI gates and the completed v10 release record
are preserved. Recovered M3 findings use BUG-063–068; the new pointer-lifecycle
regression is BUG-069 and compiled backup-resource inspection is BUG-070.
The Android decision is ADR-010;
BUG-057–062 and ADR-009 retain their existing release/CI meanings.

The earlier guide reviewed `ae0c9aa`; applying it literally would have repeated
or contradicted the newer fixes. Follow the current source and dated evidence,
not older FastAPI/Postgres descriptions in historical documentation. Rust/Axum
with SQLite is the relevant runtime. This work does not change the database
schema, migrate PostgreSQL, modify production data, or use the Python image.

For subsequent work, refresh this check before applying the patch:

```bash
git fetch origin --prune
git status --short
git log -12 --oneline origin/main
git log --all --since=2026-12-11 -- frontend/android frontend/capacitor.config.json
git branch -r
gh pr list --repo AmoakoBarnie/KwizBox --state all --limit 50
gh release list --repo AmoakoBarnie/KwizBox --limit 20
```

Do not reset a working repository to the source pin. Use a separate checkout
or worktree. If main has moved, review the intervening changes before applying
this implementation; never replace newer authentication or attempt code with
an old snapshot. A newly exported `KwizBox_M3_Android.patch` must identify
`291453e016211f51b23cf7406915592e87cc322a` as its base. Do not substitute the recovered
older patch: its base is `0cbcef288d784fcad2044809e3719dbeeeee8c22` and it required conflict
reconciliation. Validate the base recorded beside the delivered patch before applying it.

```bash
git clone https://github.com/AmoakoBarnie/KwizBox.git KwizBox-M3
cd KwizBox-M3
git switch -c feat/m3-android-rebuild-continued 291453e016211f51b23cf7406915592e87cc322a
git apply --check /absolute/path/KwizBox_M3_Android.patch
git apply /absolute/path/KwizBox_M3_Android.patch
git diff --check
```

No push, merge, deployment, store upload or publication is part of these commands.

## 2. Architecture decision

Use **bundled assets plus a restricted native HTTP/WebSocket transport** for M3.
The APK owns its HTML, JavaScript, CSS and mascot files. Rust remains the remote
authority for online accounts and scoring. Previously downloaded practice packs
and their images remain local and never become official score submissions.

| Concern | Bundled implementation delivered here | Remotely hosted wrapper |
|---|---|---|
| UI location | APK `assets/public`, served by Capacitor at `https://localhost` | Remote web origin supplies the UI |
| API address | Compiled public `https://kwizbox-gh.fly.dev` origin | Normally relative API paths on the web origin |
| User authentication | Private native session cookie; HTTP and WSS share it | Browser HttpOnly cookie can remain first-party on the remote site |
| Offline cold launch | Shell is in the APK; downloaded practice is available without the API | Requires a working cached shell/service worker; this repo currently retires its service worker |
| UI updates | Rebuild and sign an APK | Web release changes the app immediately, increasing dependence on deployed UI availability and compatibility |
| Media downloads | Separate anonymous native GET for approved public question images; no browser CORS dependency | Usually same-origin browser fetch; cross-origin browser fetch still needs CORS |
| Native trust | Packaged code calls an origin/path-limited bridge | Remote code can affect any exposed bridge; navigation and content trust become more sensitive |
| Failure mode | Online features show network errors while saved practice remains usable | An unavailable remote document can prevent the UI from starting |

Capacitor documents `server.url` as loading an external server and describes it
as intended for live reload, not production. It is not the API base setting.
The remote architecture is a comparison, not a second release configuration
included here. There is no hot-update mechanism in this implementation.
[Capacitor 6 configuration](https://capacitorjs.com/docs/v6/config)

## 3. Capacitor and Android configuration

The old `frontend/capacitor.config.json` contained:

```json
"server": { "url": "${VITE_API_URL}", "scheme": "https" }
```

That is a literal JSON string. Vite environment substitution does not expand
Capacitor JSON. In addition, `server.url` chooses the document server, whereas
`VITE_API_URL` is used by the JavaScript API client. `server.scheme` is not the
Android configuration property; Android uses `androidScheme`.

The replacement is:

```json
{
  "appId": "com.kwizbox.app",
  "appName": "KwizBox",
  "webDir": "dist",
  "loggingBehavior": "none",
  "server": {
    "hostname": "localhost",
    "androidScheme": "https",
    "cleartext": false
  },
  "plugins": {
    "CapacitorHttp": { "enabled": false },
    "CapacitorCookies": { "enabled": false }
  }
}
```

There is no remote `server.url`, wildcard navigation permission or cleartext
exception. Manifest backup and cleartext traffic are explicitly disabled.
API 22 does not enforce the later Android cleartext manifest attribute; the
custom transport's exact HTTPS policy and the bundled CSP still constrain the
shipped app's requests. Android 12+ also receives explicit cloud-backup and
device-transfer exclusion rules, while session ciphertext uses `noBackupFilesDir`.
Logging remains disabled in the test APK as well: bridge arguments can contain
passwords even when the application never intentionally logs them.

Disabling those two built-in plugin options disables automatic fetch/XHR and
cookie patching; it does not mean their classes have been removed from the
Capacitor binary. The app uses its own private cookie jar and never supplies its
session to either built-in cookie store.

The existing Capacitor 6.2.2 / AGP 8.2.1 / Gradle 8.2.1 baseline is retained with
JDK 17, minimum SDK 22, compile SDK 34 and target SDK 34. The wrapper distribution
has an official SHA-256 checksum. This is an APK rebuild against the repository
baseline, not an Android framework upgrade or an assertion of current store
submission eligibility.

Release application ID stays `com.kwizbox.app`. Debug uses
`com.kwizbox.app.debug`, version-name suffix `-debug` and launcher label
**KwizBox M3 Test**, so it can coexist with an installed release.
The first production candidate uses versionCode `1` / versionName `1.0.0`.
There is no previously distributed release to upgrade; an initial install and
retention of its release key are the applicable signing requirements.

`frontend/.env.production` keeps an empty API URL for the same-origin website.
`frontend/.env.android` supplies the public Android API origin. Android mode
rejects a different or unresolved origin. A generated `kwizbox-build.json`
identifies the Android build and approved API origin; Gradle and the APK
inspector check this metadata and the copied Capacitor configuration. Run the
sync command after every web change; a successful web-only build is not an APK
rebuild.

The Android HTML has its own CSP, no remote font dependency, and only the
approved API origin for remote images/network access. During the Android build, Vite expands
the four Meshopt models in the output directory. The packaged renderer
loads those GLBs without compiling WebAssembly. The originals in
`public/` stay compressed for web builds. A software renderer can draw
the animated geometry on devices without WebGL 2.

## 4. Authentication and API transport

The current Rust login/register/guest responses contain `detail` and `user`,
not a user access token in JSON. The token is issued in the
`kwizbox_access` cookie with `HttpOnly; Secure; SameSite=Strict; Path=/`.
Merely adding CORS or `credentials: 'include'` does not make that strict cookie
usable as a cross-site WebView session from the bundled local origin.

Do not change the web cookie to `SameSite=None`, expose it through
`document.cookie`, add JWTs to localStorage, or put bearer credentials into a
WebSocket URL. Preserve the existing web login contract.

### Native implementation

`KwizBoxTransportPlugin` is registered in `MainActivity`. `nativeTransport.js`
selects it only on native Android. Ordinary browsers keep fetch and browser
WebSocket behavior. Native errors never fall back to browser fetch: a failed
response may follow a committed server write, and the WebView does not share
the native session.

The native transport uses OkHttp 4.12.0 with:

- A compiled origin and explicit route/method allowlist; no caller-selected
  host, userinfo, fragments, traversal, redirects, cleartext or arbitrary proxy.
- A private cookie jar accepting only the expected host-only Secure/HttpOnly
  session cookie on approved authentication responses. It never imports or
  mirrors cookies from the WebView.
- Filtered response headers. Attempt IDs and normal response metadata reach
  JavaScript; `Set-Cookie`, authentication and unrelated headers do not.
- System TLS trust in production. Test certificates exist only in local JVM
  tests. No trust-all verifier or production certificate bypass is installed.
- Bounded requests, response bodies, timeouts, socket count and outgoing queue;
  explicit cancellation and no automatic write replay.
- An isolated no-user-cookie context for existing admin Bearer API calls. The
  legacy admin UI still has its own JavaScript token contract; this feature
  does not claim that administrative credentials have been migrated to a new
  secure-storage design.

Public offline images use a separate `getPublicMedia({id, url})` operation. It
accepts only the compiled HTTPS origin and `/media/questions/` image paths with
an approved `svg`, `png`, `jpg`, `jpeg`, `webp`, `gif` or `avif` extension. It
rejects caller headers, methods and bodies, query strings, credentials,
fragments, encoded paths and traversal. Its OkHttp client has `NO_COOKIES`, no
authenticators, no redirects and no automatic retry. It cannot import a
`Set-Cookie` or borrow the user's private session.

The operation accepts only status 200, an allowed image MIME type, and a
nonempty body of at most 5 MiB after HTTP decompression, with a 20-second native
deadline. At most two media downloads share the overall 16-request budget.
JavaScript receives only status, content type/length and bounded base64 bytes,
revalidates their size/type, and constructs a binary `Response` for the existing
decoder/cache pipeline. No arbitrary server headers cross this operation.

On API 23+, the session is encrypted with an Android Keystore AES-GCM key and
stored in the app's backup-excluded directory. On API 22 it is memory-only:
process death requires sign-in again. Encryption failure may use memory only
when older persisted state can safely be invalidated; unsafe cleanup reports a
storage error and clears the signed-in UI instead of claiming success.
Hardware-backed key storage is device-dependent and is not asserted by the
desktop tests. [Android Keystore](https://developer.android.com/privacy-and-security/keystore)

Authentication transitions have native generation guards. Old or cancelled
responses cannot install cookies or clear a newer identity. Frontend identity
changes are also serialized, including login, guest creation, registration,
logout, deletion and password changes. Session refreshes are fenced on both
sides of a mutation. A definitive `/auth/me` 401 clears identity; a network
outage does not prove logout. Successful password change requires a new login.

Logout still calls the Rust logout endpoint to revoke the session. Native local
erasure follows a successful response. A network failure is shown as an
unconfirmed logout, with retry available; it is not reported as server-side
revocation.

### API contract that must stay paired

Normal `POST /quiz/pack` returns an array and `X-Quiz-Attempt-Id`. The client
must retain the ID and submit the exact immutable attempt payload. A retry
after a lost response must reuse the same answer timing and duration. Never
restore an old unbound-submit fallback to make an outdated backend appear
compatible. Friend-challenge submit sends its answer array, and the WebSocket
relay cannot award score. See ADR-007 and `frontend/src/api.js`.

## 5. CORS, current production evidence and WebSockets

`ALLOWED_ORIGINS` overrides Rust defaults; adding a default alone does not
update a deployed allowlist. The local source changes `fly-rust.toml` to:

```toml
ALLOWED_ORIGINS = "https://kwizbox-gh.fly.dev,https://localhost"
```

Retired InfinityFree origins and development origins are removed from that
production configuration. Local Rust defaults retain the appropriate local
development origins, the current web origin and the native origin. No wildcard
origin is introduced. Existing exact methods/headers, credentials policy and
exposed quiz-attempt headers are preserved.

Native authenticated HTTP and the dedicated anonymous media GET are not browser
CORS requests. **Android's media download path does not require a backend CORS
deployment.** Ordinary browser builds retain `fetch` with `credentials: 'omit'`,
`mode: 'cors'` and `redirect: 'error'`; cross-origin browser downloads still
require the server's exact origin grant. This does not alter web session cookies.

The original M3 read-only health request returned 200 without an allow-origin
grant for `https://localhost`. A fresh read-only check of the actual
`/media/questions/lever.svg` at **2026-12-13 13:24 UTC** returned 200 and valid SVG
but still no native-origin CORS grant; the web origin was allowed. This confirms
the browser distinction and motivates the bounded native public-media method.
It is not evidence that native decoding/caching or device acceptance passed.
Health alone also cannot establish the exact served source or migration state.

Current repository release evidence records **v10 from source `8fe10643`**,
with passing health at **2026-12-13 12:14:18 UTC**, deployed by a separate
authorized release session. See [the release checkpoint](RELEASE_CHECKPOINT_2026-12-13.md).
Earlier v9/blocked-rollout prose is historical. The v10 record establishes that
the coordinated quiz-attempt repair was released; it does not establish that
this M3 native-origin CORS/WS source patch has been deployed. This M3 task made
no production deployment, authenticated request or data change. Verify the
current served API contract and actual native-media compatibility separately
from build success. The source CORS/WS changes can be reviewed for a separately
authorized backend release; they are not a prerequisite for the anonymous native
media request to read an already-public image.

Read-only checks, without changing production:

```bash
curl --fail --silent --show-error --dump-header - --output /dev/null \
  --header 'Origin: https://localhost' \
  https://kwizbox-gh.fly.dev/media/questions/lever.svg
curl --silent --show-error --dump-header - --output /dev/null \
  --request OPTIONS \
  --header 'Origin: https://localhost' \
  --header 'Access-Control-Request-Method: POST' \
  --header 'Access-Control-Request-Headers: content-type' \
  https://kwizbox-gh.fly.dev/quiz/offline-pack
```

For a browser client that is intended to use the local origin, expect its exact
allow-origin value, no `*`, accepted preflight, and exposed attempt headers where
applicable; an untrusted origin must receive no grant. The native media client
does not send this preflight and requires a successful bounded image response,
not an allow-origin header. Test actual image decoding/caching on Android;
HTTP headers alone do not prove it.

### Duel transport

Android uses a native WSS connection sharing the private session cookie jar.
The query string contains a URL-encoded display nickname, never a token. The
native bridge checks length/control characters; Rust sanitizes the label.
Foreground/online events reconnect with bounded backoff. Backgrounding,
logout, identity changes and unmount close the old socket; stale callbacks and
old-room state cannot replace the current room.

The Rust handshake now reuses active-account, role, token-epoch and revocation
checks. It checks the real upgrade's Origin against the configured allowlist;
an HTTP OPTIONS test alone never established WebSocket-origin enforcement.
Native clients may omit Origin. Missing Origin is not authentication.

Cookie-less or invalid-session callers retain the existing sanitized guest
nickname fallback. That is a display label, not proof of an account identity.
Already-open remote sockets are not continuously reauthenticated; the native
app closes its own sockets at identity boundaries, and new handshakes validate
current credentials. Official scoring continues through authenticated Rust
HTTP endpoints. Rooms remain in-memory and single-process; scaling to multiple
Machines requires a separate relay design.

The incoming native socket check limits JavaScript dispatch to 64 KiB, but it
runs after OkHttp assembles a message. It is not a hard cap on initial wire-message
allocation; the fixed trusted relay currently emits small room/progress frames.

## 6. Offline practice invariants

`offlinePractice.js` now stages a replacement before activating it:

1. Validate unique question IDs and answer keys. Resolve each `/media/...` image
   against the API origin, not the local WebView origin.
2. Permit only the exact configured origin and media path. Reject foreign
   hosts, credentials, unsafe schemes and malformed paths.
3. On Android, fetch public images through the anonymous native media operation
   in section 4. Browsers retain credential-free CORS fetch. Both paths reject
   redirects and require readable binary responses, supported image content
   types, nonempty bounded bytes and successful image decoding.
4. Store images in a new `kwizbox-offline-media-<generation>` cache. Limits are
   5 MiB per image and 20 MiB per pack's images, with bounded download time.
5. Commit the IndexedDB active-pack pointer only after all required images and
   the pack are stored. Any failure removes the staging cache and preserves the
   previous usable pack. The existing localStorage fallback remains supported.
6. During practice, read the pack's exact cache and use blob URLs. A missing
   image produces a visible recovery message; it never silently requests the
   network or presents an incomplete pack as ready.

The landing screen offers saved practice without a successful login. Offline
launch skips the initial auth network dependency; practice bypasses auth
loading and cannot start a challenge/duel accidentally through a query string.
Questions are scored locally with the existing practice rules. There is no
retry queue that later credits offline results to XP, streaks or leaderboards.

The native shell provides cold launch. Browser fixture tests model this by
serving local assets while refusing the API. They do **not** prove Android
force-stop behavior or turn the current website into an offline-capable PWA.
The old service-worker recovery code deletes only `workbox-*` caches and leaves
the new practice cache generations intact.

No production APK has been distributed, so an old-wrapper data migration is not
part of this first release. For any future origin change, inspect the installed
APK and test its cookies/caches before promising migration. Account progress
remains on Rust and should return after sign-in; practice packs are local data.
Never uninstall an existing release to force a future upgrade past an identity
or storage failure.

## 7. Reproducible build commands

Use a clean Linux checkout with the current repository lockfile, **Node 24**,
JDK 17 and Android SDK command-line tools. CI and Docker builds now use Node 24;
the package engine minimum is 22.12.0. Preserve the security-maintenance pins:
**Vite 6.4.6**, **React Router 7.18.7**, React plugin 4.7.0 and Capacitor CLI 6.2.2.
Do not restore the original M3 package.json/lockfile, run `npm update`, or
upgrade Capacitor/AGP while reproducing this rebuild.

`npm ci` must run the checked-in **patch-package 8.0.1** postinstall adapter with
`--error-on-fail`. Preserve `frontend/patches/@capacitor+cli+6.2.2.patch`, the
scoped tar 8.0.2 and glob 15.0.3 overrides, and their extraction/cleanup tests.
Do not use `--ignore-scripts` or remove the adapter to make installation pass.
Container builds must copy `frontend/patches` before `npm ci`, as the current
Dockerfiles do. See the [dependency register](../04-development/DEPENDENCY_REGISTER.md).

Set paths to your installed tools; do not replace `HOME` or copy somebody else's
virtual environment. SDK location is machine-specific.

```bash
export JAVA_HOME=/absolute/path/to/jdk-17
export ANDROID_HOME=/absolute/path/to/android-sdk
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
java -version
javac -version
node --version
npm --version
sdkmanager --licenses
sdkmanager 'platform-tools' 'platforms;android-34' 'build-tools;34.0.0'

cd /absolute/path/to/KwizBox-M3/frontend
npm ci
npm test
python3 -m unittest discover -s scripts/tests -p 'test_verify_apk.py' -v
npm run android:sync
node scripts/verify-android-config.mjs --synced
cd android
bash ./gradlew --no-daemon --no-configuration-cache \
  :app:testDebugUnitTest :app:assembleDebug :app:assembleDebugAndroidTest :app:lintDebug
```

`sdkmanager --licenses` requires the build operator to review and accept the
SDK license terms. Use the wrapper; do not install an arbitrary system Gradle.
`bash ./gradlew` also works on the owner's NTFS checkout without relying on an
executable permission bit.

Debug output:

```text
frontend/android/app/build/outputs/apk/debug/app-debug.apk
frontend/android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
```

Inspect it before installation:

```bash
cd /absolute/path/to/KwizBox-M3/frontend
python3 scripts/verify-apk.py android/app/build/outputs/apk/debug/app-debug.apk \
  --build-tools "$ANDROID_HOME/build-tools/34.0.0" --debug
sha256sum android/app/build/outputs/apk/debug/app-debug.apk
```

The inspector verifies signature, alignment, package/SDK identity, explicit
backup/cleartext settings, packaged Capacitor config, Android build metadata,
referenced assets and absence of source maps. Signature validity is not a
substitute for testing the app on a device.

Release shrinking can rename compiled XML resources. BUG-070 fixes the
inspector to follow the manifest's `dataExtractionRules` resource ID through
`aapt dump --values resources` and inspect every referenced configuration. It
rejects missing/unresolved/non-XML/unsafe paths instead of trusting a source
filename or a decoy file. Its five regressions pass, and both actual debug and
release APKs pass the corrected inspector. Do not disable resource shrinking
or weaken backup checks to accommodate an optimized resource filename.

The `android` job in `.github/workflows/ci.yml` preserves current main's Node 24
and full-SHA-pinned Actions; its Temurin JDK 17 setup uses `setup-java` 6.3.0.
It performs the bundled build, all three actual-bundle rendering cases
(software rendering, WebGL and blocked WebAssembly), native tests/lint, debug
assembly, APK inspection and the missing-release-input guard. The existing
`kwizbox-ci-required` aggregate now includes `android` alongside the other
current runtime/security/image gates. The Android job has no release key or
upload/deploy step. This M3 workflow definition has not been pushed or run on
GitHub in this task; local execution and prior PR #5 hosted checks are separate.

### Automated browser and Rust verification

```bash
cd /absolute/path/to/KwizBox-M3/frontend
npx playwright install chromium
node tests/run-gameplay-browser.mjs
npm run build:android
node tests/run-m3-offline-built.mjs
M3_TEST_WEBGL=1 node tests/run-m3-offline-built.mjs
M3_TEST_WASM_BLOCKED=1 node tests/run-m3-offline-built.mjs

cd ../backend-rust
cargo test --locked --test auth --test duel_relay --test security_parity
cargo build --locked --bin kwizbox-backend
cd ../frontend
npm run build
node tests/e2e-rust-gameplay.mjs

# The last build above is for the website. Restore the Android build/copy.
npm run android:sync
```

The browser runners refuse non-loopback frontend targets and keep API traffic
in local fixtures or the disposable Rust database. Do not point them at a
production database. If a compatible Chromium already exists, set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/absolute/path/to/chromium`; this workspace
used `/tmp/chromium` after the default download was unavailable. The Rust
toolchain is pinned by `backend-rust/rust-toolchain.toml` to 1.100.1.

## 8. Secure release signing — first release and future updates

The owner confirmed that **no production APK has been distributed**. The earlier
request to recover a previous production APK/key was an unconfirmed assumption
and is superseded by this clarification. The initial release identity has now been created and persisted with its
password in a separate private record. **Reuse that identity; do not generate
another key for KwizBox or for the delivered candidate.** The signed candidate
may be built and tested here; it may not be published or deployed. Use versionCode `1`, previous
versionCode `0`, and versionName `1.0.0` for this first candidate.

The repaired Gradle DSL declares `signingConfigs` inside `android`, before the
release build type uses it. Debug works without release inputs. Release
requires all eight inputs below, refuses a key inside the repository, checks
the chosen certificate fingerprint, rejects the standard Android debug key, and
requires a versionCode greater than the recorded previous release. These guards
remain enabled for the first release; `0` is the documented no-prior-release
value, not a bypass of certificate validation.

| Input | First production candidate | Future update |
|---|---|---|
| `KWIZBOX_KEYSTORE_PATH` | Absolute path to retained `KwizBox_Android_Release_2026.p12` outside Git | The retained release keystore or an explicitly managed rotation |
| `KWIZBOX_KEYSTORE_PASSWORD` | Hidden prompt or approved secret store | Hidden prompt or approved secret store |
| `KWIZBOX_KEY_ALIAS` | `kwizbox-release-2026` | The matching release private-key alias |
| `KWIZBOX_KEY_PASSWORD` | Hidden prompt; PKCS12 normally uses the store password | Password for the matching private key |
| `KWIZBOX_EXPECTED_CERT_SHA256` | Retained public certificate pin below | Certificate of the previously distributed APK/trusted release record |
| `KWIZBOX_PREVIOUS_VERSION_CODE` | `0`, following the owner's no-prior-distribution confirmation | Highest versionCode already distributed |
| `KWIZBOX_VERSION_CODE` | `1` | A deliberately chosen larger integer |
| `KWIZBOX_VERSION_NAME` | `1.0.0` | Reviewed visible release label |

### 8.1 Reuse and protect the already-created identity

The continuation generated and persisted this initial identity separately from
the normal source/APK bundle. No password or private-key bytes belong in this
guide. Obtain the private keystore and separate protected password record through
the owner's private handoff; keep both outside the repository and ordinary
artifacts. The public metadata is:

| Item | Retained value |
|---|---|
| Keystore filename | `KwizBox_Android_Release_2026.p12` |
| Private-key alias | `kwizbox-release-2026` |
| Public certificate SHA-256 | `2d121be3ea8c106c740a86f0f63395a0a112f5f36948a4759ced0e708c386464` |
| Key and certificate algorithm | RSA 4096 / SHA256withRSA |
| Keystore format and validity | Password-encrypted PKCS12 / 10,000 days |
| First release version | versionCode `1`, previous `0`, versionName `1.0.0` |

**Key generation and private backup are complete; do not regenerate this key.**
The signed candidate passed the corrected package/certificate inspector;
section 11 identifies its exact bytes. Before relying on a backup,
rehearse opening it and verify this alias and certificate. For an additional
owner-controlled backup, use protected durable storage and keep the password
in a separate protected location. A file-mode restriction alone does not replace
encryption or durable recovery. The following copies the existing encrypted key
and verifies the password without printing either secret:

```bash
(
set -euo pipefail
set +x
umask 077
read -r -p 'Retained KwizBox_Android_Release_2026.p12 absolute path: ' KWIZBOX_KEYSTORE_PATH
read -r -p 'Protected backup directory outside Git: ' KWIZBOX_BACKUP_DIR
read -r -p 'Separate private password-record path: ' KWIZBOX_PASSWORD_RECORD
mkdir -p "$KWIZBOX_BACKUP_DIR"
chmod 700 "$KWIZBOX_BACKUP_DIR"
test ! -e "$KWIZBOX_BACKUP_DIR/KwizBox_Android_Release_2026.p12"
test ! -e "$KWIZBOX_PASSWORD_RECORD"
install -m 600 "$KWIZBOX_KEYSTORE_PATH" "$KWIZBOX_BACKUP_DIR/KwizBox_Android_Release_2026.p12"
cmp --silent "$KWIZBOX_KEYSTORE_PATH" "$KWIZBOX_BACKUP_DIR/KwizBox_Android_Release_2026.p12"
read -r -s -p 'Keystore password for the separate private record: ' KWIZBOX_BACKUP_PASSWORD
printf '\n'
export KWIZBOX_BACKUP_PASSWORD
trap 'unset KWIZBOX_BACKUP_PASSWORD' EXIT
KWIZBOX_BACKUP_CERT_SHA256=$(keytool -exportcert \
  -keystore "$KWIZBOX_BACKUP_DIR/KwizBox_Android_Release_2026.p12" \
  -alias kwizbox-release-2026 -storepass:env KWIZBOX_BACKUP_PASSWORD | sha256sum)
KWIZBOX_BACKUP_CERT_SHA256=${KWIZBOX_BACKUP_CERT_SHA256%% *}
test "$KWIZBOX_BACKUP_CERT_SHA256" = 2d121be3ea8c106c740a86f0f63395a0a112f5f36948a4759ced0e708c386464
printf '%s\n' "$KWIZBOX_BACKUP_PASSWORD" > "$KWIZBOX_PASSWORD_RECORD"
chmod 600 "$KWIZBOX_PASSWORD_RECORD"
unset KWIZBOX_BACKUP_PASSWORD
)
```

Use the private handoff for the actual store/key password values; PKCS12 commonly
uses the same password for both. Do not package the password with the keystore
in the ordinary implementation archive.
Only public certificate metadata, alias, version and source/APK checksums belong
in the regular receipt. A new or replacement signing key is not needed for this
candidate. Section 8.4 is reference material for a different new project only.

### 8.2 Preserve the identity for future updates

After this initial APK is distributed, Android updates must preserve its
accepted signing identity or use an explicitly managed signing-key rotation.
A newly generated key cannot substitute for a lost established release key.
For each future update, first inspect the previous APK and retained key. These
commands display public metadata; `keytool` prompts for its password.
[Android signing documentation](https://developer.android.com/studio/publish/app-signing)

```bash
"$ANDROID_HOME/build-tools/34.0.0/apksigner" verify --verbose --print-certs \
  /absolute/path/to/previous-release.apk
"$ANDROID_HOME/build-tools/34.0.0/aapt" dump badging \
  /absolute/path/to/previous-release.apk
keytool -list -v -keystore /private/absolute/path/to/KwizBox_Android_Release_2026.p12
```

Recover a trusted release record or an installed APK from an authorized device
if the original APK is unavailable. Do not guess its certificate or version
from Gradle defaults. A Play app-signing certificate and an upload certificate
can have different roles; this task does not enroll or publish anything to Play.
The previous-install upgrade test is **N/A for the confirmed first release**,
but becomes mandatory for future updates. Never uninstall to force an update
past a signing or data-retention failure.

### 8.3 Build and verify this first-release candidate

Run Node/Capacitor before collecting passwords. The certificate input must be
the independently verified public SHA-256 from the initial key, not a made-up
value or the debug certificate. For a future update, replace the three version
assignments below with values verified under section 8.2.

```bash
(
set -euo pipefail
set +x
cd /absolute/path/to/KwizBox-M3/frontend
umask 077
unset KWIZBOX_KEYSTORE_PASSWORD KWIZBOX_KEY_PASSWORD
npm run android:sync
read -r -p 'Release keystore absolute path: ' KWIZBOX_KEYSTORE_PATH
KWIZBOX_KEY_ALIAS=kwizbox-release-2026
read -r -s -p 'Keystore password: ' KWIZBOX_KEYSTORE_PASSWORD
printf '\n'
read -r -s -p 'Key password: ' KWIZBOX_KEY_PASSWORD
printf '\n'
KWIZBOX_EXPECTED_CERT_SHA256=2d121be3ea8c106c740a86f0f63395a0a112f5f36948a4759ced0e708c386464
KWIZBOX_PREVIOUS_VERSION_CODE=0
KWIZBOX_VERSION_CODE=1
KWIZBOX_VERSION_NAME=1.0.0
export KWIZBOX_KEYSTORE_PATH KWIZBOX_KEY_ALIAS KWIZBOX_KEYSTORE_PASSWORD KWIZBOX_KEY_PASSWORD
export KWIZBOX_EXPECTED_CERT_SHA256 KWIZBOX_PREVIOUS_VERSION_CODE KWIZBOX_VERSION_CODE KWIZBOX_VERSION_NAME
trap 'unset KWIZBOX_KEYSTORE_PASSWORD KWIZBOX_KEY_PASSWORD' EXIT

cd android
bash ./gradlew --no-daemon --no-configuration-cache :app:assembleRelease
cd ..
python3 scripts/verify-apk.py android/app/build/outputs/apk/release/app-release.apk \
  --build-tools "$ANDROID_HOME/build-tools/34.0.0"
sha256sum android/app/build/outputs/apk/release/app-release.apk
unset KWIZBOX_KEYSTORE_PASSWORD KWIZBOX_KEY_PASSWORD
)
```

The strict subshell stops on failure and removes its password environment on
exit. Never use Gradle `--debug`, `--scan`, shell tracing, or a printed
environment while signing. Gradle signs after packaging/alignment; do not
modify or realign the APK after signing. Verify the APK's public certificate
against the retained receipt and test the actual R8/minified release build.
A successful signing command is not device acceptance or publication.

The original historical implementation passed negative checks: release without
inputs failed, and the standard debug key was rejected even with a matching
fingerprint/version input. It produced no release APK. The continued candidate
now has a signed, inspected release APK; its fresh receipt is in section 11.
Fresh current-base guard tests also passed all four rejection cases: missing
inputs, wrong certificate, non-increasing versionCode and debug key. Each
required a nonzero task result and the expected rejection message.
The debug APK is for review and cannot serve as the production signing identity.

### 8.4 Reference only: creating an identity for a different new project

**Do not run this for KwizBox.** Its initial identity already exists and the
candidate/future updates must use the retained key above. These commands are
included only to document the secure first-identity process for a genuinely new
project: a trusted terminal, private off-repository directory, hidden keytool
password prompts, password-encrypted PKCS12, and a public-certificate receipt.
They are not a recovery procedure for a lost established key.

```bash
(
set -euo pipefail
set +x
umask 077
read -r -p 'Private directory for a DIFFERENT NEW project: ' NEW_PROJECT_SIGNING_DIR
mkdir -p "$NEW_PROJECT_SIGNING_DIR"
chmod 700 "$NEW_PROJECT_SIGNING_DIR"
test ! -e "$NEW_PROJECT_SIGNING_DIR/new-project-release.p12"
keytool -genkeypair -storetype PKCS12 \
  -keystore "$NEW_PROJECT_SIGNING_DIR/new-project-release.p12" \
  -alias new-project-release -keyalg RSA -keysize 4096 \
  -sigalg SHA256withRSA -validity 10000
chmod 600 "$NEW_PROJECT_SIGNING_DIR/new-project-release.p12"
keytool -exportcert -rfc \
  -keystore "$NEW_PROJECT_SIGNING_DIR/new-project-release.p12" \
  -alias new-project-release -file "$NEW_PROJECT_SIGNING_DIR/new-project-release-cert.pem"
openssl x509 -in "$NEW_PROJECT_SIGNING_DIR/new-project-release-cert.pem" \
  -noout -fingerprint -sha256
)
```

## 9. Device test procedure

The attempted software Android 11 / API 30 emulator did not produce a positive
installation result. It reported boot completion, but the first streamed install
hit a Package Manager broken pipe. After bounded framework recovery, the
`--no-streaming` retry timed out at 180 seconds. Final diagnostics lacked
Package Manager, WebView update and `system_server`; the emulator was stopped.
This is an environment failure before application execution, not evidence of an
app runtime defect. **No instrumentation or UI test ran.** Eight instrumentation
cases compiled successfully; they are not eight tests passed. Physical-device
access remains unavailable.

The prepared UI/bridge harness was syntax-checked and reviewed but never
enqueued. Its intended seeded synthetic pack test would be separate from a real
offline-pack download test. Desktop browser/JVM checks remain valuable evidence
for their code paths; they do not establish Android WebView, lifecycle or
Keystore acceptance.

Start on a spare authorized device or test profile. Installing the provided
debug package does not overwrite `com.kwizbox.app`:

```bash
adb devices -l
read -r -p 'Authorized test-device serial: ' KWIZBOX_TEST_SERIAL
adb -s "$KWIZBOX_TEST_SERIAL" shell getprop sys.boot_completed
adb -s "$KWIZBOX_TEST_SERIAL" shell service check package
adb -s "$KWIZBOX_TEST_SERIAL" shell service check webviewupdate
adb -s "$KWIZBOX_TEST_SERIAL" install -r -t /absolute/path/to/KwizBox_M3_Debug_Current.apk
adb -s "$KWIZBOX_TEST_SERIAL" shell am start -n com.kwizbox.app.debug/com.kwizbox.app.MainActivity
adb -s "$KWIZBOX_TEST_SERIAL" shell getprop ro.build.version.release
adb -s "$KWIZBOX_TEST_SERIAL" shell getprop ro.build.version.sdk
adb -s "$KWIZBOX_TEST_SERIAL" shell dumpsys webviewupdate
adb -s "$KWIZBOX_TEST_SERIAL" shell dumpsys package com.kwizbox.app.debug
```

Confirm boot completion and healthy framework services before installing.
Do not count a timed-out installer or a boot property alone as successful
installation. Record the install result and actual launched package.

### Compiled instrumentation tests — run on an authorized test profile

The delivered test APK is `KwizBox_M3_Debug_Instrumentation.apk`. Its tests target
only `com.kwizbox.app.debug` and clear that separate test app's synthetic session
fixtures. On API 23+, the default suite contains eight tests; the two extra
write/read invocations below verify a real process boundary. The encrypted
storage tests are SDK-suppressed on API 22, where the separate memory-only
behavior still needs its own manual check.

```bash
adb -s "$KWIZBOX_TEST_SERIAL" install -r -t /absolute/path/to/KwizBox_M3_Debug_Instrumentation.apk
adb -s "$KWIZBOX_TEST_SERIAL" shell am instrument -w -r \
  com.kwizbox.app.debug.test/androidx.test.runner.AndroidJUnitRunner
adb -s "$KWIZBOX_TEST_SERIAL" shell am instrument -w -r \
  -e class com.kwizbox.app.SessionRestartInstrumentedTest -e m3Phase write \
  com.kwizbox.app.debug.test/androidx.test.runner.AndroidJUnitRunner
adb -s "$KWIZBOX_TEST_SERIAL" shell am force-stop com.kwizbox.app.debug
adb -s "$KWIZBOX_TEST_SERIAL" shell am instrument -w -r \
  -e class com.kwizbox.app.SessionRestartInstrumentedTest -e m3Phase read \
  com.kwizbox.app.debug.test/androidx.test.runner.AndroidJUnitRunner
```

Inspect the runner output for `OK (8 tests)` on the API 23+ default suite and
`OK (1 test)` for each phase, without failures or an instrumentation error.
An ADB exit status alone does not establish that tests ran. These synthetic
Keystore checks do not authenticate a production account or exercise UI flows.

### Manual device acceptance matrix

Record model, OS/API, WebView provider/version, APK SHA-256, package/version,
network and pass/fail evidence. Use synthetic test users. Test the minimum
supported API if it remains supported in the release promise, API 23 for
encrypted storage, the owner's Android 11 device/emulator, and a current
physical Android device. A software-emulated WebView result does not establish
physical-device compatibility.

| Test | Actions and required result |
|---|---|
| Fresh online launch | Shell and controls render. Check animated mascots with WebGL, software rendering and WebAssembly disabled. No unresolved server URL, remote document navigation, blank screen or mandatory font request. |
| API destination | Confirm requests reach the approved Rust origin, never `https://localhost/auth/...` through ordinary WebView fetch and never retired hosting. Do not log passwords/cookies. |
| Account and guest | Register/login/create guest using disposable accounts, then `/auth/me` returns the same identity. Normal native response bodies contain no user JWT. |
| Cookie isolation | On the debug build, inspect authorized WebView storage: no native session in `document.cookie`, localStorage, IndexedDB or JS response headers. Do not export another user's private app data. |
| Session restart | API 23+ valid session survives force-stop/reopen; API 22 intentionally requires sign-in after process death. Invalidated Keystore or unreadable session storage fails safely. |
| Password/expiry/revocation | Wrong current password preserves the current session; successful password change ends it and requests a new login. Expiry/disable/logout cannot authenticate `/auth/me` or establish authenticated identity on a new socket. Guest display labels can still match an account name and are not proof of identity. |
| Identity races | Delay login A, then request logout/login B; final UI and native API identity agree. No delayed response restores A or clears B. Background during transition and repeat. |
| Confirmed logout | Online logout survives restart. Interrupt the response: show retry/error, never claim confirmed revocation without a successful response. No automatic request replay. |
| Normal quiz | Obtain `X-Quiz-Attempt-Id`, complete quiz and verify official progress. Retry an identical submit after a lost response: one credit, same result. Newer frontend against an incompatible backend must fail visibly. |
| Challenge/duel | Two devices join a valid challenge. Signed-in nickname wins over a changed query nickname; presence/progress/finish/reconnect work. Official score comes only from HTTP. |
| Lifecycle/connectivity | Home/background/resume, screen lock, Wi-Fi/mobile switching and short outages do not duplicate sockets or submit credits. Rotation/back navigation remains usable. |
| Complete media pack | Download a text-and-image pack through the native anonymous media operation. UI reports ready only after every image decodes and storage commits. A missing browser allow-origin header must not prevent the native GET from reading an otherwise valid public image. |
| Native media boundary | Confirm no user cookie or Authorization header is sent or stored; reject foreign origin/path, caller headers/body/method, encoded paths, redirects, HTML and more than 5 MiB decoded bytes. Abort/background during a download must cancel it and leave the previous pack active. |
| Replacement failure | Interrupt a second pack download, simulate quota pressure, return HTML/redirect/oversized media. Existing pack remains playable; replacement reports failure. |
| Genuine offline cold start | Download successfully, disable Wi-Fi and mobile data, force-stop the app, reopen from launcher, and start saved practice without login/API access. |
| Offline full completion | Answer the saved pack, view image pixels and result. No auth, quiz, curriculum, media or duel request is required; score is visibly practice-only. |
| Missing cache | Evict one saved image in the test profile. Practice explains the recovery action and does not silently reach the network or grade an incomplete image question. |
| Return online | Reconnect; the existing native session is revalidated. Offline practice is not uploaded for account credit. |
| HTTPS/navigation | Cleartext URLs, foreign bridge origins, redirects and foreign socket origins are rejected. Untrusted external links cannot replace the packaged privileged document. |
| Log hygiene | Inspect local logcat during login/logout and errors. No cookie, password, token, Authorization or complete sensitive bridge arguments. Release debugging is disabled. |
| First production install | Install the actual release candidate as `com.kwizbox.app`, versionCode 1 / versionName 1.0.0; verify the new public certificate, non-debuggable/R8 build, online flows and genuine offline cold start. The separate debug package can remain installed. |
| Future production upgrade | N/A for this first release because none was previously distributed. For every future update, install a correctly signed higher-version candidate over the previous real release using `adb install -r`; retain account/local data and never uninstall to force success. |

Cold-start commands after manually disabling both data connections:

```bash
adb -s "$KWIZBOX_TEST_SERIAL" shell am force-stop com.kwizbox.app.debug
adb -s "$KWIZBOX_TEST_SERIAL" shell am start -n com.kwizbox.app.debug/com.kwizbox.app.MainActivity
```

For the first signed candidate, install and launch the production package:

```bash
adb -s "$KWIZBOX_TEST_SERIAL" install /absolute/path/to/KwizBox_M3_Release_Candidate_1.0.0.apk
adb -s "$KWIZBOX_TEST_SERIAL" shell am start -n com.kwizbox.app/.MainActivity
adb -s "$KWIZBOX_TEST_SERIAL" shell dumpsys package com.kwizbox.app
```

Use the same force-stop/offline procedure with `com.kwizbox.app`. Debug-package
success does not prove release behavior because package, signing key and R8
configuration differ. Retain this candidate's certificate/version record for
future updates.

## 10. Acceptance criteria and release stop conditions

The implementation may be handed to a coding agent when source, reproducible
commands, automated results and limitations are supplied. A production APK
must pass all the following before anyone labels M3 released:

- Current source reviewed; newer Android/auth/quiz work preserved; no secrets
  or real user databases in the patch or artifacts.
- Bundled config and APK inspection pass; Android mode/API origin match native
  policy; source maps and remote live-reload configuration are absent.
- Native policy/session/TLS/socket tests and existing frontend/Rust regression
  checks pass on the exact candidate.
- Runtime backend supports the existing attempt contract; anonymous native
  media GET returns valid bounded images and deployed socket behavior is checked.
  Source changes alone do not prove runtime behavior. Browser cross-origin CORS
  remains a separate requirement for any browser origin that uses it.
- Real devices pass online identity, account transitions, socket lifecycle,
  decoded offline media and force-stop/airplane-mode practice.
- API 22 behavior and unsupported WebView fallback are tested if minimum SDK
  22 remains part of the supported-device promise.
- The first release uses its newly retained certificate, versionCode `1`, previous
  versionCode `0`, versionName `1.0.0`, correct application ID, non-debuggable
  build and successful R8/minified-device tests. Encrypted key backup and separate
  password recovery are verified. The prior-install upgrade gate is N/A for this
  confirmed first release; future updates must retain identity and increase version.
- Artifact SHA-256, source baseline/diff, tool versions, certificate fingerprint,
  backend identity and device test receipts are retained. Private keys and
  passwords are not included in those receipts.

Stop release acceptance for an unprotected/unrecoverable initial key, a future
update with unknown prior identity/version, certificate mismatch, unverified
backend contract, failed native image validation, failed device test, unsafe
redirect, leaked cookie/logging, repeat score
credit, lost previous offline pack or an APK that depends on a remote document
to cold-start. The debug APK remains a review artifact until these conditions
are satisfied. No deployment or publication follows automatically.

## 11. Evidence and implementation map

### Final current-base verification and artifact receipts

These fresh results apply to the continued `291453e`-based tree plus the local
M3 implementation diff. They are separate from the historical evidence below.

| Current-base check | Actual result |
|---|---|
| Frontend Node suite | 45/45 passed. |
| Browser fixtures | 22 passed. |
| Actual Android-mode bundle | 21 passed: 6 fallback, 8 real 3D including rapid style remount/GLB animation, and 7 forced-WASM-denial checks. External API responses were isolated fixtures. |
| Native JVM suite | 35 passed, including session/policy, local TLS/WSS and anonymous media checks. |
| Rust auth/duel/security targets | 38 passed: auth 17, duel relay 7, security parity 14. |
| Built website with real Rust/SQLite | 4 scenarios passed against disposable local data. |
| APK inspector regression suite | 5 passed, including optimized resource names, manifest-ID binding, all configurations and fail-closed invalid paths. BUG-070. |
| Final Android builds | Debug, signed release and debug androidTest APKs built successfully after final Android sync. |
| Lint | Debug and release each reported 0 errors / 14 warnings. |
| Package inspection | Both actual APKs passed alignment, signatures, identity/version, compiled backup rules, bundled configuration/assets and release non-debuggable checks. |
| Fresh signing rejection cases | All 4 passed: missing inputs, wrong certificate, non-increasing versionCode and Android debug key each failed with the expected rejection. |
| Workflow validation | Actionlint 1.7.12 and ShellCheck 0.12.0 passed; no new hosted workflow run or push is claimed. |
| Device/instrumentation/UI | No positive installation evidence. Eight instrumentation tests compiled; zero instrumented/UI tests ran because the emulator framework failed. Physical-device acceptance remains open. |

The first 3D run failed before BUG-069's pointer-manager fix; its corrected
bundle passed and was included in the final native sync/build. The original
release inspector failed on a resource-shrunk XML filename; BUG-070 repaired
manifest-resource resolution and both current packages then passed. Neither
failure is concealed as a successful earlier run.

| Current artifact | Package / version | Bytes | SHA-256 |
|---|---|---:|---|
| `KwizBox_M3_Release_Candidate_1.0.0.apk` | `com.kwizbox.app` / code 1 / name 1.0.0 | 5,960,182 | `6b8278e8dbda13d2f2ec4b8b0716115b5cd190cc3c16cef6a402dcfd83db9734` |
| `KwizBox_M3_Debug_Current.apk` | `com.kwizbox.app.debug` / code 1 / name 1.0.0-debug | 9,389,694 | `9c7e15d99bccdb1ac83134779714bc5280173c4f05987b570438854043dde184` |

Release certificate SHA-256:
`2d121be3ea8c106c740a86f0f63395a0a112f5f36948a4759ced0e708c386464`.
The private identity is already created and backed up with its password kept
separately; **reuse it and never regenerate it for this candidate**. The bundle
also provides `KwizBox_M3_Debug_Instrumentation.apk` for the compiled tests in
section 9. These artifacts are local review/test candidates, not published
releases or evidence of successful device execution.

### Historical original M3 verification

The following results apply to the original M3 implementation based on
`0cbcef288d784fcad2044809e3719dbeeeee8c22`. They are retained to make the recovered work
reviewable and must not be relabeled as tests of current main.

Original executed results are recorded in
[`docs/05-testing/TEST_RESULTS.md`](../05-testing/TEST_RESULTS.md), the M3 handoff
in `SESSION_HANDOFF.md`, and the accompanying artifact verification receipt.
Relative source/evidence links resolve inside the repository; the downloaded
guide is also accompanied by the implementation/test handoff.

| Executed check | Result and scope |
|---|---|
| Frontend Node suite | 35 passed, including native facade/cancellation, identity queue, config rejection and transactional offline storage |
| Web browser fixtures | 22 checks passed: 7 gameplay, 9 UI/auth, 6 offline; isolated API fixtures |
| Actual Android-mode bundle | 20 checks passed across 2D fallback (6), working 3D (7), and blocked-WASM fallback (7); public API calls intercepted locally |
| Native JVM suite | 27 passed: 6 actual local TLS/WSS, 14 session/persistence-policy, 6 URL/header/cookie policy, 1 existing example |
| Rust auth/duel/security targets | 38 passed, including real handshake origin and credential-state checks |
| Built website with actual Rust/SQLite | 4 scenarios passed against a disposable local database, including lost-response retry and logout |
| Android debug build and package/signature inspection | Passed with normal asset gates; lint 0 errors/14 warnings; compiled backup rules, alignment and signature verified |
| Production signed APK, real device, existing-install upgrade | Not executed in the original run; the later first-release clarification makes a prior-install upgrade N/A. Current signed/device evidence must be recorded separately. |
| New GitHub Android CI definition | YAML inspected locally; no remote workflow run/push/publication |

Early failures were used to fix actual defects: missing local browser binary
was resolved with an available Chromium; a real built-shell CSP/WASM failure
was reproduced and repaired; release without signing inputs failed as intended.

| Area | Main implementation files |
|---|---|
| Bundled mode and gates | `frontend/capacitor.config.json`, `.env.android`, `vite.config.js`, `scripts/verify-android-config.mjs` |
| Gradle/signing/APK inspection | `frontend/android/app/build.gradle`, manifest, wrapper properties, `frontend/scripts/verify-apk.py` |
| Restricted native transport | Java `KwizBoxTransportPlugin`, `TransportPolicy`, `NativeHttpClient`, `PublicMedia`, `SessionCookies`, `EncryptedSessionPersistence`, `MainActivity` |
| Browser/native selection and session ordering | `frontend/src/nativeTransport.js`, `api.js`, `auth.jsx`, `sessionQueue.js`, `duel.js`, Settings password flow |
| Offline activation and rendering | `frontend/src/offlinePractice.js`, Landing/ChooseQuiz/Quiz offline paths |
| Optional 3D compatibility | `frontend/src/webglSupport.js`, `components/Mascot.jsx`, Android CSP |
| Backend handshake/CORS source | `backend-rust/src/routes/duel.rs`, `config.rs`, `fly-rust.toml` |
| Regression evidence | Frontend unit/browser tests, Android JVM policy/session/TLS tests, Rust auth/duel/security tests |

Original recovered test APK (historical artifact): **KwizBox_M3_Debug.apk**, 9,377,621 bytes, package
`com.kwizbox.app.debug`, versionCode `1`,
versionName `1.0-m3-dev-debug`. SHA-256:

```text
9de1dc7e9bba052201669e3a27472df115339ec73a8e6eea896e44bd08d15108
```

The 14 lint warnings comprise two older-platform attribute notices, seven
unused template resources, two monochrome-icon warnings and three splash/icon
warnings. No broad lint suppression was used. APK and test receipts are in the
implementation bundle. A debug signature is not the production release identity.

Primary references for the coding agent:

- [Repository baseline](https://github.com/AmoakoBarnie/KwizBox/tree/291453e016211f51b23cf7406915592e87cc322a)
- [Baseline Capacitor configuration](https://github.com/AmoakoBarnie/KwizBox/blob/291453e016211f51b23cf7406915592e87cc322a/frontend/capacitor.config.json)
- [Rust cookie issuance and logout](https://github.com/AmoakoBarnie/KwizBox/blob/291453e016211f51b23cf7406915592e87cc322a/backend-rust/src/routes/auth.rs)
- [Server-issued attempt decision](https://github.com/AmoakoBarnie/KwizBox/blob/291453e016211f51b23cf7406915592e87cc322a/docs/07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md)
- [Capacitor 6 configuration](https://capacitorjs.com/docs/v6/config) and [Android custom code](https://capacitorjs.com/docs/v6/android/custom-code)
- [Capacitor 6.2.2 HTTP source](https://github.com/ionic-team/capacitor/blob/6.2.2/android/capacitor/src/main/java/com/getcapacitor/plugin/util/HttpRequestHandler.java) and [cookie manager source](https://github.com/ionic-team/capacitor/blob/6.2.2/android/capacitor/src/main/java/com/getcapacitor/plugin/CapacitorCookieManager.java)
- [Android signing](https://developer.android.com/studio/publish/app-signing), [apksigner](https://developer.android.com/tools/apksigner), [Keystore](https://developer.android.com/privacy-and-security/keystore)
- [Android manifest application flags](https://developer.android.com/guide/topics/manifest/application-element) and [backup/transfer rules](https://developer.android.com/identity/data/autobackup)
- [OkHttp 4.12.0 source](https://github.com/square/okhttp/tree/parent-4.12.0)

The baseline links show the current main starting state for this continuation. Local M3 changes are in the
delivered patch until they are separately reviewed and published by the owner.

## 23 December 2026 Android test build

Merged web main 56feaee into the Android branch at 7bc6c65. Current build
settings supersede the Capacitor 6 notes above. Use Node 24, JDK 21, Android
SDK 36 and build tools 36.0.0. Minimum Android API 24. The bundled UI uses
https://kwizbox-gh.fly.dev via the existing HTTPS and WSS bridge. No backend
deployment is required to install the test APK. Do not deploy this branch's
separate guardian controls as part of an APK build.

From frontend run `npm ci`, `npm run build`, `npm test`, then
`npm run android:sync`. The web tests need the web worker build first.
From frontend/android run
`bash gradlew :app:assembleDebug :app:testDebugUnitTest`.
From frontend verify the test file with
`python3 scripts/verify-apk.py android/app/build/outputs/apk/debug/app-debug.apk --debug --build-tools "$ANDROID_HOME/build-tools/36.0.0"`.

Install com.kwizbox.app.debug separately from the production app. Saved packs
from earlier question revisions must be downloaded again. Android uses the
system document picker for PNG, CSV and JSON files up to 8 MiB. Text and image
sharing use the Android chooser. Test cancellation and successful exports on
a phone. Older WebViews without WebAssembly support reserve the mascot space
and continue without the 3D renderer.
