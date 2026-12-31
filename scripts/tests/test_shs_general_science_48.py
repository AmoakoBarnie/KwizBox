"""Verify the General Science second rounds, media and additive SQL installation."""
import base64
from collections import Counter
from hashlib import sha256
from itertools import permutations
import json
import re
import sqlite3
import unittest
from xml.etree import ElementTree as ET

from scripts.build_reviewed_topics import MAP, ROOT, SRC, load
from scripts.review_question_bank import OPTIONS, audit
from scripts.tests.test_daily_catalogue_compatibility import fingerprint

CLASSIC = '2026-12-31-shs-general-science-36'
VISUAL = '2026-12-31-shs-general-visual-12'
IDS = list(range(-1144001, -1144049, -1))
DOCS = ROOT / 'docs/05-testing'


class GeneralScience(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proof = load(DOCS / 'SHS_GENERAL_SCIENCE_48.json')
        cls.bank = load(SRC / 'reviewed_questions.json')
        cls.new = [q for q in cls.bank if q.get('authored_batch') in (CLASSIC, VISUAL)]
        cls.paths = load(MAP)
        cls.index = {i: p for p in cls.paths for i in p['ids']}

    def test_coverage_and_release(self):
        self.assertEqual(self.proof['batches'], [CLASSIC, VISUAL])
        self.assertEqual([q['id'] for q in self.new], IDS)
        self.assertEqual(self.bank[5609:5657], self.new)
        self.assertEqual(audit(self.new)['issues'], [])
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        self.assertEqual(self.proof['daily_start_utc'], 20270103)
        self.assertEqual(dict(list(dates.items())[3342:3378]), {str(i): 20270103 for i in IDS[:36]})
        self.assertTrue(all(str(i) not in dates for i in IDS[36:]))
        register = load(DOCS / 'NACCA_ALIGNMENT.json')
        doc, = [d for d in register['documents'] if d['url'] == self.proof['source']]
        self.assertEqual(doc['sha256'], self.proof['curriculum_sha256'])
        for g in ['S1', 'S2', 'S3']:
            rows = [q for q in self.new if q['class_level'] == g]
            self.assertEqual(Counter(q['authored_batch'] for q in rows), {CLASSIC: 12, VISUAL: 4})
            self.assertEqual(Counter(q['answer_index'] for q in rows[:12]), {i: 3 for i in range(4)})
            self.assertEqual({q['difficulty'] for q in rows[:12]}, {'Easy', 'Medium', 'Hard'})
            mapped = [q for q in self.bank[:5657] if q['id'] in self.index
                      and self.index[q['id']]['subject'] == 'General Science'
                      and self.index[q['id']]['class_level'] == g]
            self.assertEqual(Counter(q['question_type'] for q in mapped), {'mcq': 24, 'diagram_label': 5})
        pairs = set()
        seen = set()
        for q in self.bank[:5657]:
            key = re.sub(r'\d+', '#', ' '.join(re.findall(r'\w+', q['question'].casefold())))
            if q['id'] in IDS:
                self.assertNotIn(key, seen)
            seen.add(key)
        for q, item in zip(self.new, self.proof['items'], strict=True):
            self.assertEqual(q['id'], item['id'])
            self.assertEqual(q['subject'], 'General Science')
            self.assertEqual(q['question'], q['source_question'])
            self.assertEqual(fingerprint(q), item['question_sha256'])
            p = self.index[q['id']]
            for k in ('class_level', 'subject', 'topic', 'sub_topic'):
                self.assertEqual(q[k], p[k])
            self.assertEqual(item['source'], doc['url'] + '#page=' + str(item['pdf_page']))
            self.assertIn(item['source'], p['sources'])
            self.assertTrue(item['indicator'].startswith(q['class_level'][1:] + '.'))
            self.assertTrue(item['standard'].startswith(item['indicator'].split('.LI.')[0]))
            pairs.add((item['standard'], item['indicator']))
        self.assertEqual(len(pairs), 37)
        self.assertEqual(len({(q['class_level'], q['sub_topic']) for q in self.new}), 19)

    def test_independent_answers_and_all_permutations(self):
        for q, item in zip(self.new, self.proof['items'], strict=True):
            opts = [q[k] for k in OPTIONS]
            if q['question_type'] == 'diagram_label':
                prompts, opts = zip(*(json.loads(v) for v in opts))
                target = [item['answer'][p] for p in prompts]
                keys = [int(''.join(str(i + 1) for i in perm)) for perm in permutations(range(4))
                        if [opts[i] for i in perm] == target]
                self.assertEqual(keys, [q['answer_index']])
            else:
                self.assertEqual(q['question_type'], 'mcq')
                target = [item['answer']]
                for perm in permutations(range(4)):
                    displayed = [opts[k] for k in perm]
                    self.assertEqual(displayed.index(target[0]), perm.index(q['answer_index']))
            self.assertEqual(set(item['blind']), {'A', 'B'})
            for run in item['blind'].values():
                self.assertCountEqual(run['order'], opts)
                self.assertEqual([run['order']['ABCD'.index(c)] for c in run['selection']], target)

    def test_artwork_and_photo_attribution(self):
        credits = load(ROOT / 'frontend/src/questionPhotoCredits.json')
        images = set()
        for n, (q, e) in enumerate(zip(self.new[36:], self.proof['items'][36:], strict=True), 1):
            name = f'gs-{n:02}.svg'
            self.assertEqual(q['image_url'], '/media/questions/' + name)
            data = (ROOT / 'backend/static/questions' / name).read_bytes()
            self.assertEqual(sha256(data).hexdigest(), e['image_sha256'])
            svg = ET.fromstring(data)
            self.assertEqual(svg.get('viewBox'), '0 0 480 320')
            self.assertEqual(svg.get('role'), 'img')
            self.assertEqual(svg.get('aria-labelledby'), 'title desc')
            self.assertEqual(svg.find("./{*}title[@id='title']").text, e['title'])
            prompts = [json.loads(q[k])[0] for k in OPTIONS]
            self.assertEqual(svg.find("./{*}desc[@id='desc']").text,
                             ' '.join(f'Marker {j}. {p}.' for j, p in enumerate(prompts, 1)))
            for j in range(4):
                marker = svg.find(f"./{{*}}g[@id='marker-{j + 1}']")
                self.assertEqual(marker.find('{*}text').text, str(j + 1))
                dot = marker.find('{*}circle')
                self.assertEqual((int(dot.get('cx')), int(dot.get('cy'))),
                                 (40 + 400 * (j % 2), 80 + 160 * (j // 2)))
            for el in svg.iter():
                tag = el.tag.split('}')[-1]
                self.assertIn(tag, {'svg', 'g', 'path', 'rect', 'circle', 'text', 'title', 'desc', 'image', 'metadata'})
                for k, v in el.attrib.items():
                    self.assertFalse(k.lower().startswith('on') or 'url(' in v)
                    if 'href' in k:
                        self.assertEqual((tag, k), ('image', 'href'))
                        self.assertTrue(v.startswith('data:image/jpeg;base64,'))
            pictures = svg.findall('.//{*}image')
            if n not in (1, 5, 9):
                self.assertFalse(pictures)
                continue
            self.assertEqual(len(pictures), 4)
            sources = json.loads(svg.find('{*}metadata').text)
            for j, (pic, origin, credit) in enumerate(zip(pictures, sources, credits[q['image_url']], strict=True), 1):
                self.assertEqual(origin['marker'], j)
                self.assertEqual(credit, {k: origin[k] for k in ('title', 'author', 'source', 'license', 'license_url')})
                self.assertTrue(credit['source'].startswith('https://commons.wikimedia.org/wiki/File:'))
                self.assertTrue(credit['license_url'].startswith(('https://creativecommons.org/', credit['source'])))
                raw = base64.b64decode(pic.get('href').split(',', 1)[1], validate=True)
                self.assertTrue(raw.startswith(b'\xff\xd8') and raw.endswith(b'\xff\xd9'))
                self.assertEqual(sha256(raw).hexdigest(), origin['sha256'])
                images.add(origin['sha256'])
        self.assertEqual(len(images), 12)
        for name in ('gs-00.svg', 'gs-13.svg', 'gs-1.svg', 'gs-01.svg?v=1'):
            self.assertTrue(audit([dict(self.new[-1], image_url='/media/questions/' + name)])['issues'])

    def test_additive_installation_in_either_order(self):
        data = json.dumps(self.bank[:5657])
        for order in permutations((CLASSIC, VISUAL)):
            db = sqlite3.connect(':memory:')
            self.addCleanup(db.close)
            db.execute('PRAGMA foreign_keys=ON')
            for migration in sorted((SRC.parent / 'migrations').glob('*.sql')):
                db.executescript(migration.read_text())
            db.execute((SRC / 'reviewed_questions.sql').read_text(), (data,))
            db.execute((SRC / 'learner_questions.sql').read_text())
            db.execute((SRC / 'practice_paths.sql').read_text(), (json.dumps(self.paths),))
            db.execute((SRC / 'practice_questions.sql').read_text())
            bounds = (min(IDS), max(IDS))
            db.execute("""INSERT INTO questions
                (id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,option_c,
                option_d,answer_index,explanation,question_type,image_url,sub_topic,is_active,times_answered,times_correct)
                SELECT id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,option_c,
                option_d,answer_index,explanation,question_type,image_url,sub_topic,1,9,6
                FROM reviewed_questions WHERE id NOT BETWEEN ? AND ?""", bounds)
            db.executescript("""
                INSERT INTO users (id,nickname,is_active,lifetime_score) VALUES (1,'Tester',1,80);
                INSERT INTO quiz_sessions (id,user_id,class_level,subject,total,correct,score,accuracy,status,is_daily)
                  VALUES (1,1,'S1','General Science',1,1,80,100,'completed',1);
                INSERT INTO leaderboard_periods (user_id,kind,period,points) VALUES (1,'week','2026-W53',80);
                INSERT INTO user_question_seen (user_id,question_id) VALUES (1,-1140280);
                INSERT INTO topic_progress (user_id,class_level,subject,topic,questions_answered,correct)
                  VALUES (1,'S1','General Science','Processes for Living',1,1);
                INSERT INTO quiz_attempts (attempt_id,user_id,session_id,config_json,questions_json,created_at,
                  expires_at,request_json,response_json,completed_at)
                  VALUES (hex(zeroblob(32)),1,1,'{"daily":true}','[{"id":-1140280}]',12,400,'{}','{"score":80}',20);
                INSERT INTO reward_transactions (user_id,event_key,kind,amount,rules_version,created_at)
                  VALUES (1,'history','quiz',8,1,20);
            """)
            def history():
                return [db.execute('SELECT * FROM ' + t).fetchall() for t in
                        ('users', 'quiz_sessions', 'quiz_attempts', 'leaderboard_periods',
                         'topic_progress', 'user_question_seen', 'reward_transactions')]

            def visible():
                return db.execute('SELECT count(*) FROM practice_questions').fetchone()[0]

            old = 'SELECT * FROM questions WHERE id NOT BETWEEN ? AND ? ORDER BY id'
            original = db.execute(old, bounds).fetchall()
            self.assertEqual((len(original), visible()), (5609, 5602))
            saved = history()
            sql = (SRC / 'install_reviewed_authored.sql').read_text()
            db.execute('SAVEPOINT occupied')
            other = dict(self.new[0], question='Existing row')
            db.execute(sql, (json.dumps([other]), CLASSIC))
            self.assertEqual(db.execute(sql, (data, CLASSIC)).rowcount, 35)
            self.assertEqual(db.execute('SELECT question FROM questions WHERE id=?', (IDS[0],)).fetchone(),
                             ('Existing row',))
            self.assertEqual(visible(), 5602 + 35)
            db.execute('ROLLBACK TO occupied')
            db.execute('RELEASE occupied')
            for batch in order:
                self.assertEqual(db.execute(sql, (data, batch)).rowcount, 36 if batch == CLASSIC else 12)
                self.assertEqual(db.execute(sql, (data, batch)).rowcount, 0)
            self.assertEqual(visible(), 5650)
            for i, batch in [(IDS[0], CLASSIC), (IDS[-1], VISUAL)]:
                db.execute('UPDATE questions SET is_active=0 WHERE id=?', (i,))
                self.assertEqual(db.execute(sql, (data, batch)).rowcount, 0)
            self.assertEqual(visible(), 5648)
            self.assertEqual(db.execute(old, bounds).fetchall(), original)
            self.assertEqual(history(), saved)
            self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(), [])
            self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))
