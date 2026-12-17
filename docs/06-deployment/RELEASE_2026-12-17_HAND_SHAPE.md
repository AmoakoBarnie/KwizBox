# Waving hand refinement on 17 December 2026

[PR #30](https://github.com/AmoakoBarnie/KwizBox/pull/30) merged at
[`31767008`](https://github.com/AmoakoBarnie/KwizBox/commit/317670088409e61d5e14a8d9b171a14271d67e3f)
after all 11 jobs passed in [GitHub Actions](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49993775603). The six merged files matched the local
files used for testing.

## Scope

The release uses the previous production image and replaces only the
frontend layer. The build checked all 34 files against the preceding
release. Five changed, covering the three JavaScript bundles, index.html
and the generated worker version and precache entries. All four original
models, the stylesheet, server and question assets stayed unchanged.
The packager checked the precache hashes and all nine image layers.

## Deployment

Fly confirmed a snapshot of the data volume created at `2026-12-17T06:41:16Z`.
No restore was attempted. Machine `867653ce026d28` in Johannesburg
reported the new image at `2026-12-17T06:45:04Z` and passed its HTTP check.
Only the image field changed. The existing volume `vol_vp20l98md2w9mqw4`
remains mounted at `/data`. The Machines API kept label 23. Identify the
release by digest. Both images passed remote registry validation.

- Live image `registry.fly.io/kwizbox-gh@sha256:c50a4e3d61d0d5784fed9cab08971ed222349dfa88447bae737658e03919aabe`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:388448cd1d40649f34618303510c0059864e9b06bef818eec353c7f9d175d29a`

Before a rollback, check the live digest and instance ID. Change only
the image, preserving the volume. Repeat the [public checks](../05-testing/TEST_RESULTS.md)
and check both the opening and tap greetings. The app's service worker
waits for old tabs to close before activating the next version.
