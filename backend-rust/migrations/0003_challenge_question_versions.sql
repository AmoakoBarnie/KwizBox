-- Keep completed scores and sessions untouched. Legacy rows have no version.
CREATE TABLE IF NOT EXISTS challenge_question_versions (
    challenge_code TEXT PRIMARY KEY NOT NULL REFERENCES challenges(code) ON DELETE CASCADE,
    pack_digest TEXT NOT NULL
);
