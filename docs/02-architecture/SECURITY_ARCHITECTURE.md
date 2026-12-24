# SECURITY_ARCHITECTURE.md

## 2026-12-13 — Android M3 security boundary, locally implemented

Restricted native HTTP/WSS share a private cookie jar; user cookies never cross
to JavaScript storage or response headers. The bridge rejects foreign origins,
unapproved routes, cleartext, redirects and credential query parameters.
Production uses system TLS. Writes are one-shot, including HTTP 503/Retry-After;
cancellation still cannot undo a request already committed by the server.

Identity transitions and storage errors are fenced natively; frontend identity
mutations are serialized. API 23+ encryption uses a rotating Keystore AES-GCM
key in backup-excluded storage; API 22 retains memory only. Unsafe cleanup fails
visibly instead of claiming successful sign-in. Bridge logging and automatic
HTTP/cookie patches are disabled. Built-in plugin classes remain present but
do not hold the private session. Existing admin JavaScript Bearer storage has
not been migrated by this work.

Rust validates active/role/epoch/revocation state and real handshake Origin.
Public guest display labels remain possible and are not identity proof.
Already-open sockets on other clients are not continuously reauthenticated.
Public images use a distinct native GET client with `NO_COOKIES`, no
authenticators, no redirects, exact compiled HTTPS origin and restricted
`/media/questions/` image paths. Callers cannot provide headers, body or method.
Only supported image MIME types and nonempty bodies up to 5 MiB after HTTP
decompression pass; the native deadline is 20 seconds, with two media calls
inside the overall 16-call budget. Only type/length/status and bounded base64
bytes reach JavaScript, which revalidates them before image decoding/staging.
This public-media client never loads or stores a user session and needs no
browser CORS grant. Browser cross-origin media fetch still requires exact-origin
CORS. Neither anonymous image access nor CORS replaces API authentication.
See [M3 guide](../06-deployment/M3_ANDROID_REBUILD.md) for evidence and remaining
device/signing/runtime gates. The confirmed first APK establishes a new release
identity; private keystore backup and its separately protected password stay
outside Git and ordinary implementation/APK archives. Source changes were not
deployed or published.

> **Current-state qualification — 2026-12-13:** The historical controls below
> describe the Python baseline. The Rust release includes controls and tests
> for active/revoked auth, cookie logout, transaction-bound quiz attempts,
> complete challenge answer sets, static containment and middleware coverage.
> [TEST_RESULTS.md](../05-testing/TEST_RESULTS.md) records actual local HTTP and
> browser execution; [ADR-007](../07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md)
> explains the attempt boundary. The [v11 release record](../06-deployment/RELEASE_2026-12-13_CI_SECURITY.md)
> identifies source `291453e`, retaining PR #4's controls and deploying PR #5's
> frontend dependency updates. V10 remains a separate historical checkpoint.
> [ADR-009](../07-project-history/decisions/ADR-009-rust-ci-security-gates.md)
> documents required aggregation and dependency scans. BUG-035 is excluded from
> that release; its draft passed all 11 jobs at `9528557` and now reconciles the
> documentation-only main update `b003e811`. Require CI on the combined revision.
> No production path exploitation, secret read or data breach was demonstrated.


> Part of `docs/02-architecture/`. As-built security controls, verified
> 2026-11-10 from code + commit history, with gaps and a review protocol.
> Guidance baseline: OWASP Top 10 / ASVS; Ghana's Data Protection Act, 2012
> (Act 843) for personal data; GDPR-K practices as reference for minors.

## BUG-035 security boundary — review candidate, 2026-12-13

The implementation on `fix/bug-035-secure-offline-start`, based on main
`291453e`, separates a cached public shell from server authentication and
official scoring. [ADR-010](../07-project-history/decisions/ADR-010-secure-offline-cold-start.md)
records the design. The initial isolated candidate was unpushed. The owner has
since approved publication in [draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6),
first head `544ac4c`. Implementation/test head `2c4cc788` passed all 11 jobs in
run `49118239870`, including 9/9 offline browser cases. Migration acceptance
checks connected activation/readiness before a full offline restart; the earlier
immediate waiting-to-offline failure's exact cause remains unproven. **Source/CI
is verified; merge/deployment remain unauthorized and physical-device acceptance unrun.**
Publication does not replace or extend the separate v11
evidence above. The historical Python controls below remain dated baseline information.

| Risk | Candidate control and limit |
|---|---|
| Retaining private responses in Cache Storage | The worker has only a generated public-resource list and explicit public navigation routes. Auth/admin/quiz APIs, requests with an Authorization header, mutations, media, sockets and unknown paths bypass it; no general runtime caching or background sync. |
| Installing mismatched shell and scripts during a release | SHA-256 integrity covers the final written build bytes, including lazy JS chunks; all resources must succeed before installation completes. Redirects/opaque/error responses reject installation. |
| Trusting an offline identity | Offline startup uses no cached account; cookie validation resumes with the server on reconnect. The API client uses no-store. Sequence checks prevent older reads from replacing newer auth state. |
| Misrepresenting logout | Offline identity removal is not server revocation. Logout still requires the server's response and exposes failure; a connectivity event does not cancel a pending logout mutation. |
| Interrupting an official quiz with an update | No forced reload, claim or skip-waiting; new versions wait for old controlled tabs to close. Existing server attempt/owner/replay rules remain authoritative. |
| Deleting downloaded learning material | Activation removes only old app-shell caches and the exact legacy precache for this registration scope. It leaves practice IndexedDB/localStorage and `kwizbox-offline-media` intact. |
| Repairing evicted storage too broadly | An explicit repair message can refetch only missing pinned public-shell entries with the original integrity/credentials rules and a 30-second fetch abort budget. Failed repair preserves surviving entries and cannot create an API cache. |
| Broadening CSP to permit recovery code | Rust emits the original build bytes and no inline recovery script. Only the obsolete inline hash is removed from CSP; existing renderer directives remain unchanged. |
| Treating cached practice scores as official | Device packs retain the accepted local answer key; practice-only results never gain XP, account badges, seen-history or leaderboard credit and never upload on reconnect. Offline mode also disables challenge/duel activity even if conflicting query or route state exists. |

Cached public HTML retains its response headers, but Node/HTTP tests do not
prove browser enforcement. At the initial local checkpoint, the cold-start/
lifecycle and auth-race browser suites could not execute because Chromium was
unavailable and its download returned HTTP 403; Docker was also unavailable.
Those local limits remain distinct from subsequent hosted validation. The local
Rust and exact generated-build HTTP checks, plus hosted outcomes, are recorded in
[TEST_RESULTS.md](../05-testing/TEST_RESULTS.md), with their narrower scope.

Saved practice remains inspectable device data by the accepted
[ADR 0003](../adr/0003-offline-practice-answer-keys.md) trade-off. Shell integrity
does not make practice scores trusted, protect against all same-origin XSS, or
guarantee browser storage retention. First use and shell updates require a
successful connected installation. No schema, user credentials, server grading
rules or production data were changed by this repair.

Use the matching Rust frontend/server pair for this PWA candidate; retained
Python worker-removal logic is not a validated equivalent. An active cached
shell can outlive a server rollback. Test a compatible worker transition or an
explicit retirement release, use connected signed-out recovery before server
account revalidation, close controlled tabs, and preserve saved packs/media.
Unregistering workers or deleting all origin caches is not an approved shortcut.

## Threat model in one paragraph

Public internet-facing API serving **minors** on low-end devices; JWT-issued
identities with a low-friction guest mode; a live database holding nicknames,
ages, genders, school codes, IPs, and play history; an admin tier that can
manage users and content; a question bank whose answers must not leak before
submission (integrity of competition).

## Controls implemented (verified)

| Control | Where | Evidence |
|---|---|---|
| Password hashing | `auth.py` — passlib/bcrypt (pinned 4.0.1) | code |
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

- [ ] CORS finalization for the deployed origin (remove localhost entries) — M2.
- [ ] REMEDIATION_PLAN P1/P2 remainder — see `REMEDIATION_PLAN.md` +
  `HARDENING_LOG.md` (P0 items largely shipped: answer-key leak closed,
  disabled-login guard, cleartext config, credentials rotated).
- [ ] Production secrets in Fly.io secret store — M2.
- [ ] Automated `trivia.db` backups before migrations — M1 procedure.

## Known accepted risks (documented, not ignored)

1. **JWT in localStorage** (legacy path) — XSS would expose a 30-day token.
   Cookie auth (httpOnly) added in `d17a252`; full migration of the client to
   cookie-only is a P1/P2 item.
2. **Password reset retired** (security-question flow was weak) — users must
   use password change while logged in; account recovery path is a product gap
   (BUG_TRACKER).
3. **Guest mode abuse surface** — nickname-free creation; rate limiting is the
   primary control; guests are excluded from leaderboards and are purgeable.
4. **SQLite on a single host** until M1 — file-level access control is the
   boundary; keep the file out of any web-served path and out of git.

## Child-data handling rules (this project's policy)

- Data collected at sign-up: nickname, class level, optional school code,
  **age and sex**, password (hashed). Guests: nickname + class level only.
- Minimize: no email/phone required (columns exist but optional — review
  whether to collect at all).
- Never expose age/sex/IP on leaderboards or public endpoints; restrict in
  admin views.
- Policy pages must stay reachable and truthful (automated by
  `policy-check.mjs` + `policy-facts.mjs`).
- Any new endpoint touching user data requires a security review stage
  (AGENTS.md §7) before merge.

## Secret management

- Real values only in `.env` (gitignored) or platform secret stores
  (GitHub Secrets for CI, Fly secrets for deploy).
- Templates: `backend/.env.example`, `frontend/.env.example`.
- Never paste connection strings, JWT secrets, or admin passwords into
  documents, chats, or commits. The Supabase URI expected in M1 is a secret:
  provide it via a secure channel, store it in `backend/.env` only.

## Incident-response basics

1. Rotate the leaked secret (JWT_SECRET invalidates all tokens; DB password;
   Fly token via dashboard).
2. `git log -p` + gitleaks history scan if a commit is implicated.
3. Record the incident in `docs/07-project-history/LESSONS_LEARNED.md` and, if
   architectural, an ADR.

---

## Remediation: tracked DB backups + leaked JWT secret (BUG-007) — EXECUTED 2026-11-10

> **Status: EXECUTED** (owner-approved 2026-11-10, "remove password from
> public"). Full history purge via `git-filter-repo`, force-push of all
> branches, live `JWT_SECRET` rotated. The scope grew beyond the original
> finding during pre-flight verification — see the execution record at the
> end of this section.

### Finding

`backend/trivia.db.bak_20260819_081244` is **tracked in Git and public on
GitHub** (in pushed history). Contents verified 2026-11-10 by direct query:

- 669 questions; 64 quiz sessions
- 22 users: 19 registered (nicknames, **bcrypt password hashes**, class
  levels, school codes, play stats, 1 security-answer hash) + 3 guests
- **No emails, no phone numbers, no full names** (columns exist but empty);
  the file predates the `age`/`gender` columns

### Risk assessment

**Low-to-medium.** Bcrypt hashes are computationally expensive to crack;
identifiers are pseudonymous nicknames; no contact PII; snapshot ~3 months
stale. Not an emergency — but this app serves children, and password hashes
plus school codes should not be publicly downloadable.

### Options considered

| Option | Description | Assessment |
|---|---|---|
| A | Accept and monitor | Zero cost, permanent exposure — not recommended |
| B | Forward removal only (`git rm`) | File leaves HEAD, remains in history — cosmetic |
| C | **Full history purge + credential rotation** | **Recommended** — steps below |
| D | C + notify affected users | Not feasible directly (no contact data exists); an in-app notice is possible later if judged necessary |

### Option C — execution steps (on approval)

1. **Safety first:** `git bundle create <external-path>/kwizbox-pre-purge.bundle --all`
   (full backup of all refs outside the repo — see BACKUP_AND_RECOVERY.md).
2. `git rm backend/trivia.db.bak_20260819_081244` (remove from tracking; the
   working-tree file can stay).
3. Install `git-filter-repo`, then:
   `git filter-repo --path backend/trivia.db.bak_20260819_081244 --invert-paths`
   (rewrites every branch/tag to drop the file from all history).
4. Re-add the remote, then force-push all branches + tags in one coordinated
   window: `git push --force --all && git push --force --tags`.
   ⚠️ Destructive operation — explicit owner approval required (AGENTS.md §9).
   No one clones during the window.
5. Verify on GitHub: `git log --all -- backend/trivia.db.bak_20260819_081244`
   is empty; repo has **0 forks** (verified 2026-11-10), so exposure is
   limited to public clones/caches — contact GitHub Support to clear cached
   views if desired.
6. **Defense-in-depth rotations:** `JWT_SECRET` (all tokens invalidate; users
   simply log in again), admin password, and DB credentials once created (M1).
   The 19 user password hashes stay bcrypt-protected; a forced password reset
   would need app work — defer and revisit during M5 hardening.

### Prevention (already done, 2026-11-10)

- `.gitignore` now excludes `backend/trivia.db.bak_*` (future snapshots can't
  be committed accidentally).
- Backup procedure requires checksum recording (BACKUP_AND_RECOVERY.md).

### Sequencing note

PR #2 was merged locally **before** any purge, so its commit (`3cc3ba7`) is
safely inside `main`'s history; the feature branch itself becomes disposable
after the purge + push. Executing the purge during the first authorized push
window avoids a second force-push later.

### Execution record — 2026-11-10

**Scope expansion found at pre-flight:** a full-history scan (paths matching
db/bak/env patterns + all large blobs) revealed more than the one documented
file. Final purge list — all in *pushed* (public) history:

| Path | What was exposed |
|---|---|
| `backend/trivia.db.bak_20260819_081244` | 22 users (19 bcrypt hashes) + **4 admin password hashes**, school codes |
| `_backup/backend/trivia.db` | 1 user hash + **4 admin hashes**, 1,701 audit rows, 7 school codes |
| `_backup/backend/trivia.db.bak_20260819_081244` | duplicate of the first file |
| `backend_deploy.tar.gz` (50 MB) | **contained the live `backend/.env` with the `JWT_SECRET`** — byte-identical to the live secret; committed 2026-10-08. Invisible to gitleaks (compressed binary) — the scan had passed clean |
| `trivia.db` (repo root) | empty file (hygiene) |

Env-file audit: every other `.env*` in history is a template or contains only
`VITE_API_URL` values (public URLs). No text blob in history contains the
JWT secret — only the tarball did.

**Steps executed** (per the Option C plan above, owner-approved):

1. Safety bundle first: `KwizBox-pre-purge-20261110.bundle` (85 MB, md5
   `7f9f31d5e242430fe10f0f6479f553cd`, complete history; kept OFF-repo at
   `/media/stephen/FILES/`). Pre-purge SHAs + exposed-secret record saved to
   `KwizBox-prepurge-info-20261110.txt` (same location, off-repo).
2. Local branches created for all 6 remote branches so the rewrite covered
   every public branch.
3. `git filter-repo --force --sensitive-data-removal --replace-refs
   delete-no-add --invert-paths --path <each of the 5 paths>` (v2.47.0).
4. Force-pushed all branches in one window. New heads: `main` `5d906a1`,
   `feature/question-types-tf-image` `2d7fd7b`, `flyio-new-files` `d29729a`,
   `gh-pages` `4ee8059` (unchanged — its lineage never contained the purged
   paths), `manus/add-180-questions-546-725` `d23a339`,
   `mascot-3d-and-models` `1d61b55`.
5. Verified: 0 commits on any branch touch any purged path (local `git log
   --all` and GitHub API both); the three sensitive blobs are unreachable;
   63 commits preserved (62 + the Fly-Deploy deletion commit).
6. **`JWT_SECRET` rotated** in the live, gitignored `backend/.env`. The old
   value had been public since ~2026-10-08; rotation invalidates anything an
   attacker could have forged with it. No user impact (backend not deployed).

**Known residue (GitHub-side — owner action required):**

- `refs/pull/1/head` (`8ec1f3a`) is an immutable PR ref that still pins the
  OLD lineage: both the DB backup and the tarball remain downloadable at old
  SHAs (verified post-purge: raw HTTP 200 at `8c0dd77` for both files).
  `refs/pull/2/head` is clean — 404 on the purged paths.
- Remediation options: (a) contact GitHub Support to remove the PR ref /
  run GC (draft message in SESSION_HANDOFF.md; old SHAs in the off-repo info
  file), or (b) delete + recreate the repository (nuclear; loses PR records
  and Actions history).
- **JWT residue is defanged** by the rotation; remaining residue risk is the
  bcrypt hashes (crack-resistant, no contact PII attached).

**Owner follow-ups:** reset the 4 admin-account passwords in the live DB
(hashes were public; the live DB may still use the same passwords) — needs
the M1 runtime or a direct DB edit; decide on the support ticket vs repo
recreation; optionally delete the failed Fly Deploy run from the Actions UI.

**Note on commit SHAs in other documents:** the rewrite changed every SHA
from the first purged commit onward. Pre-purge SHAs quoted in older docs
refer to the pre-rewrite history; the full old→new map is in
`.git/filter-repo/commit-map` (local only, deliberately not published) and in
the safety bundle.

## 2026-12-24 | Chat access

[ADR 012](../07-project-history/decisions/ADR-012-duel-chat.md) specifies
the authenticated chat endpoints. The existing WebSocket carries a
content-free refresh signal. Keep chat addresses and bodies out of
client telemetry, public caches, score exports and shared result cards.
