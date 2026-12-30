"""Verify the seven new second rounds against the taught curriculum and the saved bank."""
from collections import Counter
from itertools import permutations
import json
from operator import itemgetter
import re
import sqlite3
import unittest

from scripts.build_reviewed_topics import MAP, ROOT, SRC, load
from scripts.review_question_bank import OPTIONS, audit
from scripts.tests.test_daily_catalogue_compatibility import fingerprint

BATCHES = {'2026-12-30-french-36': 36, '2026-12-30-jhs-48': 48}
IDS = list(range(-1141001, -1141085, -1))
FIELDS = itemgetter('class_level', 'subject', 'topic', 'sub_topic')
PAIRS = {
    ('B6', 'French'), ('B8', 'French'), ('B9', 'French'),
    ('B7', 'Career Technology'), ('B8', 'Career Technology'),
    ('B8', 'Ghanaian Language'), ('B9', 'Ghanaian Language'),
}


class SecondRounds(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proof = load(ROOT / 'docs/05-testing/SECOND_ROUNDS_84.json')
        cls.bank = load(SRC / 'reviewed_questions.json')[:5001]
        cls.new = cls.bank[4917:]
        cls.mapping = load(MAP)
        cls.path = {i: p for p in cls.mapping for i in p['ids']}

    def test_new_keys_anchors_and_daily_dates(self):
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual(self.proof['batches'], BATCHES)
        self.assertEqual(Counter(q['authored_batch'] for q in self.new), BATCHES)
        self.assertEqual(audit(self.new)['issues'], [])
        self.assertEqual(Counter(FIELDS(q)[:2] for q in self.new), dict.fromkeys(PAIRS, 12))
        self.assertEqual(Counter(q['difficulty'] for q in self.new),
                         {'Easy': 19, 'Medium': 41, 'Hard': 24})
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        self.assertEqual(self.proof['daily_start_utc'], 20270102)
        self.assertEqual(dict(list(dates.items())[2698:2782]), {str(i): 20270102 for i in IDS})
        for pair in PAIRS:
            subset = [q for q in self.new if FIELDS(q)[:2] == pair]
            self.assertEqual(Counter(q['answer_index'] for q in subset), dict.fromkeys(range(4), 3))
            self.assertEqual({q['difficulty'] for q in subset}, {'Easy', 'Medium', 'Hard'})
        def stem(q):
            return re.sub(r'\d+', '#', ' '.join(re.findall(r'\w+', q['question'].casefold())))
        seen = {stem(q) for q in self.bank[:4917]}
        for q, item in zip(self.new, self.proof['items'], strict=True):
            with self.subTest(id=q['id']):
                self.assertEqual(q['id'], item['id'])
                self.assertEqual(q['question_type'], 'mcq')
                self.assertEqual(q['source_question'], q['question'])
                self.assertEqual(q['review'], 'editorial')
                self.assertEqual(fingerprint(q), item['payload_sha256'])
                self.assertNotIn(stem(q), seen)
                seen.add(stem(q))
                path = self.path[q['id']]
                self.assertEqual(FIELDS(path), FIELDS(q))
                self.assertIn(item['anchor'], path['ids'])
                self.assertNotIn(item['anchor'], IDS)
                self.assertIn(item['source'], path['sources'])
                self.assertIn(item['source'].split('#')[0], self.proof['curriculum_sha256'])
                self.assertTrue(item['indicator'].startswith(q['class_level'] + '.'))
                self.assertTrue(item['task'].strip() and q['explanation'].strip())
                self.assertEqual('ABCD'[q['answer_index']], item['key'])
                choices = [q[k] for k in OPTIONS]
                self.assertEqual(len(set(choices)), 4)
                for order in permutations(range(4)):
                    shown = [choices[i] for i in order]
                    self.assertEqual(shown[order.index(q['answer_index'])], item['answer'])

    def test_additive_install_and_withdrawal_in_both_orders(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.executescript((SRC.parent / 'migrations/0001_initial_sqlite_schema.sql').read_text())
        data = json.dumps(self.bank)
        db.execute((SRC / 'reviewed_questions.sql').read_text(), (data,))
        db.execute((SRC / 'learner_questions.sql').read_text())
        db.execute((SRC / 'practice_paths.sql').read_text(), (json.dumps(self.mapping),))
        db.execute('CREATE UNIQUE INDEX practice_id ON practice_paths(id)')
        db.execute((SRC / 'practice_questions.sql').read_text())
        db.execute("""INSERT INTO questions
            (id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
             option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
             is_active, times_answered, times_correct)
            SELECT id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
                   option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
                   1, 5, 3 FROM reviewed_questions WHERE id NOT BETWEEN ? AND ?""", (min(IDS), max(IDS)))
        old = 'SELECT * FROM questions WHERE id NOT BETWEEN ? AND ? ORDER BY id'
        history = db.execute(old, (min(IDS), max(IDS))).fetchall()
        self.assertEqual(len(history), 4917)
        def sizes():
            return {(g, s): n for g, s, n in db.execute("""
                SELECT class_level, subject, count(*) FROM practice_questions
                WHERE question_type IN ('mcq','image_mcq','true_false')
                GROUP BY class_level, subject""")}
        initial = sizes()
        self.assertEqual(len(initial), 123)
        self.assertEqual({pair: initial[pair] for pair in PAIRS}, dict.fromkeys(PAIRS, 12))
        install = (SRC / 'install_reviewed_authored.sql').read_text()
        for order in permutations(BATCHES):
            with self.subTest(order=order):
                db.execute('SAVEPOINT test_install')
                for batch in order:
                    self.assertEqual(db.execute(install, (data, batch)).rowcount, BATCHES[batch])
                    self.assertEqual(db.execute(install, (data, batch)).rowcount, 0)
                current = sizes()
                self.assertEqual(current, {**initial, **dict.fromkeys(PAIRS, 24)})
                self.assertEqual(sum(current.values()), 4184)
                self.assertEqual(sum(n >= 24 for n in current.values()), 71)
                self.assertEqual(db.execute('SELECT count(*) FROM practice_questions').fetchone(), (4994,))
                db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
                self.assertEqual(db.execute(install, (data, self.new[0]['authored_batch'])).rowcount, 0)
                self.assertEqual(sizes()['B6', 'French'], 23)
                self.assertEqual(db.execute(old, (min(IDS), max(IDS))).fetchall(), history)
                self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))
                db.execute('ROLLBACK TO test_install')
                db.execute('RELEASE test_install')
