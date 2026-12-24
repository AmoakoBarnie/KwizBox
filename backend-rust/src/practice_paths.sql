-- One classification for each reviewed ID. The unique index rejects duplicates.
CREATE TEMP TABLE practice_paths AS
SELECT ids.value AS id,
       entry.value ->> '$.subject' AS subject,
       entry.value ->> '$.class_level' AS class_level,
       entry.value ->> '$.topic' AS topic,
       entry.value ->> '$.sub_topic' AS sub_topic
FROM json_each(?1) AS entry
CROSS JOIN json_each(entry.value, '$.ids') AS ids
