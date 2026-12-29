"""Check the six smallest primary pools, their published paths and Daily eligibility."""
from collections import Counter
import json
from operator import itemgetter
import sqlite3
import unittest

from scripts.build_reviewed_topics import RELEASE_MAP, ROOT, SRC, load
from scripts.review_question_bank import OPTIONS, audit
from scripts.tests.test_daily_catalogue_compatibility import fingerprint, projections


BATCH = '2026-12-28-primary-72'
IDS = list(range(-1134101, -1134173, -1))
POOLS = (
    ('B4', 'French'), ('B4', 'History'), ('B4', 'Physical Education'),
    ('B5', 'French'), ('B5', 'Physical Education'), ('B6', 'Physical Education'),
)
pool = itemgetter('class_level', 'subject')
path = itemgetter('class_level', 'subject', 'topic', 'sub_topic')


class Primary72(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.review = load(ROOT / 'docs/05-testing/PRIMARY_72.json')
        cls.catalogue = load(SRC / 'reviewed_questions.json')
        cls.old = cls.catalogue[:cls.review['predecessor_count']]
        cls.new = [q for q in cls.catalogue if q.get('authored_batch') == BATCH]
        cls.mappings = load(RELEASE_MAP)
        cls.paths = {i: entry for entry in cls.mappings for i in entry['ids']}

    def test_append_only_and_balanced_pools(self):
        self.assertEqual(self.review['batch'], BATCH)
        self.assertEqual(len(self.old), 3752)
        self.assertEqual(fingerprint(self.old), self.review['predecessor_sha256'])
        self.assertEqual(self.catalogue[len(self.old):len(self.old) + 72], self.new)
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual(len({q['id'] for q in self.catalogue}), len(self.catalogue))
        self.assertEqual(audit(self.old + self.new)['issues'], [])

        counts = Counter(map(pool, self.old))
        minimum = min(counts.values())
        self.assertEqual(minimum, 12)
        self.assertEqual({p for p, n in counts.items() if n == minimum}, set(POOLS))
        for index, scope in enumerate(POOLS):
            rows = self.new[12 * index:12 * (index + 1)]
            with self.subTest(pool=scope):
                self.assertEqual(list(map(pool, rows)), [scope] * 12)
                self.assertEqual(Counter(q['answer_index'] for q in rows), dict.fromkeys(range(4), 3))
                self.assertEqual({q['difficulty'] for q in rows}, {'Easy', 'Medium', 'Hard'})

    def test_published_paths_and_singletons(self):
        # Freeze earlier practice assignments independently of the older Daily labels.
        previous = sorted((q['id'], *path(self.paths[q['id']])) for q in self.old)
        self.assertEqual(fingerprint(previous),
                         'f1299d676172084721b8eb7fe2d12bcf14b1648b5f3689936753e0d2d57c95c1')
        counts = Counter(item[1:] for item in previous if item[1:3] in POOLS)
        singletons = {p for p, count in counts.items() if count == 1}
        self.assertEqual(len(singletons), 31)
        added = set(map(path, self.new))
        self.assertLessEqual(added, set(counts))
        self.assertLessEqual(singletons, added)

    def test_keys_and_curriculum_evidence(self):
        for q, item in zip(self.new, self.review['items'], strict=True):
            with self.subTest(id=q['id']):
                self.assertEqual(q['id'], item['id'])
                self.assertEqual(fingerprint(q), item['sha256'])
                self.assertEqual(q['question_type'], 'mcq')
                self.assertIsNone(q['image_url'])
                self.assertEqual(q['source_class'], q['class_level'])
                self.assertEqual(q['source_subject'], q['subject'])
                self.assertEqual(q['source_question'], q['question'])
                self.assertEqual(item['key'], 'ABCD'[q['answer_index']])
                self.assertEqual(item['answer'], q[OPTIONS[q['answer_index']]])
                mapping = self.paths[q['id']]
                self.assertEqual(path(q), path(mapping))
                self.assertIn(item['source'], mapping['sources'])
                self.assertEqual(item['source'].split('#')[-1], f"page={item['pdf_page']}")
                for key in ('class_level', 'subject', 'topic', 'sub_topic', 'difficulty'):
                    self.assertEqual(item[key], q[key])
                if q['id'] in (-1134120, -1134121):
                    # The Republics has an extra component in the History curriculum, PDF p. 50.
                    self.assertEqual(item['indicator'], 'B4.6.1.1.1.2')
                    self.assertEqual(item['pdf_page'], 50)
                else:
                    self.assertRegex(item['indicator'], '^' + q['class_level'] + r'(\.\d+){4}$')

    def test_prior_named_and_mixed_daily_selections(self):
        gates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        n = self.review['prior_gate_count']
        self.assertEqual(n, 1533)
        previous = dict(list(gates.items())[:n])
        self.assertEqual(fingerprint(previous), self.review['prior_gate_sha256'])
        self.assertEqual(self.review['daily_start_utc'], 20261230)
        self.assertEqual(dict(list(gates.items())[n:n + 72]), {str(i): 20261230 for i in IDS})
        classic = [q for q in self.old if q['question_type'] in ('mcq', 'image_mcq', 'true_false')]
        for day in (20261228, 20261229):
            self.assertEqual(projections(classic, previous, day),
                             projections(classic + self.new, gates, day))
        eligible = Counter(pool(q) for q in classic + self.new if gates.get(str(q['id']), 0) <= 20261230)
        self.assertEqual([eligible[p] for p in POOLS], [24] * 6)

    def test_install_rollback_reinstall_and_withdrawal(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.executescript((SRC.parent / 'migrations/0001_initial_sqlite_schema.sql').read_text())
        catalogue = json.dumps(self.old + self.new)
        db.execute((SRC / 'reviewed_questions.sql').read_text(), (catalogue,))
        db.execute((SRC / 'learner_questions.sql').read_text())
        db.execute((SRC / 'practice_paths.sql').read_text(), (json.dumps(self.mappings),))
        db.execute('CREATE UNIQUE INDEX practice_id ON practice_paths(id)')
        db.execute((SRC / 'practice_questions.sql').read_text())
        bounds = (min(IDS), max(IDS))
        db.execute('''INSERT INTO questions
            (id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
             option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
             is_active, times_answered, times_correct)
            SELECT id, class_level, subject, topic, sub_topic, strand, difficulty, question, option_a,
                   option_b, option_c, option_d, answer_index, explanation, question_type, image_url,
                   1, 8, 6 FROM reviewed_questions WHERE id NOT BETWEEN ? AND ?''', bounds)
        install = (SRC / 'install_reviewed_authored.sql').read_text()
        args = (catalogue, BATCH)
        history = 'SELECT * FROM questions WHERE id NOT BETWEEN ? AND ? ORDER BY id'
        before = db.execute(history, bounds).fetchall()
        self.assertEqual(len(before), len(self.old))

        # Rehearse a collision between the operator's preflight and INSERT.
        db.execute('SAVEPOINT fixture')
        db.execute(install, (json.dumps(self.new[:1]), BATCH))
        db.execute('UPDATE questions SET is_active=0, times_answered=7 WHERE id=?', (IDS[0],))
        db.execute('SAVEPOINT attempt')
        self.assertEqual(db.execute(install, args).rowcount, 71)
        db.execute('ROLLBACK TO attempt')
        self.assertEqual(db.execute('SELECT id, is_active, times_answered FROM questions '
                                    'WHERE id BETWEEN ? AND ?', bounds).fetchall(), [(IDS[0], 0, 7)])
        db.execute('ROLLBACK TO fixture')
        db.execute('RELEASE fixture')

        def check_reinstall(expected):
            self.assertEqual(db.execute(install, args).rowcount, 0)
            self.assertEqual(db.execute(history, bounds).fetchall(), before)
            for view in ('learner_questions', 'practice_questions'):
                rows = db.execute(f'SELECT id FROM {view} WHERE id BETWEEN ? AND ?', bounds)
                self.assertEqual({row[0] for row in rows}, expected)

        self.assertEqual(db.execute(install, args).rowcount, 72)
        check_reinstall(set(IDS))
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (IDS[0],))
        check_reinstall(set(IDS[1:]))
        withdrawn = db.execute('SELECT is_active FROM questions WHERE id=?', (IDS[0],)).fetchone()
        self.assertEqual(withdrawn, (0,))
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0], 'ok')
