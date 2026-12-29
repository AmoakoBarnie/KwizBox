"""Publish only individually reviewed questions with new unpublished IDs."""
from collections import Counter
import hashlib
import json
import sqlite3
import unittest

from scripts.review_question_bank import audit
from scripts.build_reviewed_topics import ROOT, SRC, RELEASE_MAP, load
from scripts.tests.test_daily_catalogue_compatibility import projections


def fp(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, ensure_ascii=False,
                                     separators=(',', ':')).encode()).hexdigest()


class Shs55Reconciled(unittest.TestCase):
    def test_exact_reviewed_content_and_gate(self):
        data = load(SRC / 'reviewed_questions.json')
        e = load(ROOT / 'docs/05-testing/KWIZBOX_SHS_55_RECONCILED.json')
        new = [q for q in data if q.get('authored_batch') == e['batch']]
        old = data[:e['predecessor_count']]
        self.assertEqual(len(new), 55)
        self.assertEqual(e['held'], 29)
        self.assertEqual(fp(old), e['predecessor_sha256'])
        self.assertEqual(data[len(old):len(old)+55], new)
        self.assertEqual(audit(new)['issues'], [])
        self.assertEqual(len({q['id'] for q in data}), len(data))
        self.assertEqual({q['id'] for q in new}, set(range(-1133755, -1133700)))
        paths = {i: p for p in load(RELEASE_MAP) for i in p['ids']}
        gates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        self.assertEqual(fp(dict(list(gates.items())[:e['prior_gate_count']])),
                         e['prior_gate_sha256'])
        self.assertEqual({gates[str(q['id'])] for q in new}, {e['daily_start_utc']})
        for scope, count in [(('S1', 'Computing'), 15), (('S1', 'Elective Mathematics'), 15),
                             (('S2', 'Computing'), 16), (('S3', 'Computing'), 9)]:
            rows = [q for q in new if (q['class_level'], q['subject']) == scope]
            self.assertEqual(len(rows), count)
            positions = Counter(q['answer_index'] for q in rows)
            self.assertEqual(len(positions), 4)
            self.assertLessEqual(max(positions.values()) - min(positions.values()), 1)
        for q, receipt in zip(new, e['items'], strict=True):
            self.assertEqual(fp(q), receipt['sha256'])
            self.assertEqual(q['id'], receipt['id'])
            self.assertEqual(q['option_'+'abcd'[q['answer_index']]], receipt['answer'])
            self.assertEqual(q['question_type'], 'mcq')
            self.assertIn(receipt['source'], paths[q['id']]['sources'])
            for k in ('class_level', 'subject', 'topic', 'sub_topic'):
                self.assertEqual(paths[q['id']][k], q[k])
        classic = [q for q in old if q['question_type'] in ('mcq', 'image_mcq')]
        for day in (20261227, 20261228):
            self.assertEqual(projections(classic, gates, day),
                             projections(classic+new, gates, day))
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.executescript((SRC.parent/'migrations/0001_initial_sqlite_schema.sql').read_text())
        sql = (SRC/'install_reviewed_authored.sql').read_text()
        self.assertEqual(db.execute(sql, (json.dumps(data), e['batch'])).rowcount, 55)
        self.assertEqual(db.execute(sql, (json.dumps(data), e['batch'])).rowcount, 0)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0], 'ok')
