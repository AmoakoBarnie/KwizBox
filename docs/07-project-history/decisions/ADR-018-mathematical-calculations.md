# ADR 018 — Exact numeric answers in Free Play

Accepted 2026-12-28 for Upgrade 5.

## Context

A learner entering 0.75, 3/4 or 6/8 has given the same value. A task that asks for simplest form also tests notation. Speed rewards can discourage written working.

## Decision

Opt in to a separate online Mathematics activity. Keep the existing reviewed question and frozen attempt model. Attach the answer format, fixed display unit and hints from a catalogue indexed by ID. Hide choices and worked solutions before grading. For calculation and reading rows, allow withdrawal by activation status and prevent deletion or direct edits that would break the link.

Parse bounded nonnegative numbers as exact integer ratios. Validate notation separately and keep authority with the server. Use the same acceptance rules for already graded, local revision. Ignore speed in official scoring and retain streak and first-attempt behaviour. Keep the drawing and notes in component state.

## Consequences

Existing packs and competitive modes keep their previous formats. No calculator expression evaluation or automatic unit conversion is supported. A learner must first convert to the displayed unit. Numeric grading measures the result. It cannot assess a learner’s drawing or reasoning. Reviewers must verify the [worked material](../../05-testing/UPGRADE_5_REVIEW.json) when a question changes.
