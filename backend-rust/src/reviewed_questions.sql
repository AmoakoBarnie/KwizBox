CREATE TEMP TABLE reviewed_questions AS
SELECT
    value ->> '$.id' AS id,
    value ->> '$.source_class' AS source_class,
    value ->> '$.source_question' AS source_question,
    value ->> '$.source_subject' AS source_subject,
    value ->> '$.class_level' AS class_level,
    value ->> '$.subject' AS subject,
    value ->> '$.topic' AS topic,
    value ->> '$.sub_topic' AS sub_topic,
    value ->> '$.strand' AS strand,
    value ->> '$.difficulty' AS difficulty,
    value ->> '$.question' AS question,
    value ->> '$.option_a' AS option_a,
    value ->> '$.option_b' AS option_b,
    value ->> '$.option_c' AS option_c,
    value ->> '$.option_d' AS option_d,
    value ->> '$.answer_index' AS answer_index,
    value ->> '$.explanation' AS explanation,
    value ->> '$.question_type' AS question_type,
    value ->> '$.image_url' AS image_url
FROM json_each(?1)
