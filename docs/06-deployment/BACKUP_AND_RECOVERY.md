# BACKUP_AND_RECOVERY.md

> Part of `docs/06-deployment/`. What must never be lost, and how to restore it.
> This is the most important operational document in this repo.

## What must never be lost

| Asset | Location | Why |
|---|---|---|
| Live production data | `/data/trivia.db` on Fly volume `kwizbox_data` (app `kwizbox-gh`) | Users, sessions, progress, audit logs, and the stored question bank. Volume snapshots are the first line of recovery. |
| Question bank and live dev data | `backend/trivia.db` (gitignored) | Hand-crafted over months. Not in GitHub. |
| Git history | local repo plus `github.com/AmoakoBarnie/KwizBox` | The only remote copy of the project. |
| Secrets | `backend/.env`, `frontend/.env`, Fly and GitHub secret stores | Cannot be recovered if lost. They must be rotated. |
| Android signing keystore | to be created in M3, not yet on disk | Losing it permanently breaks Play Store updates. |
| 3D mascot source library | `models/` (tracked in git, safe) | Regenerable only with great effort. |

## Historical backup state (2026-11-14)

- Production volume: Fly scheduled snapshots are enabled for `kwizbox_data` with 5 retained. Create a manual snapshot before any risky operation: `flyctl volumes snapshots create <volume-id> --app kwizbox-gh`.
- Production logical copy: there is no automated off-platform export yet. Use the current Rust procedure below for new backups.
- Remote: GitHub has all pushed history after the post-purge rewrite on 2026-11-10. See SECURITY_ARCHITECTURE.md. Gitignored files are not in GitHub.
- Frozen snapshot: `~/Desktop/KwizBoz Andriod`, a complete pre-relocation copy including `trivia.db`, `.env` files, venv, and node_modules. Treat it as a one-time safety net, because it will age. It also contains the pre-purge Git history with the DB backups, so keep it private and never republish it.
- Pre-purge history bundle, which contains the sensitive files by design, so keep it off the repo and never upload it: `/media/stephen/FILES/KwizBox-pre-purge-20261110.bundle`. It is 85 MB with md5 `7f9f31d5e242430fe10f0f6479f553cd` and holds the complete pre-rewrite history of all branches from 2026-11-10. The companion info file is `KwizBox-prepurge-info-20261110.txt`, with pre-purge SHAs, purge scope, and the exposed-secret record for the GitHub Support request.

## Backup procedures

### A. Before any migration, seed, or destructive script (mandatory)

Follow the [Rust backup and restore runbook](RUST_CUTOVER_RUNBOOK.md) for Fly. The current image includes `/app/kwizbox-db-maintenance`. Do not assume Python is installed in that image.

For local work, confirm the database path exists and points to the intended file. Use the helper's `backup` command with a new destination outside the checkout. Copying only a live SQLite file can miss committed writes in its WAL.

For both environments, record SHA-256, keep the original snapshot private, restore to a separate file and check integrity, foreign keys, schema and row counts. Rehearse on a disposable copy so opening it in WAL mode cannot modify the authoritative backup.

### B. Git bundle (whole-repo single-file backup, good for offline drives)

```bash
cd "/media/stephen/FILES/My Projects/KwizBox"
git bundle create "/media/stephen/FILES/KwizBox-backups/kwizbox-$(date +%Y%m%d).bundle" --all
```

To restore, clone the bundle: `git clone kwizbox-YYYYMMDD.bundle KwizBox`. That gives full history. Re-copy `trivia.db` and the `.env` files, because bundles do not contain ignored files.

### C. Push to GitHub (the primary off-machine backup)

```bash
git push origin main          # plus feature branches as needed
```

Everything tracked is then safe off-machine. That is why pushing the outstanding commits matters.

## Recovery procedures

| Scenario | Recovery |
|---|---|
| Production `trivia.db` corrupted or deleted | Stop writes, preserve the current volume and verify a separate restore. Obtain owner approval for the recovery point and potential loss of newer writes before replacement. Rust initializes an empty schema without seeding questions or administrators. |
| Local `trivia.db` corrupted or deleted | Restore the latest `trivia.db.bak_*`, or the frozen snapshot's copy. Verify the question count. |
| Repo lost | `git clone git@github.com:AmoakoBarnie/KwizBox.git`, then copy `trivia.db` and the `.env` files back and rebuild venv and node_modules. |
| JWT secret lost | Rotate by setting a new `JWT_SECRET`. All tokens invalidate, so users log in again. Document it in CHANGELOG. |
| Bad Fly release | Use `flyctl releases` and redeploy the previous image. The volume is unaffected. |
| Bad commit on main | `git revert <sha>`. Never force-push shared history. |
| Play Store keystore lost (post-M4) | Use Play App Signing plus the upload-key reset procedure. |

## Recommended improvements

1. Add an automated daily logical SQLite export from the Fly Machine to off-platform storage. Volume snapshots are not a substitute for an off-site copy.
2. Run a monthly `git bundle` to `/media/stephen/FILES/KwizBox-backups/`.
3. Keep the frozen snapshot for 90 days, then make an archive decision with the owner.
