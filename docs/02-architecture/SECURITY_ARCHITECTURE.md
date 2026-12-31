# SECURITY_ARCHITECTURE.md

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

- Guests and registered learners have server records with a nickname, class,
  optional school code, age and sex. Rust uses client IPs in memory for
  rate limits. The Python reference also writes the last IP to account records.
  Only registered users set passwords. The guest cookie grants access to
  that guest’s online progress. Registration creates a separate record.
  Offline Practice results stay on the device.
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

## Historical incident and follow-up

In November 2026 the project removed database backups and a deployment
archive from branch history. The incident record documents rotation of the
signing secret and reset of administrator passwords. GitHub may retain
copies outside the current branches. Provider confirmation is still pending.
Keep paths, affected references, credentials and correspondence private.

If you find sensitive data, stop sharing the affected material. Notify the
maintainer privately, rotate or revoke any affected credentials, and check
which accounts and records need protection. Coordinate a history cleanup
with collaborators and [GitHub Support](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).
Never attach a database, token, password, hash or personal details to a public issue.

A clean CI scan covers the patterns and revisions checked. It cannot rule
out sensitive data in archives, older references, external clones or logs.
Use synthetic data in tests and keep backups outside the checkout.
## 2026-12-24 | Chat access

[ADR 012](../07-project-history/decisions/ADR-012-duel-chat.md) specifies
the authenticated chat endpoints. The existing WebSocket carries a
content-free refresh signal. Keep chat addresses and bodies out of
client telemetry, public caches, score exports and shared result cards.

## 2026-12-28 | Preset replies and family settings

[ADR 021](../07-project-history/decisions/ADR-021-duel-controls.md) supersedes the message input rules. Age is optional and unverified. The same fixed choices apply to every account. The family switch is a browser preference. A server-side pair block works across devices. Reports expose only aggregates per reported account to staff with user-management access.

## Question reports

Require an active player and a completed attempt owned by that player. Resolve question membership and material on the server. Accept only a preset reason and the two lookup IDs. Learner receipts reveal neither the key nor whether someone else reported the same issue. Store the issued material without learner ID, attempt ID, answer, score, free text or IP. Each teacher read or decision checks the questions permission. Keep staff accounts on a separate browser profile. The review queue bypasses caching and a failed audit insert rolls back the decision. See [ADR 023](../07-project-history/decisions/ADR-023-question-reports.md).
