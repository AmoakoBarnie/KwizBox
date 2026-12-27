# ADR 013 · Derive My Learning from graded attempts

Proposed implementation, 26 December 2026. See REQ-QUIZ-012 and the [learning API](../../02-architecture/API_DOCUMENTATION.md#personal-learning).

## Decision

Build an authenticated read model in the [quiz router](../../../backend-rust/src/routes/quiz/learning.rs). Use a single SQLite read transaction per request. The class filter limits the catalogue, progress and sessions. No caller can supply another learner as the owner. Keep the original Profile and grading contracts intact.

1. Start with existing topic counts. For a completed attempt with an unchanged stem, subject, class, diagram, choices, type and key, move its contribution from the issued topic to its current practice label if needed. Recalculate the existing confidence-weighted mastery score. Leave untraceable historical totals under their recorded labels.
2. Track the most recent graded answer to each matching active question. Retrieve display content from the current practice bank. This respects withdrawals and keeps private attempt identifiers out of the response. A later graded correct answer clears a miss. Local retries never submit a score.
3. Compute the plan from counts before the current UTC day. Prefer a weak topic and include new material when available. The [client](../../../frontend/src/learning.js) rotates ties and prefers different subjects. The journey is a suggested order, without prerequisite locks. The subject map requires five answers to label a strength (80% or above) or revision priority (below 60%).
4. Compute report accuracy as total correct divided by total answered, including short rounds and completed duels. Use the end date, falling back to creation for duels. Show change in percentage points only when both weeks contain answers.
5. The [tutor](../../../frontend/src/learningTutor.js) selects a prepared strategy by nearest-neighbour similarity within the subject. It compares word sets from the question and curriculum labels against labelled examples. It falls back to a subject prompt for weak matches. Class bands adjust the first hint and reflection. The bank supplies the explanation after the learner chooses. The tutor is available only in reviewed mode and only during unscored study.

## Trade-offs

The notebook follows the existing account and attempt lifecycle without a second store of learner answers. History processing grows with the number of completed attempts in that class. Measure latency before introducing a materialised index or changing attempt retention. The current view cannot reconstruct question-level mistakes for old aggregate-only records, offline play or duels.

Local retrieval avoids external learner-data transfers, model credentials and generated factual claims. Prepared hints may be broad. Check their fit when adding subjects. The reviewed bank remains the source of facts and answers.
