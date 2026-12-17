# Interactive homepage mascots on 17 December 2026

[PR #29](https://github.com/AmoakoBarnie/KwizBox/pull/29) merged at
[`cd43c72a`](https://github.com/AmoakoBarnie/KwizBox/commit/cd43c72a6bb1155383f3971c35bcfa1a3dfb761d)
after all [11 checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49991016148)
passed. The ten merged file hashes matched the tested files.

## Scope

All 34 files in the preceding live frontend matched a clean build of
`d83e1c7e`. This release replaces just the frontend layer in the running
image. Six files changed, covering index.html, three JavaScript bundles,
one stylesheet and the service worker's generated version and precache.
The build verified precache integrity and every image layer. All four
original models, the Rust executable and question assets stayed intact.
There was no question-bank update or database migration in this release.

## Rollout

Fly confirmed a volume snapshot created at 06:21:56 UTC. No restore was
attempted. The update required the expected current digest and instance
ID, the mounted data volume, a created snapshot and passing health checks.
Machine `867653ce026d28` in Johannesburg reported the new image at
`2026-12-17T06:25:34Z` and passed its HTTP check. Only the image was changed.
The volume `vol_vp20l98md2w9mqw4` remains mounted at `/data`.
Fly retained label 23. Identify the release by digest.

Both images passed remote registry validation.

- Live image `registry.fly.io/kwizbox-gh@sha256:388448cd1d40649f34618303510c0059864e9b06bef818eec353c7f9d175d29a`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:09bc5e9b4d9924332c212103e7042e05be93ce4c17c513ce6f8a04ea36a0867f`

Before a rollback, verify the current digest and instance ID. Replace
only the image field with the rollback digest. Preserve the data mount
and repeat the [live checks](../05-testing/TEST_RESULTS.md). A waiting
service worker activates after older tabs close. Finish any quiz first.
