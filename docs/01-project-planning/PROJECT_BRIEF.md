# PROJECT_BRIEF.md

Part of `docs/01-project-planning/`. What KwizBox is and why it exists.

## What we are building

KwizBox is a mobile-first STEM trivia app for Ghanaian learners, aligned to the NaCCA curriculum. Learners pick a class level and subject, answer quiz rounds (usually 12 questions), earn points with streaks and combos, collect badges, climb leaderboards, and challenge friends head-to-head with shareable codes. A 3D mascot reacts to their answers.

The question bank holds 7,922 reviewed questions. It grew from 3,230 to 7,710 to 7,890, and PR #2's 180 merged on 2026-11-10.

## Why we are building it

- Learning in Ghana is exam-oriented and short on content. NaCCA-aligned practice that feels like a game, not a past paper, is rare.
- Most target devices are low-end Android phones on metered or 3G data. The app is mobile-first and low-data: a PWA, small payloads, and a cached shell.
- The bank is large and curriculum-tagged (class to subject, strand, topic, sub-topic, and difficulty), so practice can target what a learner needs instead of serving random trivia.

## Who will use it

- **Primary:** learners from Primary 4 (B4) to JHS 3 (B9), about 9 to 16 years old, plus senior students (S1–S3, SHS 1–3) added in later phases.
- **Secondary:** teachers (school codes and class leaderboards), parents, and school administrators (admin dashboard for users, questions, school codes, audit, and exports).
- **Guest mode:** anyone can play without registering. The session is device-local, and guests are excluded from leaderboards by design.

## What success looks like

- Playable on a low-end Android phone over 3G without frustration.
- Learners come back: streaks, a daily challenge, and friend challenges.
- The app is published: a public backend on Fly.io, a Play Store listing, and policy pages in place (Privacy, Terms, and Cookie under `frontend/src/pages/`).
- The bank keeps growing with reviewed content.

## Project boundaries

**In scope:** the trivia app (web PWA plus Android through Capacitor), its backend API, the question bank and its tooling, deployment, and the admin dashboard.

**Out of scope for the current milestone:** offline quiz packs, push notifications, multi-language (Twi, Ga, and Ewe), analytics dashboards, adaptive difficulty, and monetization. See `SCOPE.md`.

## Current status

The core loop works end to end: register or guest, choose a quiz, play, see results, and use progress, leaderboards, challenges, and the admin dashboard. An Android build exists. The public backend has been live on Fly.io since 2026-11-14.

The Postgres migration was rejected, so the app stays on SQLite. Current work centers on the Android rebuild against the public backend and, after that, Play Store submission.