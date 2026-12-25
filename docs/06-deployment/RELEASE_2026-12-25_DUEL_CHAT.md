# Live duel chat | 25 December 2026

The [Android test release](https://github.com/AmoakoBarnie/KwizBox/releases/tag/android-test-2026.12.25-chat)
points to `3125284`. The package is `com.kwizbox.app.debug` version
`1.0-duel-chat-debug` (2). It keeps the earlier test signing key. The
APK SHA-256 is `f773f9e8a6f002b1090654263e8884e1c21bf7cb75d1dc9991b51a256eebf120`.
The release branch incorporated the final merge at `e62e9bd` without
changing the APK source.

[PR #80](https://github.com/AmoakoBarnie/KwizBox/pull/80) merged at
`ecb8b64`. All eleven checks passed. The [verified build](https://github.com/AmoakoBarnie/KwizBox/actions/runs/51756950201)
used merge preview `9eb9d9f`, with an identical source tree. Its web
bundle matched the local production build and the public files after rollout.

Both clients support the class-specific duel subject menu, typed messages,
quick replies, a per-room mute control and chat on the results screen.
Use the new APK to see these features on Android. The live Rust backend
serves both clients. See [ADR 012](../07-project-history/decisions/ADR-012-duel-chat.md)
for access limits, expiry and the single-process storage assumption.
Restarting that process clears the temporary messages.

## Rollout and recovery

- Deployed image `registry.fly.io/kwizbox-gh@sha256:bcf9c76da40eafe36a38d06323f97eb24f1ce2da6065301165db13d1bf76a135`
- Prior image `registry.fly.io/kwizbox-gh@sha256:7f9f81bc157fbb9cfc1e23abbe0ceb530bc5d32ff357e2eab6cc1547aabc17b2`
- The volume snapshot completed at 08:41:58 UTC. The separate SQLite
  backup passed a restore check covering all 15 tables and 56 schema
  objects. The local copies were removed. No migrations or question
  imports were needed. All 2,814 active questions were retained.
- The Fly machine kept its volume and configuration. Health, readiness,
  public assets, class subjects, both curriculum views, leaderboard
  endpoints and database checks passed after the update.

Before a rollback, check for newer deployments. If this release is still
current, revert the machine image and retain the live database. Rerun
the health and data checks. The previous image lacks the chat route.
