# ADR-002: Working repository on the NTFS FILES drive

- **Date:** 2026-11-10
- **Status:** Accepted

## 1. Context

The new project home had to be chosen. The owner created `/media/stephen/FILES/My Projects/KwizBox`, on an NTFS internal data drive with 432 GB and 173 GB free, mounted through FUSE. The orchestrator recommended the NVMe home partition, with 37 GB free and ext4, for the working repo and FILES as the backup target. The reason was performance on many-small-file operations.

## 2. Requirements

The owner's preference for the FILES drive location. Capacity headroom. One visible project home. An acceptable developer experience.

## 3. Options considered

1. NVMe working repo plus FILES backups (the orchestrator's recommendation).
2. Everything on the FILES drive at the owner-chosen path (chosen by the owner).

## 4. Advantages and disadvantages of option 2

Option 2 matches the owner's mental model: the project lives there. There is 173 GB of headroom, one location to think about, and it survives OS reinstalls better than the home partition in this setup.

The disadvantages are real. NTFS through FUSE is slower for `npm ci`, venv creation and git object walks. Unix permission bits and exec-bit semantics differ, which `core.fileMode=false` mitigates. Symlink support is weaker, though the tree was verified symlink-free. Some tools misbehave on FUSE mounts.

## 5. Security implications

Minor. File permission enforcement is weaker on NTFS. The compensation is to keep secrets out of shared directories and rely on Git and CI secret scanning with gitleaks, the same as before.

## 6. Performance implications

Dependency installs and some git operations are slower. App runtime and CI, which runs on GitHub-hosted runners, are unaffected. `core.untrackedCache=true` is set to speed up `git status`.

## 7. Cost implications

Time per fresh install runs from seconds to minutes. There is no monetary cost, and the capacity benefit is large.

## 8. Decision

The owner's choice stands. The working repository lives at `/media/stephen/FILES/My Projects/KwizBox`, with these mitigations: `core.fileMode=false`, `core.untrackedCache=true`, venv and node_modules regenerated rather than copied, and a symlink-free tree verified.

## 9. Justification

The owner's location preference is legitimate. It rests on capacity, organization and reinstall resilience. The performance penalty is tolerable for a project this size, and the mitigations address the correctness risks.

## 10. Trade-offs accepted

Slower installs, weaker Unix permission semantics, and occasional tool quirks on FUSE mounts.

## 11. Consequences

Documentation has to warn contributors about regenerating environments. Backups, such as git bundles, should target a different physical location than the repo itself, for example a separate FILES subfolder, with GitHub as the off-machine copy.

## 12. Reversibility

High. `git clone` to any other location plus a copy of the gitignored essentials (trivia.db and .env) reproduces the repo elsewhere in minutes. The procedure is in `BACKUP_AND_RECOVERY.md`.

## 13. Review conditions

Revisit if dependency installs become a daily pain (more than 5 to 10 minutes routinely), if git operations corrupt or misbehave on NTFS, or if a contributor workflow needs true Unix permissions. Moving later is cheap and documented.