# Publication checks and the public inbox

## What to keep private

Keep working databases, exports, archives, signing files and local environment files outside the checkout. Before pushing, inspect the staged paths and run the checks below. Git ignore rules do not remove tracked files. CI runs after a push and cannot recall a published file. Handle any suspected exposure privately.

The publication test checks the working files named by Git. It recognises selected extensions, common file signatures and single-line database keyword settings, including quoted literals in either order. It does not inspect arbitrary binary payloads, every archive format, other refs, upstream providers or logs. Keep the separate history scan enabled.

- Keep SQL exports out of the Rust source, migration and fixture directories. Only the named Rust queries, numbered migrations and two admin fixtures are eligible for Git. Review new SQL paths in both ignore files and the publication test. Docker needs the Rust queries and migrations. Only the legacy build uses the generated questions-only seed.
- The two tracked frontend environment files permit comments and one empty `VITE_API_URL=` assignment. Keep build overrides out of them. For a template change, review all example values, then refresh only its SHA-256 pin in `scripts/tests/test_public_files.py` using LF endings. For a Gradle wrapper upgrade, verify its provenance independently before refreshing the binary pin.
- Use disposable data for tests. The Docker context regression creates a local scratch image filesystem from synthetic files. The image job also builds the actual Rust image.

## Configure and check the public inbox

Use a monitored public mailbox. Vite embeds this setting in client assets. For a local frontend build set `VITE_SUPPORT_EMAIL` in the build environment. For the Rust image pass `--build-arg VITE_SUPPORT_EMAIL=help@example.org` to the existing Docker build command, substituting the intended public contact. Changing server runtime variables alone has no effect.

A missing, blank or unsupported address keeps the existing published contact. The accepted subset uses ASCII letters, digits, underscores, plus signs and hyphens in nonempty dot-separated local segments. Use a dotted domain with nonempty labels and no leading or trailing hyphens. No mail headers, link parameters or encoded escapes are accepted.

On a candidate build check About, Privacy Policy, Cookie Policy and Terms. Each should show exactly one contact with matching text and mail destination. Check the default build, a synthetic plus alias and a malformed override. Do not send mail during testing. Confirm mailbox ownership separately before release.

## Repeatable checks

From the repository root run `python3 -m unittest discover -s scripts/tests -p test_public_files.py -v`. Docker must be available to exercise the build context test. From the frontend directory run `node --test tests/supportEmail.test.js`, then `node tests/run-gameplay-browser.mjs` with dependencies and Chromium installed. The browser harness uses an isolated server with a synthetic public alias.

For the offline regression, follow the build prerequisites in `frontend/tests/e2e-offline-start.mjs`. Run `node tests/e2e-offline-start.mjs` from the frontend directory on fresh profiles. An activated worker can leave the current document uncontrolled. The legacy setup retries online navigation for up to 15 seconds and requires both a worker-served response and an actual controller. The legacy worker cannot signal modern shell readiness. The replacement and cold offline assertions still apply.

## 1 January 2027 · PR #148 work log

[Run 452](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52978438944) timed out waiting for a page controller after a single reload. The worker was active. A timing race is plausible, though the logs do not establish its cause. The migration fixture now checks navigation control before it creates the old caches.

On a partial checkout based on `e7ad25a`, three Node support tests and five Python publication tests passed. The Docker case skipped locally because Docker was unavailable. The browser runner, gameplay audit, offline journey and screenshot script passed Node syntax checks. Independent review found that a bare carriage return could hide a second frontend setting and that the SQL exceptions allowed exports. Both cases now have regression fixtures.

Check [PR #148](https://github.com/AmoakoBarnie/KwizBox/pull/148/checks) for the exact revision and full-tree, image and Chromium results. No production verification is implied.
