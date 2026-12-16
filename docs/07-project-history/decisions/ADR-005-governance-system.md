# ADR-005: Adopt a professional governance and documentation system

- **Date:** 2026-11-10
- **Status:** Accepted

## 1. Context

The project's knowledge lived in scattered, partly stale files. The README claimed 3,230 questions when the real count was 7,710, and the run paths pointed at directories from two moves ago. The owner's master prompt called for a professional system: documentation, memory, decision records, quality control, traceability, and agent operating rules.

## 2. Requirements

Continuity across AI sessions and human handoffs. Decisions recorded with their trade-offs. Requirements traceable to tests. No duplication. Teach, don't just list.

## 3. Options considered

1. Keep the organic system (`brain.md`, `CLAUDE.md`, `README`) and update it.
2. Dump the master prompt's full directory tree, including empty files.
3. Adapt the professional system to the existing repo and integrate the organic files (chosen).

## 4–5. Advantages and disadvantages

1. Least work. But there is no requirements, ADR, or traceability discipline, and staleness has already been demonstrated.
2. Box-ticking. Empty files break the master prompt's own "no empty files" rule, and they add noise.
3. Real content everywhere, with the organic memory preserved and the gaps closed. The cost is some deliberate deviation from the letter of the template, documented below.

## 6. Security implications

Positive: the system documents secret-handling rules, a child-data policy, and an incident procedure. The risk is that docs drift from code. `AGENTS.md` verification rules and the TRACEABILITY discipline are the counterweight.

## 7. Performance implications

None, since this is documentation. There is a small per-task overhead for agents (required reads), which is deliberate: it buys correctness.

## 8. Cost implications

About one session of setup, then a few minutes per feature for doc upkeep.

## 9. Decision

Adopt the system: root operating files (`AGENTS`, `PROJECT_STATUS`, `SESSION_HANDOFF`, `CHANGELOG`, `CONTRIBUTING`) plus the `docs/01`–`07` tree, ADRs, and traceability, with these adaptations to the master-prompt template:

- `PROJECT_DISCOVERY.md` lives in `docs/01`, not duplicated at the root.
- The roadmap is split: the milestone plan (`docs/01/ROADMAP.md`) versus the owner's day-to-day board (root `roadmap.md`). Each is canonical at its own level.
- No empty `src/`, `tests/`, or `assets/` scaffolding at the root. The repo has real `backend/`, `frontend/`, `scripts/`, and `frontend/tests/`.
- The root `.env.example` is replaced by per-app templates. `backend/.env.example` existed; `frontend/.env.example` was added.

## 10. Justification

The master prompt's own escape hatch ("adapt the structure... do not create duplicate documentation or empty files") exists precisely for cases like this. Integration beats replacement: the owner's organic memory (`brain.md`) is good and stays canonical for technical lore.

## 11. Trade-offs accepted

Two roadmap artifacts at different granularity, cross-referenced. Legacy root docs coexist with the `docs/` tree, cross-referenced rather than duplicated in content.

## 12. Consequences

Every future session must follow `AGENTS.md`: the read-first protocol, the workflow, and the update duties. Documentation updates are part of Definition of Done.

## 13. Reversibility

High. Files can be reorganized cheaply; the discipline is the valuable part.

## 14. Review conditions

Revisit if agents routinely skip the read-first protocol (tighten or shorten the docs), if duplication emerges between the root and `docs/` (prune), or if the owner finds the upkeep cost outweighs the continuity value at this scale.