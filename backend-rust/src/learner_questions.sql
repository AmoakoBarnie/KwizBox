-- Only reviewed text and keys reach learners. An admin can withdraw a row
-- immediately. A replacement stem or change of class needs a new review.
CREATE TEMP VIEW learner_questions AS
SELECT r.*, q.is_active
FROM reviewed_questions AS r JOIN main.questions AS q ON q.id = r.id
WHERE q.is_active = 1
  AND ((q.subject = COALESCE(r.source_subject, r.subject)
        AND q.class_level = r.source_class AND q.question = r.source_question)
    OR (q.subject = r.subject
        AND q.class_level = r.class_level AND q.question = r.question))
