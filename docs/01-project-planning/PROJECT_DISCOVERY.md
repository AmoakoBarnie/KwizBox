# PROJECT_DISCOVERY.md

> Part of `docs/01-project-planning/`. The situation analysis performed on
> 2026-11-10 before professionalizing the project. Everything here was
> **verified against the machine and the repository**, not assumed.
> Changes after that date are recorded in `PROJECT_STATUS.md` and
> `ROADMAP.md`.

## 1. Confirmed facts

### Application

- KwizBox is NaCCA-aligned STEM trivia for Ghanaian learners.
- Stack: React 18 with a Vite PWA and Capacitor for Android. FastAPI with SQLAlchemy 2. SQLite live, with a proven SQLite-to-Postgres migration script. JWT auth with guest mode. 3D mascots built with React Three Fiber.
- Live data from `backend/trivia.db` on 2026-11-10: 7,710 questions across 16 subjects (Mathematics 3,335, Science 1,355, Physics 794, Computing 664, Chemistry 302, ICT 242, Biology 185, English 131, Social Studies 128, Economics 116, French 99, Geography 96, Agricultural Science 87, Government 75, RME 71, Elective Math 30). 12 class levels (B4 to B9, S1 to S3, SHS 1 to 3). Question types: 7,636 mcq plus 74 image_mcq. 38 users, 141 quiz sessions, and 1 challenge.
- Security was already partly hardened: rate limiting with slowapi, security headers, cookie auth, no answer-key leak in `/quiz/pack`, a JWT secret required through the environment with no default, gitleaks in CI, and credentials that had been sanitized from backup files.

### Repositories and copies (the scattering problem, now resolved)

| Location | Nature | Status |
|---|---|---|
| `/media/stephen/FILES/My Projects/KwizBox` | New authoritative home (this repo) | Live |
| `~/Desktop/KwizBoz Andriod` | Previous authoritative copy; Git repo; local main was 4 commits ahead of GitHub plus 5 uncommitted changes | Frozen snapshot, untouched |
| `~/kwizbox_clone` | Nov 3 clone | Stale |
| `~/Desktop/MY APP 2` | SHS curriculum docs only | Stale |
| `~/Desktop/trivia`, `~/ghana-stem-trivia-backup` | Early copies (Sep) | Stale |
| `~/Desktop/KwizBox` | Presentation slides and screenshots | Assets |
| `~/kwizbox-deploy` | Broken symlink (target deleted) | Broken |
| `~/kwizbox_*`, `~/trivia.db`, loose files in `~` | Fragments (data, drafts, scripts, README) | Fragments |

### GitHub

- `github.com/AmoakoBarnie/KwizBox` is public with 47 commits, and `origin` points at it.
- Local work was ahead of GitHub (4 hardening commits), not behind. The migration source had to be the local copy, not a GitHub clone.
- Open PR #2, "Add 180 reviewed questions for B4-B9" (branch `manus/add-180-questions-546-725`), was not merged. The decision was pending.
- The `gh-pages` branch held a legacy static frontend deploy (3 unique commits).
- Branch `main` had been mis-tracked to `origin/mascot-3d-and-models` locally. This was fixed during the migration.

### Environment

- Dev host: Linux Mint, with no KVM. The Android emulator runs in TCG software mode only. The Android 11 AVD `kwizbox_a11` works; the Android 14 WebView crashes.
- The new repo home is on an NTFS drive (`/media/stephen/FILES`, 432 GB, 173 GB free), mounted through FUSE. That is slower for many-small-file operations. Git mitigations were applied (`core.fileMode=false`, `core.untrackedCache=true`). The tree has no symlinks.
- The NVMe home disk has 37 GB free. It was the recommended alternative; the owner chose the FILES drive.
- Ports: backend 8001 (8000 is MusicApp), frontend 5173 and 5174 (Vite auto-increment).
- The `sqlite3` CLI is not installed. `bcrypt` is pinned to 4.0.1 for passlib compatibility.
- A Supabase project exists: `gfjcoowxijvmmkdwciwq`, Europe region, free tier. The connection string was not yet provided (owner action).

## 2. Assumptions (made during initialization; correct me if wrong)

- A1: The GitHub repo `AmoakoBarnie/KwizBox` is the intended canonical remote. The owner confirmed this ("the same thing").
- A2: "Option 2" (everything on the FILES drive) was a deliberate owner choice accepting the NTFS trade-offs.
- A3: The old `~/Desktop/KwizBoz Andriod` copy should stay untouched for now. The owner did not approve committing to it, and nothing was modified.
- A4: Continuing the roadmap (Supabase, then deploy, then APK, then Play Store) remained the priority order per the then-current roadmap. It needed re-confirmation at the approval gate.

## 3. Open questions

- Q1: Should PR #2's 180 questions be merged into the bank?
- Q2: What should happen to the roughly 6 stale copies (archive or delete)?
- Q3: Is the Fly.io backend (`kwizbox-still-bush-3080.fly.dev` per `frontend/.env.production`) live and current, or should deployment be redone as part of M2?
- Q4: What is the guest data retention policy? Guests are device-local only, and this needed confirming before Play Store review.
- Q5: What is the business model (free, or school licensing later)? It affects the Play Store listing and data-processing agreements.

## 4. Recommendations

- R1: Push the 5 local commits to GitHub promptly. Until then, the newest security hardening exists only on this machine.
- R2: Archive the stale copies into one clearly labelled folder with a manifest, rather than deleting them. Decide after the new home is proven.
- R3: Complete M1 (Supabase) before any new feature work. It unblocks the whole release path.
- R4: Keep the live question bank backed up (a git bundle plus a copy of `trivia.db`) before running any migration.
- R5: Add automated backups of `trivia.db` to the deployment milestone.

## 5. Decisions requiring owner approval

- D1: Approve this initialization (approval gate, master prompt section 16).
- D2: Approve `git push origin main` (this publishes 5 commits).
- D3: PR #2 disposition.
- D4: Stale-copy handling plan.
- D5: Start of M1 (development authorization).

All five were recorded in `PROJECT_STATUS.md` under "Pending decisions".