"""Audit both SHS diagram sets against each blind review and predecessor."""
from collections import Counter
from hashlib import sha256
from itertools import permutations, product
import json
import re
import sqlite3
import unittest
from xml.etree import ElementTree as ET

from scripts.build_reviewed_topics import ROOT, SRC, MAP, load
from scripts.review_question_bank import audit, OPTIONS
from scripts.tests.test_daily_catalogue_compatibility import fingerprint


class SHSDiagrams(unittest.TestCase):
    subjects = ('Mathematics', 'Physics', 'Biology', 'Chemistry', 'Geography',
                'Economics', 'Computing', 'General Science')
    ids = list(range(-1143001, -1143025, -1))
    batch = '2026-12-30-shs-diagrams-24'
    proof = 'SHS_DIAGRAMS_24.json'
    old_count = 5561
    first = 1
    difficulty = {'Easy': 2, 'Medium': 12, 'Hard': 10}

    @classmethod
    def setUpClass(cls):
        cls.evidence = load(ROOT / 'docs/05-testing' / cls.proof)
        cls.bank = load(SRC / 'reviewed_questions.json')
        cls.rows = [q for q in cls.bank if q.get('authored_batch') == cls.batch]
        cls.mapping = load(MAP)
        cls.paths = {i: p for p in cls.mapping for i in p['ids']}

    def test_coverage_and_source_pages(self):
        old = self.bank[:self.old_count]
        self.assertEqual(self.evidence['batch'], self.batch)
        self.assertEqual(len(old), self.evidence['predecessor_count'])
        self.assertEqual(fingerprint(old), self.evidence['predecessor_sha256'])
        self.assertEqual(self.bank[self.old_count:self.old_count + 24], self.rows)
        self.assertEqual([q['id'] for q in self.rows], self.ids)
        self.assertEqual(audit(self.rows)['issues'], [])
        self.assertEqual([(q['class_level'], q['subject']) for q in self.rows],
                         list(product(('S1', 'S2', 'S3'), self.subjects)))
        self.assertEqual(Counter(q['difficulty'] for q in self.rows),
                         self.difficulty)
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')

        def stem(q):
            return re.sub(r'\d+', '#', ' '.join(re.findall(r'\w+', q['question'].casefold())))

        seen = {stem(q) for q in old}
        for q, item in zip(self.rows, self.evidence['items'], strict=True):
            self.assertNotIn(stem(q), seen)
            seen.add(stem(q))
            self.assertEqual(q['question_type'], 'diagram_label')
            self.assertNotIn(str(q['id']), dates)
            self.assertEqual(q['id'], item['id'])
            self.assertEqual(fingerprint(q), item['question_sha256'])
            path = self.paths[q['id']]
            for field in ('class_level', 'subject', 'topic', 'sub_topic'):
                self.assertEqual(q[field], path[field])
            self.assertIn(item['source'], path['sources'])
            self.assertTrue(item['source'].endswith('#page=' + str(item['pdf_page'])))
            scope, standard = item['standard'].split('.CS.')
            self.assertRegex(scope, '^' + q['class_level'][1:] + r'(\.\d+){2,3}$')
            self.assertTrue(standard.isdigit())
            self.assertRegex(item['indicator'], '^' + re.escape(scope) + r'\.LI\.\d+$')
            self.assertTrue(item['skill'].strip())

    def test_keys_markers_text_and_assets(self):
        digests = set()
        for n, (q, item) in enumerate(zip(self.rows, self.evidence['items'], strict=True), self.first):
            prompts, options = zip(*(json.loads(q[k]) for k in OPTIONS))
            expected = [item['answer'][p] for p in prompts]
            self.assertEqual(expected, item['blind_answers'])
            keys = [int(''.join(str(i + 1) for i in order))
                    for order in permutations(range(4))
                    if [options[i] for i in order] == expected]
            self.assertEqual(keys, [q['answer_index']])
            name = f'shs-{n:02}.svg'
            self.assertEqual(q['image_url'], '/media/questions/' + name)
            data = (ROOT / 'backend/static/questions' / name).read_bytes()
            digest = sha256(data).hexdigest()
            self.assertEqual(digest, item['image_sha256'])
            digests.add(digest)
            svg = ET.fromstring(data)
            self.assertEqual(svg.get('viewBox'), '0 0 480 320')
            self.assertEqual(svg.get('role'), 'img')
            self.assertEqual(svg.get('aria-labelledby'), 'title desc')
            self.assertEqual(svg.find("./{*}title[@id='title']").text, item['title'])
            self.assertEqual(svg.find("./{*}desc[@id='desc']").text,
                             ' '.join(f'Marker {i}. {p}.' for i, p in enumerate(prompts, 1)))
            for el in svg.iter():
                self.assertIn(el.tag.split('}')[-1],
                              {'svg', 'title', 'desc', 'g', 'rect', 'path', 'text', 'circle'})
                for attr, value in el.attrib.items():
                    self.assertFalse(attr.lower().startswith('on') or 'href' in attr or 'url(' in value)
            for i in range(4):
                marker = svg.find(f"./{{*}}g[@id='marker-{i + 1}']")
                self.assertEqual(marker.find('{*}text').text, str(i + 1))
                dot = marker.find('{*}circle')
                self.assertEqual((int(dot.get('cx')), int(dot.get('cy'))),
                                 (40 + 400 * (i % 2), 80 + 160 * (i // 2)))
        self.assertEqual(len(digests), 24)
        for bad in ('shs-00.svg', 'shs-49.svg', 'shs-1.svg', 'shs-09.svg?v=1'):
            self.assertTrue(audit([dict(self.rows[0], image_url='/media/questions/' + bad)])['issues'])

    def test_install_is_additive_and_keeps_withdrawals(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.execute('PRAGMA foreign_keys=ON')
        for migration in sorted((SRC.parent / 'migrations').glob('*.sql')):
            db.executescript(migration.read_text())
        data = json.dumps(self.bank[:self.old_count + 24])
        db.execute((SRC / 'reviewed_questions.sql').read_text(), (data,))
        db.execute((SRC / 'learner_questions.sql').read_text())
        db.execute((SRC / 'practice_paths.sql').read_text(), (json.dumps(self.mapping),))
        db.execute((SRC / 'practice_questions.sql').read_text())
        db.execute("""INSERT INTO questions
            (id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,option_c,
             option_d,answer_index,explanation,question_type,image_url,sub_topic,is_active,times_answered,times_correct)
            SELECT id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,option_c,
            option_d,answer_index,explanation,question_type,image_url,sub_topic,1,8,6
            FROM reviewed_questions WHERE id NOT BETWEEN ? AND ?""", (min(self.ids), max(self.ids)))
        db.executescript("""
            INSERT INTO users (id,nickname,is_active,lifetime_score) VALUES (1,'Tester',1,80);
            INSERT INTO quiz_sessions (id,user_id,class_level,subject,total,correct,score,accuracy,status,is_daily)
              VALUES (1,1,'S2','Biology',1,1,80,100,'completed',1);
            INSERT INTO leaderboard_periods (user_id,kind,period,points) VALUES (1,'week','2026-W52',80);
        """)

        def history():
            return [db.execute('SELECT * FROM ' + table).fetchall()
                    for table in ('users', 'quiz_sessions', 'leaderboard_periods')]

        def classic():
            return db.execute("""SELECT * FROM practice_questions
                WHERE question_type IN ('mcq','image_mcq','true_false') ORDER BY id""").fetchall()

        def size():
            return db.execute('SELECT count(*) FROM practice_questions').fetchone()[0]

        old = 'SELECT * FROM questions WHERE id NOT BETWEEN ? AND ? ORDER BY id'
        previous = db.execute(old, (min(self.ids), max(self.ids))).fetchall()
        scores, pool = history(), classic()
        prior_size = self.old_count - 7  # The same seven records are excluded in both maps.
        self.assertEqual((len(previous), len(pool), size()), (self.old_count, 4744, prior_size))
        install = (SRC / 'install_reviewed_authored.sql').read_text()
        for count in (24, 0):
            self.assertEqual(db.execute(install, (data, self.batch)).rowcount, count)
            self.assertEqual(size(), prior_size + 24)
            self.assertEqual(classic(), pool)
            self.assertEqual(history(), scores)
            self.assertEqual(db.execute(old, (min(self.ids), max(self.ids))).fetchall(), previous)
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (self.ids[0],))
        self.assertEqual(db.execute(install, (data, self.batch)).rowcount, 0)
        self.assertEqual(size(), prior_size + 23)
        self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(), [])
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))


class SHSScience(SHSDiagrams):
    subjects = ('Biology', 'Biology', 'Physics', 'Physics',
                'Chemistry', 'Chemistry', 'Geography', 'Geography')
    ids = list(range(-1143025, -1143049, -1))
    batch = '2026-12-30-shs-science-24'
    proof = 'SHS_SCIENCE_24.json'
    old_count = 5585
    first = 25
    difficulty = {'Easy': 2, 'Medium': 13, 'Hard': 9}
