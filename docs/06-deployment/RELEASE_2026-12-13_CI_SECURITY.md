# December 13 CI/security release — v11 deployed and verified

**KwizBox release v11 is live at <https://kwizbox-gh.fly.dev/>.** The owner
requested “Update live”. The tested main-branch image was deployed on
December 13, 2026; Fly recorded release v11 as complete and its health check
passing at **13:53:58.857 UTC**. Data preservation, public HTTP acceptance and
a fresh live guest browser journey subsequently passed.

The earlier [v10 release record](RELEASE_CHECKPOINT_2026-12-13.md) remains a
historical record of the gameplay repair rollout. V11 retains those repairs.

## What this release changes

[PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5) is merged as source
`291453e016211f51b23cf7406915592e87cc322a`. Its production-facing changes are
frontend dependency and build-security updates: React Router DOM 7.18.7,
Vite 6.4.6, the React build plugin 4.7.0 and Node 24 in the frontend image stage.
The locked install includes the reviewed Capacitor CLI dependency adapter.

The Rust application source, Cargo lockfile, migrations, database schema,
question content and Fly configuration are unchanged. Both Rust executable
hashes in the new image are identical to v10. This release introduces **no
schema migration or question-bank synchronization**.

The merged work also strengthens CI and repairs the retained Python
parity/rollback implementation. Those Python changes are not a switch of the
serving backend: production still runs Rust. Offline cold-start remains separate
in [draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6); this deployment
does not include that branch, new mascot application code or Android publication.

## Exact release identity

| Item | Verified value |
|---|---|
| Source | `291453e016211f51b23cf7406915592e87cc322a` |
| Exact-source CI | [49111491652](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652), all 11 jobs successful |
| Tested/uploaded OCI index | `sha256:bea3e48f6ed32e1e33c47de09dfa3c0c3eb39792ac4e89b46800cefcbe048637` |
| Serving Linux/amd64 manifest | `sha256:e1bea68f231eea7b619f410948b58b379d899a2ca7cd4777e72396489c2f7b92` |
| Runtime config | `sha256:882ab32dd416041761731dd7b336b2242ebbb2da6269f4df7f3a8526dc9ab02d` |
| Fly release | v11, complete; created at 13:53:39 UTC |
| Machine | Existing `867653ce026d28`, `jnb`, one shared CPU, 512 MB |
| Volume | Existing `vol_vp20l98md2w9mqw4`, `kwizbox_data`, mounted at `/data` |
| Previous serving image | `registry.fly.io/kwizbox-gh@sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca` (v10) |

Fly selected the verified Linux/amd64 child of the tested index. The index,
platform manifest and config digests describe distinct, linked objects.

All 11 exact-main CI jobs passed: frontend, Rust, actual production image,
Python smoke/regressions, Rust/Python differential, three dependency audits,
secret scan, workflow lint and the aggregate required check. The image job
verified populated synthetic legacy data and a separate empty SQLite schema.
This is not evidence that an empty volume contains the production question bank.

## Artifact and registry verification

Artifact **16675151622**, named
`kwizbox-rust-image-291453e016211f51b23cf7406915592e87cc322a-1`, was downloaded
from the successful exact-main run. Its **39,880,889-byte** ZIP matched GitHub's
SHA-256 `68bb3dc882708226b6c5c20d5a550265be84beb63b113cd5d9a0f9c158997fab`.
The ZIP hash identifies the archive, not the OCI image.

Verification passed for the five expected files, all four internal checksum
entries, source identity, all 15 content-addressed blobs and referenced sizes,
Linux/amd64 platform, runtime configuration, Docker compatibility view and all
nine decompressed layer digests. Full `crane validate --tarball image.tar`
passed. Attestation references and subjects were checked; signature verification
was not performed or claimed.

The exact tested index was pushed to the existing app's Fly registry. Read-back
of the immutable index, platform manifest and config matched the inspected
archive bytes. No rebuild, new image builder or production credential in GitHub
was needed.

| Runtime file | Bytes | SHA-256 in both v10 and v11 images |
|---|---:|---|
| `/app/kwizbox-backend` | 12,753,096 | `b22dc032db400fd58e1df6db19fa61886721e837af9a4727e255548177f08ce6` |
| `/app/kwizbox-db-maintenance` | 5,837,424 | `a43f17a58997b84ddec6bc80c023b5a4b754e634b247a983fbffe02caffa9929` |

The existing v10 Machine's executable hashes matched these values before the
rollout. After rollout, Fly's actual image reference matched the verified v11
platform manifest and the served frontend bytes matched the new image.

## Backup, restoration and preservation

The live source was inspected through a read-only connection. Integrity,
foreign-key and logical-orphan checks passed. SQLite `VACUUM INTO` produced a
new consistent snapshot; the active WAL database was not copied as a raw file.
Each snapshot was verified through a private disposable copy, downloaded in
bounded chunks and matched to its remote hash. The authoritative snapshot was
rehash-checked and left unchanged.

| Snapshot | Persistent path | Bytes |
|---|---|---:|
| Before deployment | `/data/kwizbox-predeploy-20261213T135107Z-291453e0-166f2faf.db` | 3,104,768 |
| After deployment, before browser QA | `/data/kwizbox-postdeploy-20261213T135433Z-291453e0-d780f4af.db` | 3,104,768 |

**Both snapshots have SHA-256**
`48e09822fc24349c11414ddbfbdfc5d1382304e546a91fd353b640fc9a542b05`.
They are byte-for-byte identical, as well as logically equal.

Before deploying, the original snapshot was restored locally to a new,
nonexistent destination with SQLite's backup API. All 14 application tables,
all 54 schema objects, row values, SQLite storage types and duplicate
multiplicities matched. Integrity and foreign-key checks passed; the original
snapshot's bytes and identity remained unchanged.

The independent before/after comparison passed the same full checks with
**zero added, changed or missing schema objects and zero changed rows**:

| Table | Before | After |
|---|---:|---:|
| `admin_users` | 1 | 1 |
| `audit_logs` | 3 | 3 |
| `challenge_sessions` | 5 | 5 |
| `challenges` | 5 | 5 |
| `leaderboard_periods` | 12 | 12 |
| `questions` | 7,890 | 7,890 |
| `quiz_attempts` | 3 | 3 |
| `quiz_sessions` | 71 | 71 |
| `school_codes` | 0 | 0 |
| `subject_progress` | 33 | 33 |
| `system_settings` | 3 | 3 |
| `topic_progress` | 173 | 173 |
| `user_question_seen` | 325 | 325 |
| `users` | 43 | 43 |

These counts precede the intentional new guest and quiz used for live browser
acceptance. Later legitimate activity must be preserved. Database files, account
records and credentials are not committed with this release evidence.

A new `VACUUM INTO` file starts in DELETE journal mode while the maintenance
helper requests WAL. Verification therefore initializes WAL only on a disposable
copy. The live source remains read-only and the authoritative backup remains
unchanged. The helper's own connection reports its foreign-key pragma separately
from the server, whose `ENABLE_FOREIGN_KEYS=true` configuration was retained.

## Deployment command and observed result

```bash
flyctl deploy \
  --app kwizbox-gh \
  --config fly-rust.toml \
  --image registry.fly.io/kwizbox-gh@sha256:bea3e48f6ed32e1e33c47de09dfa3c0c3eb39792ac4e89b46800cefcbe048637 \
  --strategy immediate \
  --ha=false \
  --update-only \
  --only-machines 867653ce026d28 \
  --depot=false
```

Immediately before rollout, the Machine, image and full configuration matched
the captured v10 baseline. The deploy command exited 0, updated the existing
Machine and released its lease. Fly reported v11 complete with a passing health
check. No additional Machine, replacement volume or secret rotation was made.

The CLI skipped its direct DNS-resolver check because the resolver was
inaccessible. Subsequent public HTTPS and browser checks reached the app
successfully; the skipped DNS probe itself is not counted as a pass.

## Public HTTP acceptance — 15/15 passed

The read-only acceptance report dated **13:54:34 UTC** passed all checks:

- Exact `/health` and `/ready` responses.
- `/`, `/quiz`, `/profile`, `/leaderboard` and `/admin` SPA pages.
- All four emitted bundles matched the image's exact hashes and byte lengths:
  `Mascot3D-1sJv2cLO.css`, `Mascot3D-D_3akAon.js`,
  `index-HQCIElVX.css`, `index-LNhzRrrP.js`.
- HTML matched the packaged build plus the documented recovery-script and
  cache-busting timestamp injection; MIME, cache, security headers and the exact
  recovery CSP hash matched.
- Both player/school leaderboards under `/quiz` and `/api/quiz`, at `limit=3`.
  Player responses had two valid rows; school responses were valid empty arrays.
  No nonempty school row was exercised live.

The checker sent no cookies or credentials, followed no redirects and performed
no write requests. It retained no player identities or response bodies.

## Live browser acceptance — passed

A fresh guest completed B4 → Mathematics → Algebraic Expressions → General in
cloud Chrome. All nine available questions were answered correctly, with working
feedback, progression, timer freeze on selection and timer reset for the next
question. Summary showed **297 points, 9/9 correct, 100% accuracy and best answer
streak 9**. The breakdown `20 + 22 + 25 + 30 + (5 × 40)` equals 297.

Sharing opened with matching values and Close worked. Reload preserved the
Summary. Guest signup navigation reached the form with the separate-progress
notice; Back retained the same guest without creating a registered account.
My Progress navigated to Profile with matching 297 points, nine questions and
nine correct answers. The page remained usable with its explicit 2D fallback
when this browser lacked 3D support. Logout completed and, after reload and
network idle, Play as Guest was present and Log out was absent.

One new QA guest and its quiz result remain. This check did not create a
registered account, test registered login, inject production faults, exploit
production routes or use physical Android/iOS hardware. Earlier isolated CI
coverage for those applicable scenarios remains separate evidence.

## Rollback and remaining scope

The captured paired v10 frontend/backend image is the rollback baseline above.
Use `fly-rust.toml`, the existing Machine and volume, and the reviewed immutable
v10 image if a code rollback becomes necessary. No schema rollback is needed
for this update. Do not overwrite newer user writes with an earlier database
snapshot; restoration requires a separately assessed recovery operation.

BUG-035 offline cold-start remains outside this deployed main commit. BUG-057
and BUG-058 remain the previously recorded minor chooser/class-label wording
follow-ups. Physical-device acceptance, whole-bank content synchronization and
new mascot behavior are separate work. This record establishes the bounded
release checks above, not that every possible defect has been eliminated.
