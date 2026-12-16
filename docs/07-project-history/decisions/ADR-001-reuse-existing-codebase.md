# ADR-001: Adopt and relocate the existing KwizBox codebase (no greenfield rebuild)

- **Date:** 2026-11-10
- **Status:** Accepted

## 1. Context

The owner started a professional initialization of KwizBox with a master prompt. Discovery found a substantially built application: a React PWA with FastAPI, 7,710 questions, an Android build, and security hardening underway. The code sat in about six copies on one machine, and the authoritative copy was four commits ahead of its GitHub remote. The owner named a new empty directory as the project home.

## 2. Requirements

One authoritative home. No data loss. Preserve Git history and the GitHub link. Do no unnecessary work before the release path: Supabase, deploy, APK, Play Store.

## 3. Options considered

1. Greenfield rebuild in the new directory under the new governance system, porting features over time.
2. Professionalize the existing repo in place (`~/Desktop/KwizBoz Andriod`).
3. Relocate the existing repo to the new home, then layer governance on top (chosen).

## 4. Advantages (per option)

1. A clean start, with the ideal structure from day one.
2. No copy step at all.
3. Every line of working software and the full history stays. Governance still gets applied. The old copy stays frozen as a safety net.

## 5. Disadvantages

1. It throws away months of working code. The reimplementation cost is enormous, and the risk of never catching up is high.
2. It keeps the confusing "KwizBoz Andriod" location and its mixed contents. Nothing separates it from the stale siblings.
3. It needs careful handling of gitignored data (trivia.db and .env) and the loose uncommitted changes.

## 6. Security implications

Option 3 meant copying secrets (`.env`) outside Git. That was handled out of band, with checksum verification, and nothing sensitive was committed. Option 1 would have reduced the secret sprawl, but at an unacceptable cost to function.

## 7. Performance implications

Nothing material. Repository speed comes from the filesystem, which ADR-002 covers.

## 8. Cost implications

Option 3 cost about an hour of careful migration. Options 1 and 2 would take days to weeks.

## 9. Decision

Move the whole existing repository to `/media/stephen/FILES/My Projects/KwizBox`, preserving history, branches and the GitHub remote. Capture the loose changes as a dedicated commit. Copy the gitignored essentials with checksum verification. Leave the old directory untouched as a frozen snapshot.

## 10. Justification

The code is proven: end-to-end flows, CI and hardening are in place, and the roadmap is mid-flight on deployment. Professionalization is about process and structure, not about rewriting software that works. Rebuilding would be the most expensive way to arrive at the same place.

## 11. Trade-offs accepted

- The new home inherits legacy artifacts such as `models.py.bak_before_pg` and older docs. They get cleaned up incrementally under the governance rules.
- Root docs mix older files (brain.md and project-log.md) with the new systems. That mix is deliberate. The old files were integrated rather than discarded.

## 12. Consequences

The governance docs describe a system as built, not a blank plan. REQUIREMENTS is as built. TRACEABILITY records the gaps that already exist. The frozen old copy still needs archiving or disposal, and that decision is pending with the owner.

## 13. Reversibility

High. The old copy remains intact, and GitHub retains the pushed history.

## 14. Review conditions

If the legacy structure blocks the release path, for example if CI cannot run on the FILES drive at an acceptable speed, reconsider the working-copy location (ADR-002) rather than the decision to adopt this codebase.