"""Additive SHS release against the 2,826-row catalogue at a4f6d861."""
from collections import Counter
from contextlib import closing
from pathlib import Path
import json
import sqlite3
import unittest

from scripts.tests.test_daily_catalogue_compatibility import fingerprint, projections


ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "backend-rust/src"
BATCH = "2026-12-26-shs-three-pools-reviewed"
GATE = 20261227
IDS = set(range(-1132636, -1132600))
SCOPES = {("S3", "Computing"): (12, 3, 5), ("S1", "Agricultural Science"): (14, 2, 6),
          ("S1", "Geography"): (15, 2, 6)}


def read(path):
    return path.read_text(encoding="utf-8")


class ShsRelease(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = read(SRC / "reviewed_questions.json")
        cls.bank = json.loads(cls.raw)
        cls.new = [q for q in cls.bank if q.get("authored_batch") == BATCH]
        cls.old = [q for q in cls.bank if q["id"] not in IDS]
        cls.dates = json.loads(read(SRC / "routes/reviewed_daily_start_dates.json"))
        cls.paths = json.loads(read(SRC / "reviewed_curriculum.json"))

    def test_freeze_previous_bank_dates_and_classifications(self):
        self.assertEqual(len(self.old), 2826)
        self.assertEqual(fingerprint(self.old),
                         "5c35d871244989b5941d027d5a70929f2742f1aaeebdf51aff0b063c2595786a")
        dates = {k: v for k, v in self.dates.items() if int(k) not in IDS}
        self.assertEqual(fingerprint(dates),
                         "d5ccf87e646b23daf1394a8e6288932ffae601edb850e11ed2c2f50fa304f1ea")
        paths = {str(i): [p[k] for k in ("class_level", "subject", "topic", "sub_topic")]
                 for p in self.paths for i in p["ids"] if i not in IDS}
        self.assertEqual(fingerprint(paths),
                         "8b49c760e2af2fcb4b2dc768819dbf47441064d0f2b8c86c3d66e767a930b9f4")

    def test_keys_curriculum_and_payloads(self):
        evidence = json.loads(read(ROOT / "docs/05-testing/KWIZBOX_SHS_36_20261226.json"))
        self.assertEqual((evidence["batch"], evidence["daily_start_utc"]), (BATCH, GATE))
        self.assertEqual(len(self.new), 36)
        self.assertEqual({q["id"] for q in self.new}, IDS)
        self.assertEqual(len(evidence["items"]), 36)
        for scope, (old, easy, medium) in SCOPES.items():
            def matches(q):
                return (q["class_level"], q["subject"]) == scope
            rows = list(filter(matches, self.new))
            self.assertEqual(sum(map(matches, self.old)), old)
            self.assertEqual(Counter(q["difficulty"] for q in rows),
                             {"Easy": easy, "Medium": medium, "Hard": 4})
            self.assertEqual(Counter(q["answer_index"] for q in rows), dict.fromkeys(range(4), 3))
        for q, e in zip(self.new, evidence["items"]):
            self.assertEqual((q["id"], q["difficulty"]), (e["id"], e["difficulty"]))
            self.assertEqual(fingerprint(q), e["sha256"])
            self.assertEqual(q["option_" + "abcd"[q["answer_index"]]], e["answer"])
            self.assertEqual(q["question_type"], "mcq")
            for key in ("class", "subject", "question"):
                self.assertEqual(q["source_" + key], q["class_level" if key == "class" else key])
            path, = [p for p in self.paths if q["id"] in p["ids"]]
            for key in ("class_level", "subject", "topic", "sub_topic"):
                self.assertEqual(path[key], q[key])
            self.assertIn(e["curriculum"], path["sources"])
            self.assertTrue(e["indicator"].startswith(q["class_level"][1] + "."))
            self.assertEqual(e["standard"].split(".CS.")[0], e["indicator"].split(".LI.")[0])
            self.assertTrue(e["references"])
            for ref in e["references"]:
                self.assertTrue(evidence["references"][ref].startswith("https://"))

    def test_no_early_daily_exposure_across_all_filters(self):
        self.assertEqual({self.dates[str(i)] for i in IDS}, {GATE})
        launches = json.loads(read(SRC / "routes/reviewed_daily_named_launches.json"))
        self.assertTrue(all(IDS.isdisjoint(e["ids"]) for e in launches))
        for day in (20261225, 20261226):
            self.assertEqual(projections(self.old, self.dates, day),
                             projections(self.bank, self.dates, day))
        selected = projections(self.bank, self.dates, GATE)
        reverse = projections(self.bank[::-1], self.dates, GATE)
        for (level, subject), (old, _, _) in SCOPES.items():
            for scope in (subject, "Mixed"):
                key = level, scope, None, None, None
                self.assertEqual(len(set(selected[key])), 12)
                self.assertEqual(selected[key], reverse[key])
            eligible = [q for q in self.bank if (q["class_level"], q["subject"]) == (level, subject)
                        and self.dates.get(str(q["id"]), 0) <= GATE]
            self.assertEqual(len(eligible), old + 12)
            hard = level, subject, "Hard", None, None
            self.assertEqual(len(IDS.intersection(selected[hard])), 4)

    def test_real_seed_keeps_attempts_results_and_withdrawals(self):
        with closing(sqlite3.connect(":memory:")) as db:
            db.execute("PRAGMA foreign_keys=ON")
            for migration in sorted((SRC.parent / "migrations").glob("*.sql")):
                db.executescript(read(migration))
            db.execute(read(SRC / "reviewed_questions.sql"), (self.raw,))
            db.execute(read(SRC / "learner_questions.sql"))
            db.execute(read(SRC / "practice_paths.sql"), (json.dumps(self.paths),))
            db.execute(read(SRC / "practice_questions.sql"))
            seed = read(SRC / "install_reviewed_authored.sql")
            db.execute(seed, (self.raw, "2026-12-23-five-pools-reviewed"))
            db.execute("UPDATE questions SET times_answered=19, times_correct=11 WHERE id=-1132311")
            db.executescript("""
              INSERT INTO users(id,nickname,is_active,lifetime_score) VALUES(1,'Fixture',1,130);
              INSERT INTO quiz_sessions(id,user_id,class_level,subject,total,correct,score,accuracy,status,is_daily)
                VALUES(1,1,'S3','Computing',1,1,10,100,'completed',1);
              INSERT INTO leaderboard_periods VALUES(1,1,'daily','2026-12-26',10);
              INSERT INTO user_question_seen(id,user_id,question_id) VALUES(1,1,-1132311);
              INSERT INTO subject_progress VALUES(1,1,'S3','Computing',1,1);
              INSERT INTO topic_progress(id,user_id,class_level,subject,topic,questions_answered,correct,mastery_score) VALUES(1,1,'S3','Computing','Storage Media',1,1,100);
              INSERT INTO challenges(id,code,creator_id,class_level,subject,question_ids,status)
                VALUES(1,'ABCDEF',1,'S3','Computing','[-1132311]','completed');
              INSERT INTO challenge_sessions(id,challenge_code,player_id,score,correct,wrong,total,accuracy,status)
                VALUES(1,'ABCDEF',1,10,1,0,1,100,'completed');
              INSERT INTO challenge_question_versions VALUES('ABCDEF','prior-digest');
            """)
            frozen = json.dumps([next(q for q in self.old if q["id"] == -1132311)])
            for key, result in (("a", ('{}', '{"score":10}', 2)), ("b", (None, None, None))):
                db.execute("INSERT INTO quiz_attempts VALUES(?,1,?,'{}',?,1,99,?,?,?)",
                           (key * 64, 1 if key == "a" else None, frozen, *result))

            def snapshot():
                tables = ("users", "quiz_sessions", "quiz_attempts", "user_question_seen",
                          "subject_progress", "topic_progress", "leaderboard_periods", "challenges",
                          "challenge_sessions", "challenge_question_versions")
                return [db.execute(f"SELECT * FROM {table} ORDER BY 1").fetchall() for table in tables] + [
                    db.execute("SELECT * FROM questions WHERE id=-1132311").fetchone()]

            before = snapshot()
            self.assertEqual(db.execute(seed, (self.raw, BATCH)).rowcount, 36)
            self.assertEqual(db.execute(seed, (self.raw, BATCH)).rowcount, 0)
            for view in ("learner_questions", "practice_questions"):
                self.assertEqual(IDS.intersection(r[0] for r in db.execute(f"SELECT id FROM {view}")), IDS)
            db.execute("UPDATE questions SET is_active=0 WHERE id=-1132601")
            db.execute("UPDATE questions SET question='Unreviewed edit' WHERE id=-1132602")
            self.assertEqual(db.execute(seed, (self.raw, BATCH)).rowcount, 0)
            for view in ("learner_questions", "practice_questions"):
                self.assertEqual(IDS.intersection(r[0] for r in db.execute(f"SELECT id FROM {view}")),
                                 IDS - {-1132601, -1132602})
            self.assertEqual(snapshot(), before)
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone(), ("ok",))
