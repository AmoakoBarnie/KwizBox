"""Check SHS 2 against the current NaCCA map, including transfers and exclusions."""
from collections import Counter, defaultdict
from itertools import permutations
import json
from operator import itemgetter
import sqlite3
import unittest

from scripts.build_reviewed_topics import MAP, ROOT, SRC, load
from scripts.review_question_bank import OPTIONS, audit
from scripts.tests.test_daily_catalogue_compatibility import fingerprint, projections

BATCH = '2026-12-29-shs2-214'
IDS = list(range(-1134601, -1134815, -1))
PATH = itemgetter('class_level', 'subject', 'topic', 'sub_topic')
SUBJECTS = {'Computing': 72, 'Elective Mathematics': 84, 'Biology': 108}
PAGES = {'Computing': (50, 76), 'Elective Mathematics': (256, 432), 'Biology': (65, 88)}


class Shs2Review(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.evidence = load(ROOT / 'docs/05-testing/SHS2_214.json')
        cls.bank = load(SRC / 'reviewed_questions.json')
        cls.old = cls.bank[:3962]
        cls.new = [q for q in cls.bank if q.get('authored_batch') == BATCH]
        cls.mappings = load(MAP)
        cls.paths = {i: p for p in cls.mappings for i in p['ids']}
        cls.prior = {q['id']: PATH(cls.paths[q['id']]) for q in cls.old if q['id'] in cls.paths}

    def test_unchanged_predecessor_and_balanced_rounds(self):
        self.assertEqual(self.evidence['batch'], BATCH)
        self.assertEqual(self.evidence['predecessor_count'], len(self.old))
        self.assertEqual(fingerprint(self.old), self.evidence['predecessor_sha256'])
        self.assertEqual(len(self.prior), 3955)
        self.assertEqual(fingerprint(sorted(self.prior.items())), self.evidence['predecessor_paths_sha256'])
        self.assertEqual(self.bank[3962:4176], self.new)
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual(audit(self.new)['issues'], [])
        self.assertEqual(Counter(q['subject'] for q in self.new),
                         {'Computing': 56, 'Elective Mathematics': 67, 'Biology': 91})
        self.assertEqual(Counter(q['difficulty'] for q in self.new),
                         {'Easy': 54, 'Medium': 106, 'Hard': 54})
        groups = defaultdict(list)
        for q in self.old + self.new:
            if q['id'] in self.paths:
                p = PATH(self.paths[q['id']])
                if p[0] == 'S2' and p[1] in SUBJECTS:
                    groups[p].append(q)
        self.assertEqual(len(groups), 22)
        before = Counter(self.prior.values())
        keys = defaultdict(Counter)
        for row in self.evidence['coverage']:
            p = ('S2', row['subject'], row['topic'], row['sub_topic'])
            group = groups.pop(p)
            self.assertEqual((row['before'], row['added'], row['after']),
                             (before[p], 12 - before[p], 12))
            self.assertEqual(len(group), 12)
            self.assertEqual({q['difficulty'] for q in group}, {'Easy', 'Medium', 'Hard'})
            keys[p[1]].update(q['answer_index'] for q in group)
        self.assertFalse(groups)
        for subject, total in SUBJECTS.items():
            self.assertEqual(keys[subject], dict.fromkeys(range(4), total // 4))

    def test_curriculum_receipts_and_answer_order(self):
        indicators = set()
        for q, item in zip(self.new, self.evidence['items'], strict=True):
            with self.subTest(id=q['id']):
                self.assertEqual((q['id'], fingerprint(q)), (item['id'], item['sha256']))
                self.assertEqual((q['class_level'], q['question_type']), ('S2', 'mcq'))
                self.assertEqual(PATH(q), PATH(item))
                path = self.paths[q['id']]
                self.assertEqual(PATH(q), PATH(path))
                self.assertEqual((q['source_class'], q['source_subject'], q['source_question']),
                                 ('S2', q['subject'], q['question']))
                self.assertEqual(q['difficulty'], item['difficulty'])
                self.assertTrue(item['difficulty_rationale'].strip())
                cs, li = item['content_standard'], item['indicator']
                self.assertRegex(cs, r'^2\.[1-4]\.[1-3]\.CS\.[1-4]$')
                self.assertRegex(li, r'^2\.[1-4]\.[1-3]\.LI\.[1-9][0-9]?$')
                self.assertEqual(cs.split('.CS.')[0], li.split('.LI.')[0])
                indicators.add((q['subject'], cs, li))
                lo, hi = PAGES[q['subject']]
                self.assertTrue(lo <= item['pdf_page'] <= hi)
                self.assertTrue(item['source'].endswith(f"#page={item['pdf_page']}"))
                self.assertIn(item['source'], path['sources'])
                self.assertEqual(item['key'], 'ABCD'[q['answer_index']])
                values = [q[k] for k in OPTIONS]
                for order in permutations(range(4)):
                    shown = [values[i] for i in order]
                    self.assertEqual(shown.count(item['answer']), 1)
                    self.assertEqual(shown.index(item['answer']), order.index(q['answer_index']))
        self.assertEqual(Counter(x[0] for x in indicators),
                         {'Computing': 15, 'Elective Mathematics': 30, 'Biology': 18})

    def test_mapped_daily_and_mixed_eligibility(self):
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        n = self.evidence['prior_gate_count']
        self.assertEqual(n, 1743)
        previous = dict(list(dates.items())[:n])
        self.assertEqual(fingerprint(previous), self.evidence['prior_gate_sha256'])
        self.assertEqual(self.evidence['daily_start_utc'], 20261231)
        self.assertEqual(dict(list(dates.items())[n:n + 214]), {str(i): 20261231 for i in IDS})
        classic = []
        for q in self.old:
            if q['id'] in self.prior and q['question_type'] in ('mcq', 'image_mcq', 'true_false'):
                grade, subject, topic, detail = self.prior[q['id']]
                classic.append(dict(q, class_level=grade, subject=subject, topic=topic, sub_topic=detail))
        for day in (20261229, 20261230):
            self.assertEqual(projections(classic, previous, day),
                             projections(classic + self.new, dates, day))
        eligible = projections(classic + self.new, dates, 20261231)
        for grade, subject, topic, detail in {PATH(q) for q in self.new}:
            ids = eligible[grade, subject, None, topic, detail]
            self.assertEqual(len(ids), 12)
            self.assertTrue(all(PATH(self.paths[i]) == (grade, subject, topic, detail) for i in ids))

    def test_install_and_withdraw_without_touching_prior_content(self):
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
        self.assertEqual(len(before), 3962)
        sql = (SRC / 'install_reviewed_authored.sql').read_text()
        db.execute('SAVEPOINT trial')
        db.execute(sql, (json.dumps(self.new[:1]), BATCH))
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
        self.assertEqual(db.execute(sql, (data, BATCH)).rowcount, 213)
        self.assertEqual(db.execute('SELECT is_active FROM questions WHERE id=?', (IDS[0],)).fetchone(), (0,))
        db.execute('ROLLBACK TO trial')
        db.execute('RELEASE trial')
        self.assertEqual(db.execute(sql, (data, BATCH)).rowcount, 214)
        self.assertEqual(db.execute(sql, (data, BATCH)).rowcount, 0)
        self.assertEqual(db.execute('SELECT COUNT(*) FROM practice_questions').fetchone(), (4169,))
        counts = db.execute("""SELECT COUNT(*) FROM practice_questions
            WHERE class_level='S2' AND subject IN ('Computing', 'Elective Mathematics', 'Biology')
            GROUP BY subject, topic, sub_topic""").fetchall()
        self.assertEqual(counts, [(12,)] * 22)
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
        self.assertEqual(db.execute(sql, (data, BATCH)).rowcount, 0)
        for view in ('learner_questions', 'practice_questions'):
            active = db.execute(f'SELECT id FROM {view} WHERE id BETWEEN ? AND ?', bounds)
            self.assertEqual({r[0] for r in active}, set(IDS[1:]))
        self.assertEqual(db.execute(history, bounds).fetchall(), before)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0], 'ok')
