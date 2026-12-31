import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isPair } from '../src/interactiveAnswers.js'
import { checkStep, mathsStep } from '../src/mathsTutor.js'
import { tutorHints, tutorReflection } from '../src/learningTutor.js'

const normalise = text => text.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()
const reviewed = name => JSON.parse(readFileSync(
  new URL(`../../backend-rust/src/reviewed_${name}.json`, import.meta.url), 'utf8',
))
const paths = new Map(reviewed('curriculum').flatMap(path => path.ids.map(id => [id, path])))
const specs = new Map(reviewed('calculations').map(({ id, ...spec }) => [id, spec]))
const questions = new Map(reviewed('questions').map(q => [q.id, { ...q, ...paths.get(q.id), calculation: specs.get(q.id) }]))

test('tutor selects strategies for reviewed prompts and their practice classification', () => {
  for (const [id, strategy] of [
    [1, /ones on the right/], [4, /equal groups/], [5, /sharing equally/],
    [36945352, /both sides/], [36945103, /scale/], [36947895, /curves/],
    [36948156, /weather risk/], [36945269, /detail in the text/],
    [36948771, /circuit/], [-1100151, /forward and reverse/],
  ]) {
    assert.match(tutorHints(questions.get(id))[1], strategy, String(id))
  }
  assert.match(tutorHints(questions.get(19))[0], /picture/)
})

test('age bands change the opening prompt and reflection, never the answer', () => {
  const q = questions.get(4)
  const group = ['B4', 'B8', 'S2'].map(class_level => ({ ...q, class_level }))
  assert.equal(new Set(group.map(x => tutorHints(x)[0])).size, 3)
  assert.equal(new Set(group.map(x => tutorHints(x)[1])).size, 1)
  assert.equal(new Set(group.map(tutorReflection)).size, 3)
})

test('unfamiliar terms fall back safely, including ambiguous subject vocabulary', () => {
  assert.match(tutorHints({ subject: 'toString', question: '÷' })[1], /rule one out/)
  assert.match(tutorHints({ subject: 'Science', sub_topic: 'Farming Systems' })[1], /process/)
  assert.match(tutorHints({ subject: 'Economics', question: 'What is the equilibrium?' })[1], /decision/)
})

test('reviewed questions receive two concise prompts independent of options and keys', () => {
  assert.ok(questions.size)
  for (const [id, q] of questions) {
    const { class_level, subject, topic, sub_topic, question, question_type, calculation } = q
    const hints = tutorHints({ class_level, subject, topic, sub_topic, question, question_type, calculation })
    assert.deepEqual(hints, tutorHints(q), String(id))
    assert.equal(new Set(hints).size, 2)
    for (const text of [...hints, tutorReflection(q)]) {
      assert.ok(text.length > 15 && text.length <= 110, String(id))
    }
    // Check every correct option of a set and every step of a sequence.
    const keys = isPair(q) || q.question_type === 'ordering' ? [0, 1, 2, 3]
      : q.question_type === 'multi_select' ? [0, 1, 2, 3].filter(i => q.answer_index & (1 << i))
      : [q.answer_index]
    const answers = keys.map(i => {
      const option = q['option_' + 'abcd'[i]]
      return normalise(isPair(q) ? JSON.parse(option)[1] : option)
    })
    for (const text of hints) {
      // Check whole words to avoid false positives from digits or substrings.
      for (const answer of answers) {
        // Short words can be actual answers (e.g. a logic gate). A number
        // already printed in the question can also be an operand in a hint.
        const given = /^\d+$/.test(answer) && ` ${normalise(question)} `.includes(` ${answer} `)
        if ((answer.length >= 2 && !given) || answer.length >= 4 || q.authored_batch === '2026-12-30-jhs-432') {
          assert.ok(!` ${normalise(text)} `.includes(` ${answer} `), String(id))
        }
      }
      assert.notEqual(text, q.explanation, String(id))
    }
  }
})

test('each new JHS subject offers several different guided methods', () => {
  const bySubject = new Map()
  for (const q of questions.values()) {
    if (q.authored_batch !== '2026-12-30-jhs-432') continue
    if (!bySubject.has(q.subject)) bySubject.set(q.subject, new Set())
    bySubject.get(q.subject).add(tutorHints(q)[1])
  }
  assert.equal(bySubject.size, 12)
  for (const [subject, methods] of bySubject) assert.ok(methods.size >= 4, subject)
  const sport = { class_level: 'B9', subject: 'Physical Education and Health', question_type: 'mcq' }
  assert.match(tutorHints({ ...sport, question: 'How many points come from 3 wins?' })[0], /scoring/)
  assert.match(tutorHints({ ...sport, sub_topic: 'Physical Fitness', question: 'What is tested?' })[0], /measured/)
})

test('arithmetic hints use the actual givens and stop before the answer', () => {
  for (const [question, clue, method, answer] of [
    ['What is 6 × 7?', /6 rows of 7/, /5 × 7 = 35.*one more 7/, '42'],
    ['What is 36 ÷ 4?', /5 × 4 = 20/, /Subtract 20 from 36.*groups of 4/, '9'],
    ['What is 45 + 28?', /20 and 8/, /right by 20 to reach 65/, '73'],
    ['What is 83 − 24?', /20 and 4/, /left by 20 to reach 63/, '59'],
    ['Solve for x: 2x + 5 = 35.', /2x/, /Subtract 5.*35 − 5 by 2/, '15'],
    ['Solve: 5x - 3 = 17.', /5x/, /Add 3.*17 \+ 3 by 5/, '4'],
    ['What is 75% of 80?', /whole is 80/, /80 × 75.*÷ 100/, '60'],
    ['Share 56 in the ratio 2:5. How much is the smaller share?', /2 parts.*5/, /56 ÷ \(2 \+ 5\)/, '16'],
    ['What is 1/2 + 1/3?', /both 2 and 3/, /denominator.*Add the tops/, '5/6'],
    ['What is 3/4 × 2/3 in simplest form?', /top numbers/, /3 × 2.*4 × 3/, '1/2'],
  ]) {
    const hints = tutorHints({ ...questions.get(4), question })
    assert.match(hints[0], clue, question)
    assert.match(hints[1], method, question)
    assert.ok(!hints.join(' ').includes(answer), question)
  }
})

test('explicit clues win over broad labels and overlapping terms', () => {
  for (const [id, method] of [
    [-1140354, /gross profit/], [-1140358, /fixed amount once/],
    [-1145001, /in time/], [-1145005, /goods travel/], [-1145007, /payment and discount/],
    [-1145008, /both totals/], [-1145010, /only the new loss/], [-1145011, /useful years/],
    [36945246, /fixed amount of work/], [-1142168, /worker-hours/], [36944206, /quantity to zero/],
    [-1100322, /wrap that bit/], [36944779, /Subtract the fee/], [-1133748, /positions that fall off/],
    [110, /unit price/], [47, /largest multiple/], [104, /letter unchanged/],
    [36945013, /turning point/], [-1134471, /remainder/], [36944294, /antiderivative/],
    [171, /each face area/], [36944777, /each face area/], [36944324, /triangles/],
    [-1134713, /Add the two probabilities/], [-1134536, /event count/], [36944295, /smaller group/],
    [-1134661, /common base/], [-1134682, /interval/], [-1134684, /interval/],
    [36946034, /quality/], [36945795, /plural/], [36944687, /mark separates/],
    [36944968, /shared conditions/], [36944535, /cause of the lift/], [-1134603, /row by row/],
  ]) assert.match(tutorHints(questions.get(id))[1], method, String(id))
  for (const id of [628, -1100231]) {
    const hints = tutorHints(questions.get(id))
    assert.match(hints[0], /truth table/i)
    assert.doesNotMatch(hints.join(' '), /\b(AND|OR|NOT)\b/)
  }
})

test('avoid guessing from fragments, sensitive feedback or an unrelated subject', () => {
  const q = questions.get(4)
  for (const changes of [
    { subject: 'History' },
    { question: 'What is 6 × 7? Now double your answer.' },
    { question: 'What is 6 × 7 + 2?' },
    { question: 'What is 6 ÷ 0?' },
  ]) assert.doesNotMatch(tutorHints({ ...q, ...changes }).join(' '), /5 × 7|Infinity|NaN/)
  const levels = ['B4', 'B8', 'S2'].map(class_level =>
    tutorHints({ subject: 'Science', class_level, question: 'Explain the observation.' })[0])
  assert.equal(new Set(levels).size, 3)
  for (const [question_type, question, method] of [
    ['reading', 'Why did Ama leave?', /because/],
    ['reading', 'What happened after the visit?', /timeline/],
    ['listening', 'Which letter gives the first sound?', /slower speed/],
    ['listening', 'What does the word mean?', /possible meaning/],
  ]) {
    const item = { question_type, question, subject: 'English' }
    const hints = tutorHints(item)
    assert.match(hints.join(' '), method)
    assert.deepEqual(hints, tutorHints({ ...item, audio: { transcript: 'secret' }, evidence: 'secret',
      options: ['secret'], answer_index: 0, explanation: 'secret' }))
  }
})

test('specific topic methods distinguish similar words across the bank', () => {
  for (const [id, method] of [
    [147, /cost by the quantity/], [36948975, /delivery charge/], [543, /multiples/],
    [36944502, /cos θ/], [36945148, /Integrate/], [-1100262, /rectangle areas/],
    [36944231, /spring constant/], [36944234, /test charge/], [36944242, /electrons/],
    [119, /empty space/], [156, /gaps/], [95, /addresses/], [-1133737, /most recent/],
    [36945155, /squared differences/], [178, /tax on that lower price/], [-1133701, /join the codes/],
    [36944394, /average force/], [-1140821, /stay dissolved/], [-1140822, /solid appears/], [-1140813, /two rates/],
    [-1134410, /scale factors/], [-1134401, /total bits/], [-1134608, /product back to binary/],
    [36944664, /browser connects/], [36945089, /browser connects/], [36945266, /last dot/],
    [-1134728, /meiosis/], [-1134746, /feed per kilogram/], [36944865, /extra ions/],
    [36944931, /verb endings/], [36948104, /verb endings/], [36945108, /already happening/],
    [36948112, /quotation/], [36945113, /pronouns/], [36945145, /infinitive/], [-1100355, /likes and dislikes/], [-1100354, /calendar/],
  ]) assert.match(tutorHints(questions.get(id))[1], method, String(id))
  for (const [id, unrelated] of [
    [36945264, /where the page sits/], [261, /instruction/], [195, /pressing Send/], [36944271, /hydrogen ion/],
    [-1134765, /hydrogen ion/], [36944438, /less being used/], [-1134503, /cost by/],
  ]) assert.doesNotMatch(tutorHints(questions.get(id))[1], unrelated, String(id))
})

test('optional practice steps leave the last operation to the learner', () => {
  for (const [question, middle, end, next] of [
    ['What is 6 × 7?', 35, 42, /one more 7/],
    ['What is 36 ÷ 4?', 16, 9, /add 5/],
    ['What is 45 + 28?', 65, 73, /8 more to the right/],
    ['What is 83 − 24?', 63, 59, /4 more to the left/],
    ['Solve for x: 2x + 5 = 35.', 30, 15, /divide both sides by 2/],
    ['Solve: 5x - 3 = 17.', 20, 4, /divide both sides by 5/],
    ['What is 75% of 80?', 6000, 60, /Divide that product/],
    ['Share 56 in the ratio 2:5. How much is the smaller share?', 7, 16, /Divide 56 by 7/],
    ['How many minutes are there in 2 hours 15 minutes?', 120, 135, /extra 15/],
  ]) {
    const task = mathsStep({ ...questions.get(4), question })
    assert.equal(task.value, middle, question)
    assert.match(checkStep(task, ' ' + middle + ' '), next)
    assert.doesNotMatch(checkStep(task, String(end)), /^Yes/)
    for (const bad of ['', '-1', '1.2', '3e1', '35x', '0x23', '3 5']) {
      assert.match(checkStep(task, bad), /digits only/)
    }
  }
  assert.match(checkStep(mathsStep(questions.get(4)), '12'), /added/)
  assert.match(checkStep(mathsStep(questions.get(36945352)), '40'), /opposite operation/)
  for (const changes of [
    { subject: 'Science' }, { question_type: 'calculation' }, { question_type: 'reading' },
    { question: 'What is 6 × 7? Double it.' }, { question: 'What is 6 ÷ 0?' },
    { question: 'Solve for x: x + 5 = 35.' }, { question: 'Solve: 2x + 2 = 2.' },
    { question: 'What is 4 ÷ 2?' }, { question: 'What is 4 − 30?' },
    { question: 'How many minutes are there in 2 hours 0 minutes?' },
    { question: 'Share 25 in the ratio 1:4. How much is the smaller share?' },
  ]) assert.equal(mathsStep({ ...questions.get(4), ...changes }), undefined)
})

test('reviewed practice steps use only learner-visible givens and never check the final answer', () => {
  let count = 0
  for (const [id, q] of questions) {
    const { subject, class_level, question, question_type } = q
    const task = mathsStep({ subject, class_level, question, question_type })
    assert.deepEqual(mathsStep(q), task, String(id))
    if (!task) continue
    count++
    const answer = Number(q['option_' + 'abcd'[q.answer_index]].replace(/^x = |,| books$/g, ''))
    assert.ok(Number.isFinite(answer), String(id))
    assert.notEqual(task.value, answer, String(id))
    assert.match(checkStep(task, String(task.value)), /^Yes!/, String(id))
    assert.doesNotMatch(checkStep(task, String(answer)), /^Yes!/, String(id))
  }
  assert.ok(count >= 300)
})
