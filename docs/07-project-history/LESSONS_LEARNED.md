# LESSONS_LEARNED.md

> Part of `docs/07-project-history/`. Reusable technical knowledge: mistakes, discoveries, and the reasoning behind them. Append-only, dated, specific. This file absorbs and continues the lore that used to live only in `brain.md`.

## Repository & data management

### 2026-11-10 — `git clone` does not carry gitignored data

Relocating a repo by clone alone would have silently lost `backend/trivia.db` (the whole question bank plus user data), `backend/.env`, and `frontend/.env`.

Git deliberately ignores ignored files. "The repo" and "the project" are different sets.

Before any relocation, run `git status --ignored` and diff the file list against what actually matters. Copy ignored-but-precious files explicitly, then verify by checksum with `md5sum` on both sides.

### 2026-11-10 — Verify which copy is authoritative before trusting any of them

About six copies of KwizBox existed across the machine, and two looked equally plausible. Choosing by recency alone could have lost four commits of hardening.

`git fetch` plus `git log origin/main..main` plus `git log main..origin/main` proved the local copy was a strict superset of GitHub.

Evidence beats intuition. Compare commit graphs, not folder dates.

### 2026-11-10 — A clone's branch tracking can be wrong; fix it immediately

Local `main` was tracking `origin/mascot-3d-and-models`, a feature branch, which made `git status` report misleading ahead and behind numbers.

The fix was `git branch --set-upstream-to=origin/main main`.

## Filesystems & performance

### 2026-11-10 — NTFS/FUSE costs on developer workflows

The repo now lives on an NTFS data drive mounted through FUSE. Large file copies are fine. Operations over thousands of tiny files (npm installs, venv creation, git object walks) run noticeably slower than on ext4.

Two mitigations are in place: `core.fileMode=false` (NTFS exec-bit noise) and `core.untrackedCache=true` (faster `git status`). The tree has no symlinks, which I verified.

Prefer a native filesystem for working repos where you can. If the owner chooses capacity or convenience instead, that is a valid call. Document the trade-off (ADR-002) and never copy `venv` or `node_modules` between locations, because they embed absolute paths. Regenerate them.

## From the pre-initialization era (kept, verified valuable)

### A shared distance/time constant is a trap

Reusing one number as both a distance and a time divisor produces values that look plausible in each place and are wrong in both. The mascot locomotion bug ran 200 second crossings instead of roughly 8 seconds.

### Verify motion by measuring, and select the right elements

`.mascot-track > div` also matched dust-particle divs at x=0, which read as "static mascots". Filter to elements containing a `canvas`. Eyeballing animation is not verification. `measure-locomotion.mjs` asserts span, facing flips and bob amplitude.

### CSS `no-motion` does not stop JS-driven motion

`prefers-reduced-motion` CSS rules only neutralize CSS animations and transitions. `useAnimationFrame` locomotion needs its own guard inside the component. `verify-reduced-motion.mjs` asserts this.

### `useTransform` must not be called inside the `style` object

It creates a new transform on every render. Compute transforms at the top level.

### Mascot GLB pipeline facts

- Meshopt-compressed GLBs need `MeshoptDecoder` in `Mascot3D.jsx`. Without it the mesh fails to load silently.
- Do not use gltfpack `-cf` (it splits a fallback `.bin`, which breaks the GLB) or `-cc` (Draco, and no DRACOLoader is configured).
- Blender cannot read meshopt glTF. Author from the uncompressed GLB and compress last. Any "verified in Blender" claim must name the file that was opened.
- Clip names are load-bearing: `idle`, `celebrate`, `encourage`, `walk` and `blink` must match exactly. A missing clip is a silent no-op.
- `models/` is the source library. The browser loads `frontend/public/assets/mascots-v2/animated/`, so masters must be copied over or changes never reach the app.

### SQLite `create_all()` never alters existing tables

Schema evolution is handled by idempotent `ALTER TABLE` and `CREATE INDEX` migrations in `database.py`. New columns have to go through that pattern.

### bcrypt 4.0.1 pin

Newer bcrypt breaks `passlib` at import. Upgrading means migrating auth off passlib first, which is a deliberate, tested change and never a casual `pip install -U`.

### Ports are a shared machine resource

8000 and 5173 belong to another project on this host. KwizBox standardized on 8001, and Vite auto-bumps 5173 to 5174. Document your ports or lose an afternoon.