"""Guard the 106 retained source items and two holds from the old #66 draft."""
from collections import Counter
import csv
import hashlib
import json
import unittest

from scripts.build_reviewed_topics import MAP, ROOT, SRC, load


class NineClassReview(unittest.TestCase):
    def test_source_decisions_and_retained_payloads(self):
        docs = ROOT / 'docs/05-testing'
        with (docs / 'PR66.csv').open(encoding='utf-8', newline='') as stream:
            decisions = list(csv.DictReader(stream))
        self.assertEqual(len(decisions), 108)
        self.assertEqual(Counter(r['decision'] for r in decisions),
                         {'same': 88, 'revised': 18, 'held': 2})
        catalogue = {q['id']: q for q in load(SRC / 'reviewed_questions.json')}
        placements = {i: (p['class_level'], p['subject']) for p in load(MAP) for i in p['ids']}
        dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        review = load(docs / 'KWIZBOX_UPLOAD_108_REVIEW_EVIDENCE.json')
        retained = {tuple(r['source_item']): r for r in review['items']}
        grades = ['B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'S1', 'S2', 'S3']
        for index, row in enumerate(decisions):
            draft = int(row['draft_id'])
            source = (row['class_level'], int(row['ordinal']))
            with self.subTest(draft=draft):
                self.assertEqual(draft, -1100000 - index)
                self.assertEqual(source, (grades[index // 12], index % 12 + 1))
                self.assertNotIn(draft, catalogue)
                self.assertNotIn(str(draft), dates)
                self.assertRegex(row['draft_sha256'], r'^[0-9a-f]{64}$')
                if source in {('B5', 11), ('B6', 5)}:
                    self.assertEqual(row['decision'], 'held')
                    self.assertEqual(row['retained_id'], '')
                    self.assertNotIn(source, retained)
                    continue
                evidence = retained.pop(source)
                number = int(row['retained_id'])
                self.assertEqual(number, evidence['id'])
                self.assertEqual(placements[number], (source[0], row['subject']))
                self.assertEqual(row['decision'], 'revised' if row['changes'] else 'same')
                data = json.dumps(catalogue[number], ensure_ascii=False, sort_keys=True)
                self.assertEqual(hashlib.sha256(data.encode()).hexdigest(), evidence['payload_sha256'])
        self.assertFalse(retained)
