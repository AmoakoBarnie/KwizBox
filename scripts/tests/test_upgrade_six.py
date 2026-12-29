"""Bind the reviewed recordings, original scripts, questions and curriculum paths."""
import hashlib
import json
import unittest
from collections import Counter

from scripts.build_reviewed_topics import RELEASE_MAP, ROOT, SRC, load
from scripts.review_question_bank import OPTIONS, audit


def digest(value):
    raw = json.dumps(value, sort_keys=True, ensure_ascii=False).encode()
    return hashlib.sha256(raw).hexdigest()


class ListeningReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.review = load(ROOT / 'docs/05-testing/UPGRADE_6_REVIEW.json')
        cls.clips = load(SRC / 'reviewed_listening.json')
        cls.rows = {q['id']: q for q in load(SRC / 'reviewed_questions.json')
                    if q.get('authored_batch') == cls.review['batch']}

    def test_clip_inventory_and_provenance(self):
        self.assertEqual(self.review['batch'], '2026-12-28-listening-120')
        self.assertEqual(len(self.clips), 60)
        self.assertEqual(len({c['transcript'] for c in self.clips}), 60)
        self.assertEqual(len({r['sha256'] for r in self.review['recordings']}), 60)
        for i, (clip, record) in enumerate(zip(self.clips, self.review['recordings'], strict=True), 1):
            with self.subTest(clip=i):
                self.assertEqual(clip['url'], f'/listening/u6-{i:02}.mp3')
                self.assertEqual(clip['url'], record['url'])
                self.assertTrue(clip['transcript'].strip())
                self.assertEqual(len(clip['ids']), 2)
                audio = (ROOT / 'frontend/public' / clip['url'][1:]).read_bytes()
                self.assertEqual(len(audio), record['bytes'])
                self.assertEqual(hashlib.sha256(audio).hexdigest(), record['sha256'])
                self.assertEqual(record['transcript_review'], 'checked')
                self.assertEqual(record['listening_review'], 'checked')
                self.assertLess(record['peak_dbfs'], -0.5)
                self.assertTrue(-28 < record['rms_dbfs'] < -14)
                self.assertTrue(1500 <= record['duration_ms'] <= 20000)

    def test_distribution_and_independent_keys(self):
        expected = list(range(-1134201, -1134321, -1))
        self.assertEqual([k for clip in self.clips for k in clip['ids']], expected)
        self.assertEqual([r['id'] for r in self.review['items']], expected)
        self.assertEqual(set(self.rows), set(expected))
        self.assertFalse(audit(list(self.rows.values()))['issues'])
        paths = {k: p for p in load(RELEASE_MAP) for k in p['ids']}
        categories = {'Listening comprehension': 10, 'Dictation and spelling': 8,
                      'Pronunciation and phonics': 6, 'Following spoken instructions': 6,
                      'Vocabulary in context': 6, 'Listening and sequencing': 4}
        counts = Counter()
        for i, record in enumerate(self.review['items']):
            q, clip = self.rows[record['id']], self.clips[i // 2]
            path = paths[q['id']]
            with self.subTest(question=q['id']):
                self.assertEqual(q['subject'], 'English')
                self.assertEqual(q['class_level'], f'B{4 + i // 40}')
                self.assertEqual(q['topic'], 'Listening practice')
                self.assertEqual(q['sub_topic'], clip['category'])
                self.assertEqual(clip['category'], record['category'])
                counts[q['class_level'], clip['category']] += 1
                for name in ('class_level', 'subject', 'topic', 'sub_topic'):
                    self.assertEqual(q[name], path[name])
                self.assertIn(record['source'], path['sources'])
                self.assertRegex(record['indicator'], '^' + q['class_level'] + r'(\.\d+){4}$')
                self.assertEqual(record['question_sha256'], digest(q))
                self.assertEqual(record['metadata_sha256'], digest(clip))
                key = q[OPTIONS[q['answer_index']]]
                self.assertEqual(record['answer'], key)
                self.assertEqual(record['blind_answers'], [key, key])
                if clip['category'] == 'Dictation and spelling':
                    self.assertEqual(q['question_type'], 'dictation')
                    if i % 2:
                        self.assertEqual(key, clip['transcript'])
                    else:
                        self.assertIn(key, clip['transcript'].lower().rstrip('.').split())
                else:
                    self.assertEqual(q['question_type'], 'listening')
        self.assertEqual(counts, {(g, k): v for g in ('B4', 'B5', 'B6')
                                  for k, v in categories.items()})
