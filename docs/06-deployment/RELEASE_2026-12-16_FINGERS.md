# Matching hands on 2026-12-16

[PR #19](https://github.com/AmoakoBarnie/KwizBox/pull/19) merged at
`7b22d129`. The [production source](https://github.com/AmoakoBarnie/KwizBox/commit/067e32b63df7fc2ce750be4d53da0319f197a435)
applies the same three runtime changes and test file to `bba38cce`.
The original GLBs, Rust executable, offline startup and question bank
remain unchanged. All nine layers and 32 frontend files were checked.
Only index.html and three JavaScript bundles changed.

Fly confirmed a volume snapshot at 16:59:36 UTC. No restore was attempted.
Machine `867653ce026d28` in Johannesburg started on the new image at
17:01:57 UTC and passed its HTTP check. Only the image field changed.
Volume `vol_vp20l98md2w9mqw4` is mounted at `/data`. The Machines API
retained label 14. Use the digest to identify the release.

Both images passed remote registry validation.

- Live image `registry.fly.io/kwizbox-gh@sha256:601bfd7458992e8abb65b076668d430cb173442b3e2f45af77fe40509247cc71`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:dfb8b75890cae7dfa66109d8686416cd37172d6e3149e27f867bad90034e5df8`

Before rollback verify the running digest, then use the current instance
ID to replace only the image with the rollback digest. Preserve the
volume and repeat the [health, asset and browser checks](../05-testing/TEST_RESULTS.md).
