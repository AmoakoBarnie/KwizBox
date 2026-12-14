# 3D mascot release on Fly.io, 2026-12-14

[KwizBox](https://kwizbox-gh.fly.dev/) serves v12. Fly reported release
completion, Machine `867653ce026d28` started in Johannesburg, and one
passing health check. The Machine update time was 00:17:12 UTC. The same
volume `vol_vp20l98md2w9mqw4` remains mounted at `/data`.

- [Merged PR #8](https://github.com/AmoakoBarnie/KwizBox/commit/a49410e8037dee58ee72acebbd48c572d26b3662) matches the tested PR tree.
- [CI for head 6f746394](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49183401946) passed all eleven checks.
- Fly served `registry.fly.io/kwizbox-gh@sha256:28007a72967257c18c0a28b387b8812b242afdd56cac20257d69d5e1041a6a02`.
- The deployment used `fly-rust.toml`, the immutable image above, immediate strategy, HA disabled and update-only for the existing Machine.

The Fly runtime before rollout was v11. Its Linux/amd64 manifest was
`registry.fly.io/kwizbox-gh@sha256:e1bea68f231eea7b619f410948b58b379d899a2ca7cd4777e72396489c2f7b92`.
Retain that paired image as the rollback target with the same
`fly-rust.toml`, Machine, and volume. Restoring the database is unnecessary
for a visual rollback and could lose later play.

[PR #8](https://github.com/AmoakoBarnie/KwizBox/pull/8) builds on PR #7
and the merged offline-start work from PR #6. The production scope was
the two mascot changes. The [release source](https://github.com/AmoakoBarnie/KwizBox/commit/ae9b8b4b9b2ab700dcf1eab06cef0ad78bd1dc27)
applies only those changes on the v11 baseline. The modified frontend
source files match PR #8 byte for byte. No offline-worker change, gameplay
logic, scored data, Android package, new dependency or schema change shipped.

The first PR run after Monday midnight failed four Rust fixture comparisons.
The quiz was submitted in ISO week 51 and the captured data used week 50.
The test now calculates the expected weekly and monthly keys from the
submitted session date. All scores, users and rows are still compared.
This test-only change affects no server binary.

The release source passed 27 unit checks, 16 isolated gameplay/UI checks
and four gameplay scenarios with the v11 Rust executable and disposable
SQLite. Both WebGL and software 3D completed the 320 px movement check with
90.4 px travel per walker and no clipped frames. A separate simulated
375 px quiz verified movement before and after correct-answer feedback
and stillness when reduced motion was enabled. Physical devices remain
untested.

The release used the production frontend build with an empty VITE_API_URL
and the existing v11 Linux/amd64 image. All nine compressed layers and
their uncompressed digests were verified. Only the frontend distribution
layer changed. All 32 packaged files matched the release build. The
runtime configuration stayed identical apart from the new layer digest.
The Fly registry digest matched and full remote crane validation passed.
The live image is distinct from the main-branch CI image.

Fly reported a completed volume snapshot at 00:09:25 UTC, before rollout.
No production rows were exported. An automatic review blocked the database
audit. This release used the provider snapshot and immutable image rollback
instead of an application-level database audit, export and restore rehearsal.
No row-by-row equivalence or restored-snapshot check is claimed.

## Public acceptance

The CLI skipped its direct DNS resolver probe. Public HTTPS and a fresh
browser load succeeded. All 21 read-only checks passed. The health and
readiness responses matched, the public curriculum manifest contained
subjects and five HTML routes served the packaged build with the expected
cache controls, recovery script and CSP hash. The 13 asset checks compared
the bytes of the new bundles, all four GLBs and decoder files. The live
entry bundle is `index-BQBEA5rq.js`.

The public landing page rendered both animated 3D meshes via software in
the verification browser. Their projected positions changed in both directions
and the characters turned to face the return path. There were no 2D mascots.
The WebGL, quiz, account and scoring checks used local browser sessions
with disposable state. No live player account or score was created for QA.
