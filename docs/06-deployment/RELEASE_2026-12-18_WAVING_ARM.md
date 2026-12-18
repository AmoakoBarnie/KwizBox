# Waving arm on 18 December 2026

[PR #62](https://github.com/AmoakoBarnie/KwizBox/pull/62) merged at [`702d1220`](https://github.com/AmoakoBarnie/KwizBox/commit/702d1220afede88a4cda9d8c179fbcecb09331ea). All eleven [pull request checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/50360433280)
passed after a rerun of the failed jobs. The four merged files matched
the tested files byte for byte. See the [test log](../05-testing/TEST_RESULTS.md)
for the offline restart observation and the [main run](https://github.com/AmoakoBarnie/KwizBox/actions/runs/50362368720)
for the merged code.

## What changed

The waving arm bends along a continuous arc at the elbow. The younger
girl's sleeve conceals the upper end of the moving arm. The open hand
uses the original gripping hand as a reference for skin color, finish
and proportions. The grip, bag, leg motion and four GLBs are unchanged.

## Deployment

All 34 files in the previous frontend matched the production image.
Checked all nine image layers and validated both digests in the registry.
Only the frontend layer changed. Three JavaScript bundles, the HTML
shell and worker precache changed. The server, questions and data tools
were preserved.

Fly confirmed a volume snapshot created at `2026-12-18T18:28:47Z`.
No restore was performed. The Johannesburg machine reported the new
image at `2026-12-18T18:37:45Z` and passed its HTTP check. Only the image
field changed. The same volume remained mounted at `/data`.

- Live image `registry.fly.io/kwizbox-gh@sha256:48c8ff4f029bbd320e628dd6f6c2c0b17e5432420e6c421b194682f910837ab5`
- Rollback image `registry.fly.io/kwizbox-gh@sha256:1fee516ba47a46812362afdac215bea2220f1e507691f576c3156286d0f851ea`

## Recovery and verification

Verify the live digest and machine version before changing the image.
If another release has shipped, review its record first. Preserve the
volume mount and all other settings during rollback. Repeat the public
checks, tap each walker and confirm the girl can wave at the turn.
Finish any active quiz before closing old tabs to activate the update.
