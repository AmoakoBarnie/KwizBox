# 3D mascot greetings on 2026-12-16

[PR #12](https://github.com/AmoakoBarnie/KwizBox/pull/12) merged at
`1643aaac` after all 11 jobs passed on `531771f1`. The [production source](https://github.com/AmoakoBarnie/KwizBox/commit/84eb9f2ca0f7f794c212485830944b004433e7f2)
applies those eight frontend and test changes to `238e06b4` so the live
Rust server, offline startup, scoring, schema and original GLBs stay
unchanged. The nine image layers and 32 frontend files were checked.
Only index.html, three JavaScript bundles and one stylesheet changed.

Fly confirmed a volume snapshot created at 09:23:25 UTC. No restore
was attempted. At 09:25:36 UTC the existing Johannesburg Machine
`867653ce026d28` started with the new digest. Its HTTP check passed.
Only the image field changed. The same volume `vol_vp20l98md2w9mqw4`
remains mounted at `/data`. The Machines API preserved release label 14.

Both digests passed remote registry validation.

- Live image `registry.fly.io/kwizbox-gh@sha256:89c1876b3bd4aac93d6d812ab44087efc1773259e67dd42bb3e737ae144de1f5`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:b68a9cdb69724ff8857f7cde0acd61dae32acdb6cc8f5a210d40e3645950e0bc`

Before rollback verify the running digest. Use the current instance ID
to replace only the image with the rollback digest. Keep the volume and
verify health, readiness, assets and the two public walkers afterward.
See [test results](../05-testing/TEST_RESULTS.md) for release checks.
