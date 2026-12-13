# ADR-010 — Bundle the Android UI and isolate its native session transport

- **Date:** 2026-12-13
- **Status:** Implemented locally; current signed candidate built and inspected.
  Publication, deployment and device acceptance remain separate. Emulator
  installation failed before tests; no instrumentation/UI pass is claimed.
- **Current base:** `291453e016211f51b23cf7406915592e87cc322a` (PR #5 merged).
- **Original implementation/evidence base:** `0cbcef288d784fcad2044809e3719dbeeeee8c22`;
  the recovered results remain historical; fresh current-base results are separate.

## Context

The Android config still used the literal `${VITE_API_URL}` as `server.url`.
Capacitor JSON does not expand Vite variables, and a remote document URL is not
an API address. The current Rust server issues an HttpOnly, Secure,
SameSite=Strict cookie and returns no user JWT in login JSON. Browser fetch from
a bundled `https://localhost` origin cannot solve this with CORS alone.

M3 must cold-start downloaded practice, keep current server-issued quiz attempts,
preserve website cookie security, and avoid deployment/publication during this
task. Stock Capacitor HTTP would expose response headers to JavaScript and uses
a different shared cookie mechanism; turning on a generic patch is not the
required confidentiality boundary.

## Decision

1. Package the frontend, use `https://localhost`, and omit `server.url` and
   navigation exceptions. Keep release ID `com.kwizbox.app`; give debug a
   `.debug` suffix and a distinct test label.
2. Compile the exact public Rust API origin into Android mode and native code.
   Validate source/copied configuration, mode metadata and packaged assets.
3. Use a restricted OkHttp native HTTP/WSS bridge with a private cookie jar,
   route/method/header policies, system TLS, no redirects, bounded work and
   one-shot writes. No user cookie crosses to JavaScript or the WebView jar.
4. Encrypt session persistence with Android Keystore on API 23+; retain
   memory-only auth on API 22. Fence every identity transition and unsafe storage
   failure. Serialize frontend identity mutations as well.
5. Use a separate anonymous native GET for approved public question images:
   exact compiled HTTPS origin, restricted image paths, no cookies/auth/caller
   headers, no redirects, 20-second timeout and 5 MiB decoded-byte limit. Return
   only bounded base64 and image metadata; validate/decode before staging.
   Browsers retain credential-free CORS fetch. Commit the active practice pack
   only after all media succeeds; offline scores never receive later credit.
6. Validate real WebSocket handshake Origin and current cookie identity in Rust.
   The relay remains guest-capable, display-only and single-process. Already-open
   other-client sockets are not continuously reauthenticated.
7. Keep the native Capacitor 6 / AGP 8.2.1 / Gradle 8.2.1 baseline while
   preserving current main's Node 24, Vite 6.4.6, React Router 7.18.7 and
   patch-package Capacitor CLI security adapter. Enforce release identity/version
   checks separately from debug. The new CI job builds only the test APK and
   has no release credentials or publication step.
8. Following the owner's confirmation that no production APK was ever
   distributed, retain the now-created initial release identity outside Git,
   its encrypted private backup and separate password record, and use versionCode
   1 / previous 0 / versionName 1.0.0. Keep certificate/version guards enabled.
   Prior-install upgrade is N/A for this first release; future updates retain
   the signing identity and require an increasing verified version code.

## Alternatives and consequences

A remotely hosted wrapper can keep web cookies first-party but depends on
remote document availability and a working offline shell. This repo retires its
service worker, so that choice does not establish offline cold launch. Changing
all cookies to SameSite=None or exposing a user token in browser storage would
change the website security contract. A new native bearer protocol would require
additional backend endpoints and release coordination. The private native cookie
transport uses the existing server API while adding platform-specific code and
device verification responsibilities.

Read-only production media at 13:24 UTC on December 13 returned valid SVG but
no native-origin CORS grant. The narrow native media operation can read those
already-public bytes without changing production; cross-origin browser fetch
still needs CORS. Adding bounded binary transfer and a dedicated anonymous
client increases native code/test responsibility but avoids exposing a generic
network proxy or weakening the web session contract.

Repository evidence records the separate completed v10 release from `8fe10643`,
which does not publish M3. The source change to `fly-rust.toml` is not a runtime
change. Current frontend/backend quiz attempt contracts must be paired,
independently of the Android build. Actual Keystore, lifecycle, minimum-WebView
and signed-release behavior require devices. No new database migration is
introduced by this ADR. Current-base native-media/signing results must be
recorded separately from the original implementation's historical tests; their
fresh passes and the signed artifact are now recorded. The eight compiled
instrumentation cases did not execute because the emulator framework failed.

Implementation commands, threat boundaries, signing procedure, device matrix
and evidence are in [M3_ANDROID_REBUILD.md](../../06-deployment/M3_ANDROID_REBUILD.md)
and [TEST_RESULTS.md](../../05-testing/TEST_RESULTS.md).
