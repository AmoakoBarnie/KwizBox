# 3D knee and turn corrections on 2026-12-16

The Johannesburg Machine `867653ce026d28` switched images at 09:03:34 UTC.
Its HTTP check passed twice. Only `config.image` changed. The same volume
`vol_vp20l98md2w9mqw4` is mounted at `/data`. Fly confirmed creation of
the pre-deployment snapshot dated 09:02:25 UTC. No restore was attempted.

[PR #11](https://github.com/AmoakoBarnie/KwizBox/pull/11) merged at
`5f29e44e`. The [release source](https://github.com/AmoakoBarnie/KwizBox/commit/238e06b4d0d839fc2518a4d44ee48236cd7b1155)
applies the rig and tests to `b37e67a7`, keeping offline startup changes
out of production. Verified all nine layers and 32 frontend files.
Only index.html and three compiled JavaScript bundles changed. The
four GLBs, Rust binary, schema and scoring are unchanged.

The Machines API update used the current instance ID. Fly release
metadata still says 14. Identify this build by its image digest.

- Running image `registry.fly.io/kwizbox-gh@sha256:b68a9cdb69724ff8857f7cde0acd61dae32acdb6cc8f5a210d40e3645950e0bc`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:c514a8be5bfaf3d2d68ce6668744f73768bd510c868e11e1030f34b576a0f128`

For rollback, check the current Machine ID and digest first. Update
only the image to the rollback digest with the latest instance ID.
Keep the volume intact to preserve play since the snapshot. Verify
the HTTP check, /health, /ready, served assets and both homepage walkers.
See [test results](../05-testing/TEST_RESULTS.md) for the browser checks
and the outstanding physical phone review.
