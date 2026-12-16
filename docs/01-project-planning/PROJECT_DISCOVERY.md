# PROJECT_DISCOVERY.md

Part of `docs/01-project-planning/`. The situation analysis performed on 2026-11-10 before professionalizing the project. Everything here was verified against the machine and the repository, not assumed.

Numbers quoted below are from that date. A later section records what changed since.

## 1. Confirmed facts

### Application

KwizBox is NaCCA-aligned STEM trivia for Ghanaian learners.

The stack at that time: React 18 + Vite PWA, with Capacitor for Android; FastAPI + SQLAlchemy 2; SQLite live, with a proven SQLite-to-Postgres migration script; JWT auth with guest mode; and 3D mascots built with React Three Fiber.

The live database on 2026-11-10 held 7,710 questions across 16 subjects: Mathematics 3,335, Science 1,355, Physics 794, Computing 664, Chemistry 302, ICT 242, Biology 185, English 131, Social Studies 128, Economics 116, French 99, Geography 96, Agricultural Science 87, Government 75, RME 71, and Elective Math 30. It had 12 class levels (B4–B9, S1–S3, and SHS 1–3), 7,636 MCQ questions plus 74 image questions, 38 users, 141 quiz sessions, and 1 challenge.

Security was partly hardened already: rate limiting with slowapi, security headers, cookie auth, no answer-key leak in `/quiz/pack`, a required JWT secret from the environment with no default, gitleaks in CI, and credentials previously sanitized from backup files.

### Repositories and copies

The scattering problem was resolved by choosing one home.

| Location | Nature | Status |
|---|---|---|
| `/media/stephen/FILES/My Projects/KwizBox` | New authoritative home | Live |
| `~/Desktop/KwizBoz Andriod` | Previous authoritative copy; local main was 4 commits ahead of GitHub plus 5 uncommitted changes | Frozen snapshot, untouched |
| `~/kwizbox_clone` | November 3 clone | Stale |
| `~/Desktop/MY APP 2` | SHS curriculum docs only | Stale |
| `~/Desktop/trivia`, `~/ghana-stem-trivia-backup` | Early copies from September | Stale |
| `~/Desktop/KwizBox` | Presentation slides and screenshots | Assets |
| `~/kwizbox-deploy` | Broken symlink; target deleted | Broken |
| `~/kwizbox_*`, `~/trivia.db`, loose files in `~` | Fragments: data, drafts, scripts, README | Fragments |

### GitHub

`github.com/AmoakoBarnie/KwizBox` is public, with 47 commits and a remote named `origin`.

Local work was ahead of GitHub (4 hardening commits), not behind. That meant the migration source had to be the local copy, not a GitHub clone.

PR #2, "Add 180 reviewed questions for B4–B9", was open on branch `manus/add-180-questions-546-725` and not yet merged. The `gh-pages` branch holds a legacy static frontend deploy with 3 unique commits. The local `main` had been mis-tracked to `origin/mascot-3d-and-models`; that was fixed during the migration.

### Environment

- Dev host: Linux Mint, with no KVM. The Android emulator runs in TCG software mode only. The Android 11 AVD `kwizbox_a11` works; the Android 14 WebView crashes.
- The new repo home is on an NTFS drive (`/media/stephen/FILES`, 432 GB with 173 GB free) mounted through FUSE. Many-small-file operations are slower. Git mitigations were applied (`core.fileMode=false`, `core.untrackedCache=true`), and the tree has no symlinks.
- The NVMe home disk had 37 GB free. It was the recommended alternative, but the owner chose the FILES drive.
- Ports: backend 8001 (8000 is MusicApp), frontend 5173/5174 with Vite auto-increment.
- The `sqlite3` CLI is not installed. `bcrypt` is pinned to 4.0.1 for passlib compatibility.
- A Supabase project exists: `gfjcoowxijvmmkdwciwq`, Europe region, free tier. The connection string had not been provided yet.

## 2. Assumptions

These were made during initialization.

- A1: `github.com/AmoakoBarnie/KwizBox` is the intended canonical remote. The owner confirmed it was "the same thing".
- A2: Putting everything on the FILES drive was a deliberate owner choice that accepted the NTFS trade-offs.
- A3: The old `~/Desktop/KwizBoz Andriod` copy should be preserved untouched for now. The owner did not approve committing to it, and nothing was modified.
- A4: Continuing the roadmap (Supabase, deploy, APK, Play Store) remained the priority order, to be re-confirmed at the approval gate.

## 3. Open questions

- Q1: Should PR #2's 180 questions be merged into the bank?
- Q2: What should happen to the six stale copies: archive or delete?
- Q3: Is the Fly.io backend live and current, or should deployment be redone as part of M2?
- Q4: What is the guest data retention policy? Guests are device-local only. Confirm this stays intended before Play Store review.
- Q5: What is the business model, free or school licensing later? This affects the Play Store listing and data-processing agreements.

## 4. Recommendations

- R1: Push the five local commits to GitHub promptly. Until then, the newest security hardening exists only on this machine.
- R2: Archive the stale copies into one clearly labelled folder with a manifest, rather than deleting them. Decide after the new home is proven.
- R3: Complete the Supabase migration before any new feature work, because it unblocks the whole release path.
- R4: Back up the live question bank with a git bundle and a `trivia.db` copy before running any migration.
- R5: Add automated backups of `trivia.db` to the deployment milestone.

## 5. Decisions needing owner approval

- D1: Approve this initialization, per the master prompt approval gate.
- D2: Approve `git push origin main`, which publishes five commits.
- D3: Decide PR #2's disposition.
- D4: Decide the stale-copy handling plan.
- D5: Authorize the start of M1.

All five are recorded in `PROJECT_STATUS.md` under "Pending decisions".

## What changed since this snapshot

- PR #2's 180 questions merged on 2026-11-10. The bank reached 7,890, then 7,922 after later imports. The split is 7,761 MCQ, 80 image MCQ, and 17 true/false.
- The Postgres migration was rejected, so M1 is closed and the app stays on SQLite.
- The backend is live at `https://kwizbox-gh.fly.dev`, deployed 2026-11-14 on Fly.io in Johannesburg.
- The Android rebuild moved to the M3 branch. Play Store submission is still pending.
- Q1, Q3, and D2 are settled. Q2, Q4, and Q5 remain open.