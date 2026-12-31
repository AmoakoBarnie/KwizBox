import { jhsHints } from './jhsTutor.js'
import { mathsHints } from './mathsTutor.js'
import { openings, strategies } from './tutorStrategies.js'

const words = text => new Set(text.toLowerCase()
  .match(/dy?\/dx|[\p{L}]{3,}|[×÷%=]/gu)
  ?.filter(word => !['the', 'and', 'what', 'which', 'find'].includes(word)))
const models = new Map()

// One nearest neighbour by binary cosine similarity. Score the stem and
// curriculum labels separately so a long story does not drown out a skill.
function strategy({ subject, topic, sub_topic, question }) {
  if (!Object.hasOwn(strategies, subject)) return { hints: [
    'Mark the condition that an answer must meet. Watch for words like “except” or “only”.',
    'Test each choice against that condition. Can you rule one out?',
  ] }
  const group = strategies[subject]
  if (!models.has(group)) {
    models.set(group, group.slice(1).flatMap(([examples, clue, method, check]) =>
      examples.split(' | ').map(example => ({ terms: [...words(example)], hints: [clue, method], check }))))
  }
  let best = 0.28
  let result = { hints: group[0], fallback: true }
  for (const [text, weight] of [[question, 1], [sub_topic, 0.42], [topic, 0.32]]) {
    if (!text) continue
    const query = words(text)
    if (!query.size) continue
    // A complete stem match outranks even an exact curriculum label.
    // Cap the length penalty so details in a long story cannot erase the clue.
    const size = weight === 1 ? Math.min(query.size, 5) : query.size
    for (const { terms, hints, check } of models.get(group)) {
      // A partial match can mistake a scale factor for an integer factor.
      if (!terms.every(term => query.has(term))) continue
      const score = weight * Math.sqrt(terms.length / size)
      if (score > best) {
        best = score
        result = { hints, check }
      }
    }
  }
  return result
}

// Reading and listening need an evidence-finding step. Only use the question
// here, never the passage evidence, transcript or marked answers.
function comprehensionHints({ question_type, question = '' }) {
  const audio = question_type === 'listening'
  const scan = audio ? 'Replay the clip' : 'Scan the passage'
  if (audio && /\b(sound|sounds|consonants?|vowels?|syllables?|letter|rhyme)\b/i.test(question)) return [
    'Replay at a slower speed. Repeat the word aloud and isolate the sound you need.',
    'Compare that part of each spoken word. Listen for matching sounds even when the letters differ.',
  ]
  if (/\b(why|reason|cause)\b/i.test(question)) return [
    `${scan} for the event in the question. What problem or need came just before it?`,
    'Complete “This happened because …” using a detail you found. Check that your reason came before the result.',
  ]
  if (/\b(before|after|happened next|came first|happened first|as soon as)\b/i.test(question)) return [
    `${scan} for the event mentioned. Mark it in the middle of a short timeline.`,
    'Put the nearby events in order. Check which side of the marked event the question asks about.',
  ]
  if (/\b(mean|means|meaning|replace)\b/i.test(question)) return [
    `${scan} for the word. What happens just before or after it that helps explain it?`,
    'Put each possible meaning in the original sentence. Does it still describe the same event or feeling?',
  ]
  if (/\b(main (idea|point)|summary|title|summaris\w*)\b/i.test(question)) return [
    `${scan} for an idea that comes up more than once. Say it in a few words.`,
    'Test your choice against the beginning, middle and end. A single detail will leave something out.',
  ]
  if (/\b(who|whose)\b/i.test(question)) return [
    `${scan} for the action in the question. List the people mentioned around it.`,
    'Match each person to what they did. Trace words like “she” and “they” back to the right person.',
  ]
  if (/^which (two|.*both)\b/i.test(question)) return [
    `${scan} for the two details you need. Keep a separate note of each one.`,
    'Check each half of a possible answer on its own. Rule it out if either half lacks support.',
  ]
  return [
    `${scan} for a key word from the question. Take in the sentence before and after it too.`,
    'Say the detail in your own words. Choose the meaning it supports, even if the wording is different.',
  ]
}

export function tutorHints(question) {
  const { question_type: type, subject, question: stem = '' } = question
  if (type === 'calculation') return question.calculation?.hints ?? [
    'Circle the quantity you need. Label each given value and check its unit.',
    'Work backwards from the missing quantity. Which operation undoes the last step?',
  ]
  if (type === 'dictation') return [
    /whole|full sentence/i.test(stem)
      ? 'Listen to the whole sentence. Repeat it in short groups of words and write one group at a time.'
      : 'Listen for the word that fits the description. Repeat just that word and break it into sounds.',
    'Replay slowly. Point to each word as you hear it, then check the first and last sounds of your spelling.',
  ]
  if (type === 'reading' || type === 'listening') return comprehensionHints(question)
  if (type === 'matching') return [
    'Pick one item. Describe its partner before looking across. Link the clearest pair first.',
    'Use the same rule on each remaining item. Read the pairs both ways to catch a swapped match.',
  ]
  if (type === 'diagram_label') return [
    'Follow each marker to its tip. Note the shape, position or direction there before reading the labels.',
    'Compare the closest two labels. Trace what enters, leaves or connects at each marked point.',
  ]
  if (type === 'ordering') return [
    'Mark the direction requested. Find the first and last items.',
    'Compare neighbouring items in that direction. Swap any pair that breaks the rule, then check again.',
  ]
  if (type === 'multi_select') return [
    'Turn the question into a yes or no test. Apply it to each choice, even after finding a match.',
    strategy(question).hints[1],
  ]

  const guided = jhsHints(question)
  if (guided) return guided
  if ((subject === 'Mathematics' || subject === 'Elective Mathematics') && typeof stem === 'string' && stem) {
    const steps = mathsHints(question)
    if (steps) return steps
  }
  const { hints: [clue, method], fallback } = strategy(question)
  if (type === 'image_mcq' || type === 'picture_id') return [
    'Find the part named in the question. Follow its outline in the picture and note what it touches.',
    method,
  ]
  if (fallback && Object.hasOwn(openings, subject)) {
    const [primary, senior] = openings[subject]
    if (/^B[456]$/.test(question.class_level)) return [primary, method]
    if (/^S[123]$/.test(question.class_level)) return [senior, method]
  }
  return [clue, method]
}

export function tutorReflection(question) {
  if (question.question_type === 'dictation') return 'How does your spelling compare with the transcript?'
  if (question.question_type === 'listening') return 'Which words in the recording support your answer?'
  if (question.question_type === 'calculation') return 'Can you check this answer using another method?'
  if (question.question_type === 'reading') return 'How does the highlighted detail support your answer?'
  if (question.question_type === 'matching') return 'Which two pairs were easy to mix up? What clue tells them apart?'
  if (question.question_type === 'diagram_label') return 'Cover the labels. Can you name each part from its position or shape?'
  if (question.question_type === 'ordering') return 'What would go wrong if you switched two steps?'
  if (question.question_type === 'multi_select') return 'Which condition rules out each of the choices you left out?'
  if (/^B[456]$/.test(question.class_level)) return 'Can you teach a friend why this works using your own example?'
  if (/^S[123]$/.test(question.class_level)) return 'Which detail rules out the closest alternative? Explain your reasoning.'
  return 'What clue would help you recognise a similar question next time?'
}

export function tutorCheck(question) {
  if (['mcq', 'image_mcq', 'blank_choice', 'fill_blank', 'picture_id'].includes(question.question_type)) {
    return strategy(question).check || tutorReflection(question)
  }
  return tutorReflection(question)
}
