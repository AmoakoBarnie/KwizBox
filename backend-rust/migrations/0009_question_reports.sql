-- One case per reason and issued version. Reports survive catalogue edits and
-- account deletion without retaining a link to the learner or their answer.
CREATE TABLE IF NOT EXISTS question_reports (
    id INTEGER PRIMARY KEY,
    question_id INTEGER NOT NULL,
    reason TEXT NOT NULL CHECK (reason IN ('answer','wording','explanation','level','media')),
    snapshot_json TEXT NOT NULL,
    reported_on TEXT NOT NULL DEFAULT CURRENT_DATE,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','verified','needs_fix','retested')),
    revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
    reviewed_by TEXT,
    reviewed_at TEXT,
    correction_pr INTEGER,
    CHECK ((status = 'retested' AND correction_pr IS NOT NULL AND correction_pr > 0)
        OR (status <> 'retested' AND correction_pr IS NULL)),
    UNIQUE (question_id, reason, snapshot_json)
);
CREATE INDEX IF NOT EXISTS ix_question_reports_queue ON question_reports(status, id);
