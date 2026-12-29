export const SUBJECTS = [
  'Mathematics',
  'Science',
  'Computing',
  'English',
  'Social Studies',
  'French',
  'History',
  'Physical Education',
  'Religious and Moral Education',
  'Physics',
  'Chemistry',
  'Biology',
  'ICT',
  'Elective Mathematics',
  'Economics',
  'Government',
  'Geography',
  'Agricultural Science',
  'Accounting',
  'Arabic',
  'Business Management',
  'Career Technology',
  'Core Physical Education and Health',
  'Creative Arts',
  'Creative Arts and Design',
  'General Science',
  'Ghanaian Language',
  'Physical Education and Health',
]

// These keys also identify saved sessions and API filters. Translate at display time.
export function subjectLabel(subject, level) {
  if (subject === 'French' && /^B[789]$/.test(level)) return 'French Language'
  return ({
    History: 'History of Ghana',
    English: 'English Language',
    'Elective Mathematics': 'Additional Mathematics',
    ICT: 'Information Communications Technology',
    Mixed: 'All subjects',
  })[subject] || subject
}

// Only the server knows which reviewed paths are active for this mode.
export function subjectsForClass(catalogue, level, sizes) {
  if (!level) return []
  const choices = SUBJECTS.filter(name => Object.hasOwn(catalogue?.[name] || {}, level))
  // Empty maps identify dedicated activities, which never enter a mixed round.
  const standard = choices.filter(name => Object.keys(catalogue[name][level]).length > 0)
  return standard.length > 1 && (!sizes || sizes.Mixed?.total > 0) ? [...choices, 'Mixed'] : choices
}

export function editorPaths(manifest, level) {
  const result = {}
  for (const subject of manifest?.subjects || []) {
    if (!SUBJECTS.includes(subject.name)) continue
    for (const entry of subject.levels) {
      if (level && entry.code !== level) continue
      result[subject.name] = Object.fromEntries(entry.strands.map(strand =>
        [strand.name, strand.sub_strands.map(item => item.name)]))
    }
  }
  return result
}

export const BADGE_SUBJECT_MAP = {
  mathematics: 'subject_math',
  science: 'subject_sci',
  computing: 'subject_comp',
  english: 'subject_eng',
  'social studies': 'subject_sst',
  french: 'subject_fr',
  'ghanaian language': 'subject_gl',
  history: 'subject_hist',
  'our world and our people': 'subject_owwop',
  'creative arts': 'subject_ca',
  'physical education': 'subject_pe',
  'religious and moral education': 'subject_rme',
  'career technology': 'subject_ct',
  arabic: 'subject_ar',
  physics: 'subject_physics',
  chemistry: 'subject_chem',
  biology: 'subject_bio',
  ict: 'subject_comp',
}
