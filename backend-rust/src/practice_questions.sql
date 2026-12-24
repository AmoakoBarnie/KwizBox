-- Use the same live withdrawal and source checks as the original reviewed bank.
-- Only opted-in practice menus, free play and offline practice use these labels.
-- Daily and legacy clients retain the original learner view.
CREATE TEMP VIEW practice_questions AS
SELECT q.id, q.source_class, q.source_question, q.source_subject, q.class_level,
       q.subject, p.topic, p.sub_topic, p.topic AS strand, q.difficulty, q.question,
       q.option_a, q.option_b, q.option_c, q.option_d, q.answer_index, q.explanation,
       q.question_type, q.image_url, q.is_active
FROM learner_questions q JOIN practice_paths p
  ON p.id = q.id AND p.subject = q.subject AND p.class_level = q.class_level
