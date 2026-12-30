"""SHS 3 Biology release, curriculum coverage and isolated installation checks."""
from collections import Counter
from itertools import permutations
import json
from operator import itemgetter
import re
import sqlite3
import unittest

from scripts.build_reviewed_topics import MAP, ROOT, SRC, load
from scripts.review_question_bank import OPTIONS, audit
from scripts.tests.test_daily_catalogue_compatibility import fingerprint, projections

BATCH = '2026-12-30-shs3-biology-60'
IDS = list(range(-1140701, -1140761, -1))
PATH = itemgetter('class_level', 'subject', 'topic', 'sub_topic')
PDF = 'https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf'
# One-based PDF viewer pages in the Year Three teaching tables. Within each
# sub-strand the index is content standard -> learning indicator -> page.
SYLLABUS = {
    '3.1.2': ('Biology and Entrepreneurship', {1: {1: 91, 2: 91, 3: 92, 4: 92}}),
    '3.2.1': ('Cell Structure and Functions', {
        1: {1: 98}, 2: {1: 99, 2: 99}, 3: {1: 100, 2: 100}, 4: {1: 102}, 5: {1: 103},
    }),
    '3.3.1': ('Living Organisms', {1: {1: 106, 2: 106}}),
    '3.3.2': ('Ecology', {1: {1: 109, 2: 109}, 2: {1: 110, 2: 110}}),
    '3.3.3': ('Diseases and Infections', {1: {1: 112, 2: 112}}),
    '3.4.1': ('Mammalian Systems', {1: {1: 115, 2: 115, 3: 116, 4: 116}}),
    '3.4.2': ('Plant Systems', {1: {1: 119, 2: 119, 3: 120}}),
}


class BiologyYearThree(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proof = load(ROOT / 'docs/05-testing/SHS3_BIOLOGY_60.json')
        bank = load(SRC / 'reviewed_questions.json')
        cls.old = bank[:4857]
        cls.new = bank[4857:4917]
        cls.by_id = {q['id']: q for q in cls.old + cls.new}
        cls.mapping = load(MAP)
        cls.path = {i: p for p in cls.mapping for i in p['ids']}
        cls.biology = {i for i in cls.by_id if i in cls.path
                       and PATH(cls.path[i])[:2] == ('S3', 'Biology')}

    def test_complete_rounds_and_balanced_answers(self):
        self.assertEqual(self.proof['batch'], BATCH)
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual({q.get('authored_batch') for q in self.new}, {BATCH})
        self.assertEqual(len(self.biology), 84)
        self.assertEqual(Counter(q['difficulty'] for q in self.new), {'Easy': 12, 'Medium': 29, 'Hard': 19})
        self.assertEqual([r['before'] for r in self.proof['coverage']], [1, 8, 3, 3, 0, 7, 2])
        self.assertEqual({r['sub_topic'] for r in self.proof['coverage']}, {s for s, _ in SYLLABUS.values()})
        for row in self.proof['coverage']:
            target = ('S3', 'Biology', row['topic'], row['sub_topic'])
            group = {i for i in self.biology if PATH(self.path[i]) == target}
            self.assertEqual((row['before'], row['added'], row['after']),
                             (len(group - set(IDS)), len(group.intersection(IDS)), 12))
            self.assertEqual(Counter(self.by_id[i]['answer_index'] for i in group), dict.fromkeys(range(4), 3))
            self.assertEqual({self.by_id[i]['difficulty'] for i in group}, {'Easy', 'Medium', 'Hard'})
            self.assertEqual({self.by_id[i]['question_type'] for i in group}, {'mcq'})

    def test_each_pair_of_standard_and_indicator(self):
        existing, items = self.proof['existing_items'], self.proof['items']
        self.assertEqual(len(existing), 24)
        self.assertEqual({e['id'] for e in existing}, self.biology - set(IDS))
        self.assertEqual([e['id'] for e in items], IDS)
        pairs, new_pairs = set(), set()
        for e in existing + items:
            with self.subTest(id=e['id']):
                scope, cs = e['content_standard'].split('.CS.')
                other, li = e['indicator'].split('.LI.')
                self.assertEqual(other, scope)
                title, standards = SYLLABUS[scope]
                page = standards[int(cs)][int(li)]
                self.assertEqual((e['sub_topic'], self.path[e['id']]['sub_topic']), (title, title))
                self.assertEqual((e['pdf_page'], e['source']), (page, f'{PDF}#page={page}'))
                self.assertIn(e['source'], self.path[e['id']]['sources'])
                if page == 100 and li == '2':
                    self.assertEqual(e['printed_indicator'], '3.2.2.LI.2')
                pair = (scope, int(cs), int(li))
                pairs.add(pair)
                if e['id'] in IDS:
                    new_pairs.add(pair)
        expected = {(scope, cs, li) for scope, (_, standards) in SYLLABUS.items()
                    for cs, indicators in standards.items() for li in indicators}
        self.assertEqual(pairs, expected)
        self.assertEqual((len({p[:2] for p in pairs}), len(pairs)), (12, 26))
        self.assertEqual(pairs - new_pairs, {('3.2.1', cs, 1) for cs in (2, 3, 5)})

    def test_keys_survive_every_permutation_and_prompts_are_unique(self):
        def normalise(text):
            return ' '.join(re.findall(r'\w+', text.casefold()))

        seen = {normalise(q['question']) for q in self.old}
        self.assertEqual(audit(self.new)['issues'], [])
        for q, e in zip(self.new, self.proof['items'], strict=True):
            with self.subTest(id=q['id']):
                self.assertEqual((e['id'], e['sha256']), (q['id'], fingerprint(q)))
                self.assertEqual(PATH(q), PATH(e))
                self.assertEqual(PATH(q), PATH(self.path[q['id']]))
                self.assertEqual((q['source_class'], q['source_subject'], q['source_question']),
                                 ('S3', 'Biology', q['question']))
                self.assertEqual(e['difficulty'], q['difficulty'])
                self.assertTrue(e['difficulty_rationale'].strip())
                self.assertTrue(q['explanation'].strip())
                prompt = normalise(q['question'])
                self.assertNotIn(prompt, seen)
                seen.add(prompt)
                choices = [q[k] for k in OPTIONS]
                self.assertEqual(len({normalise(v) for v in choices}), 4)
                self.assertEqual(e['key'], 'ABCD'[q['answer_index']])
                for order in permutations(range(4)):
                    shown = [choices[i] for i in order]
                    self.assertEqual(shown.index(e['answer']), order.index(q['answer_index']))

    def test_daily_before_and_after_january_launch(self):
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        first = self.proof['daily_start_utc']
        self.assertEqual(first, 20270101)
        self.assertEqual(dict(list(dates.items())[2638:2698]), {str(i): first for i in IDS})
        classic = []
        for q in self.old:
            if q['id'] not in self.path or q['question_type'] not in ('mcq', 'image_mcq', 'true_false'):
                continue
            grade, subject, topic, detail = PATH(self.path[q['id']])
            if grade == 'S3':
                classic.append(dict(q, class_level=grade, subject=subject, topic=topic, sub_topic=detail))
        for day in (20261230, 20261231):
            self.assertEqual(projections(classic, dates, day),
                             projections(classic + self.new, dates, day))
        # One previous entrepreneurship question shares the date with this batch.
        self.assertEqual(dates['-1140575'], first)
        for day in (first, 20270102):
            eligible = projections(classic + self.new, dates, day)
            for scope in {PATH(q) for q in self.new}:
                grade, subject, topic, detail = scope
                expected = {i for i in self.biology if PATH(self.path[i]) == scope}
                self.assertEqual(len(expected), 12)
                for name in (subject, 'Mixed'):
                    self.assertEqual(set(eligible[grade, name, None, topic, detail]), expected)

    def test_isolated_installation_and_withdrawal(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.executescript((SRC.parent / 'migrations/0001_initial_sqlite_schema.sql').read_text())
        install = (SRC / 'install_reviewed_authored.sql').read_text()
        data = json.dumps(self.old + self.new)
        db.execute((SRC / 'reviewed_questions.sql').read_text(), (data,))
        db.execute((SRC / 'learner_questions.sql').read_text())
        db.execute((SRC / 'practice_paths.sql').read_text(), (json.dumps(self.mapping),))
        db.execute('CREATE UNIQUE INDEX practice_id ON practice_paths(id)')
        db.execute((SRC / 'practice_questions.sql').read_text())
        # An occupied ID must never be overwritten. Discard the whole simulated
        # transaction after the short insert, as the maintenance command would.
        db.execute('SAVEPOINT collision')
        occupied = dict(self.new[0], question='Earlier record')
        db.execute(install, (json.dumps([occupied]), BATCH))
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 59)
        self.assertEqual(db.execute('SELECT question FROM questions WHERE id=?', (IDS[0],)).fetchone(),
                         ('Earlier record',))
        db.execute('ROLLBACK TO collision')
        db.execute('RELEASE collision')
        self.assertEqual(db.execute('SELECT COUNT(*) FROM questions').fetchone(), (0,))

        counts = """SELECT sub_topic, COUNT(*) FROM practice_questions
                    WHERE class_level='S3' AND subject='Biology' GROUP BY sub_topic"""
        batches = [(BATCH, 60), ('2026-12-29-coverage-605', 605)]
        expected = sorted((q['id'], q['question'], q['answer_index'], q['explanation'])
                          for q in self.old + self.new if q['id'] in self.biology)
        for order in (batches, batches[::-1]):
            with self.subTest(first=order[0][0]), db:
                db.execute('SAVEPOINT trial')
                # Seed all rows outside these two batches with non-zero history.
                db.execute("""INSERT INTO questions
                    (id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
                     option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
                     is_active, times_answered, times_correct)
                    SELECT id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
                           option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
                           1, 5, 3 FROM reviewed_questions WHERE id > -1140001""")
                history = 'SELECT * FROM questions WHERE id > -1140001 ORDER BY id'
                prior = db.execute(history).fetchall()
                self.assertEqual(len(prior), 4252)
                for batch, size in order:
                    self.assertEqual(db.execute(install, (data, batch)).rowcount, size)
                self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 0)
                self.assertEqual(db.execute('SELECT COUNT(*) FROM questions').fetchone(), (4917,))
                self.assertEqual(db.execute('SELECT COUNT(*) FROM practice_questions').fetchone(), (4910,))
                # The original S3 source of this question must not inflate the Biology pool.
                self.assertEqual(db.execute('SELECT class_level, subject FROM practice_questions '
                                            'WHERE id=36944457').fetchone(), ('B9', 'Science'))
                self.assertEqual(dict(db.execute(counts)), {title: 12 for title, _ in SYLLABUS.values()})
                visible = """SELECT id, question, answer_index, explanation FROM practice_questions
                             WHERE class_level='S3' AND subject='Biology' ORDER BY id"""
                self.assertEqual(db.execute(visible).fetchall(), expected)
                db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
                self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 0)
                self.assertEqual(db.execute(visible).fetchall(), [r for r in expected if r[0] != IDS[0]])
                self.assertEqual(db.execute(history).fetchall(), prior)
                self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))
                db.execute('ROLLBACK TO trial')
                db.execute('RELEASE trial')
