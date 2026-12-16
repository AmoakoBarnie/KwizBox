# December 13 repair release — deployed and verified

> **Historical v10 record.** The subsequent current release is
> [v11](RELEASE_2026-12-13_CI_SECURITY.md); the completed evidence below is retained.

**KwizBox release v10 was deployed to <https://kwizbox-gh.fly.dev/>.** The coordinated
frontend/Rust repair release was deployed on December 13, 2026. Fly recorded the
release as complete and its health check passing at **12:14:18 UTC**. Public
HTTP acceptance and a live guest browser journey subsequently passed.

## Release identity

| Item | Verified value |
|---|---|
| Source of the deployed artifact | `8fe1064302f3d73d38a2dc3660382afed07776da` |
| Repair merge | [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4), merge `6e0817920f2b367bcde05e7a15cf7a4f5a589564` |
| Tested/uploaded OCI index | `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28` |
| Actual serving Linux/amd64 manifest | `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca` |
| Runtime config | `sha256:106b160b0ee4e653a581bcc24ff3ed96900aa6e065cae00fc6291f11c71f03a6` |
| Fly release | v10, complete |
| Machine | Existing `867653ce026d28`, `jnb`, one shared CPU, 512 MB |
| Volume | Existing `vol_vp20l98md2w9mqw4`, `kwizbox_data`, mounted at `/data` |
| Deployment configuration | `fly-rust.toml`, immediate strategy, one existing Machine |

Fly resolved the supplied OCI index to its Linux/amd64 child. The serving
manifest above is the exact child verified inside the tested index; the two
digests identify different objects in the same verified image. They are not
interchangeable labels for one manifest.

All five jobs passed for the artifact source in
[run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581).
The later documentation-only head `0cbcef28` also passed all five jobs in
[run 49107432474](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49107432474).
Application and Dockerfile code did not change between these heads.

## Image verification and deployment

CI tested the actual container, froze its engine image ID and exported that same
image only after success. Downloaded artifact `16672812577` was 39,870,649 bytes;
its ZIP SHA-256 matched GitHub metadata:
`fd3ff881e5230ad7c90bed5f7985bcb0ac2bd59bfd6eba593ba478d1463b865e`.
All internal checksum entries and the source-commit file matched.

Independent verification checked all 15 content-addressed blobs against their
referenced hashes and sizes. The Linux/amd64 platform, runtime configuration and
all nine decompressed layer digests matched Docker inspection. Full
`crane validate --tarball image.tar` passed without `--fast`. The original OCI
layout was pushed to the existing Fly registry; immutable index, runtime
manifest and raw config read-back matched the archive byte-for-byte.

After deployment, the actual Machine's executable bytes also matched the image:

| File | Bytes | SHA-256 |
|---|---:|---|
| `/app/kwizbox-backend` | 12,753,096 | `b22dc032db400fd58e1df6db19fa61886721e837af9a4727e255548177f08ce6` |
| `/app/kwizbox-db-maintenance` | 5,837,424 | `a43f17a58997b84ddec6bc80c023b5a4b754e634b247a983fbffe02caffa9929` |

The completed deployment command was:

```bash
flyctl deploy \
  --app kwizbox-gh \
  --config fly-rust.toml \
  --image registry.fly.io/kwizbox-gh@sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28 \
  --strategy immediate \
  --ha=false \
  --update-only \
  --only-machines 867653ce026d28 \
  --depot=false
```

It exited 0, updated the existing Machine and released its deployment lease.
The CLI could not reach a direct public DNS resolver, so it skipped that DNS
probe. Subsequent HTTPS checks and the browser journey reached the public app
successfully; the skipped resolver check is not represented as a pass.

## Backup and data preservation

Before deployment, a reviewed helper checked the live database through a
read-only connection. Integrity, foreign-key checks and logical orphan checks
passed. SQLite `VACUUM INTO` created a distinct consistent backup; no raw copy of
the active WAL database was used.

| Snapshot | Persistent path | Bytes | SHA-256 |
|---|---|---:|---|
| Before deployment | `/data/kwizbox-predeploy-20261213-8fe10643.db` | 3,051,520 | `e6f7379423ffa8fab812a47d6f1e741eaf1f614242bf8d9b24c482c215cfa713` |
| After deployment, before browser gameplay | `/data/kwizbox-postdeploy-20261213-8fe10643.db` | 3,072,000 | `92e427f7c991214b34de701367796d51396d223ad95c0c47bc355517ee8615a4` |

Each snapshot was verified through a separate disposable copy, downloaded
privately and checked against its remote hash. The authoritative snapshots
remained unchanged. This separation matters: a new `VACUUM INTO` file starts
in DELETE journal mode, but the helper requests WAL on connection. Verifying
that fresh file directly with `mode=ro` can fail; initializing WAL only on the
disposable verification copy preserves the authoritative backup.

The pre-deployment snapshot was restored locally into a new file using SQLite's
backup API. Integrity, foreign keys, complete schema and every row matched.
The original backup's bytes remained unchanged.

The independent before/after comparison then verified:

- All **13 existing application tables** retained every row and value.
- All **49 pre-existing schema objects** were unchanged.
- Exactly **five reviewed schema objects** were added for `quiz_attempts` and
  its indexes; no synthetic SQLx migration ledger appeared.
- Both snapshots passed integrity checks with zero foreign-key violations.
- The recorded file hashes were preserved throughout inspection.

This comparison includes the original **41 users, 7,890 questions and 68 quiz
sessions**, as well as progress, challenge, admin and settings records. It was
completed against snapshots taken before the separate browser acceptance test.
The new attempts table contained zero rows at that snapshot boundary.

## Public acceptance

The bounded public GET check passed **15/15** at **12:16:21 UTC**:

- `/health` and `/ready`.
- `/`, `/quiz`, `/profile`, `/leaderboard` and `/admin` as SPA pages.
- Main JavaScript/CSS and lazy Mascot3D JavaScript/CSS, with byte hashes matching
  the deployed image.
- Player and school leaderboard endpoints under both `/quiz` and `/api/quiz`.

Responses matched expected MIME types, security/cache headers, the image's HTML
with its timestamp and recovery-script injection, and the exact recovery CSP
hash. Player boards returned two public records; school boards were valid empty
arrays, so no nonempty school-row sample is claimed. No player identities were
saved in the evidence reports.

A live Chrome journey then used one clearly marked QA guest:

1. Homepage and guest entry worked while 3D was unavailable; Profile explicitly
   displayed the usable 2D fallback.
2. B4 Mathematics / Algebraic Expressions / General returned nine available
   questions. All nine were answered through the real UI; feedback and
   progression worked, and the timer froze on selection.
3. Summary showed **297 points, 9/9 correct, 100% accuracy and best answer
   streak 9**. Its per-answer points summed to 297.
4. Share Result showed the same score/streak and its Close button worked.
5. Reloading Summary preserved the result. Profile showed 297 points, nine
   questions and nine correct answers, without a doubled total.
6. The guest's signup action reached the registration form and its separate
   progress notice. Leaving the form preserved the guest; no registered
   account was created.
7. Logout completed. After reload and authentication settling, the page stayed
   signed out with the guest/login/signup controls and no logout control.

The QA guest and its one quiz result are retained. The test created no registered
leaderboard account and did not delete existing records. Registered-account
login, challenge races and deliberately lost responses were tested in isolated
CI, not fault-injected against production. Physical Android/iOS devices were
not tested in this release session.

## Earlier access interruptions — resolved

The initial wrong-account selection was resolved before target operations.
Native Fly BuildKit later failed at an HTTP/2 upgrade with HTTP 502. An optional
Depot build was rejected by automatic approval review because it would disclose
source to an additional provider; Depot was not used.

An earlier temporary helper transfer stopped after 85 of 104 confirmed chunks
when the workspace blocked the Machines API. It did not create a backup or
change the serving image. On the next authorized continuation, normal read-only
Fly status and Machines API probes succeeded. No network override, alternate
proxy or policy bypass was used. A new independent transfer completed, its full
helper hash matched, and the actual backup and release gates above then passed.
No Fly credential was uploaded to GitHub.

## Rollback and remaining work

The preceding v9 paired frontend/backend image is:

```text
registry.fly.io/kwizbox-gh@sha256:d1e5ddef6ff86b135873c73c90e849188747e99b03c902dec6e43d9f3e4d53a6
```

If rollback is needed, recheck current state and redeploy the matching image
using `fly-rust.toml`, the existing Machine/volume and `--rollback`. The attempt
table is additive. Preserve newer user writes; do not overwrite the database
with a pre-deployment snapshot merely because that table exists.

An already open older client must fully reload and start a new quiz after this
coordinated release. BUG-035 (web offline cold-start/app-shell caching) remains
open. Two minor wording issues observed during acceptance are tracked as
BUG-057 and BUG-058: the chooser's fixed 12-question wording for a smaller pool,
and the Settings page's JHS prefix on a B4 class. They did not prevent the tested
quiz, result, profile or logout flow. The question bank was preserved, not
content-synchronized or exhaustively re-audited. Physical-device acceptance and
the challenge/retention boundaries in
[ADR-007](../07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md)
remain separate work.
