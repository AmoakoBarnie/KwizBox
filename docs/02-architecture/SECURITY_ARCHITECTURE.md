# Security architecture

Part of `docs/02-architecture/`. As-built security controls, verified on 2026-11-10
from code and commit history, with gaps and a review protocol. The guidance
baseline is the OWASP Top 10 and ASVS, Ghana's Data Protection Act, 2012 (Act 843)
for personal data, and GDPR-K practices as a reference for minors.

## Threat model in one paragraph

This is a public, internet-facing API serving minors on low-end devices. Identities
come from JWTs with a low-friction guest mode. The live database holds nicknames,
ages, genders, school codes, IPs and play history. An admin tier can manage users
and content. The question bank has to keep its answers hidden before submission,
because that is what makes the competition fair.

## Controls implemented (verified)

| Control | Where | Evidence |
|---|---|---|
| Password hashing | `auth.py`: passlib/bcrypt (pinned 4.0.1) | code |
| JWT auth, secret **required** from env (no default) | `config.py` | code + `.env.example` |
| Token expiry (30 d player / 120 min admin) | `config.py` | `.env.example` |
| Answer-key non-leak in packs | `routes/quiz.py` (no `answer_index`/`explanation` in `QuestionOut`) | CLAUDE.md verified convention |
| Rate limiting (slowapi) | `rate_limit.py`, hardening `d17a252` | commit + `requirements.txt` |
| Security headers | middleware | hardening `d17a252`, smoke test in CI |
| Cookie-based auth option (beyond localStorage JWT) | auth routes | `d17a252` |
| CORS allow-list via `ALLOWED_ORIGINS` env | `main.py` | code + roadmap item "CORS finalization" |
| Admin separation: roles + permission sets | `models.py` `ROLE_PERMISSIONS` | code |
| Admin audit log | `audit_logs` table + `/admin/audit` | code |
| Secret scanning in CI (gitleaks) | `.github/workflows/ci.yml` | workflow file |
| Disabled-login guard | hardening commits | `d17a252` group |
| Cleartext traffic disabled for Android | Capacitor config | `d17a252` group |
| Credentials sanitized in historical backup files | roadmap "Done" (2026) | roadmap.md |
| Policy pages (Privacy / Terms / Cookie) | `frontend/src/pages/` + `policy-check.mjs`, `policy-facts.mjs` tests | files exist |
| Proxy headers middleware | `main.py` | commit history |

## Controls planned / in progress

- [ ] CORS finalization for the deployed origin, including removing localhost
      entries. M2.
- [ ] The rest of the REMEDIATION_PLAN P1/P2 work. See `REMEDIATION_PLAN.md` and
      `HARDENING_LOG.md`. Most P0 items have shipped: the answer-key leak is
      closed, the disabled-login guard is in, cleartext config is fixed, and
      credentials were rotated.
- [ ] Production secrets in the Fly.io secret store. M2.
- [ ] Automated `trivia.db` backups before migrations. M1 procedure.

## Known accepted risks (documented, not ignored)

1. **JWT in localStorage** (legacy path) means XSS could expose a 30-day token.
   Cookie auth (httpOnly) was added in `d17a252`. Moving the whole client to
   cookie-only is still a P1/P2 item.
2. **Password reset retired.** The security-question flow was weak. Users must use
   password change while logged in, and account recovery is a product gap, noted
   in BUG_TRACKER.
3. **Guest mode abuse surface.** Guests are created without a nickname. Rate
   limiting is the primary control, guests are excluded from leaderboards, and
   they are purgeable.
4. **SQLite on a single host** until M1. File-level access control is the boundary.
   Keep the file out of any web-served path and out of Git.

## Child-data handling rules (this project's policy)

- Data collected at sign-up: nickname, class level, optional school code, **age
  and sex**, and a password (hashed). Guests give a nickname and a class level only.
- Minimize. No email or phone is required; the columns exist but are optional, so
  review whether to collect them at all.
- Never expose age, sex or IP on leaderboards or public endpoints, and restrict
  them in admin views.
- Policy pages must stay reachable and truthful. `policy-check.mjs` and
  `policy-facts.mjs` check that automatically.
- Any new endpoint that touches user data needs a security review stage
  (AGENTS.md §7) before merge.

## Secret management

- Real values belong only in `.env` (which is gitignored) or in platform secret
  stores: GitHub Secrets for CI, Fly secrets for deployment.
- Templates: `backend/.env.example` and `frontend/.env.example`.
- Never paste connection strings, JWT secrets or admin passwords into documents,
  chats or commits. The Supabase URI expected in M1 is a secret: send it through a
  secure channel and store it only in `backend/.env`.

## Incident-response basics

1. Rotate the leaked secret. Rotating `JWT_SECRET` invalidates all tokens. Rotate
   the database password and the Fly token through the dashboard too.
2. Use `git log -p` and a gitleaks history scan if a commit is implicated.
3. Record the incident in `docs/07-project-history/LESSONS_LEARNED.md` and, if it
   was architectural, an ADR.

---

## Remediation: tracked DB backups and a leaked JWT secret (BUG-007), executed 2026-11-10

> **Status: EXECUTED** (owner-approved 2026-11-10, "remove password from public").
> The full history purge ran through `git-filter-repo`, with a force-push of all
> branches, and the live `JWT_SECRET` was rotated. The scope grew beyond the
> original finding during pre-flight verification. The execution record is at the
> end of this section.

### Finding

`backend/trivia.db.bak_20260819_081244` was **tracked in Git and public on
GitHub** (in pushed history). Direct queries on 2026-11-10 verified:

- 669 questions and 64 quiz sessions
- 22 users: 19 registered (nicknames, **bcrypt password hashes**, class levels,
  school codes, play stats, and 1 security-answer hash) plus 3 guests
- No emails, no phone numbers, no full names (the columns exist but are empty).
  The file predates the `age` and `gender` columns.

### Risk assessment

**Low-to-medium.** Bcrypt hashes are computationally expensive to crack, the
identifiers are pseudonymous nicknames, there is no contact PII, and the snapshot
is about three months stale. It is not an emergency. But this app serves children,
and password hashes plus school codes should not be publicly downloadable.

### Options considered

| Option | Description | Assessment |
|---|---|---|
| A | Accept and monitor | Zero cost, permanent exposure, not recommended |
| B | Forward removal only (`git rm`) | The file leaves HEAD but stays in history, so this is cosmetic |
| C | **Full history purge plus credential rotation** | **Recommended**, steps below |
| D | C plus notifying affected users | Not feasible directly, since no contact data exists. An in-app notice is possible later if it is judged necessary. |

### Option C: execution steps (on approval)

1. Safety first: `git bundle create <external-path>/kwizbox-pre-purge.bundle --all`
   (a full backup of all refs outside the repo, per BACKUP_AND_RECOVERY.md).
2. `git rm backend/trivia.db.bak_20260819_081244` (remove it from tracking. The
   working-tree file can stay).
3. Install `git-filter-repo`, then:
   `git filter-repo --path backend/trivia.db.bak_20260819_081244 --invert-paths`
   (this rewrites every branch and tag so the file is gone from all history).
4. Re-add the remote, then force-push all branches and tags in one coordinated
   window: `git push --force --all && git push --force --tags`.
<<<<<<< HEAD
   ⚠️ Destructive operation, so explicit owner approval is required (AGENTS.md §9).
=======
   Destructive operation, so explicit owner approval is required (AGENTS.md §9).
>>>>>>> docs/human-voice-b
   No one clones during the window.
5. Verify on GitHub: `git log --all -- backend/trivia.db.bak_20260819_081244`
   is empty, and the repo has **0 forks** (verified 2026-11-10). Exposure is then
   limited to public clones and caches. Contact GitHub Support to clear cached
   views if you want to.
6. **Defense-in-depth rotations:** rotate `JWT_SECRET` (this invalidates all
   tokens, so users simply log in again), the admin password, and the database
   credentials once they exist (M1). The 19 user password hashes stay
   bcrypt-protected. A forced password reset would need app work, so defer it and
   revisit during M5 hardening.

### Prevention (already done, 2026-11-10)

- `.gitignore` now excludes `backend/trivia.db.bak_*`, so future snapshots cannot
  be committed by accident.
- The backup procedure requires recording a checksum (BACKUP_AND_RECOVERY.md).

### Sequencing note

PR #2 was merged locally **before** any purge, so its commit (`3cc3ba7`) is safely
inside `main`'s history. The feature branch itself becomes disposable after the
purge and push. Running the purge during the first authorized push window avoids a
second force-push later.

### Execution record: 2026-11-10

**Scope expansion found at pre-flight.** A full-history scan (paths matching
db/bak/env patterns plus all large blobs) turned up more than the one documented
file. The final purge list, all in *pushed* (public) history:

| Path | What was exposed |
|---|---|
| `backend/trivia.db.bak_20260819_081244` | 22 users (19 bcrypt hashes) plus **4 admin password hashes**, school codes |
| `_backup/backend/trivia.db` | 1 user hash plus **4 admin hashes**, 1,701 audit rows, 7 school codes |
| `_backup/backend/trivia.db.bak_20260819_081244` | duplicate of the first file |
| `backend_deploy.tar.gz` (50 MB) | **contained the live `backend/.env` with the `JWT_SECRET`**, byte-identical to the live secret; committed 2026-10-08. Invisible to gitleaks because it is a compressed binary, so the scan passed clean |
| `trivia.db` (repo root) | empty file (hygiene) |

Env-file audit: every other `.env*` in history is a template or contains only
`VITE_API_URL` values, which are public URLs. No text blob in history contains the
JWT secret; only the tarball did.

**Steps executed** (per the Option C plan above, owner-approved):

1. Safety bundle first: `KwizBox-pre-purge-20261110.bundle` (85 MB, md5
   `7f9f31d5e242430fe10f0f6479f553cd`, complete history, kept OFF-repo at
   `/media/stephen/FILES/`). The pre-purge SHAs and exposed-secret record went to
   `KwizBox-prepurge-info-20261110.txt` in the same place, off-repo.
2. Local branches were created for all 6 remote branches so the rewrite covered
   every public branch.
3. `git filter-repo --force --sensitive-data-removal --replace-refs
   delete-no-add --invert-paths --path <each of the 5 paths>` (v2.47.0).
4. Force-pushed all branches in one window. New heads: `main` `5d906a1`,
   `feature/question-types-tf-image` `2d7fd7b`, `flyio-new-files` `d29729a`,
   `gh-pages` `4ee8059` (unchanged, since its lineage never contained the purged
   paths), `manus/add-180-questions-546-725` `d23a339`, `mascot-3d-and-models`
   `1d61b55`.
5. Verified: 0 commits on any branch touch a purged path (local `git log --all`
   and the GitHub API both), the three sensitive blobs are unreachable, and 63
   commits were preserved (62 plus the Fly-Deploy deletion commit).
6. **Rotated `JWT_SECRET`** in the live, gitignored `backend/.env`. The old value
   had been public since about 2026-10-08, so the rotation invalidates anything an
   attacker could have forged with it. There was no user impact because the
   backend was not deployed.

**Known residue (GitHub side, owner action required):**

- `refs/pull/1/head` (`8ec1f3a`) is an immutable PR ref that still pins the old
  lineage, so both the DB backup and the tarball remain downloadable at old SHAs.
  This was verified after the purge: raw HTTP 200 at `8c0dd77` for both files.
  `refs/pull/2/head` is clean, returning 404 on the purged paths.
- Remediation options: (a) contact GitHub Support to remove the PR ref or run GC
  (the draft message is in SESSION_HANDOFF.md, with old SHAs in the off-repo info
  file), or (b) delete and recreate the repository, which is nuclear and loses
  PR records and Actions history.
- **The JWT residue is defanged** by the rotation. The remaining residue risk is
  the bcrypt hashes, which are crack-resistant and have no contact PII attached.

**Owner follow-ups:** reset the 4 admin-account passwords in the live database,
since the hashes were public and the live database may still use the same
passwords. That needs the M1 runtime or a direct database edit. Also decide
between the support ticket and repo recreation, and optionally delete the failed
Fly Deploy run from the Actions UI.

**Note on commit SHAs in other documents.** The rewrite changed every SHA from the
first purged commit onward. Pre-purge SHAs quoted in older documents refer to the
pre-rewrite history. The full old-to-new map is in `.git/filter-repo/commit-map`
(local only, deliberately not published) and in the safety bundle.