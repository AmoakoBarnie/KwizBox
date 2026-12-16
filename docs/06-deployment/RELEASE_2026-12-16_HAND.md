# Sculpted 3D hand on 2026-12-16

[PR #17](https://github.com/AmoakoBarnie/KwizBox/pull/17) merged at
`69a9b196`. The [production source](https://github.com/AmoakoBarnie/KwizBox/commit/bba38cce9e740b8f46d2b9fb80b6c1ba68eee5ac)
contains the same four frontend and test changes on the previous build
`eff5cea7`. The Rust binary, offline startup and original GLBs stayed
unchanged. All nine layers and 32 frontend files were verified. Only
index.html and three JavaScript bundles changed.

Fly confirmed a snapshot at 15:51:46 UTC. No restore was attempted.
The Johannesburg Machine `867653ce026d28` started with the new image at
15:56:18 UTC. The HTTP check passed and only the image field changed.
Volume `vol_vp20l98md2w9mqw4` remains mounted at `/data`. The Machines API
retained label 14. Identify the build by its digest.

Both images passed remote registry validation.

- Live image `registry.fly.io/kwizbox-gh@sha256:dfb8b75890cae7dfa66109d8686416cd37172d6e3149e27f867bad90034e5df8`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:59248b775bc7fac1f7f9b09b3d7293086075040f54c0eb0ac937e76ce334713b`

Before rollback confirm the running digest and use the current instance
ID to change only the image to the rollback digest. Preserve the volume
and repeat the [health, asset and browser checks](../05-testing/TEST_RESULTS.md).
