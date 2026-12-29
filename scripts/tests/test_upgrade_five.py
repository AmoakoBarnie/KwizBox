"""Verify the calculation bank, curriculum mapping and independent answer records."""
import ast
from collections import Counter
from fractions import Fraction
import hashlib
import json
import operator
import re
import sqlite3
import unittest

from scripts.build_reviewed_topics import RELEASE_MAP, ROOT, SRC, load
from scripts.review_question_bank import OPTIONS, audit


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def calculate(expression):
    """Recompute editorial arithmetic as exact rationals. No expression execution."""
    operations = {ast.Add: operator.add, ast.Sub: operator.sub,
                  ast.Mult: operator.mul, ast.Div: operator.truediv}

    def value(node):
        if isinstance(node, ast.Constant):
            return Fraction(ast.get_source_segment(expression, node))
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            return -value(node.operand)
        if isinstance(node, ast.BinOp) and type(node.op) in operations:
            return operations[type(node.op)](value(node.left), value(node.right))
        raise ValueError(expression)

    return value(ast.parse(expression, mode='eval').body)


class Calculations(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.review = load(ROOT / 'docs/05-testing/UPGRADE_5_REVIEW.json')
        cls.rows = {q['id']: q for q in load(SRC / 'reviewed_questions.json')
                    if q.get('authored_batch') == cls.review['batch']}
        cls.specs = load(SRC / 'reviewed_calculations.json')

    def test_distribution_and_audit(self):
        self.assertEqual(self.review['batch'], '2026-12-28-calculations-120')
        ids = list(range(-1133801, -1133921, -1))
        self.assertEqual([x['id'] for x in self.review['items']], ids)
        self.assertEqual([x['id'] for x in self.specs], ids)
        self.assertEqual(set(self.rows), set(ids))
        self.assertFalse(audit(list(self.rows.values()))['issues'])
        categories = {x['category'] for x in self.review['items']}
        self.assertEqual(len(categories), 8)
        self.assertEqual(Counter((self.rows[x['id']]['class_level'], x['category'])
                                 for x in self.review['items']),
                         {(level, name): 5 for level in ('B4', 'B5', 'B6') for name in categories})

    def test_every_key_and_curriculum_reference(self):
        paths = {i: path for path in load(RELEASE_MAP) for i in path['ids']}
        for record, spec in zip(self.review['items'], self.specs, strict=True):
            q = self.rows[record['id']]
            with self.subTest(id=q['id']):
                path = paths[q['id']]
                self.assertEqual(spec['id'], q['id'])
                self.assertEqual((q['subject'], q['question_type']), ('Mathematics', 'calculation'))
                self.assertEqual(digest(q), record['question_sha256'])
                self.assertEqual(digest(spec), record['metadata_sha256'])
                self.assertEqual(len(set(spec['hints'])), 2)
                self.assertTrue(all(h.strip() for h in spec['hints']))
                self.assertGreaterEqual(len(q['explanation'].splitlines()), 2)
                self.assertIn(record['source'], path['sources'])
                self.assertRegex(record['indicator'], r'^' + q['class_level'] + r'(\.\d+){4}$')
                for key in ('class_level', 'subject', 'topic', 'sub_topic'):
                    self.assertEqual(q[key], path[key])
                key = q[OPTIONS[q['answer_index']]]
                self.assertEqual(record['answer'], key)
                self.assertEqual(len({Fraction(q[k]) for k in OPTIONS}), 4)
                expected = calculate(record['expression'])
                places = record['round_places']
                if places is not None:
                    self.assertEqual(spec['format'], f'decimal_{places}')
                    expected = round(expected, places)
                self.assertEqual(Fraction(key), expected)
                self.assertEqual(len(record['blind_answers']), 2)
                for candidate in [key, *record['blind_answers']]:
                    self.assertEqual(Fraction(candidate), expected)
                    if spec['format'] == 'simplest_fraction':
                        self.assertIn('/', candidate)
                        self.assertEqual(candidate, str(expected))
                    if spec['format'].startswith('decimal_'):
                        self.assertRegex(candidate, r'^\d+\.\d{' + spec['format'][-1] + '}$')

    def test_installation_is_exact_and_non_overwriting(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.executescript((SRC.parent / 'migrations/0001_initial_sqlite_schema.sql').read_text())
        install = (SRC / 'install_reviewed_authored.sql').read_text()
        args = {'1': (SRC / 'reviewed_questions.json').read_text(), '2': self.review['batch']}
        self.assertEqual(db.execute(install, args).rowcount, 120)
        self.assertEqual(db.execute(install, args).rowcount, 0)
        for row in db.execute('SELECT * FROM questions'):
            q = self.rows[row['id']]
            self.assertEqual(row['is_active'], 1)
            for column in set(row.keys()) & q.keys():
                self.assertEqual(row[column], q[column], (row['id'], column))
