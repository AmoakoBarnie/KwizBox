// A small emblem stays identifiable at progress-marker size. The side
// ornaments use the same paths in navigation, on results and in previews.
const emblems = {
  classic: <>
    <path fill="#0e9468" d="M4 11h56v25q-4 14-28 25Q8 50 4 36Z"/>
    <path fill="#ff5350" d="M4 11h56v15H4Z"/>
    <path fill="#ffd23d" d="M4 24h56v13L57 42H7L4 37Z"/>
    <path fill="#ffeebb" d="m32 4 7 16 18 2-13 13 3 18-15-9-15 9 3-18L7 22l18-2Z"/>
    <path fill="#ffbf22" stroke="none" d="m32 10 5 13 13 1-10 10 2 12-10-6-10 6 2-12-10-10 13-1Z"/>
    <path fill="#152442" stroke="none" d="m32 19 3 8 8 1-6 6 1 8-6-4-6 4 1-8-6-6 8-1Z"/>
  </>,
  mono: <>
    <path fill="#4d5363" d="M32 2 60 19v27L32 62 4 46V19Z"/>
    <path fill="#191c26" stroke="#e0e3ed" d="M32 7 55 22v21L32 56 9 43V22Z"/>
    <circle cx="41" cy="22" r="8" stroke="none" fill="#f3f7ff"/>
    <path fill="#b5c3d5" strokeWidth="2" d="m2 46 22-31 12 19 7-7 18 19Z"/>
    <path fill="#fff" stroke="none" d="m6 44 18-26-4 17 6-2-4 11Zm27 0 10-14-2 10 6-2-1 6Z"/>
  </>,
  ocean: <>
    <path fill="#1270ab" d="M27 54Q10 48 4 34 0 24 10 22 7 11 19 12q5-12 13-6 9-6 14 6 13-1 9 10 11 4 5 14-7 13-24 18Z"/>
    <path fill="#53efed" stroke="none" d="M29 49 7 30q1-5 8-5l11 13-12-19q0-5 5-4l9 20-5-22q0-4 6-4l3 29 4-29q5 1 5 5l-5 21 9-19q6-2 5 4l-12 21 14-16q7 1 5 6L36 49Z"/>
    <path fill="#ff9968" d="M20 58q-2-9 12-13 14 4 12 13Z"/>
    <circle cx="32" cy="42" r="12" fill="#ffd2ca"/>
    <circle cx="30" cy="39" r="8.5" fill="#fff1ce" stroke="none"/>
    <circle cx="27" cy="37" r="3.5" fill="white" stroke="none"/>
  </>,
  sunset: <>
    <circle cx="32" cy="32" r="28" fill="#ff7050"/>
    <circle cx="32" cy="32" r="20" fill="#ffc94e" stroke="none"/>
    <circle cx="32" cy="32" r="13" fill="#fff6a6" stroke="none"/>
    <path strokeWidth="3.4" d="M8 33h48M26 22q6-3 11 2 2-6 10-7"/>
    <path fill="#b64456" d="M7 40h50q-8 20-25 20T7 40Z"/>
    <path stroke="#ffcc6c" strokeWidth="3.6" d="M17 45h26m-19 6h13"/>
  </>,
  royal: <>
    <path fill="#b451a0" d="M8 36 14 11l18 20 17-20 6 26Z"/>
    <path fill="#fca725" d="m4 20 15 10L32 8l13 22 15-10-7 29H11Z"/>
    <path fill="#ffec74" stroke="none" d="m8 25 12 9 12-21 12 21 12-9-4 14H12Z"/>
    <path fill="#ffda48" d="M10 46q22-6 44 0v10q-22-5-44 0Z"/>
    <path fill="#e84392" d="m32 25 7 9-7 9-7-9Z"/>
    <g fill="#fff5af" strokeWidth="2.5"><circle cx="5" cy="18" r="4"/><circle cx="32" cy="7" r="5"/><circle cx="59" cy="18" r="4"/></g>
  </>,
  neon: <>
    <path fill="#9c4ffc" d="M33 3 61 19v29L33 62 4 47V18Z"/>
    <path stroke="#ff79e7" strokeWidth="2.5" fill="#291152" d="m33 9 22 13v22L33 56 10 44V22Z"/>
    <path fill="#24edff" d="M31 3h20L36 25h19L17 62l9-25H10Z"/>
    <path stroke="none" fill="#ecffff" d="M33 6h9L26 29h19L26 46l6-13H18Z"/>
  </>,
}

const flourishes = {
  classic: 'M2 10h8l6-6 6 6 6-6 6 6h24M11 15l5-5 6 6 6-6 5 5',
  mono: 'M2 15h14l9-12 9 12 6-8 6 8h12M26 15h2',
  ocean: 'M1 9q8-10 17 0t18 0 22 0M14 15q12 7 24 0t19 0',
  sunset: 'M2 14h56M14 10a12 10 0 0 1 24 0Zm28 0h13m-25 8h13',
  royal: 'M2 10h14l8-7 8 7-8 7-8-7m16 0h13l6-6 6 6-6 6-6-6',
  neon: 'M1 6h20l7 8h30M30 5l4 4h10l7-7M5 14h9',
}

export function ThemeMark({ theme }) {
  return (
    <svg className="theme-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false"
      fill="none" stroke="#141c38" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
      {emblems[theme]}
    </svg>
  )
}

function Ornament({ theme }) {
  return (
    <svg className="theme-ornament" viewBox="0 0 60 20" aria-hidden="true" focusable="false">
      <path d={flourishes[theme]} stroke="currentColor" strokeWidth="2.5"
        strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  )
}

export function ThemeSeal({ theme, children }) {
  return (
    <span className="theme-seal">
      <Ornament theme={theme} />
      {children ?? <ThemeMark theme={theme} />}
      <Ornament theme={theme} />
    </span>
  )
}

export function ThemeProgress({ theme, value, total }) {
  const width = `${value / total * 100}%`
  return (
    <div className="progress-wrap" role="progressbar" aria-label="Question progress"
      aria-valuemin={1} aria-valuenow={value} aria-valuemax={total}>
      <div className="progress-track">
        <div className="progress-fill" style={{ width }} />
        <div className="progress-ticks">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`tick${i < value ? ' done' : ''}`} />
          ))}
        </div>
      </div>
      <span className="progress-marker" style={{ left: `clamp(10px, ${width}, 100% - 10px)` }}>
        <ThemeMark theme={theme} />
      </span>
    </div>
  )
}

// A high score frames the session emblem in a cup, in both the real
// results header and the shop's no-stakes victory sample.
export function ThemeTrophy({ theme }) {
  return (
    <svg className="theme-trophy" viewBox="0 0 116 82" aria-hidden="true" focusable="false"
      fill="none" stroke="#1d193a" strokeWidth="3" strokeLinejoin="round">
      <path fill="var(--prize-rim)" d="M41 13H17q0 28 27 31l-1-8Q28 33 26 21h15Zm34 0h24q0 28-27 31l1-8q15-3 17-15H75Z"/>
      <path fill="var(--prize-rim)" d="M52 46v14l-15 9v6h42v-6l-15-9V46Z"/>
      <path fill="var(--reward)" d="M31 10H85q0 44-27 44T31 10Z"/>
      <path fill="var(--prize-rim)" d="M28 5h60v10H28ZM37 68h42l3 9H34Z"/>
      <path d="M37 8h34M39 20l2 10m3 41h13" stroke="#fff9d3" strokeLinecap="round"/>
      <g transform="translate(39 15) scale(.59)">{emblems[theme]}</g>
      <path className="prize-spark" fill="#fffbd2" strokeWidth="1.5"
        d="M11 30q1 11 9 12-8 1-9 12Q10 43 2 42q8-1 9-12Zm86 13q0 7 7 8-7 0-7 8-1-8-8-8 7-1 8-8Zm10-40q1 6 7 7-6 1-7 8-1-7-7-8 6-1 7-7Z"/>
    </svg>
  )
}
