-- Use the same live withdrawal and source checks as the original reviewed bank.
-- New packs of every format use the supported class and subject. An absent
-- path withdraws the item from selection, without changing the source row.
CREATE TEMP VIEW practice_questions AS
SELECT q.id, q.source_class, q.source_question, q.source_subject, p.class_level,
       p.subject, p.topic, p.sub_topic, p.topic AS strand, q.difficulty, q.question,
       q.option_a, q.option_b, q.option_c, q.option_d, q.answer_index, q.explanation,
       q.question_type, q.image_url, q.is_active
FROM learner_questions q JOIN practice_paths p
  ON p.id = q.id AND p.original_subject = q.subject AND p.original_class = q.class_level
