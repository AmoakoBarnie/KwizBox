# Open-palm wave on 2026-12-16

[PR #13](https://github.com/AmoakoBarnie/KwizBox/pull/13) merged at
`d4b23fa7`. The [production source](https://github.com/AmoakoBarnie/KwizBox/commit/eff5cea79ef62086677218993a96b8efdb10ddf5)
adds the same seven frontend and test files to the greeting build
`84eb9f2c`. The Rust binary, offline startup and GLBs stayed unchanged.
All nine image layers and 32 frontend files were verified. Only
index.html and three JavaScript bundles changed.

Fly confirmed the volume snapshot at 15:28:15 UTC. No restore was attempted.
The Johannesburg Machine `867653ce026d28` started with the new image at
15:35:47 UTC. The HTTP check passed and only the image field changed.
Volume `vol_vp20l98md2w9mqw4` remains mounted at `/data`. The Machines API
retained label 14. Identify the build by its digest.

Both images passed remote registry validation.

- Live image `registry.fly.io/kwizbox-gh@sha256:59248b775bc7fac1f7f9b09b3d7293086075040f54c0eb0ac937e76ce334713b`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:89c1876b3bd4aac93d6d812ab44087efc1773259e67dd42bb3e737ae144de1f5`

Before rollback confirm the running digest and use the current instance
ID to change only the image to the rollback digest. Preserve the volume
and repeat the [health, asset and browser checks](../05-testing/TEST_RESULTS.md).
