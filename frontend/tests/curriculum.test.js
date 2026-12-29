import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SUBJECTS, subjectsForClass, subjectLabel, editorPaths } from '../src/subjects.js'
import { listeningTopic, practiceUrl } from '../src/learning.js'
import { questionBadge } from '../src/quizRules.js'

test('subject selection matches the supplied class, including activity-only classes', () => {
  const current = { English: { B4: {} }, Physics: { S1: { Dynamics: ['Motion'] } }, Science: { B5: { Cycles: ['Earth Science'] } } }
  assert.deepEqual(subjectsForClass(current, 'B4'), ['English'])
  assert.deepEqual(subjectsForClass(current, 'B5'), ['Science'])
  assert.deepEqual(subjectsForClass(current, 'S1'), ['Physics'])
  assert.deepEqual(subjectsForClass(current, 'B7'), [])
  assert.deepEqual(subjectsForClass(null, 'B4'), [])
  assert.equal(SUBJECTS.includes('Mixed'), false)
})

test('every reviewed class offers exactly the supported subject keys', () => {
  const paths = JSON.parse(readFileSync(new URL('../../backend-rust/src/reviewed_curriculum.json', import.meta.url)))
  const all = {}
  for (const {subject, class_level, topic, sub_topic} of paths) {
    const levels = all[subject] ||= {}
    const topics = levels[class_level] ||= {}
    ;(topics[topic] ||= []).push(sub_topic)
  }
  const grades = [...new Set(paths.map(p => p.class_level))]
  assert.equal(grades.length, 9)
  assert.equal(Object.keys(all).length, 28)
  for (const level of grades) {
    const expected = new Set(paths.filter(p => p.class_level === level).map(p => p.subject))
    assert.deepEqual(new Set(subjectsForClass(all, level)), new Set([...expected, 'Mixed']))
  }
  assert.equal(subjectLabel('History', 'B4'), 'History of Ghana')
  assert.equal(subjectLabel('Elective Mathematics', 'S2'), 'Additional Mathematics')
  assert.equal(subjectLabel('Mixed', 'B6'), 'All subjects')
  assert.equal(questionBadge({subject:'English', difficulty:'Easy'}, false), 'English Language · Easy')
})

test('admin subject, strand and sub-strand menus share the selected grade', () => {
  const tree = {subjects:[{name:'English',levels:[{code:'B4',strands:[{name:'Reading',sub_strands:[{name:'Phonics'}]}]}]}]}
  assert.deepEqual(editorPaths(tree, 'B4'),{English:{Reading:['Phonics']}})
  assert.deepEqual(editorPaths(tree, 'S1'),{})
})
test('audio-only learning links work with canonical headings', () => {
  const row = {subject:'English',topic:'Oral Language',listening_only:true}
  assert.equal(listeningTopic(row), true)
  assert.match(practiceUrl('B6',row),/listening=true/)
  assert.equal(listeningTopic({...row,listening_only:false}),false)
})

test('All subjects requires two standard pools in the selected class', () => {
  const catalogue = {
    English: { B4: {} },
    Mathematics: { B4: { Fractions: [] } },
    Science: { B5: { Energy: [] } },
    Archived: { B4: { Old: [] } },
  }
  assert.deepEqual(subjectsForClass(catalogue, 'B4'), ['Mathematics', 'English'])
  catalogue.Science.B4 = { Water: [] }
  assert.deepEqual(subjectsForClass(catalogue, 'B4'), ['Mathematics', 'Science', 'English', 'Mixed'])
  assert.deepEqual(subjectsForClass(catalogue, 'B5'), ['Science'])
  assert.deepEqual(subjectsForClass(catalogue, ''), [])
})
