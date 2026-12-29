-- One classification for each reviewed ID. The unique index rejects duplicates.
CREATE TEMP TABLE practice_paths AS
SELECT ids.value AS id,
       -- Cross-grade/subject corrections are explicit. Default to the same scope.
       COALESCE(json_extract(entry.value, '$.origins."' || ids.value || '"[0]'),
                entry.value ->> '$.class_level') AS original_class,
       COALESCE(json_extract(entry.value, '$.origins."' || ids.value || '"[1]'),
                entry.value ->> '$.subject') AS original_subject,
       entry.value ->> '$.subject' AS subject,
       entry.value ->> '$.class_level' AS class_level,
       entry.value ->> '$.topic' AS topic,
       entry.value ->> '$.sub_topic' AS sub_topic
FROM json_each(?1) AS entry
CROSS JOIN json_each(entry.value, '$.ids') AS ids
