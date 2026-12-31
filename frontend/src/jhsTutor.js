// The first prompt points to evidence. The second suggests a method.
// Match only the skill and the learner-visible stem, never an answer or key.
const guides = {
  Arabic: [
    [/grammar/iu, 'Find the word that the missing or highlighted part belongs to.',
      'Check the speaker, number and tense. Does the word fit the rest of the sentence?'],
    [/reading comprehension|critical reading/iu, 'Read the Arabic line once for the main idea. Who is involved?',
      'Locate the words that answer the question. Rule out details the passage never gives.'],
    [/characters|calligraphy/iu, 'Picture the start of a familiar Arabic word. Trace the letters in reading order.',
      'Look closely at the dots, short vowels and joins. Which small change affects the reading?'],
    [/oral communication/iu, 'Imagine the speakers taking turns. What does the speaker want to say?',
      'Say each possible phrase in that situation. Does it address the right person?'],
    [/composition|creative writing/iu, 'What is the writer trying to tell the reader?',
      'Try the phrase in the whole message. Check whether the ideas follow in a sensible order.'],
  ],
  French: [
    [/horaire|agenda|heure|futur|passé|hier/iu, 'Mark each word or number that tells you when something happens.',
      'Place the events on a timeline. Which option agrees with both the time and the action?'],
    [/quantité|calculs|courses|commande|réservation/iu, 'Who wants what? List the details of the request in your own words.',
      'Check each quantity, item and condition. Which option meets the whole request?'],
    [/lieu|localis|itinéraire|espace|école|habitation/iu, 'Find the words that tell you where someone is or wants to go.',
      'Picture a simple map. Match the action to its place and follow any directions in order.'],
    [/inviter|permission|ordres|conseils|saluer|téléphone|souhaits/iu, 'Decide what the speaker is trying to do with these words.',
      'Read each reply as part of the conversation. Which one has the right tone and purpose?'],
    [/opinion|sentiments|rapporter|presse|justifier/iu, 'Separate what happened from what someone thinks about it.',
      'Match each claim to the exact words that support it. Can you rule out an exaggeration?'],
    [/famille|décrire|profession|goûts|habillement|passe-temps/iu, 'Find the person being described and the words linked to them.',
      'Check the details one at a time. Does the description fit the person and the action?'],
  ],
  'Ghanaian Language': [
    [/tone|speech sounds/iu, 'Say the example slowly. Which part of the sound do you need to compare?',
      'Repeat the example. Listen separately for the syllables and the rise or fall in pitch.'],
    [/translation|vocabulary/iu, 'Say the main idea in words you know before looking at the choices.',
      'Translate your choice back. Has a detail about the person, action or relationship changed?'],
    [/naming|clan|kinship/iu, 'Which family or naming rule does this community use in the example?',
      'Draw one link at a time. Use the stated custom for each person in the example.'],
    [/grammar|sentences/iu, 'Break the sentence into small groups and say what each group does.',
      'Try replacing one word. Does it name, describe, link or show an action?'],
    [/composition|drama|proverbs|poetry/iu, 'What idea should the reader or listener take away?',
      'Find a phrase or event that builds that idea. How would the meaning change without it?'],
    [/conversation|chieftaincy|rites of passage/iu, 'Identify the people, the setting and each person’s role.',
      'Which choice fits the purpose of the exchange and respects the custom described?'],
  ],
  'Career Technology': [
    [/measuring|marking out/iu, 'Picture what has to be measured or marked before the next step.',
      'Check the starting point, units and required shape. Which tool or method fits all three?'],
    [/materials|commodities/iu, 'Identify the material and the property that matters for this task.',
      'Compare how the materials behave under the same conditions. Which difference matters here?'],
    [/joining|cutting|finishing/iu, 'Picture the workpiece before and after this operation.',
      'What needs to change at the edge, joint or surface? Compare what each process would do.'],
    [/structures|mechanisms/iu, 'Sketch the parts. Mark where a movement, force or signal starts.',
      'Follow the effect through the parts in order. What should happen at the other end?'],
    [/design|planning/iu, 'List what the maker must show or achieve.',
      'Test each idea against the requirements. Can another person make or check it from the details?'],
  ],
  'Social Studies': [
    [/mapping skills/iu, 'Mark a starting point, then check the direction and any scale.',
      'Sketch each move or distance. If a scale is given, convert both lengths to the same unit.'],
    [/population/iu, 'List the groups or areas and label every figure.',
      'Is the question asking for a total, a rate or a change? Check what the units should be.'],
    [/political|government|colonialism|military rule/iu, 'Who makes the decisions in this example?',
      'Look for evidence of how that authority was obtained and whose views it represents.'],
    [/conflict|peace/iu, 'Describe what each party needs. Where do their needs overlap?',
      'Look at who proposes the terms and who makes the decision. Will both sides understand it?'],
    [/economic|consumer|investment/iu, 'Follow the goods, the money and the people making the choice.',
      'What changes hands or changes in value? Compare similar quantities or uses.'],
    [/community|people of ghana|practices|slave trade|environmental/iu, 'What can you actually observe or verify in this example?',
      'Match the conclusion to the evidence. Which claims would need more information?'],
  ],
  'Religious and Moral Education': [
    [/attributes|creation/iu, 'What ability or responsibility does the description emphasise?',
      'Explain the example without naming the idea. Which choice has that same meaning?'],
    [/worship|rites|festivals|recitations/iu, 'Separate what people do from the reason they do it.',
      'What meaning do participants give the words or actions? Look beyond the place and the crowd.'],
    [/money|entrepreneurship|time and leisure/iu, 'List the resources, duties and limits mentioned in the example.',
      'Account for each item once. Does your choice still work after all commitments are met?'],
    [/authority|bribery|leadership/iu, 'What was this person trusted to do? Who should benefit?',
      'Imagine swapping the people involved. Would the decision still follow the same rule?'],
    [/community|cohesion|environment|family systems/iu, 'Identify who shares the responsibility and what they need.',
      'Think beyond the first action. What evidence would show a lasting benefit?'],
    [/manners|moral teachings|repentance/iu, 'Describe the effect of each action on the people involved.',
      'Which response puts the value into practice and addresses what actually happened?'],
  ],
  'Creative Arts and Design': [
    [/drawing|shading/iu, 'Imagine the object and where you are viewing it from.',
      'Sketch the change in colour, size or light. Which result matches the effect you want?'],
    [/design process/iu, 'Who will use the design and what must it do?',
      'Try the idea under the actual conditions. What would show that it works?'],
    [/nature and manmade/iu, 'Look for a feature the shapes or designs have in common.',
      'Trace the edges and gaps. How do the parts repeat, balance or fit together?'],
    [/media and techniques/iu, 'Picture the artist or performer at work. What action can you observe?',
      'Connect the action to its effect. Which technique would produce that change?'],
    [/expression|cultures/iu, 'What should the audience notice, hear or understand?',
      'Match the intended effect to one visible or audible detail. How does it help?'],
  ],
  'Physical Education and Health': [
    [/nutrition/iu, 'Identify the food or the choice being described.',
      'Separate what the food contains from the reasons someone might choose it.'],
    [/rhythmic|dance/iu, 'Picture the starting position and the pattern that follows.',
      'Mark one full sequence of moves or counts. What repeats and what changes?'],
    [/fitness/iu, 'What is the activity testing? Identify exactly what is measured.',
      'Compare results under the same conditions. Would a larger or smaller value show improvement?'],
    [/organised sports/iu, 'Picture the play. Who has possession or responsibility at this moment?',
      'What does the rule or aim of the game require? Try each action and predict the result.'],
  ],
}

export function jhsHints({ class_level, subject, sub_topic, question, question_type }) {
  if (question_type !== 'mcq' || !Object.hasOwn(guides, subject)) return
  // These curriculum labels also occur in primary and SHS practice.
  if (!/^B[789]$/.test(class_level) &&
      !['French', 'Ghanaian Language', 'Social Studies', 'Religious and Moral Education'].includes(subject)) return
  if (subject === 'Physical Education and Health' && /\d/.test(question) &&
      /points|matches|times|seconds|how many|percentage|success rate|goal difference|metres|scores/i.test(question)) {
    return ['Write down what each number measures and check the scoring or timing rule.',
      'Work out each part separately. Are you comparing totals, differences or rates?']
  }
  const rule = guides[subject].find(([pattern]) => pattern.test(sub_topic))
  return rule?.slice(1)
}
