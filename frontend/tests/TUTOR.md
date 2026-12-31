# Guided AI Tutor

Open **My Learning** and choose **Try it** on Today, **AI Tutor** on a Journey topic, or a question from the Mistake Notebook. These lessons are available in reviewed practice. Closing the lesson clears the current answers.

## Session length

On Today or Journey, choose **3**, **6** or **12** under **Tutor questions** before you start. The default is three questions on the selected topic. Tick **Use any topic in this subject** to draw from the whole subject in the current class. A single topic may have fewer examples. The counter reflects the distinct questions available, and the tutor explains a short session before the first answer. The length controls do not affect graded rounds or the Mistake Notebook.

## Teaching and retries

1. Ask for a clue, then a method. For 6 × 7, the first hint pictures six rows of seven. The next uses 5 × 7 = 35 and leaves the last addition to the learner. Reading and listening prompts point to relevant evidence without quoting it. Calculation activities retain their authored hints.
2. Try an answer. A first miss offers a clue and a choice between trying again and seeing the solution. The learner can edit their existing work. Reading evidence, listening transcripts and interactive corrections remain hidden during the retry.
3. A correct response, second miss or explicit reveal shows the reviewed explanation and a question to check understanding. Selected arithmetic stems also get three worked steps. The numeric result must match the reviewed key exactly. Other questions keep the reviewed explanation.
4. Choose a follow-up when available. Another example from the same skill takes priority. With similar material available, a learner who needed support gets an easier item and an independent answer leads to a harder one. A replay clears the previous work.

## Try a step

On supported maths multiple-choice questions the first hint includes an optional whole-number step. For 6 × 7, enter 12 to see why adding 5 and 7 misses the point. Enter 35 to check the five rows and get a prompt for the last row. **Check step** and Enter both work. Edit to try again, choose **One more hint** to skip ahead, or answer the question directly. Checking a step never uses up a quiz attempt. Each new question starts fresh.

For 2x + 5 = 35, first find what 2x equals. If a learner then selects x = 20, the tutor shows that this makes the left side 45, which is 10 above the target. The complete solution waits until the learner succeeds, tries twice or asks to see it.

## How hints are selected

The tutor checks the activity format and any dedicated curriculum guide. For recognised maths prompts it uses the numbers in the question. Otherwise the strongest complete set of example terms in the question takes priority over curriculum labels. If none fits, it offers a broader subject method. Class bands affect some openings and the reflection. Hints do not read answer options, keys, explanations or transcripts. Retry feedback can refer to the learner’s submitted choice.

## Question sources

Today and Journey request a single classic practice pack of the chosen size. The class and subject stay fixed. The tutor drops repeated IDs and repeated prompts. The notebook keeps a focused session of up to three questions, using related mistakes first. For an isolated non-listening mistake, a follow-up can request more examples from that topic. Some topics have a single item. A failed request leaves the current solution in place.

Hints and responses stay on the device. The tutor does not submit scores or change the notebook. A correct answer in a graded round is still required to clear a mistake.

## Checks

From the frontend directory, run `node --test tests/learningTutor.test.js tests/tutorPractice.test.js` for strategy selection, spoiler checks, question filtering, ordering and arithmetic. Run `node tests/run-gameplay-browser.mjs` for the browser suite including the 320-pixel tutor journey. The browser test uses local fixtures for a 12-question session, short packs, guided practice, reading, dictation, multi-select, calculation notes and the unreviewed fallback.
