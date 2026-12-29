"""Reconcile the 36 reviewed unpublished questions without overwriting any issued IDs."""
from collections import Counter
import hashlib,json,sqlite3,unittest
from scripts.review_question_bank import audit
from scripts.build_reviewed_topics import ROOT,SRC,RELEASE_MAP,load
from scripts.tests.test_daily_catalogue_compatibility import projections
def fp(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
class Shs36Reconciled(unittest.TestCase):
    def test_exact_content_and_gate(self):
        data=load(SRC/'reviewed_questions.json')
        e=load(ROOT/'docs/05-testing/KWIZBOX_SHS_36_20261226.json')
        new=[q for q in data if q.get('authored_batch')==e['batch']]
        old=data[:e['predecessor_count']]
        self.assertEqual(fp(old),e['predecessor_sha256'])
        self.assertEqual(data[e['predecessor_count']:e['predecessor_count']+36],new)
        self.assertEqual(len(new),36)
        self.assertEqual(audit(new)['issues'],[])
        paths={i:p for p in load(RELEASE_MAP) for i in p['ids']}
        g=load(SRC/'routes/reviewed_daily_start_dates.json')
        self.assertEqual(fp(dict(list(g.items())[:e['prior_gate_count']])),e['prior_gate_sha256'])
        self.assertEqual({q['id'] for q in new},set(range(-1133636,-1133600)))
        self.assertEqual({g[str(q['id'])] for q in new},{e['daily_start_utc']})
        self.assertEqual(len({q['id'] for q in data}),len(data))
        for scope,baseline in [(('S3','Computing'),12),(('S1','Agricultural Science'),14),(('S1','Geography'),15)]:
            rows=[q for q in new if (q['class_level'],q['subject'])==scope]
            self.assertEqual(len(rows),12)
            self.assertEqual(Counter(q['answer_index'] for q in rows),dict.fromkeys(range(4),3))
            self.assertEqual(sum((q['class_level'],q['subject'])==scope for q in old),baseline)
            self.assertEqual(sum((q['class_level'],q['subject'])==scope and g.get(str(q['id']),0)<=e['daily_start_utc'] for q in old+new),baseline+12)
        for q,r in zip(new,e['items'],strict=True):
            self.assertEqual(q['id'],r['id'])
            self.assertEqual(fp(q),r['sha256'])
            self.assertEqual(fp(dict(q,id=r['original_id'])),r['original_sha256'])
            self.assertEqual(q['option_'+'abcd'[q['answer_index']]],r['answer'])
            self.assertEqual(q['question_type'],'mcq')
            self.assertIn(r['curriculum'],paths[q['id']]['sources'])
            for k in ('class_level','subject','topic','sub_topic'):
                self.assertEqual(paths[q['id']][k],q[k])
        classic=[q for q in old if q['question_type'] in ('mcq','image_mcq')]
        for day in (20261227,20261228):
            self.assertEqual(projections(classic,g,day),projections(classic+new,g,day))
        db=sqlite3.connect(':memory:');self.addCleanup(db.close)
        db.executescript((SRC.parent/'migrations/0001_initial_sqlite_schema.sql').read_text())
        sql=(SRC/'install_reviewed_authored.sql').read_text()
        self.assertEqual(db.execute(sql,(json.dumps(data),e['batch'])).rowcount,36)
        self.assertEqual(db.execute(sql,(json.dumps(data),e['batch'])).rowcount,0)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
