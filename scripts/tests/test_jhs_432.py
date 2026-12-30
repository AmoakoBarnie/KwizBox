"""Validate the JHS round in both the release catalogue and its SQLite views."""
from collections import Counter, defaultdict
import hashlib
import json
import re
import sqlite3
import unittest

from scripts.build_reviewed_topics import SRC, MAP, load


BATCH = '2026-12-30-jhs-432'
IDS = list(range(-1142001, -1142433, -1))
FIELDS = ('class_level', 'subject', 'topic', 'sub_topic')
SUBJECTS = {
    'Arabic', 'Career Technology', 'Computing', 'Creative Arts and Design', 'English',
    'French', 'Ghanaian Language', 'Mathematics', 'Physical Education and Health',
    'Religious and Moral Education', 'Science', 'Social Studies',
}


def stem(text):
    return ' '.join(re.findall(r'\w+', text.casefold()))


class JhsRound(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = load(SRC / 'reviewed_questions.json')
        cls.new = [q for q in cls.rows if q.get('authored_batch') == BATCH]
        cls.paths = {n: p for p in load(MAP) for n in p['ids']}

    def test_one_round_per_subject_and_class(self):
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual(self.rows[5001:5433], self.new)
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        groups = defaultdict(list)
        seen = {stem(q['question']) for q in self.rows[:5001]}
        keys = {}
        for q in self.new:
            n = q['id']
            self.assertEqual(dates[str(n)], 20270103)
            self.assertEqual(q['question_type'], 'mcq')
            self.assertEqual(q['review'], 'editorial')
            self.assertTrue(self.paths[n]['sources'])
            for field in FIELDS:
                self.assertEqual(q[field], self.paths[n][field])
            self.assertEqual(q['source_question'], q['question'])
            self.assertEqual(q['source_subject'], q['subject'])
            self.assertEqual(q['source_class'], q['class_level'])
            self.assertNotIn(stem(q['question']), seen)
            seen.add(stem(q['question']))
            self.assertTrue(q['explanation'].strip())
            options = [q['option_' + letter].strip() for letter in 'abcd']
            self.assertEqual(len(set(options)), 4)
            self.assertTrue(all(options))
            keys[n] = options[q['answer_index']]
            groups[q['class_level'], q['subject']].append(q)
        self.assertEqual(set(groups), {(g, s) for g in ('B7', 'B8', 'B9') for s in SUBJECTS})
        for group, rows in groups.items():
            with self.subTest(group=group):
                self.assertEqual(Counter(q['answer_index'] for q in rows), dict.fromkeys(range(4), 3))
                self.assertEqual(Counter(q['difficulty'] for q in rows), dict(Easy=4, Medium=5, Hard=3))
        # Digest of the answer texts by ID before the four options were shuffled.
        encoded = (json.dumps(keys, indent=2, ensure_ascii=False) + '\n').encode()
        self.assertEqual(hashlib.sha256(encoded).hexdigest(),
                         'b1bc88a98f861367653f5978dd6b2f6fc7dfda05e5db945f70dabc24128aae6b')

    def test_install_preserves_prior_rows_and_withdrawals(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.executescript((SRC.parent / 'migrations/0001_initial_sqlite_schema.sql').read_text())
        data = json.dumps(self.rows)
        db.execute((SRC / 'reviewed_questions.sql').read_text(), (data,))
        db.execute((SRC / 'learner_questions.sql').read_text())
        db.execute((SRC / 'practice_paths.sql').read_text(), (MAP.read_text(),))
        db.execute('CREATE UNIQUE INDEX practice_id ON practice_paths(id)')
        db.execute((SRC / 'practice_questions.sql').read_text())
        install = (SRC / 'install_reviewed_authored.sql').read_text()
        db.execute(install, (data, '2026-12-29-coverage-605'))
        db.execute("UPDATE questions SET times_answered=7, times_correct=3")
        history = 'SELECT * FROM questions WHERE id BETWEEN -1140605 AND -1140001 ORDER BY id'
        prior = db.execute(history).fetchall()
        self.assertEqual(len(prior), 605)
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 432)
        query = 'SELECT id FROM practice_questions WHERE id BETWEEN ? AND ? ORDER BY id DESC'
        bounds = min(IDS), max(IDS)
        self.assertEqual([i for i, in db.execute(query, bounds)], IDS)
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 0)
        self.assertEqual([i for i, in db.execute(query, bounds)], IDS[1:])
        self.assertEqual(db.execute(history).fetchall(), prior)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))
