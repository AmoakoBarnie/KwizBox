# DECISION_LOG.md

> Part of `docs/07-project-history/`. This file indexes the Architecture Decision Records. Significant decisions get an ADR in `decisions/`. Trivial ones get no entry. Never replace an accepted decision quietly. Write a new ADR that supersedes it, then update the status here.

| ADR | Title | Date | Status |
|---|---|---|---|
| [ADR-001](decisions/ADR-001-reuse-existing-codebase.md) | Adopt and relocate the existing KwizBox codebase (no greenfield rebuild) | 2026-11-10 | Accepted |
| [ADR-002](decisions/ADR-002-repository-location-ntfs.md) | Working repository on the NTFS FILES drive | 2026-11-10 | Accepted |
| [ADR-003](decisions/ADR-003-github-canonical-remote.md) | GitHub `AmoakoBarnie/KwizBox` as the canonical remote | 2026-11-10 | Accepted |
| [ADR-004](decisions/ADR-004-postgres-supabase-migration.md) | Migrate SQLite to Postgres on Supabase | 2026-11-10 | Rejected by owner 2026-11-11 |
| [ADR-005](decisions/ADR-005-governance-system.md) | Adopt the professional governance/documentation system | 2026-11-10 | Accepted |
| [ADR-006](decisions/ADR-006-fly-machines-sqlite-deployment.md) | Deploy on Fly Machines with SQLite on a persistent volume | 2026-11-14 | Accepted |
| [ADR-007](decisions/ADR-007-server-issued-quiz-attempts.md) | Bind normal quiz scoring to immutable server-issued attempts and atomic replay | 2026-12-13 | Accepted for repair; release pending |
| [ADR-009](decisions/ADR-009-rust-ci-security-gates.md) | Apply current Rust CI gates and repair security dependency findings | 2026-12-13 | Implemented at owner request; validation tracked separately |
| [ADR-010](decisions/ADR-010-secure-offline-cold-start.md) | Cache only the public app shell for secure offline cold-start | 2026-12-13 | Source/CI verified on `2c4cc788` in draft PR #6; all 11 jobs passed in run `49118239870`; merge/release pending and unauthorized |
| [ADR-011](decisions/ADR-011-3d-mascots.md) | Use the same rigged 3D assets with and without WebGL 2 | 2026-12-13 | Implemented at owner request |
| [ADR-022](decisions/ADR-022-game-audio.md) | Shared game audio, narration priority and optional offline music | 2026-12-29 | Implemented on feature branch |
| [ADR-023](decisions/ADR-023-question-reports.md) | Review disputed questions from completed online attempts | 2026-12-31 | Phase 2.4 |
| [ADR-024](decisions/ADR-024-duel-resume.md) | Save and resume each player’s live duel | 2027-01-01 | Implemented on branch |

## Pre-existing implicit decisions (recorded for traceability; predates ADRs)

These were made by the project owner before 2026-11-10 and remain in force:

| Decision | Evidence |
|---|---|
| React + Vite PWA frontend | `frontend/package.json` |
| Capacitor for Android (not React Native) | `frontend/android/` |
| FastAPI + SQLAlchemy backend | `backend/requirements.txt` |
| JWT auth with guest mode; guests excluded from leaderboards | `auth.py`, code + CLAUDE.md conventions |
| Answer key never leaks in `/quiz/pack` | `QuestionOut` schema |
| NaCCA curriculum tagging (class → subject → strand → topic) | DB schema |
| bcrypt pinned 4.0.1 | `requirements.txt` (environmental constraint) |

## 2026-12-28 | Mathematical calculations

[ADR 018](decisions/ADR-018-mathematical-calculations.md) records numeric equivalence, format checks, working-space privacy and untimed scoring.

## 2026-12-27 | Reading comprehension

[ADR 017](decisions/ADR-017-reading-passages.md) describes complete passage selection, frozen evidence and reading time.

## 2026-12-27 | Matching and diagram labelling

[ADR 016](decisions/ADR-016-matching-diagrams.md) describes four-pair grading, marker placement and client support.

## 2026-12-27 | Interactive Free Play

[ADR 015](decisions/ADR-015-interactive-answers.md) covers set and sequence grading, replay and client compatibility.

## 2026-12-26 | Free Play question formats

[ADR 014](decisions/ADR-014-free-play-formats.md) records grading, privacy and compatibility decisions for typed questions and diagram-based practice.

## 2026-12-26 | My Learning

[ADR 013](decisions/ADR-013-my-learning.md) explains how the private learning view uses existing progress and how guided practice stays separate from grading.

## Rule

A new ADR is required for technology additions, removals or replacements; data model changes that matter; changes to security posture; changes to deployment topology; and anything hard to reverse. See `AGENTS.md` section 4.
## 2026-12-24 | Duel chat

[ADR 012](decisions/ADR-012-duel-chat.md) records the two seats,
short retention, authenticated delivery and per-duel mute.

[ADR 019](decisions/ADR-019-listening.md) records online listening practice, recording reuse, assistance and untimed scoring.

[ADR 020](decisions/ADR-020-nacca-alignment.md) records one grade-specific teaching map, with explicit exclusions and compatibility for ongoing duels. Approved for merge on 29 December 2026.

[ADR 021](decisions/ADR-021-duel-controls.md) replaces typed chat under ADR 012 with preset replies, account blocks, aggregate reports and browser controls.

[ADR 025](decisions/ADR-025-gameplay-score-confirmation.md) covers online quiz ownership, one scored Daily finish per selection and confirmation of saved Duo scores.
