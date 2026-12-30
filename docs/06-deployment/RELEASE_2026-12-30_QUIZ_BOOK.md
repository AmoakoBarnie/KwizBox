# KwizBox public web verification

On 30 December 2026, [#137](https://github.com/AmoakoBarnie/KwizBox/pull/137) merged at [0b9b675](https://github.com/AmoakoBarnie/KwizBox/commit/0b9b675af586b82af6317b980eb0e1b66ac8709b). [All eleven checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52707290724) passed. The first public homepage inspection after merge already matched the reviewed build. No additional deployment, restart or database operation was necessary for this web update.

## What was checked

- At [kwizbox-gh.fly.dev](https://kwizbox-gh.fly.dev/), 25 HTTPS checks passed. Health and readiness returned HTTP 200 and the expected status. The homepage, direct quiz, profile and summary routes served the expected entry page. The HTML referenced the [public school image](https://kwizbox-gh.fly.dev/kwizbox-quiz-book.png), a 1200 × 630 PNG.
- The [worker](https://kwizbox-gh.fly.dev/sw.js) version was `f9ad56ea0bd9d467e9c6`. All 15 public files in its install list matched their declared integrity values. The worker, those 15 files, the school image, the music and both home screen models matched a fresh build byte for byte. The frontend tree was identical in `0b9b675` and `56f713f`.
- A fresh, signed-out Chromium browser at 414 × 896 showed the gold book and both 3D pupils. The browser audio analyser detected music after tapping the audio controls and silence after muting.
- A local sample stored only in the test browser displayed 334 points, 11/12 correct, 92% accuracy and a best streak of six. The saved 1080 × 1350 PNG matched the preview bytes. After disconnecting the browser and reloading the summary, the result image opened with the same details. The test submitted no scores and created no account.

## Limits

These checks establish what the public web app served. They do not establish the private Fly Machine image, volume state, backups or installed question batches. No private Fly session was available. Native share destinations, messaging app caches and an installed Android build were outside the browser check. Follow the [Rust runbook](RUST_CUTOVER_RUNBOOK.md) for any later image change.
