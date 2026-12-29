"""PR 98 extension. Use a disposable DB and compare the full predecessor."""
from collections import Counter
import hashlib
from itertools import permutations, product
import json
import sqlite3
import unittest
from xml.etree import ElementTree as ET

from scripts.build_reviewed_topics import ROOT, SRC, RELEASE_MAP, load
from scripts.review_question_bank import audit, OPTIONS


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


class JhsDiagrams(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ev = load(ROOT / 'docs/05-testing/JHS_DIAGRAMS_18.json')
        cls.catalogue = load(SRC / 'reviewed_questions.json')
        cls.old = cls.catalogue[:cls.ev['predecessor_count']]
        cls.rows = [q for q in cls.catalogue if q.get('authored_batch') == cls.ev['batch']]

    def test_additive_coverage_and_sources(self):
        self.assertEqual(fingerprint(self.old), self.ev['predecessor_sha256'])
        self.assertEqual(self.catalogue[len(self.old):len(self.old)+18], self.rows)
        self.assertEqual([q['id'] for q in self.rows], list(range(-1134001, -1134019, -1)))
        groups = product(('B7', 'B8', 'B9'), ('Mathematics', 'Science', 'Computing'))
        self.assertEqual(Counter((q['class_level'], q['subject']) for q in self.rows),
                         Counter({k: 2 for k in groups}))
        self.assertEqual(audit(self.rows)['issues'], [])
        paths = {i: p for p in load(RELEASE_MAP) for i in p['ids']}
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        for q, item in zip(self.rows, self.ev['items'], strict=True):
            self.assertEqual(q['question_type'], 'diagram_label')
            self.assertNotIn(str(q['id']), dates)
            self.assertEqual(q['id'], item['id'])
            self.assertEqual(fingerprint(q), item['question_sha256'])
            self.assertRegex(item['indicator'], q['class_level'] + r'(\.\d+){4}$')
            path = paths[q['id']]
            self.assertIn(item['source'], path['sources'])
            for k in ('class_level', 'subject', 'topic', 'sub_topic'):
                self.assertEqual(path[k], q[k])

    def test_every_permutation_and_accessible_svg(self):
        digests = set()
        for n, (q, item) in enumerate(zip(self.rows, self.ev['items'], strict=True), 10):
            left, choices = zip(*(json.loads(q[k]) for k in OPTIONS))
            expected = tuple(item['answer'][name] for name in left)
            keys = [int(''.join(str(i+1) for i in order)) for order in permutations(range(4))
                    if tuple(choices[i] for i in order) == expected]
            self.assertEqual(keys, [q['answer_index']])
            self.assertEqual(q['image_url'], f'/media/questions/jhs-{n}.svg')
            data = (ROOT / f'backend/static/questions/jhs-{n}.svg').read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            self.assertEqual(item['image_sha256'], digest)
            digests.add(digest)
            svg = ET.fromstring(data)
            self.assertEqual(svg.get('viewBox'), '0 0 480 320')
            self.assertEqual(svg.get('role'), 'img')
            self.assertEqual(svg.get('aria-labelledby'), 'title desc')
            self.assertEqual(svg.find("./{*}title[@id='title']").text, item['title'])
            desc = svg.find("./{*}desc[@id='desc']").text
            for el in svg.iter():
                self.assertIn(el.tag.split('}')[-1], {'svg','g','title','desc','text','path','circle','rect'})
                for key, value in el.attrib.items():
                    self.assertFalse(key.lower().startswith('on') or 'href' in key or 'url(' in value)
            for j, name in enumerate(left):
                self.assertIn(f'Marker {j+1}. {name}', desc)
                marker = svg.find(f"./*[@id='marker-{j+1}']")
                self.assertEqual(marker.find('{*}text').text, str(j+1))
                point = marker.find('{*}circle')
                self.assertEqual((int(point.get('cx')), int(point.get('cy'))),
                                 (40 + 400*(j%2), 80 + 160*(j//2)))
        self.assertEqual(len(digests), 18)

    def test_install_preserves_frozen_attempt_and_competition(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.execute('PRAGMA foreign_keys=ON')
        for migration in sorted((SRC.parent / 'migrations').glob('*.sql')):
            db.executescript(migration.read_text())
        db.execute((SRC / 'reviewed_questions.sql').read_text(), (json.dumps(self.old+self.rows),))
        db.execute('''INSERT INTO questions
            (id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,option_c,
             option_d,answer_index,explanation,question_type,image_url,sub_topic,is_active,times_answered,times_correct)
            SELECT id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,option_c,
            option_d,answer_index,explanation,question_type,image_url,sub_topic,1,8,6
            FROM reviewed_questions WHERE id NOT BETWEEN -1134018 AND -1134001''')
        db.execute((SRC / 'learner_questions.sql').read_text())
        db.executescript("""
            INSERT INTO users (id,nickname,is_active,lifetime_score) VALUES (1,'Test',1,80);
            INSERT INTO quiz_sessions (id,user_id,class_level,subject,total,correct,score,accuracy,status,is_daily)
              VALUES (1,1,'B8','Mathematics',1,1,80,100,'completed',1);
            INSERT INTO challenges (code,creator_id,class_level,subject,question_ids,status)
              VALUES ('TEST01',1,'B8','Mathematics','[463]','completed');
            INSERT INTO challenge_sessions (challenge_code,player_id,score,correct,wrong,total,accuracy,status)
              VALUES ('TEST01',1,80,1,0,1,100,'completed');
            INSERT INTO challenge_question_versions VALUES ('TEST01','frozen');
            INSERT INTO leaderboard_periods (user_id,kind,period,points) VALUES (1,'week','2026-W52',80);
        """)
        db.execute("""INSERT INTO quiz_attempts VALUES (?,1,1,'{}',?,1,2,'{}','{"score":80}',2)""",
                   ('a'*64, json.dumps([next(q for q in self.old if q['id'] == 463)])))
        tables = ['users','quiz_sessions','challenges','challenge_sessions','challenge_question_versions',
                  'leaderboard_periods','quiz_attempts']
        def history():
            return [db.execute('SELECT * FROM '+table).fetchall() for table in tables]
        def classic():
            return db.execute("SELECT * FROM learner_questions WHERE question_type IN ('mcq','image_mcq','true_false') ORDER BY id").fetchall()
        old_rows = db.execute('SELECT * FROM questions ORDER BY id').fetchall()
        saved, pool = history(), classic()
        self.assertEqual((len(old_rows), len(pool)), (3614, 2942))
        for count in (18, 0):
            result = db.execute((SRC / 'install_reviewed_authored.sql').read_text(),
                                (json.dumps(self.old+self.rows), self.ev['batch']))
            self.assertEqual(result.rowcount, count)
            self.assertEqual(history(), saved)
            self.assertEqual(classic(), pool)
            self.assertEqual(db.execute('SELECT * FROM questions WHERE id NOT BETWEEN -1134018 AND -1134001 ORDER BY id').fetchall(), old_rows)
            self.assertEqual(db.execute('SELECT count(*) FROM learner_questions').fetchone()[0], 3632)
        self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(), [])
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0], 'ok')
