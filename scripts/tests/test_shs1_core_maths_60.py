"""Private candidate release gate for the 60 original SHS1 Core Maths MCQs."""
from collections import Counter
from datetime import date, timedelta
from itertools import permutations, product
import hashlib
import json
import re
import sqlite3
import unittest
import unicodedata

from scripts.build_reviewed_topics import MAP, ROOT, SRC, load, make_manifest
from scripts.review_question_bank import OPTIONS, audit

BATCH = '2026-12-31-shs1-core-maths-60'
IDS = range(-1146001, -1146061, -1)
HOLD = 99991231
FIELDS = ('class_level', 'subject', 'topic', 'sub_topic')
NONCLASSIC = {'fill_blank','blank_choice','picture_id','multi_select','ordering','matching',
              'diagram_label','reading','calculation','listening','dictation'}


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                     separators=(',', ':')).encode()).hexdigest()


def stem(value, numbers=False):
    value = unicodedata.normalize('NFKC', value).casefold().replace('−', '-')
    if numbers:
        value = re.sub(r'\d+(?:[.,]\d+)?', '#', value)
    return ' '.join(re.findall(r'\w+|#|[%+×÷−=<>]', value))


def eligible(pool, dates, day, level, subject, launches):
    # Mirrors quiz.rs daily_eligible_pool (incl. named-only launch exceptions).
    special = next((x for x in launches if subject != 'Mixed' and
                    x['class_level'] == level and x['subject'] == subject and
                    x['named_date'] == day and x['shared_date'] > day), None)
    return [i for i in pool if str(i) not in dates or dates[str(i)] <= day or
            (special and special['shared_date'] == dates[str(i)] and i in special['ids'])]


def rank(pool, day):
    return sorted(pool, key=lambda i: (hashlib.sha256(f'{day}:{i}'.encode()).hexdigest(), i))[:12]


class Shs1CoreMathematics(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bank = load(SRC/'reviewed_questions.json')
        cls.map = load(MAP)
        cls.dates = load(SRC/'routes/reviewed_daily_start_dates.json')
        cls.launches = load(SRC/'routes/reviewed_daily_named_launches.json')
        cls.proof = load(ROOT/'docs/05-testing/SHS1_CORE_MATHS_60.json')
        cls.new = [q for q in cls.bank if q.get('authored_batch') == BATCH]
        cls.old = [q for q in cls.bank if q.get('authored_batch') != BATCH]
        cls.new_ids = {q['id'] for q in cls.new}
        cls.by_id = {i: p for p in cls.map for i in p['ids']}

    def test_append_only_and_every_old_payload_unchanged(self):
        self.assertEqual(len(self.old),5729-60)
        self.assertEqual([q['id'] for q in self.new],list(IDS))
        self.assertEqual(self.bank[-60:],self.new)
        self.assertEqual(digest(self.old),self.proof['baseline']['catalogue_payload_digest'])
        self.assertEqual(len({q['id'] for q in self.bank}),len(self.bank))
        self.assertEqual({str(i): self.dates[str(i)] for i in self.new_ids},
                         {str(i):HOLD for i in self.new_ids})
        self.assertEqual(digest({k:v for k,v in self.dates.items() if int(k) not in self.new_ids}),
                         self.proof['baseline']['date_digest'])
        self.assertEqual(digest(self.launches),self.proof['baseline']['named_launches_digest'])
        # Remove exactly the appended IDs and official source links from modified
        # paths, retaining all original paths and original source ordering.
        baseline_paths = []
        for p in self.map:
            if not self.new_ids.intersection(p['ids']):
                baseline_paths.append(p)
                continue
            old_ids=[i for i in p['ids'] if i not in self.new_ids]
            if old_ids:
                baseline_paths.append(dict(p,ids=old_ids,sources=[
                    s for s in p['sources'] if not s.startswith(self.proof['source']+'#page=')]))
        self.assertEqual(digest(baseline_paths),self.proof['baseline']['mapping_digest'])
        self.assertEqual(len(make_manifest(self.bank,self.map)['subjects']),28)

    def test_schema_mapping_and_full_bank_stem_check(self):
        self.assertEqual(audit(self.new)['issues'],[])
        self.assertEqual(Counter(q['difficulty'] for q in self.new),
                         {'Easy':16,'Medium':36,'Hard':8})
        self.assertEqual(Counter(q['answer_index'] for q in self.new),dict.fromkeys(range(4),15))
        exact={stem(q['question']) for q in self.old}
        templates={stem(q['question'],True) for q in self.old}
        for q in self.new:
            self.assertEqual((q['class_level'],q['subject'],q['question_type']),('S1','Mathematics','mcq'))
            self.assertIsNone(q['image_url'])
            self.assertEqual(q['question'],q['source_question'])
            self.assertNotIn(stem(q['question']),exact)
            self.assertNotIn(stem(q['question'],True),templates)
            exact.add(stem(q['question']))
            templates.add(stem(q['question'],True))
            p=self.by_id[q['id']]
            self.assertEqual(tuple(p[k] for k in FIELDS),tuple(q[k] for k in FIELDS))
        self.assertEqual(sum(len(p['ids']) for p in self.map
                             if (p['class_level'],p['subject']) == ('S1','Mathematics')),332)
        for r in self.proof['coverage']:
            p=next(p for p in self.map if (p['class_level'],p['subject'],p['topic'],p['sub_topic'])==
                   ('S1','Mathematics',r['topic'],r['sub_topic']))
            self.assertEqual(len(p['ids']),r['after'])
            self.assertEqual(len(self.new_ids.intersection(p['ids'])),r['added'])
        self.assertEqual(len({(i['curriculum']['content_standard'],i['curriculum']['learning_indicator'])
                              for i in self.proof['items']}),29)

    def test_independent_review_keys_and_all_choice_permutations(self):
        for q,item in zip(self.new,self.proof['items'],strict=True):
            self.assertEqual(q['id'],item['id'])
            self.assertEqual(digest(q),item['question_sha256'])
            self.assertIn(item['curriculum']['official_pdf'],self.by_id[q['id']]['sources'])
            opts=[q[k] for k in OPTIONS]
            self.assertEqual(len(set(opts)),4)
            self.assertEqual(opts[q['answer_index']],item['answer'])
            self.assertEqual(set(item['blind']),{'a','b'})
            for reviewer in item['blind'].values():
                self.assertCountEqual(reviewer['shuffled_choices'].values(),opts)
                self.assertEqual(reviewer['shuffled_choices'][reviewer['choice']],item['answer'])
                self.assertEqual(reviewer['answer'],item['answer'])
            for perm in permutations(range(4)):
                self.assertEqual([i for i,p in enumerate(perm) if opts[p]==item['answer']],
                                 [perm.index(q['answer_index'])])

    def test_daily_named_and_mixed_pools_unchanged(self):
        # Every affected filter of the actual mapped classic bank. The rotation
        # receives exactly the same ordered eligible input; legacy SHA rank is
        # additionally checked across all dates below.
        old_dates={k:v for k,v in self.dates.items() if int(k) not in self.new_ids}
        pools={}
        for q in self.bank:
            p=self.by_id.get(q['id'])
            if not p or p['class_level']!='S1' or q['question_type'] in NONCLASSIC:
                continue
            for subject,difficulty,topic,detail in product(
                (p['subject'],'Mixed'),(None,q['difficulty']),
                (None,p['topic']),(None,p['sub_topic'])):
                if subject in ('Mathematics','Mixed'):
                    pools.setdefault((subject,difficulty,topic,detail),[]).append(q['id'])
        affected={k:ids for k,ids in pools.items() if self.new_ids.intersection(ids)}
        day=date(2026,12,17)
        while day<=date(2027,1,31):
            ds=int(day.strftime('%Y%m%d'))
            for (subject,*_),pool in affected.items():
                prior=[i for i in pool if i not in self.new_ids]
                before=eligible(prior,old_dates,ds,'S1',subject,self.launches)
                after=eligible(pool,self.dates,ds,'S1',subject,self.launches)
                self.assertEqual(before,after)
                self.assertEqual(rank(before,ds),rank(after,ds))
            day+=timedelta(days=1)
        self.assertTrue(affected)
        self.assertFalse(any(self.new_ids.intersection(eligible(list(IDS),self.dates,20991231,'S1',s,self.launches))
                             for s in ('Mathematics','Mixed')))

    def test_real_sqlite_install_is_add_only_and_idempotent(self):
        db=sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.execute('PRAGMA foreign_keys=ON')
        for migration in sorted((SRC.parent/'migrations').glob('*.sql')):
            db.executescript(migration.read_text())
        # Seed all old questions with original identity, including preserved old
        # payload, then build the production views with the proposed catalogue.
        old=self.old
        cols=('id','class_level','subject','topic','sub_topic','strand','difficulty','question',
              'option_a','option_b','option_c','option_d','answer_index','explanation','question_type','image_url')
        seed=[]
        for q in old:
            row=dict(q,class_level=q['source_class'],subject=q.get('source_subject') or q['subject'],question=q['source_question'])
            for field in ('option_a','option_b','option_c','option_d'): row[field]=row.get(field) or ''
            seed.append(tuple(row[k] for k in cols)+(1,9,5))
        db.executemany(f'INSERT INTO questions ({",".join(cols)},is_active,times_answered,times_correct) VALUES ({",".join(["?"]*19)})',seed)
        reference=next(q['id'] for q in old if q['class_level']=='S1' and q['subject']=='Mathematics')
        db.execute('INSERT INTO users (id,nickname,is_active,lifetime_score,total_questions,total_correct) VALUES (1,\'sample\',1,42,12,8)')
        db.execute("INSERT INTO quiz_sessions (id,user_id,class_level,subject,total,correct,score,accuracy,status,is_daily) VALUES (1,1,'S1','Mathematics',12,8,42,66.7,'completed',1)")
        db.execute('INSERT INTO user_question_seen (id,user_id,question_id) VALUES (1,1,?)',(reference,))
        db.execute("INSERT INTO challenges (id,code,creator_id,class_level,subject,question_ids,status) VALUES (1,'ABC123',1,'S1','Mathematics',?,'active')",(json.dumps([reference]),))
        db.execute("INSERT INTO quiz_attempts (attempt_id,user_id,session_id,config_json,questions_json,created_at,expires_at) VALUES (?,1,1,'{}',?,0,100)",('a'*64,json.dumps([reference])))
        tables=('questions','users','quiz_sessions','user_question_seen','challenges','quiz_attempts','leaderboard_periods','subject_progress','topic_progress','challenge_sessions')
        snapshot={t:db.execute(f'SELECT * FROM {t} ORDER BY 1').fetchall() for t in tables}
        db.execute((SRC/'reviewed_questions.sql').read_text(),(json.dumps(self.bank),))
        db.execute('CREATE UNIQUE INDEX reviewed_id ON reviewed_questions(id)')
        db.execute((SRC/'learner_questions.sql').read_text())
        db.execute((SRC/'practice_paths.sql').read_text(),(json.dumps(self.map),))
        db.execute('CREATE UNIQUE INDEX practice_id ON practice_paths(id)')
        db.execute((SRC/'practice_questions.sql').read_text())
        self.assertEqual(db.execute("SELECT COUNT(*) FROM practice_questions WHERE class_level='S1' AND subject='Mathematics'").fetchone()[0],272)
        sql=(SRC/'install_reviewed_authored.sql').read_text()
        args=(json.dumps(self.bank),BATCH)
        self.assertEqual(db.execute(sql,args).rowcount,60)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM practice_questions WHERE class_level='S1' AND subject='Mathematics'").fetchone()[0],332)
        for t in tables:
            query=f'SELECT * FROM {t}'+(' WHERE id NOT IN ('+','.join(map(str,IDS))+')' if t=='questions' else '')+' ORDER BY 1'
            self.assertEqual(db.execute(query).fetchall(),snapshot[t],t)
        first=next(iter(IDS))
        db.execute('UPDATE questions SET is_active=0,times_answered=8,times_correct=6 WHERE id=?',(first,))
        self.assertEqual(db.execute(sql,args).rowcount,0)
        self.assertEqual(db.execute('SELECT is_active,times_answered,times_correct FROM questions WHERE id=?',(first,)).fetchone(),(0,8,6))
        self.assertEqual(db.execute('SELECT COUNT(*) FROM practice_questions WHERE id=?',(first,)).fetchone()[0],0)
        self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(),[])
