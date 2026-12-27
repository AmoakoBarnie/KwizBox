# ADR 016 · Matching and diagram labelling

2026-12-27 · Implemented on the feature branch

## Context

Learners need to connect prompts to answers even on small screens and when a diagram fails to download. An older client would interpret these options as single choices.

## Decision

Reuse the four-position permutation from [ADR 015](ADR-015-interactive-answers.md). Each prompt maps to one distinct choice. Keep the matching key on the server until feedback. Use an explicit capability flag to protect existing clients. Require all four connections for credit and report the individual results for revision.

A diagram has the same response shape. Each approved 480 × 320 SVG has numbered markers centred at x = 40 or 440 and y = 80 or 240. Use proportional HTML targets and alternative descriptions. Admin authors select from local reviewed assets. Keep the reviewed file hashes, item hashes, curriculum indicators and independent keys together in the [review evidence](../../05-testing/UPGRADE_3_REVIEW.json).

## Consequences

This avoids a new schema, arbitrary media uploads and coordinate-based grading. Four fixed markers limit layout flexibility. Adding art requires reviewing the rendered image, descriptions and every dependent prompt, updating the allowlist and revalidating the bank. Variable-sized sets need a separate contract.
