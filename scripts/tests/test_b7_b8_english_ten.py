"""Check ten new classic questions and preserve all earlier competition gates."""
import hashlib,json,sqlite3,unittest
from collections import Counter
from scripts.review_question_bank import audit
from scripts.build_reviewed_topics import ROOT,SRC,RELEASE_MAP,load
from scripts.tests.test_daily_catalogue_compatibility import projections

def fp(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()

class B7B8EnglishTen(unittest.TestCase):
    def test_ten_keys_curriculum_and_daily_gate(self):
        data=load(SRC/'reviewed_questions.json')
        ev=load(ROOT/'docs/05-testing/B7_B8_ENGLISH_TEN_REVIEWED.json')
        new=[q for q in data if q.get('authored_batch')==ev['batch']]
        old=data[:ev['predecessor_count']]
        self.assertEqual(data[ev['predecessor_count']:ev['predecessor_count']+10],new)
        self.assertEqual(len(new),10)
        self.assertEqual(Counter(q['class_level'] for q in new),{'B7':5,'B8':5})
        self.assertEqual(Counter(q['answer_index'] for q in new),{0:3,1:2,2:2,3:3})
        self.assertEqual(fp(old),ev['predecessor_sha256'])
        self.assertEqual(audit(new)['issues'],[])
        ids={q['id'] for q in new}
        paths={i:p for p in load(RELEASE_MAP) for i in p['ids']}
        gates=load(SRC/'routes/reviewed_daily_start_dates.json')
        old_gates=dict(list(gates.items())[:ev['prior_gate_count']])
        self.assertEqual(fp(old_gates),ev['prior_gate_sha256'])
        self.assertEqual(set(map(int,list(gates)[ev['prior_gate_count']:ev['prior_gate_count']+10])),ids)
        self.assertEqual({gates[str(i)] for i in ids},{ev['provisional_daily_start']})
        for grade in ('B7','B8'):
            self.assertEqual(len([q for q in old if (q['class_level'],q['subject'])==(grade,'English')]),12)
        for q,e in zip(new,ev['items'],strict=True):
            self.assertEqual(q['id'],e['id'])
            self.assertEqual((q['subject'],q['question_type']),('English','mcq'))
            self.assertEqual((paths[q['id']]['topic'],paths[q['id']]['sub_topic']),(e['canonical_topic'],e['canonical_subtopic']))
            self.assertIn(e['source'],paths[q['id']]['sources'])
            self.assertEqual(hashlib.sha256(json.dumps(q,sort_keys=True,ensure_ascii=False).encode()).hexdigest(),e['question_sha256'])
            o=[q['option_'+x] for x in 'abcd']
            self.assertEqual([i for i,x in enumerate(o) if x==e['answer']],[q['answer_index']])
        classic=[q for q in old if q['question_type'] in ('mcq','image_mcq')]
        for day in (20261227,20261228):
            self.assertEqual(projections(classic,gates,day),projections(classic+new,gates,day))
        for grade in ('B7','B8'):
            self.assertEqual(len([q for q in classic+new if (q['class_level'],q['subject'])==(grade,'English') and gates.get(str(q['id']),0)<=ev['provisional_daily_start']]),17)
        db=sqlite3.connect(':memory:');self.addCleanup(db.close)
        db.executescript((SRC.parent/'migrations/0001_initial_sqlite_schema.sql').read_text())
        sql=(SRC/'install_reviewed_authored.sql').read_text()
        self.assertEqual(db.execute(sql,(json.dumps(data),ev['batch'])).rowcount,10)
        self.assertEqual(db.execute(sql,(json.dumps(data),ev['batch'])).rowcount,0)
        self.assertEqual(db.execute('SELECT count(*) FROM questions').fetchone()[0],10)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
