"""Regression checks for the nine grades and the pre-expansion release."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
import re
import unittest

from scripts.build_reviewed_topics import ROOT, SRC, MAP, load, subject_names


def digest(value):
    encoded = json.dumps(value, indent=2, ensure_ascii=False) + '\n'
    return sha256(encoded.encode()).hexdigest()


class Coverage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proof = load(ROOT / 'docs/05-testing/COVERAGE_605.json')
        cls.rows = load(SRC / 'reviewed_questions.json')
        cls.new = cls.rows[4176:4781]
        cls.paths = load(MAP)
        cls.dates = load(SRC / 'routes/reviewed_daily_start_dates.json')
        # Restore the exact pre-Biology map before checking both historical digests.
        # The 76 additions extended six paths and created two more.
        biology = load(ROOT / 'docs/05-testing/SHS1_BIOLOGY_76.json')
        old_sizes = {r['sub_topic']: (r['before'], r['prior_source_count'])
                     for r in biology['coverage']}
        cls.coverage_paths = []
        for p in cls.paths:
            if (p['class_level'], p['subject']) == ('S1', 'Biology'):
                size, refs = old_sizes[p['sub_topic']]
                if not size:
                    continue
                p = dict(p, ids=p['ids'][:size], sources=p['sources'][:refs])
            cls.coverage_paths.append(p)

    def test_existing_questions_dates_and_assignments_unchanged(self):
        evidence = load(ROOT / 'docs/05-testing/NACCA_ALIGNMENT.json')
        for revision, rows, paths, dates in (('before_coverage', 4176, 697, 1957),
                                             ('before_shs1_biology', 4781, 1064, 2562)):
            with self.subTest(revision=revision):
                base = evidence[revision]
                self.assertEqual(digest(self.rows[:rows]), base['reviewed_questions.json'])
                self.assertEqual(digest(self.coverage_paths[:paths]), base['reviewed_curriculum.json'])
                gates = dict(list(self.dates.items())[:dates])
                self.assertEqual(digest(gates), base['routes/reviewed_daily_start_dates.json'])
        self.assertEqual([q['id'] for q in self.new], list(range(-1140001, -1140606, -1)))
        self.assertEqual({q['authored_batch'] for q in self.new}, {self.proof['batch']})

    def test_class_subject_coverage_and_keys(self):
        before = {(p['class_level'], p['subject']) for p in self.coverage_paths[:697]}
        by_class = defaultdict(set)
        for p in self.paths:
            by_class[p['class_level']].add(p['subject'])
        self.assertEqual({g: len(s) for g, s in by_class.items()},
                         dict(B4=10, B5=10, B6=10, B7=12, B8=12, B9=12, S1=19, S2=19, S3=19))
        for prefix, suffixes in [('B', '456'), ('B', '789'), ('S', '123')]:
            self.assertEqual(len({frozenset(by_class[prefix + i]) for i in suffixes}), 1)
        self.assertEqual(set(subject_names()), set.union(*by_class.values()))
        pools = defaultdict(Counter)
        for q in self.new:
            key = q['class_level'], q['subject']
            if key not in before:
                pools[key][q['answer_index']] += 1
        self.assertEqual(len(pools), 47)
        for counts in pools.values():
            self.assertEqual(counts, {0: 3, 1: 3, 2: 3, 3: 3})

    def test_evidence_answer_text_release_and_stems(self):
        evidence = self.proof['items']
        self.assertEqual(Counter(e['scope'] for e in evidence), {'subject': 564, 'strand': 11, 'sub-strand': 30})
        mapped = {i: p for p in self.paths for i in p['ids']}
        def key(text):
            return ' '.join(re.findall(r'\w+', text.casefold()))
        seen = {key(q['question']) for q in self.rows[:4176]}
        for q, e in zip(self.new, evidence, strict=True):
            i = q['id']
            self.assertEqual(i, e['id'])
            self.assertEqual(q['question_type'], 'mcq')
            self.assertEqual(self.dates[str(i)], 20270101)
            self.assertNotIn(key(q['question']), seen)
            seen.add(key(q['question']))
            self.assertIn(e['source'], mapped[i]['sources'])
            for field in ('class_level', 'subject', 'topic', 'sub_topic'):
                self.assertEqual(q[field], mapped[i][field])
            options = [q['option_' + c] for c in 'abcd']
            self.assertEqual(len(set(options)), 4)
            self.assertEqual(options[q['answer_index']], e['answer'])
            self.assertTrue(q['explanation'].strip())
