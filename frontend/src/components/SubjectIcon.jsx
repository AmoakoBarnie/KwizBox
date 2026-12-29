import { Icon } from './Icon.jsx'

// Look up the curriculum key before translating it for the learner.
const artwork = {
  Mathematics: 'math',
  Science: 'science',
  Computing: 'laptop',
  English: 'books',
  'Social Studies': 'people',
  French: 'france',
  History: 'ghana',
  'Physical Education': 'ball',
  'Religious and Moral Education': 'compass',
  Physics: 'bolt',
  ICT: 'settings',
  'Elective Mathematics': 'pen',
  Economics: 'chart',
  Government: 'school',
  Geography: 'globe',
  'Agricultural Science': 'plant',
  Accounting: 'coin',
  Arabic: 'notes',
  'Career Technology': 'tools',
  'Creative Arts': 'palette',
  'Creative Arts and Design': 'picture',
  'General Science': 'bulb',
  'Ghanaian Language': 'chat',
  Mixed: 'controller',
}

const symbols = {
  Chemistry: <>
    <path stroke="currentColor" d="M5 17L12 6l7 11"/>
    <circle cx="12" cy="6" r="4.5" fill="var(--tile-warm, var(--coral))"/>
    <circle cx="5" cy="17" r="4" fill="var(--blue)"/>
    <circle cx="19" cy="17" r="4" fill="var(--blue)"/>
  </>,
  Biology: <>
    <path stroke="var(--tile-warm, var(--coral))" d="M6 5h12M9 9h6m-6 6h6m-9 4h12"/>
    <path stroke="currentColor" d="M5 2c0 10 14 10 14 20M19 2C19 12 5 12 5 22"/>
  </>,
  'Business Management': <>
    <rect x="2" y="6" width="20" height="15" rx="3" fill="var(--blue)" />
    <path d="M8 6V3h8v3M3 11q9 4 18 0M12 12v3" stroke="currentColor" />
  </>,
  'Core Physical Education and Health': <>
    <path d="M12 21C-8 9 6-3 12 6c6-9 20 3 0 15Z" fill="var(--tile-warm, var(--coral))" />
    <path d="M2 12h6l2-4 4 8 2-4h6" stroke="currentColor" strokeLinejoin="round" />
  </>,
  'Physical Education and Health': <>
    <circle cx="15" cy="4" r="3" fill="var(--yellow)" />
    <path stroke="currentColor" d="M4 10l5-4 5 3 4 4 4-3M13 9l-4 6 6 2 2 5M9 15l-3 5H2" />
  </>,
}

export default function SubjectIcon({ subject }) {
  if (!Object.hasOwn(symbols, subject)) return <Icon name={artwork[subject] || 'books'} />
  return (
    <svg className="kw-icon" viewBox="0 0 24 24" width="1.16em" height="1.16em"
      aria-hidden="true" focusable="false" fill="none" strokeLinecap="round" strokeWidth="2">
      {symbols[subject]}
    </svg>
  )
}
