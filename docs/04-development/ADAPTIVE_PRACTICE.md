# How practice questions are chosen

A learner misses a question about quarters. They see the answer and its explanation. After answering two more questions they can try it again from the feedback panel. Their original mark stays on the scorecard. In another Free Play round they might get a different question about quarters or fractions. A later review checks whether they remember the original answer.

## During a round

Free Play and Offline Practice show the supplied explanation after each checked answer when available. Queue misses in order. Once two more questions have been answered, offer the oldest eligible miss below the current feedback. A skipped prompt remains available during the round. After one retry, remove that item on Next. A short pack or a late miss may leave no room for a retry. The results screen still reviews every graded answer.

The retry reads only the already checked question. It makes no request, adds no XP, leaves the streak and grade unchanged, and runs after the current answer timer stops. Offline answers stay local. This queue lives only for the current quiz.

## After a Free Play round

The optional Perfect Run goal uses the original grades and needs a full 12/12. Both the initial Perfect Run and **Try Perfect Run Again** omit recent browser exclusions. This keeps a pool of 12 eligible even after a learner tries some of its questions. Ordinary Free Play still sends recent exclusions. The chooser checks the read-only class preview before enabling the goal. A later withdrawal can shorten a round, which then counts as practice. Keep the curriculum filters and request a new attempt. The goal flag stays in the client, and the server still selects and grades the pack.

The results screen builds revision items from incorrect graded answers and matches diagrams from the issued pack by question ID. It scores shuffled choices by original option index. The numerator counts correct retries and the denominator counts answered revision items. This practice makes no grading requests. The panel is available only in the browser document that submitted the quiz. Refreshing keeps the summary and removes the panel.

## Choosing the next Free Play pack

The server runs the following algorithm before issuing a scored attempt. It uses the existing player identity, including a guest session with an identity. Anonymous callers start with shuffled candidates and skip the history steps.

1. Filter the current question bank by active status, class, subject, topic, subtopic, difficulty and requested exclusions. Every chosen ID must belong to this pool. The client drops recent exclusions after ten minutes and clears them if the pool runs out or the player changes.
2. Read up to 32 of the player's latest completed non-daily attempts in the class and subject scope, including Mixed. Process marks oldest first. A wrong answer resets that question's run to zero. A correct one adds one. Use the latest completion time for the next interval.
3. Reserve up to one quarter of the pack, rounded up, for due questions. Misses come first, then the earliest due time. A miss is due after ten minutes. One, two, three and four or more consecutive correct grades put it due after one, three, seven and fourteen days respectively.
4. For up to another third, rounded up, start with the latest unresolved mistakes. For each, find one unseen question in the same subject and topic. Prefer the same subtopic, then a level one step easier, then the same difficulty. Randomize equivalent choices. Never widen the learner's filters.
5. Fill remaining slots with random unseen questions, then older seen ones when needed. Small pools can require repeats before a review interval expires. Shuffle once and freeze the pack. The grading service continues to require every issued question exactly once, in order.

The review intervals and quotas are initial settings. They are scheduling preferences, not claims about a learner's mastery. No additional learner data is stored. Offline downloads skip adaptive scheduling. Daily Challenge, Live Duel and legacy packs keep their existing selection rules.

## Variety in SHS 1 Mathematics

For general Mathematics and Mixed practice, including anonymous requests and Offline downloads, the selector sets aside repeated “Solve for x” drills after one per six places, rounding up. A full round of 12 will usually include at most two. Specific topic and subtopic practice stays available without this limit.

Due questions lead the queue with related examples and unseen items next. If three identical drills are due, another kind of eligible question can take the third place. When there are too few fresh alternatives, use the reserved drills before recycling ordinary older questions. The same rule applies within the older pool. This preserves the requested length and respects exclusions and difficulty. The catalogue test checks the 199 IDs against the wording.

For a checked wrong answer to a supported equation, substitute the learner’s chosen integer and show the distance above or below the target. Keep the original worked solution. Skip the extra hint if the stored key does not solve the equation or the wording differs.

Implementation lives in [the selector](../../backend-rust/src/routes/quiz/practice.rs), [Quiz](../../frontend/src/pages/Quiz.jsx) and [PracticeFeedback](../../frontend/src/components/PracticeFeedback.jsx).

## Showing progress and explanations

The trail shows up to five nearby topics. The full list stays open for review, and changing the highlighted topic leaves the server mastery record untouched. The Theme Shop uses sample markers. In practice, local diagrams supplement supported checked answers about gravity, fractions and water. Text explanations remain available, and existing question diagrams take precedence. Results keep the original question numbers when learners sort missed answers first. Only eligible current-session Free Play answers enter unscored revision.
