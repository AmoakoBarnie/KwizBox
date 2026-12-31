"""Check the second Accounting round against the reviewed evidence and the installer."""
from collections import Counter
from itertools import permutations
import json
import re
import sqlite3
import unittest

from scripts.build_reviewed_topics import MAP, ROOT, SRC, load
from scripts.review_question_bank import OPTIONS, audit
from scripts.tests.test_daily_catalogue_compatibility import fingerprint

BATCH = '2026-12-31-shs1-accounting-12'
IDS = list(range(-1145001, -1145013, -1))


class Accounting(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proof = load(ROOT / 'docs/05-testing/SHS1_ACCOUNTING_12.json')
        cls.bank = load(SRC / 'reviewed_questions.json')
        cls.new = [q for q in cls.bank if q.get('authored_batch') == BATCH]
        cls.by_id = {i: p for p in load(MAP) for i in p['ids']}

    def test_coverage_dates_and_duplicates(self):
        self.assertEqual(self.proof['batch'], BATCH)
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual(self.bank[5657:5669], self.new)
        self.assertEqual(audit(self.new)['issues'], [])
        self.assertEqual(Counter(q['difficulty'] for q in self.new), {'Easy': 3, 'Medium': 6, 'Hard': 3})
        self.assertEqual(Counter(q['answer_index'] for q in self.new), {k: 3 for k in range(4)})
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        self.assertEqual(self.proof['daily_start_utc'], 20270104)
        self.assertEqual(dict(list(dates.items())[3378:3390]), {str(i): 20270104 for i in IDS})
        mapped = [self.by_id[q['id']] for q in self.bank[:5669] if q['id'] in self.by_id]
        accounting = [p for p in mapped if (p['class_level'], p['subject']) == ('S1', 'Accounting')]
        self.assertEqual(len(accounting), 24)
        for row in self.proof['coverage']:
            self.assertEqual(sum(p['sub_topic'] == row['sub_topic'] for p in accounting),
                             row['before'] + row['added'])
        seen = set()
        for q in self.bank[:5669]:
            stem = re.sub(r'\d+', '#', ' '.join(re.findall(r'\w+', q['question'].casefold())))
            if q['id'] in IDS:
                self.assertNotIn(stem, seen)
            seen.add(stem)

    def test_sources_blind_answers_and_option_orders(self):
        for q, item in zip(self.new, self.proof['items'], strict=True):
            self.assertEqual((q['class_level'], q['subject'], q['question_type']), ('S1', 'Accounting', 'mcq'))
            self.assertEqual(q['id'], item['id'])
            self.assertEqual(q['question'], q['source_question'])
            self.assertEqual(fingerprint(q), item['question_sha256'])
            path = self.by_id[q['id']]
            for field in ('class_level', 'subject', 'topic', 'sub_topic'):
                self.assertEqual(path[field], q[field])
            self.assertEqual(item['sub_topic'], q['sub_topic'])
            self.assertEqual(item['difficulty'], q['difficulty'])
            self.assertTrue(item['learning_indicator'].strip())
            self.assertTrue(item['teacher_manual'].startswith(self.proof['teacher'] + '#page='))
            self.assertTrue(item['learner_material'])
            for url in item['learner_material']:
                self.assertTrue(url.startswith(self.proof['learner'] + '#page='))
                self.assertIn(url, path['sources'])
            choices = [q[k] for k in OPTIONS]
            self.assertEqual(set(item['blind']), {'jade', 'gold'})
            for review in item['blind'].values():
                self.assertCountEqual(choices, review['choices'].values())
                self.assertEqual(review['choices'][review['choice']], item['answer'])
            for order in permutations(range(4)):
                self.assertEqual([k for k, i in enumerate(order) if choices[i] == item['answer']],
                                 [order.index(q['answer_index'])])

    def test_install_retry_and_withdrawal(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.execute('PRAGMA foreign_keys=ON')
        for migration in sorted((SRC.parent / 'migrations').glob('*.sql')):
            db.executescript(migration.read_text())
        sql = (SRC / 'install_reviewed_authored.sql').read_text()
        args = (json.dumps(self.bank), BATCH)
        self.assertEqual(db.execute(sql, args).rowcount, 12)
        db.execute('UPDATE questions SET is_active=0, times_answered=8, times_correct=6 WHERE id=?', (IDS[0],))
        self.assertEqual(db.execute(sql, args).rowcount, 0)
        self.assertEqual(db.execute('SELECT is_active,times_answered,times_correct FROM questions WHERE id=?',
                                    (IDS[0],)).fetchone(), (0, 8, 6))
        self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(), [])
