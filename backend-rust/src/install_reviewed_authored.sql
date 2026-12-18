-- Bind the reviewed catalogue embedded in the release, and one explicit batch.
-- No update/replacement: an existing ID, including an inactive one, is preserved.
INSERT INTO questions (
    id, class_level, subject, topic, sub_topic, strand, difficulty, question,
    option_a, option_b, option_c, option_d, answer_index, explanation,
    question_type, image_url, is_active, times_answered, times_correct
)
SELECT
    item.value ->> '$.id', item.value ->> '$.class_level',
    item.value ->> '$.subject', item.value ->> '$.topic',
    item.value ->> '$.sub_topic', item.value ->> '$.strand',
    item.value ->> '$.difficulty', item.value ->> '$.question',
    item.value ->> '$.option_a', item.value ->> '$.option_b',
    item.value ->> '$.option_c', item.value ->> '$.option_d',
    item.value ->> '$.answer_index', item.value ->> '$.explanation',
    item.value ->> '$.question_type', item.value ->> '$.image_url', 1, 0, 0
FROM json_each(?1) AS item
WHERE item.value ->> '$.authored_batch' = ?2
  AND item.value ->> '$.id' BETWEEN -1999999 AND -1000000
ON CONFLICT(id) DO NOTHING
