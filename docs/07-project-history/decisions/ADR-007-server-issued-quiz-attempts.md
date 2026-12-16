# ADR-007 — Bind normal quiz scoring to server-issued attempts

- **Date:** 2026-12-13
- **Status:** Accepted for the gameplay repair; implementation/release evidence
  is tracked separately in the test log and handoff.
- **Related findings:** BUG-043 (challenge answer-set validation), BUG-044
  (normal submission replay/session binding), BUG-045 (daily exclusions),
  BUG-053 (challenge HTTP body shape).
- **Scope:** Rust online quiz issuance/finalization, its additive SQLite schema,
  corresponding frontend request contract, and necessary cleanup/maintenance
  integration. This ADR does not establish a production deployment.

## Context

The previous normal submission path accepted client-selected question IDs,
re-graded the current question bank and selected a user's latest active session.
A repeated request could add score/progress again; separate tabs could target
the wrong session; edits to question keys or difficulty could change an
in-flight quiz. Several writes occurred outside one finalization transaction.

The friend-challenge route checked membership but did not require each stored
question exactly once. Duplicated correct answers or incomplete arrays could
therefore produce an invalid scored completion. Daily normal packs also applied
browser-local exclusions before deterministic selection, so browser history
could change what should have been the same eligible daily pool.

The repair must preserve anonymous practice and authenticated guest play, keep
the normal pack's public array shape, and permit recovery when a client loses
the response after the server has committed a valid result. Historical Python
parity is useful for scoring and payload details, but it must not require
preserving the vulnerable acceptance paths.

Sources: [normal quiz routes](../../../backend-rust/src/routes/quiz.rs),
[challenge routes](../../../backend-rust/src/routes/challenge.rs),
[the dated audit](../../05-testing/GAMEPLAY_AUDIT_2026-12-13.md).

## Decision

### 1. Issue a private server capability with every online pack

Keep `POST /quiz/pack` as a public-question JSON array. Add
`X-Quiz-Attempt-Id` for every successful online pack. Generate it from 32 bytes
read from `/dev/urandom`, rendered as 64 hexadecimal characters; failure to
obtain entropy fails issuance instead of falling back to a predictable ID.
This matches the supported Linux deployment environment.

Authenticated packs also retain `X-Session-Id` and ascending
`X-Question-Ids` compatibility headers. The response array defines question
order. CORS exposes all three headers. The frontend's `packWithAttempt` helper
returns `{questions, attemptId}` while the older array helper remains available
for callers that only consume an array.

### 2. Persist ownership, one session and the full issued snapshot

Add `quiz_attempts` with the exact selection, owner, associated quiz session,
ordered question snapshot, timestamps and eventual request/result. Store all
data used for grading or feedback, including question text, options, answer key,
explanation, class/subject/topic and difficulty. Storing only IDs would still
allow bank edits to change the outcome.

Authenticated normal pack issuance creates its active session and attempt in
one transaction. `session_id` is unique in the attempt table. Anonymous practice
has null owner/session references and a private attempt capability; it does not
create an account or account-scored session. Authenticated guests retain the
existing user-owned progress behavior.

A later bank deletion does not remove the snapshot. Completion may still grade
and credit that valid issued quiz, but it does not create a dangling seen-row
reference for a deleted bank question.

### 3. Validate the bound request and finalize once in one transaction

Normal submission requires the attempt ID, its owner, its original selection,
and all issued question IDs/answers in their original order. Duplicate,
missing, substituted or reordered IDs fail. Option indexes and answer timing
are validated. Client score/streak assertions are not trusted; answer timing
remains client-reported, so this change is not a complete anti-cheating protocol.

Use `BEGIN IMMEDIATE` before reading completion state. The transaction reserves
the SQLite writer, reloads current user totals where applicable, and commits
exactly the bound session, lifetime totals, mastery, period points, usage,
seen rows and stored response together. A failed write rolls everything back.
Each separately issued attempt remains a separately playable quiz; once-only
credit is guaranteed per attempt, not once per question across all future play.

### 4. Return a stored outcome for an identical retry

Store the canonical serialized typed request and complete response with
`completed_at`. A retry with the same recognized request fields returns that
stored response without further scoring writes. Object-key ordering and JSON
whitespace do not matter. Arrays and recognized timing/answer/selection values
do matter; unknown fields ignored by the deserializer are not compared.

The client freezes its full initial submission payload across retries, including
duration and per-answer timing. An altered replay returns a conflict rather
than creating another result. The stored response remains historical, including
its lifetime total at the original completion.

### 5. Separate attempt expiry from result retention

The initial attempt lifetime is 24 hours from issuance. Every attempt-bound
`/quiz/check`, and a first `/quiz/submit`, must occur before expiry. A completed
identical `/quiz/submit` retry is read before applying the expiry rule and remains
available afterwards, with ownership still checked.

No scheduled purge or retention duration is defined in this change. Expired
pending attempts and completed responses remain stored; expiry does not delete
them or automatically abandon the related session. Before adding cleanup,
define how long recovery should work, what data remains necessary, and the
response an old retry receives after deletion. Do not silently equate the
24-hour attempt lifetime with a 24-hour storage policy.

### 6. Strengthen the separate friend-challenge contract

The challenge submission HTTP body is an **array** of `{question_id,
selected_index}` objects. The frontend uses the challenge code only in the URL
and sends the array, rather than its local `{code, answers}` wrapper.

Require the entire stored ID set, exactly once, with valid options. Reject
missing bank rows as unavailable. Finalize the scored quiz session, membership
and overall challenge status in one `BEGIN IMMEDIATE` transaction. A valid
complete submission without a prior authenticated join remains supported.

This path retains its existing repeat-completion rejection rather than gaining
the normal attempt's stored-result retry behavior. **Challenge answer keys and
difficulty still come from the current bank.** Full immutable challenge
snapshots are a separate future change; this ADR does not claim to freeze them.
The route also retains its existing score placement in completed quiz sessions,
without adding normal-quiz lifetime/mastery/period credits.

### 7. Keep daily selection independent of browser exclusions

Ignore `exclude_ids` when `daily` is true, both in the official frontend request
and on the server. Determinism is relative to the UTC date and eligible pool;
a changed question bank or different curriculum filters can still change the
pack. Free play continues to honor exclusions, and offline practice continues
to reject daily packs and make no attempt/progress writes.

## Schema and maintenance strategy

[Migration 0002](../../../backend-rust/migrations/0002_quiz_attempts.sql) adds
only the attempt table and owner/expiry indexes. Its completion-state `CHECK`
requires request, response and completion timestamp to be all null or all
non-null. Owner/session references are nullable and declare `ON DELETE CASCADE`.

Fresh databases run the SQLx migrations. Existing databases first verify the
13 legacy tables and required columns, then apply only the reviewed idempotent
0002 DDL inside a transaction and require the new table before serving. This
path does not replay the baseline DDL or invent SQLx migration history for a
Python-era database. Existing application rows are not rewritten.

Legacy read-only inspection remains possible without applying 0002. If the new
table exists, maintenance includes it in counts and reports unresolved non-null
owner/session references. Anonymous null references are valid. New orphan
classes block automatic cleanup; they are not guessed to be disposable.

Account deletion and stale-guest cleanup explicitly remove owned attempts,
in addition to declared cascades, because foreign-key enforcement is configurable
and may be disabled on legacy deployments. The normal backup and restored-copy
verification procedure remains required before a real production upgrade.

Sources: [schema bootstrap](../../../backend-rust/src/schema.rs),
[maintenance](../../../backend-rust/src/maintenance.rs),
[database schema reference](../../02-architecture/DATABASE_SCHEMA.md).

## Client compatibility and release

Ship the migration, Rust endpoints and updated frontend together. New frontend
code requires the attempt header; old code does not send `attempt_id`. Missing
attempts receive HTTP 400 with:

> This quiz cannot be saved. Reload the page and start a new quiz.

An old open tab must perform a full page reload and start another quiz.
Navigating within its already-loaded old JavaScript bundle is insufficient.
Allowing legacy unbound submits would recreate the defect and is therefore not
a compatibility option. A rollback must also coordinate frontend/backend
contracts; the additive table itself does not require dropping existing data.

## Alternatives considered

| Alternative | Reason not selected |
|---|---|
| Disable the submit button only | Cannot prevent retries, concurrent requests or direct HTTP submissions |
| Bind only to the latest open user session | Mixes independent tabs and does not prove which pack was issued |
| Store only question IDs | Preserves replay identity but permits answer/difficulty changes during play |
| Stateless signed pack alone | Still requires durable completion state to prevent repeated credit and recover a committed response |
| Reject every retry after completion | A lost successful response would leave a legitimate player unable to recover the result |
| Preserve the old submit fallback | Keeps the unbound scoring path exploitable and undermines the new contract |
| Purge every attempt at 24 hours | Conflates first-use expiry with the recovery window and discards completed retry evidence |

## Consequences and remaining limits

The design adds a small row and full snapshot per online pack, including
anonymous packs, and retains completed request/response data. Storage growth
and retention must be reviewed. `BEGIN IMMEDIATE` fits the current SQLite
single-writer model but serializes concurrent finalizations; a future database
port must preserve the same atomicity and idempotency invariants.

The snapshot is private server data containing answer keys and the player's
submission. Attempt IDs must not be exposed in share cards or public boards.
A normal `/check` intentionally reveals the answer for teaching feedback, and
timing is client-reported; these repairs do not establish a cheat-proof exam
system. Challenge snapshotting, durable recovery across a closed/reloaded tab,
and a retention/purge policy remain outside this decision.

The parallel BUG-054 public-leaderboard repair reads the existing user and
period aggregates through both quiz URL prefixes. It does not add another
credit path or another schema migration. Its response/filter/privacy contract
is documented separately in
[API_DOCUMENTATION.md](../../02-architecture/API_DOCUMENTATION.md#public-leaderboards).
BUG-055 corrects the configured user-token minutes-to-seconds default; that
authentication lifetime is independent of the 24-hour quiz-attempt lifetime.

## Verification strategy

Relevant reproducible commands, from the repository root with the required Rust
toolchain installed:

```bash
cd backend-rust
cargo test --test gameplay_integrity --test quiz_parity_live --test challenge_parity
cargo test --test schema --test maintenance --test admin_parity
```

The dedicated integrity tests exercise real Rust routes over disposable SQLite
fixtures, including same-payload concurrent retry, changed replay, wrong owner,
expiry, separate tabs, immutable grading after edits/deletion, injected write
failure rollback, anonymous practice, daily exclusions and challenge answer-set
validation. Schema/maintenance tests cover fresh and existing upgrades, legacy
read-only inspection, valid anonymous references and blocked orphan cleanup.

Historical Python fixture captures stay unchanged and explicitly historical.
Live parity scenarios are adjusted only where the new acceptance contract
intentionally differs. Three historical scoring scenarios explicitly reorder
their disposable stored snapshot to the old fixed oracle order; the dedicated
integrity tests use the untouched issued order and verify that client reordering
fails. The old partial-challenge/missing-question success paths are explicitly
expected to reject rather than being hidden behind ignored tests.

This ADR records the decision and reproducible checks. Actual run outcomes,
full-suite status, remote CI and deployment evidence belong in
[TEST_RESULTS.md](../../05-testing/TEST_RESULTS.md) and the session handoff.
