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

## Alternatives and trade-offs

| Alternative | Reason not chosen |
|---|---|
| Copy the original package over current main | Removes newer coverage and restores obsolete seed/API assumptions. |
| Ignore audit findings or downgrade the gate until it is green | Hides a known dependency risk and does not implement the requested repair. |
| Restore legacy unbound Rust submissions for parity | Recreates the integrity defect resolved by ADR-007. |
| Upgrade the complete Capacitor/Android stack during CI maintenance | Requires a separate Gradle/SDK and physical-device acceptance matrix. |
| Force tar 8 beneath the old CLI without an adapter | The changed CommonJS default export breaks template extraction. |
| Add automatic deployment or production database access to CI | Conflicts with the existing manual, backed-up release process. |

The CLI patch creates a small maintenance obligation: its exact package version
is pinned, installation fails if application fails, and extraction tests must
remain. Advisory feeds and mutable base-image tags can change future results;
the workflow is a repeatable validation process, not a claim of bit-for-bit
build reproducibility or absence of all security risks.

## Evidence and release limits

See [CI implementation](../../05-testing/RUST_CI_IMPLEMENTATION.md),
[executed tests](../../05-testing/TEST_RESULTS.md),
[dependency register](../../04-development/DEPENDENCY_REGISTER.md), and
[release checkpoint](../../06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

No production question-bank synchronization, new-volume seeding, challenge
snapshot policy, offline cold-start support or physical-device acceptance is
introduced here. The earlier Fly Machines API access interruption was resolved
before the completed v10 release. PR #5 remains a separate source and CI change;
deploying its dependency updates requires a subsequent release with its own
production backup and acceptance evidence.
