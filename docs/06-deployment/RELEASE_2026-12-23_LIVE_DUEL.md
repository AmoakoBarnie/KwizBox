# Live duel on the web | 23 December 2026

The existing web challenge can now be opened from Home, Play and the
quiz picker. A host signs in, creates a room and shares its six-character
code. A guest can join. Both players start the same set of questions
and can see each other's progress. They can finish at different times.
Scoring still happens on the server. See [test results](../05-testing/TEST_RESULTS.md).

## Fly image

The registry verification covered all nine layers. Only the frontend
layer changed. The replacement contains 34 files, with changes limited
to the page, worker, stylesheet and JavaScript bundles. The Rust server,
mascot assets, question bank and database schema are unchanged.

- Prepared image `registry.fly.io/kwizbox-gh@sha256:4a6da20febb970fd8d7d1e5f2a5f15f248e8a195e7cf83bbc4c8af28656a9c7b`
- Previous image `registry.fly.io/kwizbox-gh@sha256:d6bfb516b2124438d641de9e2c26526dcd68c3fa6af92bc82086bf0bdc5b978c`

## Deployment and rollback

Check the current image and instance version and verify a recent volume
snapshot. Change only the image on the Johannesburg machine, keeping
the encrypted data volume and current settings. This restarts the sole
machine and can interrupt duel connections. Verify machine health, the
homepage and /challenge against the build, the worker and the live relay.
If rollback is needed, first check for later releases, switch back to the
previous image and repeat the checks. No database restore is needed.

## Verification on 24 December

PR #76 merged at `1f41560`. All 11 checks passed. Fly confirmed the
23 December snapshot at 16:06:06 UTC. The running image matched the
prepared digest, the machine health check passed, and the other
configuration fields and encrypted volume matched the earlier inspection.
Public HTML, JavaScript, CSS and the service worker matched the build.
The guest and login routes opened in Chromium. Two live clients exchanged
progress, finish and departure events without writing account scores.
