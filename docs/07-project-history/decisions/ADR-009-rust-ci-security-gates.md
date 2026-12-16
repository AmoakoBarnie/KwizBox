# ADR-009 — Apply current Rust CI gates and repair dependency findings

- **Date:** 2026-12-13
- **Status:** Implemented at the owner's request; validation and GitHub state
  are recorded separately in TEST_RESULTS and SESSION_HANDOFF.
- **Owner request:** “I mean use what you write to fix everything.”
- **Scope:** Apply the earlier Rust CI proposal to the current repository,
  preserving the newer application repairs and actual-image verification.

## Context

The delivered CI package targeted `ae0c9aa`, but the implementation baseline
`main` at `0cbcef2`
already contains PR #4's gameplay/attempt changes, date-relative Rust fixtures,
locked production Docker build and image artifact export. Copying the old
replacement workflow would remove browser coverage and incorrectly require a
tracked seed that the current Rust image does not use.

While PR #5 was being validated, `main` advanced to `a3b8542` to record the
completed v10 deployment from source `8fe10643` at 2026-12-13 12:14:18 UTC.
Its real backup, data-preservation comparison and live acceptance are recorded
in the release checkpoint. The additional CI and dependency changes described
here are not part of that deployed image.

The retained Node smoke parsed cookie attributes as cookie values, repeated a
registration burst and permitted public targets. The old differential harness
could count matching server errors or incomplete output as parity and did not
handle the new bound submission contract. Dependency scans found vulnerabilities
outside the previous CI coverage. These findings require real source changes
and executed tests, rather than another apply-ready archive.

A subsequent hosted run,
[49109939735](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49109939735),
left the Python regression job blocked after nine other jobs passed. Local
reproduction identified BUG-062: cancelling a Starlette TestClient WebSocket
scope could cancel awaited duel departure cleanup before its surviving peer
received the expected notification. The earlier successful 19-test run did
not establish deterministic shutdown. The repair and rerun are tracked
separately from the already-passed checks.

## Decisions

1. Extend the existing workflow in place. Preserve frontend/Rust/browser/image
   checks and the verified-image export, and add Python regressions, repaired
   differential checks, three ecosystem advisory scans, workflow lint and an
   always-run aggregate check. Failed, cancelled and skipped prerequisites fail
   the aggregate. No job deploys or receives Fly credentials.
2. Keep production data out of source and CI. Test the actual image with a
   synthetic populated legacy database and an independent empty volume. Treat
   empty schema readiness separately from content/admin provisioning.
3. Compare only shared Python/Rust contracts. Exercise Rust's actual issued
   attempt and original question order, and explicitly require rejection of
   unbound normal submissions. Preserve ADR-007's stronger security semantics.
4. Keep all mutating smoke traffic on disposable loopback services. Verify
   actual positive responses and populated fixtures, fix cookie handling, bound
   rate-limit probes, redact credential diagnostics and guarantee cleanup.
5. Use Node 24 for the supported build/runtime tooling. Pin Actions to full
   observed commits and scanner binaries to verified release checksums; pin
   Cargo audit and pip-audit versions. Refresh advisory data on every run and
   weekly. npm high/critical advisories fail; lower severities remain reported.
6. Replace the vulnerable Python jose/ecdsa dependency chain with PyJWT. Keep
   the explicit signing algorithm, HS256 claims and bcrypt compatibility. The
   live differential verifies both directions of user and admin token reuse;
   no production credentials or existing account hashes are changed.
7. Update vulnerable frontend tooling/router dependencies while preserving the
   React 18 declarative application and mobile browser support. This is security
   maintenance, not a router architecture rewrite. Run existing rendered
   journeys and the built frontend against the actual Rust API.
8. Keep the Capacitor 6 native project. Scope the patched tar dependency to its
   CLI, pin the CLI version and apply one explicit import compatibility patch
   during installation. Verify extraction of both real bundled templates.
   Remove the patch when a separately validated native-stack upgrade permits it.
   A second scoped override updates only the CLI's glob dependency beneath the
   existing rimraf API; test literal and glob-enabled cleanup on temporary paths.
9. Remove the unused PWA build dependency/import. The plugin was already
   disabled, so this changes neither the backend's network-only recovery worker
   nor the open offline cold-start requirement. Avoid retaining an unused
   vulnerable build dependency solely for a future implementation.
10. Make the retained Python duel's disconnect cleanup safe under cancellation.
    Remove the room member synchronously, then give only the awaited departure
    and presence notifications a one-second `anyio.move_on_after(..., shield=True)`
    scope. Propagate the original cancellation after finalization. Pin
    `anyio==4.16.0` directly because this module now imports it; the version
    already resolved with the patched HTTP stack is unchanged. Keep the existing
    tests and add deterministic cancelled-disconnect and stalled-peer cases.
    Verbose pytest output, a 30-second blocked-stack diagnostic and a 120-second
    suite deadline (forced termination after another 10 seconds) make a future
    hang visible and fail the gate. These controls do not substitute for a
    passing regression run.

## Alternatives and trade-offs

| Alternative | Reason not chosen |
|---|---|
| Copy the original package over current main | Removes newer coverage and restores obsolete seed/API assumptions. |
| Ignore audit findings or downgrade the gate until it is green | Hides a known dependency risk and does not implement the requested repair. |
| Restore legacy unbound Rust submissions for parity | Recreates the integrity defect resolved by ADR-007. |
| Upgrade the complete Capacitor/Android stack during CI maintenance | Requires a separate Gradle/SDK and physical-device acceptance matrix. |
| Force tar 8 beneath the old CLI without an adapter | The changed CommonJS default export breaks template extraction. |
| Add automatic deployment or production database access to CI | Conflicts with the existing manual, backed-up release process. |
| Shield the entire WebSocket session or suppress cancellation | Prevents prompt teardown; only final notifications need a bounded opportunity to complete. |
| Skip the hanging duel test or extend the CI deadline indefinitely | Hides a reproducible cleanup defect and leaves the regression gate unreliable. |

The CLI patch creates a small maintenance obligation: its exact package version
is pinned, installation fails if application fails, and extraction tests must
remain. Advisory feeds and mutable base-image tags can change future results;
the workflow is a repeatable validation process, not a claim of bit-for-bit
build reproducibility or absence of all security risks.

The duel cleanup budget is deliberate: a peer that cannot receive within one
second may miss the final display notification, but cannot hold shutdown open
indefinitely. The synchronous room removal remains effective, and cancellation
still propagates. This follows AnyIO's guidance on
[shielding and finalization](https://anyio.readthedocs.io/en/stable/cancellation.html).
The narrow fix does not change scoring, persisted challenge results or the
Rust production duel protocol. Both deterministic regressions fail against the
original cleanup (2 failed in 0.96 seconds) and pass with the repair (2 passed
in 0.88 seconds). All 21 Python tests pass locally in 2.83 seconds on Python
3.12.16 using the workflow's bounded pytest command. PR #5 subsequently merged;
all **11 hosted jobs** passed for main commit
`291453e016211f51b23cf7406915592e87cc322a` in
[run 49111491652](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652),
including Python regressions and the aggregate required check. The earlier
blocked run remains historical evidence of the defect.

## Evidence and release limits

See [CI implementation](../../05-testing/RUST_CI_IMPLEMENTATION.md),
[executed tests](../../05-testing/TEST_RESULTS.md),
[dependency register](../../04-development/DEPENDENCY_REGISTER.md), and
[v10 release checkpoint](../../06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

No production question-bank synchronization, new-volume seeding, challenge
snapshot policy, offline cold-start support, 3D mascot change or physical-device
acceptance is introduced here. The earlier Fly Machines API access interruption
was resolved before the completed v10 release. PR #5's later dependency image
from `291453e0` was deployed as **Fly v11**, retaining the existing Machine and volume.
The [v11 release record](../../06-deployment/RELEASE_2026-12-13_CI_SECURITY.md)
tracks its separate production data and live acceptance status. The Python
repairs remain parity/rollback coverage; the deployed backend is still Rust.
