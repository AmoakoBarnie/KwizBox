# SECURITY_ARCHITECTURE.md

Part of `docs/02-architecture/`. As-built security controls, checked on 2026-11-10 from code and commit history, with gaps and a review protocol. The guidance baseline is OWASP Top 10 and ASVS, Ghana's Data Protection Act, 2012 (Act 843) for personal data, and GDPR-K practices as a reference for minors.

## Threat model in one paragraph

A public, internet-facing API serves minors on low-end devices. Identities are JWT-based, with a low-friction guest mode. The live database holds nicknames, ages, genders, school codes, IPs, and play history. An admin tier can manage users and content. The question bank must not leak answers before submission, or the integrity of any competition is gone.

## Controls implemented (verified)

| Control | Where | Evidence |
|---|---|---|
| Password hashing | `auth.py`, using passlib/bcrypt pinned to 4.0.1 | Code |
| JWT auth with a secret required from the environment and no default | `config.py` | Code and `.env.example` |
| Token expiry (30 days for players, 120 minutes for admins) | `config.py` | `.env.example` |
| No answer-key leak in packs | `routes/quiz.py`, with no `answer_index` or `explanation` in `QuestionOut` | Verified convention in `CLAUDE.md` |
| Rate limiting with slowapi | `rate_limit.py`, hardening commit `d17a252` | Commit and `requirements.txt` |
| Security headers | Middleware | Hardening commit `d17a252`, with a CI smoke test |
| Cookie-based auth as an option beyond localStorage JWT | Auth routes | `d17a252` |
| CORS allow-list through the `ALLOWED_ORIGINS` environment variable | `main.py` | Code and the roadmap item "CORS finalization" |
| Admin separation with roles and permission sets | `ROLE_PERMISSIONS` in `models.py` | Code |
| Admin audit log | `audit_logs` table and `/admin/audit` | Code |
| Secret scanning in CI (gitleaks) | `.github/workflows/ci.yml` | Workflow file |
| Disabled-login guard | Hardening commits | The `d17a252` group |
| Cleartext traffic disabled for Android | Capacitor config | The `d17a252` group |
| Credentials sanitized in historical backup files | Roadmap marked done in 2026 | `roadmap.md` |
| Policy pages (Privacy, Terms, and Cookie) | `frontend/src/pages/` plus `policy-check.mjs` and `policy-facts.mjs` tests | Files exist |
| Proxy headers middleware | `main.py` | Commit history |

## Controls planned or in progress

- [ ] Finish CORS for the deployed origin, removing localhost entries. This was part of M2.
- [ ] Finish the REMEDIATION_PLAN P1 and P2 items. See `REMEDIATION_PLAN.md` and `HARDENING_LOG.md`. Most P0 items shipped: the answer-key leak is closed, the disabled-login guard is in, cleartext config is fixed, and credentials were rotated.
- [ ] Keep production secrets in the Fly.io secret store. This was part of M2.
- [ ] Add automated `trivia.db` backups before migrations, following the M1 procedure.

## Known accepted risks (documented, not ignored)

1. **JWT in localStorage, the legacy path.** An XSS attack could expose a 30-day token. Cookie auth with httpOnly was added in `d17a252`. Moving the client fully to cookie-only is still a P1/P2 item.
2. **Password reset is retired.** The security-question flow was weak. Users must change their password while logged in. Account recovery is a product gap, tracked in the bug tracker.
3. **Guest mode has an abuse surface.** Anyone can create a guest without a nickname. Rate limiting is the primary control. Guests are excluded from leaderboards and can be purged.
4. **SQLite on a single host, until M1.** File-level access control is the boundary. Keep the file out of any web-served path and out of Git.

## Child-data handling rules (this project's policy)

- Sign-up collects a nickname, class level, optional school code, age and sex, and a password (hashed). Guests provide only a nickname and class level.
- Minimize data. Email and phone are not required. The columns exist but are optional; review whether to collect them at all.
- Never expose age, sex, or IP on leaderboards or public endpoints. Restrict them in admin views.
- Policy pages must stay reachable and truthful. `policy-check.mjs` and `policy-facts.mjs` automate that check.
- Any new endpoint that touches user data needs a security review stage (AGENTS.md section 7) before merge.

## Secret management

- Real values belong only in `.env` (gitignored) or a platform secret store: GitHub Secrets for CI and Fly secrets for deployment.
- Templates are `backend/.env.example` and `frontend/.env.example`.
- Never paste connection strings, JWT secrets, or admin passwords into documents, chats, or commits. The Supabase URI expected in M1 is a secret: provide it through a secure channel and store it only in `backend/.env`.

## Incident-response basics

1. Rotate the leaked secret. Rotating `JWT_SECRET` invalidates all tokens. Also rotate the database password and the Fly token from the dashboard.
2. If a commit is implicated, run `git log -p` and a gitleaks history scan.
3. Record the incident in `docs/07-project-history/LESSONS_LEARNED.md` and, if it was architectural, write an ADR.

---

## Remediation: tracked database backups and a leaked JWT secret (BUG-007), executed 2026-11-10

Status: EXECUTED. The owner approved it on 2026-11-10 with the instruction to remove the password from public view. A full history purge used `git-filter-repo`, all branches were force-pushed, and the live `JWT_SECRET` was rotated. The scope grew beyond the original finding during pre-flight verification. See the execution record at the end of this section.

### Finding

`backend/trivia.db.bak_20260819_081244` was tracked in Git and public on GitHub, in pushed history. A direct query on 2026-11-10 verified its contents:

- 669 questions and 64 quiz sessions.
- 22 users: 19 registered (nicknames, bcrypt password hashes, class levels, school codes, play stats, and one security-answer hash) plus 3 guests.
- No emails, phone numbers, or full names. The columns exist but are empty. The file predates the `age` and `gender` columns.

### Risk assessment

Low to medium. Bcrypt hashes are expensive to crack, identifiers are pseudonymous nicknames, there is no contact PII, and the snapshot is about three months old. It is not an emergency. But this app serves children, and password hashes plus school codes should not be publicly downloadable.

### Options considered

| Option | Description | Assessment |
|---|---|---|
| A | Accept and monitor | Zero cost, permanent exposure. Not recommended. |
| B | Remove the file from the current tree only (`git rm`) | The file leaves HEAD but remains in history. Cosmetic. |
| C | Full history purge plus credential rotation | Recommended. Steps below. |
| D | Option C plus notify affected users | Not feasible directly, because no contact data exists. An in-app notice is possible later if judged necessary. |

### Option C, execution steps (on approval)

1. Safety first: create a full backup of all refs outside the repo with `git bundle create <external-path>/kwizbox-pre-purge.bundle --all`. See `BACKUP_AND_RECOVERY.md`.
2. Run `git rm backend/trivia.db.bak_20260819_081244` to remove it from tracking. The working-tree file can stay.
3. Install `git-filter-repo`, then run `git filter-repo --path backend/trivia.db.bak_20260819_081244 --invert-paths`. This rewrites every branch and tag to drop the file from all history.
4. Re-add the remote, then force-push all branches and tags in one coordinated window: `git push --force --all` and `git push --force --tags`. This is destructive and needs explicit owner approval (AGENTS.md section 9). No one should clone during the window.
5. Verify on GitHub that `git log --all -- backend/trivia.db.bak_20260819_081244` is empty. The repo had 0 forks, verified on 2026-11-10, so exposure was limited to public clones and caches. Contact GitHub Support to clear cached views if desired.
6. Rotate defenses in depth: `JWT_SECRET` (invalidates all tokens; users simply log in again), the admin password, and database credentials once created (M1). The 19 user password hashes stay bcrypt-protected. A forced password reset would need app work, so defer it to M5 hardening.

### Prevention, already done on 2026-11-10

- `.gitignore` now excludes `backend/trivia.db.bak_*`, so future snapshots cannot be committed by accident.
- The backup procedure requires recording a checksum, per `BACKUP_AND_RECOVERY.md`.

### Sequencing note

PR #2 was merged locally before any purge, so its commit (`3cc3ba7`) sits safely inside `main`'s history. The feature branch becomes disposable after the purge and push. Running the purge during the first authorized push window avoids a second force-push later.

### Execution record, 2026-11-10

Scope expansion found at pre-flight: a full-history scan (paths matching db, bak, and env patterns, plus all large blobs) revealed more than the one documented file. The final purge list, all in pushed and public history:

| Path | What was exposed |
|---|---|
| `backend/trivia.db.bak_20260819_081244` | 22 users (19 bcrypt hashes) plus 4 admin password hashes and school codes |
| `_backup/backend/trivia.db` | 1 user hash plus 4 admin hashes, 1,701 audit rows, and 7 school codes |
| `_backup/backend/trivia.db.bak_20260819_081244` | A duplicate of the first file |
| `backend_deploy.tar.gz` (50 MB) | Contained the live `backend/.env` with the `JWT_SECRET`, byte-identical to the live secret. It was committed on 2026-10-08. gitleaks did not catch it because it is a compressed binary, so the scan had passed clean |
| `trivia.db` (repo root) | An empty file, for hygiene |

The env-file audit found that every other `.env*` in history is a template or contains only `VITE_API_URL` values (public URLs). No text blob in history contains the JWT secret; only the tarball did.

Steps executed, per the Option C plan and with owner approval:

1. Safety bundle first: `KwizBox-pre-purge-20261110.bundle` (85 MB, md5 `7f9f31d5e242430fe10f0f6479f553cd`, complete history), kept off-repo at `/media/stephen/FILES/`. Pre-purge SHAs and an exposed-secret record were saved to `KwizBox-prepurge-info-20261110.txt` in the same location.
2. Created local branches for all 6 remote branches so the rewrite covered every public branch.
3. Ran `git filter-repo --force --sensitive-data-removal --replace-refs delete-no-add --invert-paths --path <each of the 5 paths>` with version 2.47.0.
4. Force-pushed all branches in one window. New heads: `main` `5d906a1`, `feature/question-types-tf-image` `2d7fd7b`, `flyio-new-files` `d29729a`, `gh-pages` `4ee8059` (unchanged, because its lineage never contained the purged paths), `manus/add-180-questions-546-725` `d23a339`, and `mascot-3d-and-models` `1d61b55`.
5. Verified that no commit on any branch touches a purged path, with both local `git log --all` and the GitHub API. The three sensitive blobs are unreachable. 63 commits were preserved (62 plus the Fly Deploy deletion commit).
6. Rotated `JWT_SECRET` in the live, gitignored `backend/.env`. The old value had been public since about 2026-10-08. Rotation invalidates anything an attacker could have forged with it. There was no user impact because the backend was not deployed.

Known residue on the GitHub side, requiring owner action:

- `refs/pull/1/head` (`8ec1f3a`) is an immutable PR ref that still pins the old lineage. Both the database backup and the tarball remain downloadable at old SHAs (verified after the purge: raw HTTP 200 at `8c0dd77` for both files). `refs/pull/2/head` is clean, returning 404 on the purged paths.
- Remediation options: (a) contact GitHub Support to remove the PR ref or run garbage collection, using a draft message in `SESSION_HANDOFF.md` and the old SHAs in the off-repo info file; or (b) delete and recreate the repository, which is nuclear and loses PR records and Actions history.
- JWT residue is defanged by the rotation. The remaining residue risk is the bcrypt hashes, which are crack-resistant and have no contact PII attached.

Owner follow-ups: reset the 4 admin-account passwords in the live database, because their hashes were public and the live database may still use the same passwords. That needs the M1 runtime or a direct database edit. Decide on a support ticket versus recreating the repo. Optionally delete the failed Fly Deploy run from the Actions UI.

Note on commit SHAs in other documents: the rewrite changed every SHA from the first purged commit onward. Pre-purge SHAs quoted in older documents refer to the pre-rewrite history. The full old-to-new map is in `.git/filter-repo/commit-map`, which is local only and deliberately not published, and in the safety bundle.