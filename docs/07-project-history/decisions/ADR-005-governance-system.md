# ADR-005: Adopt the professional governance/documentation system

- **Date:** 2026-11-10
- **Status:** Accepted

## 1. Context

The project's knowledge lived in scattered, partly stale files. `README.md` claimed 3,230 questions when the database held 7,710, and run paths pointed at directories from two moves ago. The owner's master prompt required a professional system covering documentation, memory, decision records, quality control, traceability, and agent operating rules.

## 2. Requirements

Continuity across AI sessions and human handoffs. Decisions recorded with their trade-offs. Requirements traceable to tests. No duplication. Teach, rather than just list.

## 3. Options considered

1. Keep the organic system (brain.md plus CLAUDE.md plus README) and just update it.
2. Apply the full template dump of the master prompt's directory tree, including the empty files.
3. Adapted professional system: the master prompt's structure fitted to the existing repo, with the organic files integrated (chosen).

## 4. Advantages and disadvantages

Option 1 is the least work, but it offers no requirements, ADR or traceability discipline. Staleness has already been demonstrated.

Option 2 is tick-box compliance. The empty files violate the master prompt's own rule against empty files, and they add noise.

Option 3 puts real content everywhere and preserves the organic memory, closing the gaps. The disadvantage is some intentional deviation from the letter of the template, documented below.

## 5. Security implications

Positive: the system documents secret-handling rules, the child-data policy and the incident procedure. The risk is that docs drift from code. AGENTS.md verification rules and the traceability discipline are meant to counter that.

## 6. Performance implications

None, because this is documentation. There is a slight per-task overhead for agents from the required reads. That is deliberate: it buys correctness.

## 7. Cost implications

About a session of setup, then a few minutes per feature for doc upkeep.

## 8. Decision

Adopt the system: root operating files (AGENTS, STATUS, HANDOFF, CHANGELOG, CONTRIBUTING), a `docs/01` through `docs/07` tree, ADRs and traceability. The master-prompt template gets these adaptations:

- `PROJECT_DISCOVERY.md` lives in `docs/01` and is not duplicated at the root.
- The roadmap is split into a milestone plan (`docs/01/ROADMAP.md`) and the owner's day-to-day board (root `roadmap.md`). Both are canonical at their own altitude.
- No empty `src/`, `tests/` or `assets/` scaffolding at the root, because the repo already has real `backend/`, `frontend/`, `scripts/` and `frontend/tests/` directories.
- The root `.env.example` is replaced by per-app templates. `backend/.env.example` already existed, and `frontend/.env.example` was added.

## 9. Justification

The master prompt's own escape hatch, which says to adapt the structure and not create duplicate documentation or empty files, exists precisely for cases like this. Integration beats replacement. The owner's organic memory (brain.md) is good and stays canonical for technical lore.

## 10. Trade-offs accepted

Two roadmap artifacts at different granularity, cross-referenced. Legacy root docs coexist with the docs tree, cross-referenced rather than duplicated in content.

## 11. Consequences

Every future session has to follow AGENTS.md, including the read-first protocol, the workflow and the update duties. Documentation updates are part of Definition of Done.

## 12. Reversibility

High. Files can be reorganized cheaply. The discipline is the valuable part.

## 13. Review conditions

Revisit if agents routinely skip the read-first protocol, which would mean tightening or shortening the docs; if duplication emerges between the root and `docs/`, which would call for pruning; or if the owner finds the upkeep cost outweighs the continuity value at this scale.