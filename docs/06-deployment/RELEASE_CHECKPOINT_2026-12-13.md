# December 13 repair release checkpoint

**Status: repairs merged, tested image uploaded and verified; production rollout blocked.**

The owner authorized merging and applying the repairs to the live site. That
authorization remains valid. The correct Fly.io account has been authenticated
and target-app access was verified. A new sign-in or another deployment approval
is not the missing step.

The workspace later blocked network access to `https://api.machines.dev:443`
during the temporary maintenance-helper transfer. Only 85 of 104 chunks were
confirmed. The helper was not assembled, marked ready or executed. **No new
production database backup, database migration, repair deployment or post-release
acceptance has occurred.** Partial files exist only in the transfer's private
temporary directory; they are not a recoverable database backup.

## Completed and evidenced

- [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4) merged as
  `6e0817920f2b367bcde05e7a15cf7a4f5a589564`.
- Release artifact source: `8fe1064302f3d73d38a2dc3660382afed07776da`.
  Application and Dockerfile code remain unchanged from the previously tested
  `0ce4cf24ef45331ad5b3a90362a9cc3c1fd30786`; subsequent changes recorded the
  release and added the CI image export.
- [CI run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581)
  passed all five jobs: Rust, frontend, production Rust image, Python smoke and
  secret scan. The image export ran only after the actual-container verifier
  passed, and saved the same frozen engine image ID used by that verifier.
- Artifact `16672812577`, named
  `kwizbox-rust-image-8fe1064302f3d73d38a2dc3660382afed07776da-1`, was downloaded.
  Its 39,870,649-byte ZIP matched GitHub's SHA-256:
  `fd3ff881e5230ad7c90bed5f7985bcb0ac2bd59bfd6eba593ba478d1463b865e`.
  All four internal checksum entries and the source-commit file matched.
- Independent local verification checked all 15 content-addressed blobs and
  descriptor sizes against the archive's referenced digests and lengths. It
  also matched the Linux/amd64 platform, raw runtime configuration and all nine
  decompressed layer digests against Docker inspection. Full
  `crane validate --tarball image.tar` passed without `--fast`.
- The verified OCI layout was pushed to the existing Fly registry repository.
  Reading the index, runtime manifest and raw config back by immutable references
  confirmed byte-for-byte equality with the verified archive. The push finished
  at 12:01:47 UTC on December 13. No Fly credential was sent to GitHub.

### Verified image identities

| Object | SHA-256 |
|---|---|
| Tested and uploaded OCI index | `5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28` |
| Linux/amd64 runtime manifest | `9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca` |
| Raw runtime config | `106b160b0ee4e653a581bcc24ff3ed96900aa6e065cae00fc6291f11c71f03a6` |

Immutable deployment candidate:

```text
registry.fly.io/kwizbox-gh@sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28
```

The tested engine ID identifies an OCI index, not the raw config. The index also
contains a BuildKit attestation. Its archived content hash and subject relation
were checked; no cryptographic attestation signature verification is claimed.
The GitHub artifact has three-day retention. The uploaded Fly image is already
available independently of that artifact's download window.

## Last observed production baseline

| Item | Captured value |
|---|---|
| App | `kwizbox-gh` |
| Release | v9 |
| Existing Machine | `867653ce026d28`, `jnb`, one shared CPU, 512 MB |
| Persistent volume | `vol_vp20l98md2w9mqw4`, `kwizbox_data`, mounted at `/data` |
| Database | `/data/trivia.db`, nonempty, 3,047,424 bytes at preflight |
| Serving image digest / paired rollback candidate | `sha256:d1e5ddef6ff86b135873c73c90e849188747e99b03c902dec6e43d9f3e4d53a6` |

These are captured preflight observations, not a fresh status after the network
block. This work has not changed the serving image, production database, billing
or account configuration. Read-only management checks established ABI compatibility
and available volume space; they did not establish database integrity or recovery.

## Resume gates

1. Restore an authorized execution path to Fly's management API. Respect the
   workspace network policy; do not tunnel or proxy around its denial. The
   plugin search did not return a relevant Fly.io integration. Native Fly
   BuildKit had separately failed with HTTP 502. Depot was rejected by automatic
   approval review because it would disclose the build context to an additional
   provider; do not enable it as a workaround.
2. Re-read the current app, Machine, image, volume and repository head. Confirm
   that the candidate still matches the intended release and reconcile any
   intervening deployment or source change.
3. Inspect the incomplete helper transfer before resuming it. A chunk whose
   response was interrupted may exist remotely; verify its length and digest
   before proceeding. Verify the full helper before execution. The reviewed
   helper's SHA-256 is
   `fd6cf0940c348a5d5a6f09adb9779e1e64ca6e3404a3e2bbf74037c73b6e55fb`.
4. Use the read-only source URL `sqlite:////data/trivia.db?mode=ro` for integrity
   and orphan checks, then create a distinct SQLite-consistent backup with
   `VACUUM INTO` through the reviewed maintenance helper. Never copy only the
   live main DB file while WAL writes may be active. The proposed name
   `/data/kwizbox-predeploy-20261213-8fe10643.db` has **not** been created by this
   workflow; check its presence before attempting a write.
5. Verify the completed backup, record its size/hash and table counts, download
   it privately, and rehearse restoration into a new destination. Compare the
   complete schema and rows and verify integrity and foreign keys. Keep the
   authoritative backup unchanged. The synthetic legacy rehearsal is useful
   evidence but does not replace this production recovery check.
6. Deploy the verified immutable image using **`fly-rust.toml`**, preserving the
   existing single Machine and volume. The command below is prepared and **has
   not been run**. Run it only after the preceding gates pass.

```bash
flyctl deploy \
  --app kwizbox-gh \
  --config fly-rust.toml \
  --image registry.fly.io/kwizbox-gh@sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28 \
  --strategy immediate \
  --ha=false \
  --update-only \
  --only-machines 867653ce026d28
```

7. Record the actual release number and image digest. Verify `/health`, `/ready`,
   direct SPA routes, emitted assets/CSP, public leaderboards, the new additive
   attempt schema and preserved existing records. Exercise legitimate gameplay,
   result display, progress and logout on the public site. Distinguish these
   live observations from the already passing isolated tests.
8. Update this checkpoint, status, handoff, bug tracker and test evidence with
   the actual production outcome. Only then describe the repairs as deployed.

The previous matching frontend/backend image is
`registry.fly.io/kwizbox-gh@sha256:d1e5ddef6ff86b135873c73c90e849188747e99b03c902dec6e43d9f3e4d53a6`.
If rollback becomes necessary, preserve the current database and reconcile newer
user writes before any data restore. The additive attempt table alone does not
justify overwriting the database with an older copy.

## Remaining product limits

BUG-035 (web offline cold-start/app-shell caching) remains open. Physical
Android/iOS acceptance has not been completed. Current-key challenge grading,
historical pre-cutover packs and future attempt-retention policy retain the
boundaries documented in
[ADR-007](../07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md).
After the coordinated deployment, an already open older client must fully
reload and start a new quiz.
