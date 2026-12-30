"""Regression checks for the same SQLite projection used by the Rust service."""
from collections import defaultdict
from copy import deepcopy
import json
from pathlib import Path
import sqlite3
import unittest

from scripts.build_reviewed_topics import EXCEPTIONS, MAP, SRC, load, make_manifest, render


class ReviewedTopicTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = load(SRC / 'reviewed_questions.json')
        cls.mappings = load(MAP)

    def test_public_tree_matches_reviewed_filters(self):
        tree = json.loads(render())['subjects']
        public = {(level['code'], subject['name'], strand['name'], child['name'])
                  for subject in tree for level in subject['levels']
                  for strand in level['strands'] for child in strand['sub_strands']}
        self.assertEqual(public, {tuple(row[k] for k in ('class_level', 'subject', 'topic', 'sub_topic'))
                                  for row in self.mappings})
        self.assertTrue(all('ids' not in child for s in tree for level in s['levels']
                            for strand in level['strands'] for child in strand['sub_strands']))

    def test_reject_unmapped_duplicates_wrong_scope_and_missing_sources(self):
        for issue in ('missing', 'repeat', 'unknown', 'class', 'subject', 'source'):
            mapping = deepcopy(self.mappings)
            item = mapping[0]
            if issue == 'missing':
                mapping.pop()
            elif issue == 'repeat':
                item['ids'].append(item['ids'][0])
            elif issue == 'unknown':
                item['ids'].append(9999999999999)
            elif issue == 'class':
                item['class_level'] = 'B4' if item['class_level'] != 'B4' else 'B5'
            elif issue == 'subject':
                item['subject'] = 'ICT' if item['subject'] != 'ICT' else 'Computing'
            else:
                item['sources'] = []
            with self.subTest(issue=issue), self.assertRaises(ValueError):
                make_manifest(self.rows, mapping)

    def test_every_topic_and_subtopic_returns_exactly_its_assigned_ids(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.execute((SRC / 'reviewed_questions.sql').read_text(), (json.dumps(self.rows),))
        db.execute('CREATE UNIQUE INDEX reviewed_id ON reviewed_questions(id)')
        db.execute('''CREATE TABLE questions AS SELECT id, source_class AS class_level,
                    coalesce(source_subject,subject) AS subject, source_question AS question,
                    1 AS is_active FROM reviewed_questions''')
        baseline = list(db.execute('SELECT * FROM questions ORDER BY id'))
        before = {r['id']: dict(r) for r in db.execute('SELECT * FROM reviewed_questions')}
        db.execute((SRC / 'learner_questions.sql').read_text())
        duels = list(db.execute('SELECT * FROM learner_questions ORDER BY id'))
        db.execute((SRC / 'practice_paths.sql').read_text(), (json.dumps(self.mappings),))
        db.execute('CREATE UNIQUE INDEX practice_id ON practice_paths(id)')
        db.execute((SRC / 'practice_questions.sql').read_text())
        self.assertEqual(duels, list(db.execute('SELECT * FROM learner_questions ORDER BY id')))
        visible = {r['id']: dict(r) for r in db.execute('SELECT * FROM practice_questions')}
        held = {e['id'] for e in load(EXCEPTIONS) if not e['destination']}
        self.assertEqual(set(visible), set(before) - held)
        self.assertEqual(len(held), 7)
        self.assertEqual(len(visible), 5450)
        self.assertEqual(list(db.execute('SELECT * FROM questions ORDER BY id')), baseline)
        parents = defaultdict(set)
        for entry in self.mappings:
            key = tuple(entry[k] for k in ('class_level', 'subject', 'topic'))
            parents[key].update(entry['ids'])
            for number in entry['ids']:
                expected = dict(before[number], class_level=key[0], subject=key[1], topic=key[2], strand=key[2],
                                sub_topic=entry['sub_topic'], is_active=1)
                self.assertEqual(visible[number], expected)
            result = db.execute('''SELECT id FROM practice_questions
                WHERE class_level=? AND subject=? AND topic=? AND sub_topic=?''',
                                (*key, entry['sub_topic']))
            self.assertEqual({r[0] for r in result}, set(entry['ids']))
        for key, ids in parents.items():
            result = db.execute('SELECT id FROM practice_questions WHERE class_level=? AND subject=? AND topic=?', key)
            self.assertEqual({r[0] for r in result}, ids)
        retired, edited = sorted(visible)[:2]
        db.execute('UPDATE questions SET is_active=0 WHERE id=?', (retired,))
        db.execute("UPDATE questions SET question='unreviewed edit' WHERE id=?", (edited,))
        after = {r[0] for r in db.execute('SELECT id FROM practice_questions')}
        self.assertEqual(set(visible) - after, {retired, edited})
        self.assertEqual(after | held, {r[0] for r in db.execute('SELECT id FROM learner_questions')})

    def test_known_curriculum_boundaries(self):
        indexed = {i: (entry['class_level'], entry['subject'], entry['topic'], entry['sub_topic'])
                   for entry in self.mappings for i in entry['ids']}
        self.assertEqual(indexed[35244470], ('B9', 'Computing', 'Computational Thinking', 'Introduction to Programming'))
        self.assertEqual(indexed[36944326], ('S1', 'Mathematics', 'Algebraic Reasoning', 'Patterns and Relations'))
        self.assertEqual(indexed[-1132313][2:], ('Physical Fitness Concepts, Principles and Strategies', 'Fitness Programmes'))
        self.assertNotIn(-1132304, indexed)
        self.assertEqual(indexed[36944344], ('S2', 'Mathematics', 'Geometry Around Us', 'Measurement'))
        self.assertEqual(indexed[36945111], ('S3', 'French', 'Situer les événements dans le temps', 'Parler des faits divers'))
        self.assertEqual(indexed[34815382], ('B4', 'Science', 'Cycles', 'Earth Science'))
        self.assertEqual(indexed[427][2:], ('Presentation', 'Introduction to MS-PowerPoint (Tabs and Ribbons of MS-PowerPoint)'))
        self.assertEqual(indexed[36944339][2:], ('Calculus', 'Principles of Calculus'))
        self.assertEqual(indexed[35948056][2:], ('Forces and Energy', 'Energy'))
        self.assertEqual(indexed[36824675][3], 'Understanding the Environment')
        for number in range(1414, 1423):
            self.assertEqual(indexed[number][2:], ('Geometry and Measurement', 'Measurement'))
        for number in (-1100234, -1100235, -1132311):
            self.assertEqual(indexed[number], ('S3', 'Computing',
                                              'Computational Thinking (Programming Logic)',
                                              'Algorithm and Data Structure'))
        self.assertEqual(indexed[-1132312][3], 'App Development')
        self.assertEqual(indexed[-1100251][3], 'State and Non-State Actors in Ghana')
        self.assertEqual(indexed[36945112][3], 'Parler de ses activités journalières et de son agenda')
        self.assertTrue(any(g == 'S3' and sub == 'Computing' for g, sub, _, _ in indexed.values()))
        self.assertTrue(any(g == 'S3' and sub == 'ICT' for g, sub, _, _ in indexed.values()))
