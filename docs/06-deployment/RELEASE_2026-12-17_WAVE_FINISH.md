# Matching the waving hand on 17 December 2026

[PR #34](https://github.com/AmoakoBarnie/KwizBox/pull/34) merged at [`fbd189f6`](https://github.com/AmoakoBarnie/KwizBox/commit/fbd189f60c4429edea45c4fbac652d8634298e19).
All eleven [pull request jobs](https://github.com/AmoakoBarnie/KwizBox/actions/runs/50001342475)
passed. The [merged code](https://github.com/AmoakoBarnie/KwizBox/actions/runs/50146701826)
also passed all eleven jobs. The four merged files matched the tested files
byte for byte.

## Deployment

The app received newer question releases while the hand was under review.
The packager verified that all 34 prior frontend files still matched
the current production image. It replaced only the frontend layer. The
three JavaScript bundles, app shell and worker changed. It checked
the precache hashes and all nine layers. Both images passed registry
validation. The GLBs, database tools, server, questions and styles stayed
unchanged.

Fly confirmed a volume snapshot created at `2026-12-17T20:11:16Z`. No restore was
performed. Machine `867653ce026d28` in Johannesburg reported the new
image at `2026-12-17T20:13:47Z` and passed its HTTP check. Only the image
field changed. Fly retained the previous version label 51, so identify
this release by its image digest. Volume `vol_vp20l98md2w9mqw4` stayed mounted at `/data`.

- Live image `registry.fly.io/kwizbox-gh@sha256:04340cce905a753dd8e1ed9374762c0fdc255ef93b3ed41a821f76b035922caa`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:ef88ec210ddb18a4f0109b94a0a314b1b7471f5e325975ae52d2023a32b291e8`

Verify the live digest and instance version before rollback. If a newer
release has shipped, check its release notes first. Preserve the mount
and configuration when switching images. Repeat the [public checks](../05-testing/TEST_RESULTS.md)
and both greetings. Close old tabs after finishing any active quiz so
the updated worker can activate.
