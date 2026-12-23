# Homepage introduction on 18 December 2026

[PR #63](https://github.com/AmoakoBarnie/KwizBox/pull/63) merged at [`237307d0`](https://github.com/AmoakoBarnie/KwizBox/commit/237307d0c296240469177cdbc3b2e8d08293bdeb). The homepage now reads “Master your subjects,
challenge your friends and track your progress from Primary 4 to SHS 3.”
The three labels cover the catalogue, daily challenges and offline
practice. See the [test log](../05-testing/TEST_RESULTS.md).

## Deployment

The previous 34 frontend files matched the live image. Verified all nine
layers and both registry digests. Only the frontend layer changed, covering
the HTML, one stylesheet, three JavaScript bundles and the worker precache.
[PR #61](https://github.com/AmoakoBarnie/KwizBox/pull/61) reached production during testing. Rebuilt the update on
that release's image and repeated the offline tests against its binary.
The GLBs, questions and Rust server from that release were preserved.

Fly confirmed a volume snapshot at `2026-12-18T18:55:27Z`. No restore was performed.
The Johannesburg machine reported the updated image at `2026-12-18T18:56:30Z` and
passed its HTTP check. Only the image setting changed.

- Live image `registry.fly.io/kwizbox-gh@sha256:02e3ee74bf799f6fc584a6c6d8cb72790318c833d6b1cea044857803cc9f4c20`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:92ca9b0c71522451314f1a576d886923183fe991ac3004678eb514e26b03cd5a`

Before rollback, confirm the current image and instance version. Check
for later releases first. Keep the same volume and all other settings
when switching images. Repeat the public and homepage checks.
