# ADR 017 — Reading comprehension in Free Play

Accepted on 2026-12-27 for Upgrade 4.

## Context

A question about a passage needs its source text throughout play and revision. Filtering or shuffling individual questions can split a passage. Sending an answer excerpt in a pack would give away clues before the learner answers.

## Decision

Use an explicit reading option for online BS4–BS6 English. Store each original text once in a reviewed catalogue linked to three ordered question IDs. Select whole groups after active, class and eligibility checks. Prefer groups without a recorded answer, then groups with the oldest last use. Keep the existing attempt, grading and reward paths for each question.

Freeze the passage and the corresponding excerpt with the attempt. Send only the passage before answering. In the reading view, hide choices and pause the local speed clock. Reopening the text after grading highlights the excerpt. The server attempt lifetime remains unchanged.

## Consequences

Packs repeat text so any item can stand alone in feedback, mistakes or notebook practice. A disabled question can reduce the available library by a whole passage. Existing clients receive no reading items by default. Changes to text, linkage or keys require a rebuild and a fresh [editorial review](../../05-testing/UPGRADE_4_REVIEW.json). Installing the batch is a separate database operation.
