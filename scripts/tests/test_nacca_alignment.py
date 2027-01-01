"""Verify active teaching paths separately from frozen release evidence."""
from collections import Counter, defaultdict
from copy import deepcopy
import hashlib
import unittest

from scripts.build_reviewed_topics import ROOT, SRC, EXCEPTIONS, MAP, RELEASE_MAP, load, make_manifest

FIELDS = ('class_level', 'subject', 'topic', 'sub_topic')


def index(paths):
    return {n: tuple(path[k] for k in FIELDS) for path in paths for n in path['ids']}


class Alignment(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.evidence = load(ROOT / 'docs/05-testing/NACCA_ALIGNMENT.json')
        cls.bank = load(SRC / 'reviewed_questions.json')
        cls.paths = load(MAP)
        cls.old = index(load(RELEASE_MAP))
        cls.active = index(cls.paths)

    def test_reviewed_assignments_and_original_content(self):
        for path in (MAP, RELEASE_MAP, EXCEPTIONS, SRC / 'reviewed_questions.json'):
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), self.evidence[path.name])
        self.assertEqual(len(self.old), 3962)
        self.assertEqual(len(self.active), 5722)
        later = {'2026-12-29-shs2-214', '2026-12-29-coverage-605', '2026-12-29-shs1-biology-76', '2026-12-30-shs3-biology-60',
                 '2026-12-30-french-36', '2026-12-30-jhs-48', '2026-12-30-jhs-432', '2026-12-30-shs-chemistry-128',
                 '2026-12-30-shs-diagrams-24', '2026-12-30-shs-science-24',
                 '2026-12-31-shs-general-science-36', '2026-12-31-shs-general-visual-12',
                 '2026-12-31-shs1-accounting-12', '2026-12-31-shs1-core-maths-60'}
        added = {q['id'] for q in self.bank if q.get('authored_batch') in later}
        self.assertEqual(set(self.active) - set(self.old), added)
        prior = set(self.old) & set(self.active)
        self.assertEqual(len(prior), 3955)
        self.assertEqual(len({self.active[i] for i in prior}), 692)
        self.assertEqual(len(set(self.active.values())), 1070)
        self.assertEqual(sum(self.active[i] != self.old[i] for i in prior), 1114)
        self.assertEqual(sum(self.active[i][:2] != self.old[i][:2] for i in prior), 35)
        self.assertEqual(set(self.old) - set(self.active),
                         {976377, 36948757, 36945043, 36944518, 36947928, 36944290, 36948246})
        self.assertEqual(self.active[36945104], ('B5', 'Science', 'Cycles', 'Earth Science'))
        self.assertEqual(self.active[36944642][:2], ('S1', 'Computing'))
        self.assertEqual(self.active[-1000029][-1], 'Using Online Forms')
        self.assertEqual(self.active[-1134201][2:], ('Oral Language', 'Listening Comprehension'))
        self.assertTrue(all(p[2] not in ('General', 'Listening practice') for p in self.active.values()))

    def test_all_references_match_subject_grade_band_and_page_bounds(self):
        docs = {d['url']: d for d in self.evidence['documents']}
        for p in self.paths:
            for link in p['sources']:
                url, page = link.split('#page=')
                doc = docs[url]
                self.assertIn(p['class_level'], doc['classes'])
                self.assertEqual(p['subject'], doc['subject'])
                if 'verified_pages' in doc:
                    self.assertIn(int(page), doc['verified_pages'])
                else:
                    self.assertTrue(1 <= int(page) <= doc['pages'])

    def test_minimum_per_duel_and_no_new_same_class_stem_collisions(self):
        classic = Counter(self.active[q['id']][:2] for q in self.bank
                          if q['id'] in self.active and q['question_type'] in ('mcq', 'image_mcq'))
        self.assertEqual(len(classic), 123)
        self.assertGreaterEqual(min(classic.values()), 12)

        def duplicate_sets(assignments):
            groups = defaultdict(set)
            for q in self.bank:
                if q['id'] in assignments:
                    stem = ' '.join(q['question'].casefold().split())
                    groups[assignments[q['id']][:2], stem].add(q['id'])
            return {frozenset(g) for g in groups.values() if len(g) > 1}
        self.assertFalse(duplicate_sets(self.active) - duplicate_sets(self.old))

    def test_reject_forged_origin_and_withdrawn_id(self):
        for change in ('forged', 'withdrawn', 'wrong year'):
            paths = deepcopy(self.paths)
            target = next(row for row in paths if 'origins' in row)
            if change == 'forged':
                target['origins'] = {}
            elif change == 'withdrawn':
                target = next(row for row in paths if row['class_level'] == 'B5' and row['subject'] == 'Science')
                target['ids'].append(976377)
            else:
                target['class_level'] = 'B4' if target['class_level'] != 'B4' else 'B5'
            with self.subTest(change=change), self.assertRaises(ValueError):
                make_manifest(self.bank, paths)
