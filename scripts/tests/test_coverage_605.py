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
        # Core Mathematics extends seven existing/new curriculum paths. Reconstruct
        # the immediately preceding release without touching any earlier payload.
        maths = load(ROOT / 'docs/05-testing/SHS1_CORE_MATHS_60.json')
        maths_ids = {item['id'] for item in maths['items']}
        cls.before_maths = []
        for p in cls.paths:
            if not maths_ids.intersection(p['ids']):
                cls.before_maths.append(p)
                continue
            ids = [i for i in p['ids'] if i not in maths_ids]
            if ids:
                sources = [s for s in p['sources']
                           if not s.startswith(maths['source'] + '#page=')]
                cls.before_maths.append(dict(p, ids=ids, sources=sources))
        # Accounting also extends the source lists of three existing paths.
        cls.before_accounting = cls.without_batch(cls.before_maths, 'Accounting', 'SHS1_ACCOUNTING_12.json')
        # Remove only the new memberships before checking each frozen release.
        added = {q['id'] for q in cls.rows if q.get('authored_batch') in {
            '2026-12-31-shs-general-science-36', '2026-12-31-shs-general-visual-12'}}
        cls.before_general = [dict(p, ids=[i for i in p['ids'] if i not in added])
                              for p in cls.before_accounting]
        science = load(ROOT / 'docs/05-testing/SHS_SCIENCE_24.json')
        science_ids = {item['id'] for item in science['items']}
        cls.before_science = [dict(p, ids=[i for i in p['ids'] if i not in science_ids])
                              for p in cls.before_general]
        diagrams = load(ROOT / 'docs/05-testing/SHS_DIAGRAMS_24.json')
        picture_ids = {item['id'] for item in diagrams['items']}
        cls.before_diagrams = [dict(p, ids=[i for i in p['ids'] if i not in picture_ids])
                               for p in cls.before_science]
        cls.before_chemistry = cls.without_batch(cls.before_diagrams, 'Chemistry', 'SHS_CHEMISTRY_128.json')
        # The JHS release only appends IDs to existing paths.
        jhs = {q['id'] for q in cls.rows if q.get('authored_batch') == '2026-12-30-jhs-432'}
        cls.before_jhs = [dict(p, ids=[n for n in p['ids'] if n not in jhs]) for p in cls.before_chemistry]
        # Reconstruct the map before the two practice batches covering seven groups.
        expansion = load(ROOT / 'docs/05-testing/SECOND_ROUNDS_84.json')
        added_ids = {r['id'] for r in expansion['items']}
        extra_links = {(r['anchor'], r['source']) for r in expansion['items'] if r['added_source']}
        cls.before_second_rounds = []
        for p in cls.before_jhs:
            ids = [i for i in p['ids'] if i not in added_ids]
            refs = [s for s in p['sources'] if not any((i, s) in extra_links for i in ids)]
            cls.before_second_rounds.append(dict(p, ids=ids, sources=refs))
        cls.before_shs3 = cls.without_batch(cls.before_second_rounds, 'Biology', 'SHS3_BIOLOGY_60.json', 'S3')
        cls.coverage_paths = cls.without_batch(cls.before_shs3, 'Biology', 'SHS1_BIOLOGY_76.json', 'S1')

    @staticmethod
    def without_batch(paths, subject, filename, grade=None):
        proof = load(ROOT / 'docs/05-testing' / filename)
        sizes = {(row.get('class_level', grade), subject, row['sub_topic']):
                 (row['before'], row['prior_source_count']) for row in proof['coverage']}
        result = []
        for p in paths:
            key = (p['class_level'], p['subject'], p['sub_topic'])
            if key in sizes:
                size, refs = sizes[key]
                if not size:
                    continue
                p = dict(p, ids=p['ids'][:size], sources=p['sources'][:refs])
            result.append(p)
        return result

    def test_existing_questions_dates_and_assignments_unchanged(self):
        evidence = load(ROOT / 'docs/05-testing/NACCA_ALIGNMENT.json')
        for revision, rows, paths, dates in (
            ('before_coverage', 4176, self.coverage_paths[:697], 1957),
            ('before_shs1_biology', 4781, self.coverage_paths, 2562),
            ('before_shs3_biology', 4857, self.before_shs3, 2638),
            ('before_second_rounds', 4917, self.before_second_rounds, 2698),
            ('before_jhs_432', 5001, self.before_jhs, 2782),
            ('before_shs_chemistry', 5433, self.before_chemistry, 3214),
            ('before_shs_diagrams', 5561, self.before_diagrams, 3342),
            ('before_shs_science', 5585, self.before_science, 3342),
            ('before_general_science', 5609, self.before_general, 3342),
            ('before_shs1_accounting', 5657, self.before_accounting, 3378),
            ('before_shs1_core_maths', 5669, self.before_maths, 3390),
        ):
            with self.subTest(revision=revision):
                base = evidence[revision]
                self.assertEqual(digest(self.rows[:rows]), base['reviewed_questions.json'])
                self.assertEqual(digest(paths), base['reviewed_curriculum.json'])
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
