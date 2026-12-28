# ADR 019 — English listening practice

Accepted 2026-12-28 for Upgrade 6.

## Context

Playback time varies by connection, device and listening needs. Two different tasks can share a recording, and early transcript access gives away dictation answers.

## Decision

Use a separate Free Play option for BS4–BS6 English and the existing reviewed catalogue, activation checks and server-issued attempts. Serve pre-recorded mono MP3s from the application origin. Browser speech synthesis would vary by installed voices. Download only on demand and support byte ranges. No microphone, new database table or runtime voice provider is required.

Choose one task per recording per round and favour unheard clips among unanswered tasks. Only assisted multiple-choice rounds expose the transcript before grading. The server ignores speed and retains the existing score, first-correct and retry rules. Notebook practice and revision use the same answer normalisation.

## Consequences

A learner can hear a recording more than once and encounter the second task in a later round. This is practice, not a secure listening examination. Assisted practice covers comprehension without testing spelling. Each changed recording requires a new review and a new versioned URL to keep cached playback consistent. Audio review and answer evidence are recorded in [the batch manifest](../../05-testing/UPGRADE_6_REVIEW.json).
