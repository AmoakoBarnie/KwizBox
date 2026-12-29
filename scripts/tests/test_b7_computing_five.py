"""Preserve the existing catalogue and check the five candidate items."""
import hashlib,json,sqlite3,unittest
from pathlib import Path
from itertools import permutations
from scripts.review_question_bank import audit
from scripts.build_reviewed_topics import ROOT,SRC,RELEASE_MAP,load

class B7ComputingFive(unittest.TestCase):
    def test_five_keys_mapping_and_classic_exclusion(self):
        data=load(SRC/'reviewed_questions.json')
        ev=load(ROOT/'docs/05-testing/B7_COMPUTING_FIVE_INTERACTIVE.json')
        new=[q for q in data if q.get('authored_batch')==ev['batch']]
        # Later reviewed batches may be appended after this release.
        # Keep the exact predecessor prefix proof, rather than hashing later additions.
        old=data[:ev['predecessor_count']]
        self.assertEqual(data[ev['predecessor_count']:ev['predecessor_count']+5],new)
        self.assertEqual(len(new),5)
        self.assertEqual(hashlib.sha256(json.dumps(old,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest(),ev['predecessor_sha256'])
        self.assertEqual(audit(new)['issues'],[])
        paths={i:p for p in load(RELEASE_MAP) for i in p['ids']}
        gates=load(SRC/'routes/reviewed_daily_start_dates.json')
        for q,e in zip(new,ev['items'],strict=True):
            self.assertEqual(q['id'],e['id'])
            self.assertEqual((q['class_level'],q['subject']),('B7','Computing'))
            self.assertNotIn(q['question_type'],('mcq','image_mcq'))
            self.assertNotIn(str(q['id']),gates)
            self.assertIn(e['source'],paths[q['id']]['sources'])
            self.assertEqual(hashlib.sha256(json.dumps(q,sort_keys=True,ensure_ascii=False).encode()).hexdigest(),e['question_sha256'])
            o=[q['option_'+x] for x in 'abcd']
            if q['question_type']=='multi_select':
                keys=[mask for mask in range(16) if {x for i,x in enumerate(o) if mask&(1<<i)}==set(e['answer'])]
            elif q['question_type'] in ('matching','ordering'):
                if q['question_type']=='matching':
                    l,o=zip(*(json.loads(x) for x in o))
                    target=[e['answer'][x] for x in l]
                else:target=e['answer']
                keys=[int(''.join(str(i+1) for i in p)) for p in permutations(range(4)) if [o[i] for i in p]==target]
            else:keys=[i for i,x in enumerate(o) if x==e['answer']]
            self.assertEqual(keys,[q['answer_index']])
        db=sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.executescript((SRC.parent/'migrations/0001_initial_sqlite_schema.sql').read_text())
        sql=(SRC/'install_reviewed_authored.sql').read_text()
        self.assertEqual(db.execute(sql,(json.dumps(data),ev['batch'])).rowcount,5)
        self.assertEqual(db.execute(sql,(json.dumps(data),ev['batch'])).rowcount,0)
        self.assertEqual(db.execute('SELECT count(*) FROM questions').fetchone()[0],5)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
