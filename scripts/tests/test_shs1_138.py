"""Check the Year One practice map, authored keys and installation of the SHS 1 batch."""
from collections import Counter
from itertools import permutations
import json
from operator import itemgetter
import sqlite3
import unittest

from scripts.build_reviewed_topics import RELEASE_MAP, ROOT, SRC, load
from scripts.review_question_bank import OPTIONS, audit
from scripts.tests.test_daily_catalogue_compatibility import fingerprint, projections


BATCH = '2026-12-28-shs1-138'
IDS = list(range(-1134401, -1134539, -1))
PATH = itemgetter('class_level', 'subject', 'topic', 'sub_topic')
SUBJECTS = {'Computing': 'Computing', 'Elective Mathematics': 'Additional-Mathematics'}
LEVELS = {'Easy', 'Medium', 'Hard'}


class Shs1Review(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.evidence = load(ROOT / 'docs/05-testing/SHS1_138.json')
        cls.bank = load(SRC / 'reviewed_questions.json')
        cls.old = cls.bank[:3824]
        cls.new = [q for q in cls.bank if q.get('authored_batch') == BATCH]
        cls.mappings = load(RELEASE_MAP)
        cls.paths = {i: p for p in cls.mappings for i in p['ids']}

    def test_append_only_and_full_round_per_subtopic(self):
        self.assertEqual(self.evidence['batch'], BATCH)
        self.assertEqual(self.evidence['predecessor_count'], len(self.old))
        self.assertEqual(fingerprint(self.old), self.evidence['predecessor_sha256'])
        self.assertEqual(self.bank[len(self.old):len(self.old) + 138], self.new)
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual(audit(self.new)['issues'], [])
        previous = sorted((q['id'], *PATH(self.paths[q['id']])) for q in self.old)
        self.assertEqual(fingerprint(previous), self.evidence['predecessor_paths_sha256'])
        self.assertEqual(Counter(q['subject'] for q in self.new),
                         {'Computing': 57, 'Elective Mathematics': 81})
        self.assertEqual(Counter(q['difficulty'] for q in self.new),
                         {'Easy': 34, 'Medium': 67, 'Hard': 37})
        pools = {PATH(q) for q in self.new}
        self.assertEqual(Counter(p[1] for p in pools), {'Computing': 6, 'Elective Mathematics': 8})
        self.assertEqual(len({p[:3] for p in pools}), 6)
        self.assertEqual(len(self.evidence['coverage']), 14)
        before = Counter(row[1:] for row in previous)
        self.assertEqual({p[-1] for p in pools if not before[p]},
                         {'Computer Hardware and Software', 'Applications of Calculus'})
        for row in self.evidence['coverage']:
            p = ('S1', row['subject'], row['topic'], row['sub_topic'])
            pools.remove(p)
            group = [q for q in self.old + self.new if PATH(self.paths[q['id']]) == p]
            self.assertEqual((row['before'], row['added'], row['after']),
                             (before[p], 12 - before[p], 12))
            self.assertEqual(len(group), 12)
            self.assertEqual({q['difficulty'] for q in group}, LEVELS)
            self.assertEqual(Counter(q['answer_index'] for q in group), dict.fromkeys(range(4), 3))

    def test_curriculum_and_shuffled_answers(self):
        indicators = set()
        for q, item in zip(self.new, self.evidence['items'], strict=True):
            with self.subTest(id=q['id']):
                self.assertEqual((q['id'], fingerprint(q)), (item['id'], item['sha256']))
                self.assertEqual((q['class_level'], q['question_type']), ('S1', 'mcq'))
                self.assertEqual(PATH(q), PATH(item))
                self.assertEqual(PATH(q), PATH(self.paths[q['id']]))
                self.assertEqual((q['source_class'], q['source_subject'], q['source_question']),
                                 ('S1', q['subject'], q['question']))
                self.assertEqual(q['difficulty'], item['difficulty'])
                self.assertTrue(item['difficulty_rationale'].strip())
                cs, li = item['content_standard'], item['indicator']
                self.assertRegex(cs, r'^1\.[1-4]\.[1-3]\.CS\.[12]$')
                self.assertRegex(li, r'^1\.[1-4]\.[1-3]\.LI\.[1-9][0-9]?$')
                self.assertEqual(cs.split('.CS.')[0], li.split('.LI.')[0])
                indicators.add((q['subject'], cs, li))
                page = item['pdf_page']
                lo, hi = (27, 48) if q['subject'] == 'Computing' else (39, 254)
                self.assertTrue(lo <= page <= hi)
                source = (f"https://curriculumresources.edu.gh/wp-content/uploads/2024/11/"
                          f"{SUBJECTS[q['subject']]}-Curriculum.pdf#page={page}")
                self.assertEqual(item['source'], source)
                self.assertIn(source, self.paths[q['id']]['sources'])
                self.assertEqual(item['key'], 'ABCD'[q['answer_index']])
                values = [q[k] for k in OPTIONS]
                for order in permutations(range(4)):
                    shown = [values[i] for i in order]
                    self.assertEqual(shown.count(item['answer']), 1)
                    self.assertEqual(shown.index(item['answer']), order.index(q['answer_index']))
        self.assertEqual(Counter(x[0] for x in indicators), {'Computing': 15, 'Elective Mathematics': 53})

    def test_named_and_mixed_daily_eligibility(self):
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        n = self.evidence['prior_gate_count']
        self.assertEqual(n, 1605)
        previous = dict(list(dates.items())[:n])
        self.assertEqual(fingerprint(previous), self.evidence['prior_gate_sha256'])
        self.assertEqual(self.evidence['daily_start_utc'], 20261230)
        self.assertEqual(dict(list(dates.items())[n:n + 138]), {str(i): 20261230 for i in IDS})
        classic = [q for q in self.old if q['question_type'] in ('mcq', 'image_mcq', 'true_false')]
        for day in (20261228, 20261229):
            self.assertEqual(projections(classic, previous, day),
                             projections(classic + self.new, dates, day))
        eligible = projections(classic + self.new, dates, 20261230)
        for grade, subject, topic, detail in {PATH(q) for q in self.new}:
            expected = {q['id'] for q in classic + self.new if PATH(q) == (grade, subject, topic, detail)}
            self.assertEqual(len(expected), 12)
            self.assertEqual(set(eligible[grade, subject, None, topic, detail]), expected)

    def test_install_repeat_rollback_and_withdrawal(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.executescript((SRC.parent / 'migrations/0001_initial_sqlite_schema.sql').read_text())
        data = json.dumps(self.old + self.new)
        db.execute((SRC / 'reviewed_questions.sql').read_text(), (data,))
        db.execute((SRC / 'learner_questions.sql').read_text())
        db.execute((SRC / 'practice_paths.sql').read_text(), (json.dumps(self.mappings),))
        db.execute('CREATE UNIQUE INDEX practice_id ON practice_paths(id)')
        db.execute((SRC / 'practice_questions.sql').read_text())
        bounds = min(IDS), max(IDS)
        db.execute('''INSERT INTO questions
            (id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
             option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
             is_active, times_answered, times_correct)
            SELECT id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
                   option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
                   1, 8, 6 FROM reviewed_questions WHERE id NOT BETWEEN ? AND ?''', bounds)
        history = 'SELECT * FROM questions WHERE id NOT BETWEEN ? AND ? ORDER BY id'
        before = db.execute(history, bounds).fetchall()
        self.assertEqual(len(before), len(self.old))
        sql = (SRC / 'install_reviewed_authored.sql').read_text()
        db.execute('SAVEPOINT rehearsal')
        db.execute(sql, (json.dumps(self.new[:1]), BATCH))
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
        self.assertEqual(db.execute(sql, (data, BATCH)).rowcount, 137)
        self.assertEqual(db.execute('SELECT is_active FROM questions WHERE id=?', (IDS[0],)).fetchone(), (0,))
        db.execute('ROLLBACK TO rehearsal')
        db.execute('RELEASE rehearsal')
        self.assertEqual(db.execute(sql, (data, BATCH)).rowcount, 138)
        self.assertEqual(db.execute(sql, (data, BATCH)).rowcount, 0)
        groups = db.execute("""SELECT subject, topic, sub_topic, COUNT(*) FROM practice_questions
            WHERE class_level='S1' AND subject IN ('Computing', 'Elective Mathematics')
            GROUP BY subject, topic, sub_topic""").fetchall()
        self.assertEqual(sorted(row[-1] for row in groups), [12] * 14)
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
        self.assertEqual(db.execute(sql, (data, BATCH)).rowcount, 0)
        for view in ('learner_questions', 'practice_questions'):
            active = db.execute(f'SELECT id FROM {view} WHERE id BETWEEN ? AND ?', bounds)
            self.assertEqual({r[0] for r in active}, set(IDS[1:]))
        self.assertEqual(db.execute(history, bounds).fetchall(), before)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0], 'ok')
