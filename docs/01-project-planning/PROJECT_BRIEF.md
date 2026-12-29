# PROJECT_BRIEF.md

> Part of `docs/01-project-planning/`. What KwizBox is and why it exists.
> Verified against the live system 2026-11-10.

## What we are building

KwizBox is a mobile-first STEM trivia app for Ghanaian learners, built to the NaCCA curriculum. Learners pick a class level and a subject, answer quiz rounds of usually 12 questions, and earn points through streaks, combos, and badges. They climb leaderboards and challenge friends head-to-head with shareable codes. A 3D mascot reacts to their answers.

The question bank holds 7,922 questions, 7,858 of them active. It grew from 3,230 to 7,710, then to 7,890 when PR #2's 180 were merged on 2026-11-10, and to 7,922 after 32 later additions. The 64 retired duplicates remain in the file but are inactive.

## Why we are building it

- Learning in Ghana is exam-oriented and content-scarce. Practice material that feels like a game, not a past paper, is rare.
- Most target devices are low-end Android phones on metered or 3G data. The app is built mobile-first and low-data: a PWA, small payloads, and a cached shell.
- The question bank is large and tagged by curriculum (class, subject, strand, topic, sub-topic, difficulty). That supports targeted practice instead of random trivia.

## Who will use it

- **Primary users:** learners from Primary 4 (B4) through JHS 3 (B9), about 9 to 16 years old, plus senior-level students (S1 to S3, SHS 1 to 3) added in later phases.
- **Secondary:** teachers, who get school codes and class leaderboards, parents, and school administrators. Administrators get a dashboard for users, questions, school codes, audit, and exports.
- **Guest mode:** anyone can play without registering. The device holds a session cookie. Online progress belongs to a server guest record, stays off leaderboards and does not transfer at signup.

## What success looks like

- The app runs on a low-end Android phone over 3G without frustration.
- Learners return. Streaks, a daily challenge, and friend challenges should bring them back.
- The app reaches the public. The backend runs on Fly.io, the Play Store listing goes live in M4, and policy pages (Privacy, Terms, Cookie) are in place under `frontend/src/pages/`.
- The question bank keeps growing with reviewed content (7,890 today).

## Project boundaries

**In scope:** the trivia app as a web PWA and an Android build through Capacitor, its backend API, the question bank and the tooling around it, deployment, and the admin dashboard.

**Out of scope for the current milestone:** offline quiz packs, push notifications, multi-language support in Twi, Ga, or Ewe, analytics dashboards, adaptive difficulty, and monetization. See `SCOPE.md`.

## Current status in one paragraph

The core loop works: register or play as a guest, choose a quiz, play, see results, and find progress, leaderboards, challenges, and admin tools. There is an Android build. The app has been live on Fly.io since 2026-11-14 at https://kwizbox-gh.fly.dev. M1, the move from SQLite to Postgres, was rejected by the owner and is out of scope, so the app stays on SQLite. Production moved to a Rust backend on 2026-12-11 (release v9), with FastAPI kept in the repo for parity checks and rollback. M3, rebuilding the Android APK against the public backend, is next, followed by the Play Store submission in M4. Security work, including rate limits, security headers, cookie auth, and secret scanning in CI, is ongoing.