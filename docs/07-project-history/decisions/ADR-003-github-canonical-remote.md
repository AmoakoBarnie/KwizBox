# ADR-003: GitHub `AmoakoBarnie/KwizBox` as the canonical remote

- **Date:** 2026-11-10
- **Status:** Accepted

## 1. Context

The project needs exactly one canonical off-machine remote. One exists: `github.com/AmoakoBarnie/KwizBox`, a public repo with 47 commits, PR #2 open and a gh-pages legacy branch. The owner confirmed it is the intended repo, saying "the same thing".

## 2. Requirements

A single source of remote truth. Push access, with SSH configured and verified. Secret scanning in CI. Free hosting.

## 3. Options considered

1. Keep the GitHub repo as the canonical remote (chosen).
2. Create a new repo, for example to escape history with old secrets.
3. Multiple remotes, GitHub plus a second provider, for redundancy.

## 4. Advantages and disadvantages of option 1

Option 1 preserves history, stars, CI, Pages and Actions, and it costs nothing to migrate. The disadvantage is that history is public, so any past secret leak is permanent. The mitigation is that credentials were sanitized before relocation and gitleaks runs in CI.

Option 2 might give cleaner naming, but it loses history, stars and CI, and it requires re-provisioning secrets everywhere.

Option 3 gives redundancy, but it doubles the secret surface and the push discipline.

## 5. Security implications

The repo is public, so secrets stay in GitHub Secrets or Fly secrets only, with the gitleaks gate in CI, which is already present. If a secret ever lands in history, rotate it immediately using the security doc's incident procedure. A history rewrite on a public repo does not unpublish forks or caches.

## 6. Performance implications

None.

## 7. Cost implications

Free tier, with Actions minutes staying inside the free allocation.

## 8. Decision

`git@github.com:AmoakoBarnie/KwizBox.git` stays as `origin`. Branch `main` is canonical. Feature branches merge through PRs. `main` must stay deployable.

## 9. Justification

The existing linkage, the verified SSH access, the CI that is already wired, and the owner's confirmation.

## 10. Trade-offs accepted

All future work is publicly visible. Legacy branches such as gh-pages and manus/* remain as historical artifacts until someone deliberately cleans them up.

## 11. Consequences

The five outstanding commits need pushing, pending owner approval, to re-synchronize. PR #2's fate still needs a decision. Consider archiving stale branches after M4.

## 12. Reversibility

Medium. Remotes can be re-pointed at any time, but published history is effectively irreversible.

## 13. Review conditions

Revisit if the owner wants private development with a repo visibility toggle, an organizational account, or a second remote for disaster redundancy.