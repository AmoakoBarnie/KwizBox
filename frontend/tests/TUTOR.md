# Guided AI Tutor

Open **My Learning** and choose **Try it** on Today, **AI Tutor** on a Journey topic, or a question from the Mistake Notebook. These lessons are available in reviewed practice. A lesson can contain one to three questions. Closing it clears the lesson.

## Teaching and retries

1. Ask for a clue, then a method. The tutor matches the question and curriculum labels to prepared subject strategies.
2. Try an answer. A first miss offers a clue and a choice between trying again and seeing the solution. The learner can edit their existing work. Reading evidence, listening transcripts and interactive corrections remain hidden during the retry.
3. A correct response, second miss or explicit reveal shows the reviewed explanation and a question to check understanding. Selected arithmetic stems also get three worked steps. The numeric result must match the reviewed key exactly. Other questions keep the reviewed explanation.
4. Choose a follow-up when available. Another example from the same skill takes priority. With similar material available, a learner who needed support gets an easier item and an independent answer leads to a harder one. A replay clears the previous work.

## Question sources

Today and Journey request up to three classic practice questions for the selected class, subject and topic. The notebook uses related mistakes first. For an isolated non-listening mistake, a follow-up can request more examples from that topic. Some topics have a single item. A failed request leaves the current solution in place.

Hints and responses stay on the device. The tutor does not submit scores or change the notebook. A correct answer in a graded round is still required to clear a mistake.

## Checks

From the frontend directory, run `node --test tests/learningTutor.test.js tests/tutorPractice.test.js` for strategy selection, spoiler checks, question filtering, ordering and arithmetic. Run `node tests/run-gameplay-browser.mjs` for the browser suite including the 320-pixel tutor journey. The browser test uses local fixtures for guided practice, reading, dictation, multi-select, calculation notes and the unreviewed fallback.
