"""Validate reviewed practice assignments and optionally print their topic tree.

Run on a checkout after editing the reviewed curriculum map. Each mapping is
keyed by runtime class and subject. Historical labels remain in the original
question payloads. The separate, detailed curriculum manifest is never overwritten.
"""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'backend-rust' / 'src'
MAP = SRC / 'reviewed_curriculum.json'
# Frozen evidence for the original release tests only. Runtime code never loads it.
RELEASE_MAP = ROOT / 'docs/05-testing/CURRICULUM_AT_E714EB3.json'
EXCEPTIONS = SRC / 'curriculum_exceptions.json'


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def subject_names():
    text = (ROOT / 'frontend/src/subjects.js').read_text(encoding='utf-8')
    selector = text.split('export const SUBJECTS = [', 1)[1].split(']', 1)[0]
    return [s for s in re.findall(r"'([^']+)'", selector) if s != 'Mixed']


def make_manifest(rows, mappings):
    names = subject_names()
    tree = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    expected = {q['id']: (q['class_level'], q['subject']) for q in rows}
    if len(expected) != len(rows):
        raise ValueError('Duplicate question ID in reviewed catalogue')
    # A different source class or subject requires a separate, auditable decision.
    destinations = expected.copy()
    decisions = set()
    for record in load(EXCEPTIONS):
        number = record['id']
        if (number in decisions or expected.get(number) != tuple(record['original'])
                or not record['reason'].strip() or not record['sources']):
            raise ValueError(f'Invalid curriculum decision for {number}')
        decisions.add(number)
        if record['destination'] is None:
            del destinations[number]
        else:
            destinations[number] = tuple(record['destination'])
    seen, paths = set(), set()
    for entry in mappings:
        cls, subject, topic, detail = (entry[k] for k in ('class_level', 'subject', 'topic', 'sub_topic'))
        path = (cls, subject, topic, detail)
        if subject not in names or not re.fullmatch(r'(B[4-9]|S[1-3])', cls):
            raise ValueError(f'Unsupported class or subject {path}')
        if path in paths or any(not s.strip() or s != s.strip() or s == 'General' for s in path):
            raise ValueError(f'Invalid or repeated topic path {path}')
        paths.add(path)
        if not entry['sources'] or not entry['ids']:
            raise ValueError(f'Unsubstantiated or empty entry {path}')
        for link in entry['sources']:
            ref = urlsplit(link)
            if (ref.scheme != 'https' or ref.hostname not in {'nacca.gov.gh', 'www.nacca.gov.gh', 'curriculumresources.edu.gh'}
                    or not ref.path.lower().endswith('.pdf') or not re.fullmatch('page=[1-9][0-9]*', ref.fragment)):
                raise ValueError(f'Expected a curriculum PDF page for {path}')
        origins = {str(i): list(expected[i]) for i in entry['ids']
                   if i in expected and expected[i] != (cls, subject)}
        if entry.get('origins', {}) != origins:
            raise ValueError(f'Incorrect original scopes for {path}')
        for number in entry['ids']:
            if type(number) is not int or number in seen or destinations.get(number) != (cls, subject):
                raise ValueError(f'Repeated, unknown or wrongly assigned question {number} in {path}')
            seen.add(number)
        tree[subject][cls][topic].append({
            'code': detail, 'name': detail, 'content_standards': [], 'sources': entry['sources']
        })
    if seen != set(destinations):
        raise ValueError(f'Unmapped reviewed questions {sorted(set(destinations) - seen)[:12]}')
    subjects = []
    for name in names:
        if not tree[name]:
            continue
        levels = []
        for code, topics in sorted(tree[name].items()):
            strands = [{'code': t, 'name': t, 'sub_strands': sorted(v, key=lambda r: r['name'])}
                       for t, v in sorted(topics.items())]
            levels.append({'code': code, 'strands': strands})
        subjects.append({'code': name.lower().replace(' ', '_'), 'name': name, 'levels': levels})
    return {'subjects': subjects, 'scope': 'Reviewed practice topics only. Source pages support topic grouping. Detailed standard and indicator lists are outside this index.'}


def render():
    data = make_manifest(load(SRC / 'reviewed_questions.json'), load(MAP))
    return json.dumps(data, ensure_ascii=False, indent=2) + '\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    content = render()
    if not args.check:
        print(content, end='')
