# Android test release and live practice update | 24 December 2026

The [Android prerelease](https://github.com/AmoakoBarnie/KwizBox/releases/tag/android-test-2026.12.24)
points to `881c89b`. Download the APK and its checksum from that page.
The package is `com.kwizbox.app.debug` version `1.0-m3-dev-debug` (1).
It uses the existing test signing identity. Production sign-in and
online scoring use [KwizBox](https://kwizbox-gh.fly.dev/).

The [web build](https://github.com/AmoakoBarnie/KwizBox/actions/runs/51621019467)
was built from main at `1608e5b`, also included in the APK. The live
service now uses the same class labels, model stages, duel standings
and practice selection. Both clients read the same active curriculum.
Android uses its own native share sheet, file picker and bundled web
assets. The website uses browser APIs.

## Deployment record

The GitHub build artifact, internal checksums, source SHA, tested image
index, selected Linux AMD64 manifest, configuration and all nine layers
were verified before updating Fly. Only the running machine's image
changed. Its data volume and other configuration stayed in place.

- Deployed image `registry.fly.io/kwizbox-gh@sha256:92c76ecd5e400d6dd6a23ddde992c99a1e0f45e9e9b1dd0b8b7191ac27d8c5cd`
- Prior image `registry.fly.io/kwizbox-gh@sha256:aebd2be709bc91bb2b3a7040c6fbd874ec034d568eca811f73674880f08f22be`
- Volume snapshot completed at 17:44:47 UTC. A separate SQLite backup
  on the volume passed a test restore. Temporary local database copies
  were removed.

The release retained all 2,777 active reviewed questions. The catalogue
contains a further 37 records without matching live source rows. No
editorial batch installation was part of this feature rollout. Follow
the [practice release procedure](../05-testing/PRACTICE_TOPICS_20261224.md)
and check Daily eligibility dates before any separate content update.

For a code rollback, check for intervening deployments, restore the
prior image only if it is still the correct rollback target, and repeat
health, readiness, asset and application checks. Keep the current database.
See the [verification log](../05-testing/TEST_RESULTS.md).
