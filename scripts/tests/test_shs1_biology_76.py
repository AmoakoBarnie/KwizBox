"""SHS 1 Biology coverage, source references and installation on a disposable database."""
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

BATCH = '2026-12-29-shs1-biology-76'
IDS = list(range(-1134901, -1134977, -1))
PATH = itemgetter('class_level', 'subject', 'topic', 'sub_topic')
PDF = 'https://curriculumresources.edu.gh/wp-content/uploads/2024/11/Biology-Curriculum.pdf'
SUBTOPICS = {
    '1.1.1': 'Biology as the Science of Life',
    '1.1.2': 'Biology and Entrepreneurship',
    '1.2.1': 'Movement of Substances in Living Organisms',
    '1.3.1': 'Living Organisms',
    '1.3.2': 'Ecology',
    '1.3.3': 'Diseases and Infections',
    '1.4.1': 'Mammalian Systems',
    '1.4.2': 'Plant Systems',
}
# One-based PDF pages for each Year One standard. Indicator numbering restarts.
PAGES = {
    '1.1.1': {1: {1: 29}, 2: {1: 30}, 3: {1: 31}, 4: {1: 32, 2: 32}},
    '1.1.2': {1: {1: 35, 2: 35, 3: 36}},
    '1.2.1': {1: {1: 38, 2: 38, 3: 38}},
    '1.3.1': {1: {1: 43}, 2: {2: 44}, 3: {3: 45}},
    '1.3.2': {1: {1: 50, 2: 50}, 2: {1: 52, 2: 52}, 3: {1: 54}, 4: {1: 55}, 5: {1: 56}},
    '1.3.3': {1: {1: 58}},
    '1.4.1': {1: {1: 60, 2: 60}},
    '1.4.2': {1: {1: 62, 2: 62, 3: 63}},
}


class BiologyReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.record = load(ROOT / 'docs/05-testing/SHS1_BIOLOGY_76.json')
        bank = load(SRC / 'reviewed_questions.json')
        cls.old = bank[:4781]
        cls.new = [q for q in bank if q.get('authored_batch') == BATCH]
        cls.appended = bank[4781:4857]
        cls.mappings = load(MAP)
        cls.paths = {i: p for p in cls.mappings for i in p['ids']}
        cls.prior = {q['id']: PATH(cls.paths[q['id']]) for q in cls.old if q['id'] in cls.paths}

    def test_previous_rows_and_eight_rounds(self):
        self.assertEqual(self.record['batch'], BATCH)
        self.assertEqual(self.record['predecessor_count'], len(self.old))
        self.assertEqual(self.record['predecessor_sha256'], fingerprint(self.old))
        self.assertEqual(len(self.prior), 4774)
        self.assertEqual(self.record['predecessor_paths_sha256'], fingerprint(sorted(self.prior.items())))
        self.assertEqual(self.appended, self.new)
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual(audit(self.new)['issues'], [])
        self.assertEqual(Counter(q['difficulty'] for q in self.new),
                         {'Easy': 13, 'Medium': 39, 'Hard': 24})
        before = Counter(self.prior.values())
        groups = Counter()
        answers = Counter()
        by_id = {q['id']: q for q in self.old + self.new}
        for row in self.record['coverage']:
            target = ('S1', 'Biology', row['topic'], row['sub_topic'])
            group = [q for i, q in by_id.items() if i in self.paths and PATH(self.paths[i]) == target]
            self.assertEqual((row['before'], row['added'], row['after']),
                             (before[target], 12 - before[target], 12))
            self.assertEqual(len(group), 12)
            groups[target] += 1
            self.assertEqual({q['difficulty'] for q in group}, {'Easy', 'Medium', 'Hard'})
            answers.update(q['answer_index'] for q in group)
        self.assertEqual(groups, Counter({PATH(q): 1 for q in self.new}))
        self.assertEqual(len(groups), 8)
        self.assertEqual({p[3] for p in groups if not before[p]},
                         {'Living Organisms', 'Diseases and Infections'})
        self.assertEqual(answers, dict.fromkeys(range(4), 24))

    def test_unique_prompts_including_the_coverage_expansion(self):
        def normalise(text):
            return ' '.join(re.findall(r'\w+', text.casefold()))

        seen = {normalise(q['question']) for q in self.old}
        for q in self.new:
            prompt = normalise(q['question'])
            self.assertNotIn(prompt, seen, q['id'])
            seen.add(prompt)
            self.assertTrue(q['explanation'].strip())

    def test_curriculum_and_shuffled_choices(self):
        indicators = set()
        for q, item in zip(self.new, self.record['items'], strict=True):
            with self.subTest(id=q['id']):
                self.assertEqual((q['id'], fingerprint(q)), (item['id'], item['sha256']))
                self.assertEqual((q['class_level'], q['subject'], q['question_type']),
                                 ('S1', 'Biology', 'mcq'))
                self.assertEqual((q['source_class'], q['source_subject'], q['source_question']),
                                 ('S1', 'Biology', q['question']))
                self.assertEqual(PATH(q), PATH(item))
                self.assertEqual(PATH(q), PATH(self.paths[q['id']]))
                self.assertEqual(item['difficulty'], q['difficulty'])
                self.assertTrue(item['difficulty_rationale'].strip())
                scope, cs = item['content_standard'].split('.CS.')
                li_scope, li = item['indicator'].split('.LI.')
                self.assertEqual(li_scope, scope)
                self.assertEqual(q['sub_topic'], SUBTOPICS[scope])
                page = PAGES[scope][int(cs)][int(li)]
                self.assertEqual(item['pdf_page'], page)
                self.assertEqual(item['source'], f'{PDF}#page={page}')
                self.assertIn(item['source'], self.paths[q['id']]['sources'])
                if page == 43 or (page == 38 and li in ('2', '3')):
                    self.assertEqual(item['printed_indicator'], '1.' + item['indicator'])
                if page == 43:
                    self.assertEqual(item['printed_content_standard'], '1.' + item['content_standard'])
                indicators.add((scope, cs, li))
                self.assertEqual(item['key'], 'ABCD'[q['answer_index']])
                choices = [q[k] for k in OPTIONS]
                for order in permutations(range(4)):
                    shown = [choices[i] for i in order]
                    self.assertEqual(shown.count(item['answer']), 1)
                    self.assertEqual(shown.index(item['answer']), order.index(q['answer_index']))
        year_one = {(scope, str(cs), str(li)) for scope, standards in PAGES.items()
                    for cs, pages in standards.items() for li in pages}
        self.assertEqual(len({(scope, cs) for scope, cs, _ in indicators}), 17)
        self.assertEqual(len(year_one), 27)
        self.assertEqual(year_one - indicators, {('1.3.2', '1', '1')})
        terms = self.record['existing_ecology_terms']
        self.assertEqual((terms['content_standard'], terms['indicator'], terms['source']),
                         ('1.3.2.CS.1', '1.3.2.LI.1', f'{PDF}#page=50'))
        self.assertEqual(terms['ids'], [36944624, 36944876])
        for i in terms['ids']:
            self.assertEqual(self.prior[i], ('S1', 'Biology',
                             'Diversity of Living Things and their Environment', 'Ecology'))
            self.assertIn(terms['source'], self.paths[i]['sources'])

    def test_daily_before_and_after_release(self):
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        n = self.record['prior_gate_count']
        self.assertEqual(n, 2562)
        previous = dict(list(dates.items())[:n])
        self.assertEqual(fingerprint(previous), self.record['prior_gate_sha256'])
        first = self.record['daily_start_utc']
        self.assertEqual(first, 20261231)
        self.assertEqual(dict(list(dates.items())[n:n + len(IDS)]), {str(i): first for i in IDS})
        classic = []
        for q in self.old:
            if q['id'] not in self.prior or q['question_type'] not in ('mcq', 'image_mcq', 'true_false'):
                continue
            grade, subject, topic, detail = self.prior[q['id']]
            if grade == 'S1':
                classic.append(dict(q, class_level=grade, subject=subject, topic=topic, sub_topic=detail))
        for day in (20261229, 20261230):
            self.assertEqual(projections(classic, previous, day),
                             projections(classic + self.new, dates, day))
        launch = projections(classic + self.new, dates, first)
        after_coverage = projections(classic + self.new, dates, 20270101)
        for grade, subject, topic, detail in {PATH(q) for q in self.new}:
            expected = {q['id'] for q in classic + self.new if PATH(q) == (grade, subject, topic, detail)}
            self.assertEqual(len(expected), 12)
            for name in (subject, 'Mixed'):
                for eligible in (launch, after_coverage):
                    self.assertEqual(set(eligible[grade, name, None, topic, detail]), expected)

    def test_both_installation_orders_with_coverage_batch(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.executescript((SRC.parent / 'migrations/0001_initial_sqlite_schema.sql').read_text())
        install = (SRC / 'install_reviewed_authored.sql').read_text()
        data = json.dumps(self.old + self.new)
        batches = [(BATCH, 76), ('2026-12-29-coverage-605', 605)]
        outcomes = []
        for order in (batches, batches[::-1]):
            with db:
                for batch, count in order:
                    self.assertEqual(db.execute(install, (data, batch)).rowcount, count)
                for batch, _ in order:
                    self.assertEqual(db.execute(install, (data, batch)).rowcount, 0)
                outcomes.append(db.execute(
                    'SELECT id, question, answer_index, explanation FROM questions ORDER BY id'
                ).fetchall())
                db.execute('DELETE FROM questions')
        expected = sorted((q['id'], q['question'], q['answer_index'], q['explanation'])
                          for q in self.old[4176:] + self.new)
        self.assertEqual(outcomes, [expected, expected])

    def test_install_retry_conflict_and_withdrawal(self):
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
                   1, 5, 3 FROM reviewed_questions WHERE id NOT BETWEEN ? AND ?''', bounds)
        history = 'SELECT * FROM questions WHERE id NOT BETWEEN ? AND ? ORDER BY id'
        before = db.execute(history, bounds).fetchall()
        self.assertEqual(len(before), 4781)
        install = (SRC / 'install_reviewed_authored.sql').read_text()
        db.execute('SAVEPOINT trial')
        occupied = dict(self.new[0], question='Unrelated earlier question')
        db.execute(install, (json.dumps([occupied]), BATCH))
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 75)
        self.assertEqual(db.execute('SELECT question FROM questions WHERE id=?', (IDS[0],)).fetchone(),
                         (occupied['question'],))
        db.execute('ROLLBACK TO trial')
        db.execute('RELEASE trial')
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 76)
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 0)
        self.assertEqual(db.execute('SELECT COUNT(*) FROM practice_questions').fetchone(), (4850,))
        counts = db.execute("""SELECT COUNT(*) FROM practice_questions
            WHERE class_level='S1' AND subject='Biology' GROUP BY topic, sub_topic""").fetchall()
        self.assertEqual(counts, [(12,)] * 8)
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
        self.assertEqual(db.execute(install, (data, BATCH)).rowcount, 0)
        active = db.execute('SELECT id FROM practice_questions WHERE id BETWEEN ? AND ?', bounds)
        self.assertEqual({r[0] for r in active}, set(IDS[1:]))
        self.assertEqual(db.execute(history, bounds).fetchall(), before)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))
