"""SHS Chemistry teaching paths, review evidence and release checks."""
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

BATCH = '2026-12-30-shs-chemistry-128'
IDS = list(range(-1140801, -1140929, -1))
PATH = itemgetter('class_level', 'subject', 'topic', 'sub_topic')
PDF = 'https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Chemistry-Curriculum.pdf'
SUBTOPICS = {
    '1.1': 'Matter and Its Properties',
    '1.2': 'Equilibria',
    '2.1': 'Periodicity',
    '2.2': 'Bonding',
    '3.1': 'Characterisation of Organic Compounds',
    '3.2': 'Organic Functional Groups',
}
# Each tuple lists the PDF page of each learning indicator in order.
# Numbering restarts at each content standard within a sub-strand.
PAGES = {
    '1.1.1': [(29, 29, 30, 30, 30, 31, 31, 32, 33), (36, 36, 36, 36, 37, 37, 38), (40, 40, 41, 42, 42, 42)],
    '1.1.2': [(45, 45, 46)],
    '1.2.1': [(48, 48)],
    '1.2.2': [(52, 52, 53), (54, 54)],
    '1.3.1': [(57, 57)],
    '1.3.2': [(60, 60)],
    '2.1.1': [(64, 64, 65, 65, 66, 66, 67, 67)],
    '2.1.2': [(71, 71, 71, 72), (73, 73, 74, 74, 75)],
    '2.2.1': [(78, 78), (80, 80)],
    '2.2.2': [(83, 83)],
    '2.3.1': [(86,)],
    '2.3.2': [(88, 89, 90, 90, 91)],
    '3.1.2': [(97, 97, 98), (99,), (100,), (101, 101, 102, 104, 105)],
    '3.2.1': [(108, 109)],
    '3.3.2': [(112, 113), (115, 115)],
}


class ChemistryReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = load(ROOT / 'docs/05-testing/SHS_CHEMISTRY_128.json')
        bank = load(SRC / 'reviewed_questions.json')
        cls.old = bank[:5001]
        cls.new = [q for q in bank if q.get('authored_batch') == BATCH]
        cls.by_id = {q['id']: q for q in cls.old + cls.new}
        cls.mapping = load(MAP)
        cls.path = {i: p for p in cls.mapping for i in p['ids']}
        cls.chem = {i for i in cls.by_id if i in cls.path and cls.path[i]['subject'] == 'Chemistry'}

    def test_rounds_by_year_and_teaching_path(self):
        self.assertEqual(self.report['batch'], BATCH)
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual(Counter(q['class_level'] for q in self.new), {'S1': 60, 'S2': 48, 'S3': 20})
        self.assertEqual(Counter(q['difficulty'] for q in self.new), {'Easy': 23, 'Medium': 62, 'Hard': 43})
        self.assertEqual(Counter(self.path[i]['class_level'] for i in self.chem), {'S1': 94, 'S2': 75, 'S3': 43})
        self.assertEqual(self.path[36944855]['class_level'], 'S1')
        self.assertEqual(self.path[36944475]['class_level'], 'S3')
        targets = {PATH(self.path[i]) for i in self.chem}
        self.assertEqual(len(targets), 15)
        self.assertEqual(Counter(PATH(r) for r in self.report['coverage']), {t: 1 for t in targets})
        for row in self.report['coverage']:
            group = {i for i in self.chem if PATH(self.path[i]) == PATH(row)}
            self.assertEqual((row['before'], row['added'], row['after']),
                             (len(group - set(IDS)), len(group.intersection(IDS)), len(group)))
            self.assertGreaterEqual(len(group), 12)
            self.assertEqual({self.by_id[i]['question_type'] for i in group}, {'mcq'})
            self.assertEqual({self.by_id[i]['difficulty'] for i in group}, {'Easy', 'Medium', 'Hard'})
            keys = Counter(self.by_id[i]['answer_index'] for i in group)
            self.assertEqual(set(keys), set(range(4)))
            if not row['before']:
                self.assertEqual(row['sub_topic'], SUBTOPICS['3.1'])
                self.assertEqual(keys, dict.fromkeys(range(4), 3))

    def test_teaching_tables_and_printed_exceptions(self):
        expected = {(prefix + '.CS.' + str(cs), prefix + '.LI.' + str(li)): page
                    for prefix, standards in PAGES.items()
                    for cs, indicators in enumerate(standards, 1)
                    for li, page in enumerate(indicators, 1)}
        self.assertEqual(len({cs for cs, _ in expected}), 24)
        self.assertEqual(Counter(cs[0] for cs, _ in expected), {'1': 36, '2': 29, '3': 16})
        examples = self.report['existing_examples']
        self.assertEqual(len({e['id'] for e in examples}), 22)
        self.assertTrue(all(e['id'] in self.chem - set(IDS) for e in examples))
        pairs = set()
        for e in self.report['items'] + examples:
            with self.subTest(id=e['id']):
                pair = e['content_standard'], e['indicator']
                page = expected[pair]
                prefix = pair[0].split('.CS.')[0]
                row = self.path[e['id']]
                self.assertEqual((e['class_level'], e['sub_topic']), ('S' + prefix[0], SUBTOPICS[prefix[2:]]))
                self.assertEqual((row['class_level'], row['sub_topic']), (e['class_level'], e['sub_topic']))
                self.assertEqual((e['pdf_page'], e['source']), (page, f'{PDF}#page={page}'))
                self.assertIn(e['source'], row['sources'])
                if 'exemplar_source' in e:
                    self.assertIn(e['exemplar_source'], row['sources'])
                    self.assertEqual(e['exemplar_source'], f'{PDF}#page={page + 1}')
                if pair[1] == '1.1.2.LI.3':
                    self.assertEqual(e['printed_indicator'], '1.1.1.LI.3')
                if pair == ('3.3.2.CS.2', '3.3.2.LI.2'):
                    self.assertEqual(e['printed_indicator'], '3.2.2.LI.2')
                pairs.add(pair)
        self.assertEqual(pairs, set(expected))

        self.assertEqual(len({(r['content_standard'], r['indicator'])
                              for r in self.report['items']}), 59)

    def test_unique_prompts_payloads_and_all_answer_permutations(self):
        def stem(q):
            return ' '.join(re.findall(r'\w+', q['question'].casefold()))

        seen = {stem(q) for q in self.old}
        self.assertEqual(audit(self.new)['issues'], [])
        for q, row in zip(self.new, self.report['items'], strict=True):
            with self.subTest(id=q['id']):
                self.assertEqual((row['id'], row['sha256']), (q['id'], fingerprint(q)))
                self.assertEqual(PATH(q), PATH(row))
                self.assertEqual(PATH(q), PATH(self.path[q['id']]))
                self.assertEqual((q['source_class'], q['source_subject'], q['source_question']),
                                 (q['class_level'], 'Chemistry', q['question']))
                self.assertEqual(row['difficulty'], q['difficulty'])
                self.assertEqual(q['review'], 'editorial')
                self.assertTrue(q['explanation'].strip())
                self.assertNotIn(stem(q), seen)
                seen.add(stem(q))
                choices = [q[k] for k in OPTIONS]
                # Subscripts, charges and unit case can distinguish chemical choices.
                self.assertEqual(len({v.strip() for v in choices}), 4)
                self.assertEqual(row['key'], 'ABCD'[q['answer_index']])
                for order in permutations(range(4)):
                    shown = [choices[i] for i in order]
                    self.assertEqual(shown.index(row['answer']), order.index(q['answer_index']))

    def test_daily_projections_on_either_side_of_release(self):
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        self.assertEqual(self.report['daily_start_utc'], 20270101)
        self.assertEqual(dict(list(dates.items())[2782:2910]), {str(i): 20270101 for i in IDS})
        classic = []
        for q in self.old:
            if q['id'] not in self.path or q['question_type'] not in ('mcq', 'image_mcq', 'true_false'):
                continue
            grade, subject, topic, detail = PATH(self.path[q['id']])
            if grade in ('S1', 'S2', 'S3'):
                classic.append(dict(q, class_level=grade, subject=subject, topic=topic, sub_topic=detail))
        for day in (20261230, 20261231):
            self.assertEqual(projections(classic, dates, day),
                             projections(classic + self.new, dates, day))
        for day in (20270101, 20270102):
            eligible = projections(classic + self.new, dates, day)
            for scope in {PATH(q) for q in self.new}:
                grade, subject, topic, detail = scope
                pool = {i for i in self.chem if PATH(self.path[i]) == scope}
                for name in (subject, 'Mixed'):
                    pack = eligible[grade, name, None, topic, detail]
                    self.assertEqual(len(set(pack)), 12)
                    self.assertLessEqual(set(pack), pool)

    def test_additive_installation_collision_and_withdrawal(self):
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
        bounds = (min(IDS), max(IDS))
        db.execute("""INSERT INTO questions
            (id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
             option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
             is_active, times_answered, times_correct)
            SELECT id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
                   option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
                   1, 5, 3 FROM reviewed_questions WHERE id NOT BETWEEN ? AND ?""", bounds)
        old = 'SELECT * FROM questions WHERE id NOT BETWEEN ? AND ? ORDER BY id'
        history = db.execute(old, bounds).fetchall()
        self.assertEqual(len(history), 5001)
        db.execute('SAVEPOINT collision')
        occupied = dict(self.new[0], question='Earlier record')
        db.execute(install, (json.dumps([occupied]), BATCH))
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 127)
        self.assertEqual(db.execute('SELECT question FROM questions WHERE id=?', (IDS[0],)).fetchone(),
                         ('Earlier record',))
        db.execute('ROLLBACK TO collision')
        db.execute('RELEASE collision')

        visible = """SELECT id, class_level, question, answer_index, explanation FROM practice_questions
                     WHERE subject='Chemistry' ORDER BY id"""
        expected = sorted((i, self.path[i]['class_level'], self.by_id[i]['question'],
                           self.by_id[i]['answer_index'], self.by_id[i]['explanation']) for i in self.chem)
        self.assertEqual(db.execute(visible).fetchall(), [r for r in expected if r[0] not in IDS])
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 128)
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 0)
        self.assertEqual(db.execute('SELECT COUNT(*) FROM questions').fetchone(), (5129,))
        self.assertEqual(db.execute('SELECT COUNT(*) FROM practice_questions').fetchone(), (5122,))
        self.assertEqual(db.execute(visible).fetchall(), expected)
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 0)
        self.assertEqual(db.execute(visible).fetchall(), [r for r in expected if r[0] != IDS[0]])
        self.assertEqual(db.execute(old, bounds).fetchall(), history)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))
