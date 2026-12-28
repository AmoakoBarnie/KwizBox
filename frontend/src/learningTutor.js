// Local, extractive tutor for unscored practice. Each short example labels
// a strategy, never a correct option. The question bank stays on the server.
const maths = [
  'Sketch the problem. What do you know and what do you need to find?',
  ['value digit | place value | digit units', 'Start at the ones on the right. Move left one place at a time to the digit.'],
  ['× | multiplied | multiplication', 'Think of equal groups. How many groups are there, and how many in each?'],
  ['÷ | divided | division', 'Try sharing equally. Multiply your guess back to check the total.'],
  ['solve = | solve equation | variables equations | unknowns equations', 'Undo one operation at a time on both sides. Test your result in the original equation.'],
  ['round nearest | hundredth | tenth', 'Find the place you need. What does the digit immediately to its right tell you?'],
  ['fractions | fraction | numerator denominator', 'Mark the whole first. Are the pieces you are comparing the same size?'],
  ['percent | percentage | %', 'Identify the whole. How many parts out of a hundred does the rate describe?'],
  ['ratio | ratios proportion', 'Keep the quantities in order. What would one part represent?'],
  ['area | perimeter | surface area', 'Draw the shape. Are you measuring the edge or the space it covers?'],
  ['probability | picked random', 'List the possible outcomes. Are they equally likely? Which meet the condition?'],
  ['data | graph | table', 'Organise the values first. Which ones help you answer this question?'],
  ['number pattern | sequence | neighbouring terms | comes next', 'Compare neighbouring terms. Test your rule on another pair.'],
  ['measurement', 'Check the units. Would it help to convert all measurements to the same unit?'],
  ['quadratic | minimum value | maximum value | turning point', 'Sketch the curve. How does its turning point relate to what you need?'],
  ['derivative | differentiate | dy/dx | d/dx', 'Identify how the parts of the function fit together. Which differentiation rule applies?'],
  ['mode', 'Make a tally beside each different value. Which one has the most marks?'],
  ['median', 'Put the values in order. Is there one middle position or a pair?'],
  ['mean | average', 'Count the values, including repeats. What if their total were shared equally?'],
]

const computing = [
  'Name the task first. Which tool can do that job without changing anything else?',
  ['algorithms | programming | loop', 'Trace one step at a time on paper. What changes after each step?'],
  ['spreadsheet | spreadsheets | cell formula', 'Draw a small grid. What does each part of the sheet represent?'],
  ['computer generations | components computers | emerging technologies', 'What job does the device or technology perform? Think of when someone would use it.'],
  ['word processing | presentation software | desktop publishing', 'Picture your finished page or slide. What needs to change, and what must stay the same?'],
  ['computer networks | network systems', 'Trace the route of a message. What job does each device do along that route?'],
]

const science = [
  'Picture the process. What would you observe if each choice were true?',
  ['food chain | ecosystems | ecology', 'Trace what each living thing needs and where it gets it. Which link matters here?'],
  ['energy conversion | forms energy | sources energy', 'Compare the start and end. Where could energy have moved or changed form?'],
  ['circuit | electricity electronics', 'Sketch the circuit. Which parts and quantities matter for this question?'],
  ['motion | kinematics | force motion', 'Sketch the movement. Mark the direction and label any known quantities with units.'],
  ['cell structure functions | human body systems | mammalian systems | plant systems', 'Link each part to its job. How might its structure help it do that job?'],
  ['solar system | planets', 'Sketch where the objects are. How do their positions and movements matter here?'],
  ['materials | matter properties', 'What property can you observe or test? Compare the choices using that property.'],
  ['waves', 'Picture one complete wave. Which feature or quantity are you being asked about?'],
  ['equilibria | equilibrium reversible reaction', 'Consider the forward and reverse processes. How would the stated conditions affect them?'],
]

const strategies = {
  Mathematics: maths,
  'Elective Mathematics': maths,
  ICT: computing,
  Computing: computing,
  Biology: science,
  Chemistry: science,
  Physics: science,
  Science: science,
  English: [
    'Read the words around the clue aloud. Which choice keeps the meaning clear?',
    ['vocabulary | meaning', 'Try each word in the sentence. Does it keep the intended meaning?'],
    ['grammar | grammar usage', 'Read the sentence aloud. Check who does what and when it happens.'],
    ['speech sounds | rhyme', 'Say the words slowly. Listen to the sounds instead of comparing the spelling.'],
    ['reading comprehension | summarising | story clue', 'Point to a detail in the text that supports your choice. What rules out the others?'],
  ],
  French: [
    'Identify the speaker, the listener and the situation. Which words fit that setting?',
    ['situer temps | agenda', 'Look for time markers. Does the event come before or after the moment of speaking?'],
    ['présenter | greeting', 'Who is speaking to whom? Think about how formally they would address each other.'],
  ],
  Geography: [
    'Think about the place and its features. What pattern would you expect there?',
    ['map scale | map ground', 'Read the scale first. How much ground does one unit on the map represent?'],
  ],
  Economics: [
    'Identify who makes the decision. What changes for them, and what stays constant?',
    ['demand supply | price equilibrium', 'Sketch both curves. Which one shifts? Compare the old and new crossing points.'],
  ],
  'Agricultural Science': [
    'Name the farm’s main need. Which action meets it with the resources available?',
    ['observation record | compare plants | growth record', 'Think of a fair comparison. What would you measure each time, and when?'],
    ['record owes | customers pay', 'Separate what each customer bought from what they have paid. What is still due?'],
    ['climate adaptation | climate variability', 'Identify the weather risk. Which response would reduce its effect on production?'],
  ],
  Government: ['Identify the responsibility in question. Who has the authority to carry it out?'],
  History: ['Put the events in order. Which details come from a record of that time?'],
  'Physical Education': ['Picture the movement slowly. What helps you keep control and stay safe?'],
  'Social Studies': ['Consider who is affected. Which detail helps explain the effect on them?'],
  'Religious and Moral Education': ['Think about each person involved. What would happen after each choice?'],
}

const words = text => new Set(text.toLowerCase()
  .match(/dy?\/dx|[\p{L}]{3,}|[×÷%=]/gu)
  ?.filter(word => !['the', 'and', 'what', 'which', 'find'].includes(word)))
const models = new Map()

// One nearest neighbour by binary cosine similarity. Score the stem and
// curriculum labels separately so a long story does not drown out a skill.
function strategy({ subject, topic, sub_topic, question }) {
  if (!Object.prototype.hasOwnProperty.call(strategies, subject)) return 'Test each choice against the clues. Can you rule one out?'
  const group = strategies[subject]
  if (!models.has(group)) {
    models.set(group, group.slice(1).flatMap(([examples, hint]) =>
      examples.split(' | ').map(example => ({ vector: words(example), hint }))))
  }
  let best = 0.28
  let result = group[0]
  for (const [text, weight] of [[question, 1], [sub_topic, 0.42], [topic, 0.32]]) {
    if (!text) continue
    const query = words(text)
    if (!query.size) continue
    for (const { vector, hint } of models.get(group)) {
      let overlap = 0
      for (const word of vector) if (query.has(word)) overlap++
      // One generic word such as ‘systems’ is insufficient for a phrase.
      if (overlap < Math.min(2, vector.size)) continue
      const score = weight * overlap / Math.sqrt(query.size * vector.size)
      if (score > best) {
        best = score
        result = hint
      }
    }
  }
  return result
}

function prompts({ class_level }) {
  if (/^B[456]$/.test(class_level)) return [
    'Cover the choices. Say in your own words what you need to find.',
    'Can you teach a friend why this works using your own example?',
  ]
  if (/^S[123]$/.test(class_level)) return [
    'Identify the key condition. Predict the result before comparing the options.',
    'Which detail rules out the closest alternative? Explain your reasoning.',
  ]
  return [
    'Find the most useful clue. What does it tell you before you look at the choices?',
    'What clue would help you recognise a similar question next time?',
  ]
}

export function tutorHints(question) {
  if (question.question_type === 'dictation') return [
    'Listen once for the whole sentence. Which part does the question ask you to write?',
    'Replay at a slower speed. Check the first and last sounds of each word.',
  ]
  if (question.question_type === 'listening') return [
    'Listen again with the question in mind. Which words help you decide?',
    'Pause after the clue. Say your answer aloud before looking at the choices.',
  ]
  if (question.question_type === 'calculation') return question.calculation?.hints ?? [
    'Which quantities and units will you use?',
    'Check your calculation by working backwards.',
  ]
  if (question.question_type === 'reading') return [
    'Find a word from the question in the passage. Read the lines around it.',
    'Which choice can you support with a detail from the text? Check the other choices too.',
  ]
  if (question.question_type === 'matching') return [
    'Try a pair you know first. Which clues help you connect what remains?',
    'Read each pair together. Would swapping any two choices make better sense?',
  ]
  if (question.question_type === 'diagram_label') return [
    'Follow each numbered marker carefully. What detail makes that part different?',
    'Compare the two trickiest labels. What would you expect to see at each marker?',
  ]
  if (question.question_type === 'multi_select') return [
    'Check each choice separately. Which ones meet every part of the question?', strategy(question),
  ]
  if (question.question_type === 'ordering') return [
    'Find the first and last items. Which of the two remaining items comes next?', strategy(question),
  ]
  const first = question.question_type === 'image_mcq'
    ? 'Find the part of the picture the question refers to. What can you see there?'
    : prompts(question)[0]
  return [first, strategy(question)]
}

export function tutorReflection(question) {
  if (question.question_type === 'dictation') return 'How does your spelling compare with the transcript?'
  if (question.question_type === 'listening') return 'Which words in the recording support your answer?'
  if (question.question_type === 'calculation') return 'Can you check this answer using another method?'
  if (question.question_type === 'reading') return 'How does the highlighted detail support your answer?'
  return prompts(question)[1]
}
