# Mobile wave and landing screen on 17 December 2026

[PR #60](https://github.com/AmoakoBarnie/KwizBox/pull/60) merged at [`fceb8741`](https://github.com/AmoakoBarnie/KwizBox/commit/fceb87417de1ae290f4e6b677a556809c963ee4f) after all eleven [pull request checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/50151742383)
passed. The five merged files matched the tested files byte for byte.

## Deployment

All 34 files in the previous frontend matched the production image.
Only the frontend layer changed. The release changed three JavaScript
bundles, one stylesheet, the HTML shell and the worker precache. Verified
the integrity entries and all nine image layers. Both registry digests
passed remote validation. The GLBs, server, questions and data tools
were unchanged.

Fly confirmed a volume snapshot created at `2026-12-17T20:33:27Z`. No restore was
performed. The Johannesburg machine reported the new image at
`2026-12-17T20:40:57Z` and passed its HTTP check. Only the image field
changed. The same volume remained mounted at `/data`.

- Live image `registry.fly.io/kwizbox-gh@sha256:1fee516ba47a46812362afdac215bea2220f1e507691f576c3156286d0f851ea`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:04340cce905a753dd8e1ed9374762c0fdc255ef93b3ed41a821f76b035922caa`

Before rollback, verify the live digest and instance version. If another
release has shipped, review its notes first. Preserve the mount and all
other settings when switching images. Repeat the [public checks](../05-testing/TEST_RESULTS.md)
and both greetings. Finish active quizzes before closing old tabs for
worker activation.
