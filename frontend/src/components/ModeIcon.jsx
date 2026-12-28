function Sword({ mirrored = false }) {
  return (
    <g transform={mirrored ? 'translate(80 0) scale(-1 1)' : undefined}>
      <path fill="#f7ffff" d="m10 8 15 5 35 38-9 9-38-36Z" />
      <path stroke="none" fill="#93ceff" d="m12 11 42 44-3 3-37-35Z" />
      <path stroke="#fffbdf" strokeWidth="2" d="m24 19 16 17" />
      <path strokeWidth="10" d="m56 56 12 12" />
      <path strokeWidth="6" stroke={mirrored ? '#4796fd' : '#f55740'} d="m56 56 12 12" />
      <path fill="#ffd143" d="M44 63q0-12 19-19l3 6q-12 4-16 16Z" />
      <circle cx="68" cy="68" r="5" fill="#ffa12b" />
    </g>
  )
}

const artwork = {
  duel: <>
    <Sword />
    <Sword mirrored />
    <path fill="#fffadb" stroke="none" d="m40 3 3 11-3 7-3-7zM4 41l16-2-7 6zm72 0-16-2 7 6z"/>
  </>,
  offline: <>
    <path fill="#c1e5ff" d="M24 61a19 19 0 0 1-3-38 21 21 0 0 1 41 5 17 17 0 0 1-4 33Z"/>
    <path fill="#fff" stroke="none" d="M24 54a15 15 0 1 1 0-30 18 18 0 0 1 36 6 12 12 0 0 1 0 24Z" />
    <path stroke="#8ad0ff" strokeWidth="4" d="M17 40a11 11 0 0 1 9-9" />
    <g className="mode-download">
      <path fill="#ffd151" d="M33 31h14v16h9q4 0 1 4L43 66q-3 3-6 0L23 51q-3-4 1-4h9z" />
      <path stroke="#fff6ad" strokeWidth="3" d="M38 37v12"/>
    </g>
    <path d="M24 74h32" strokeWidth="4" />
  </>,
  daily: <g transform="rotate(-7 40 40)">
    <rect x="10" y="15" width="60" height="57" rx="10" fill="#ffad50" />
    <rect x="10" y="12" width="60" height="55" rx="10" fill="#fffaf0" />
    <path fill="#ff6759" d="M10 30v-8q0-10 10-10h40q10 0 10 10v8Z" />
    <path d="M25 7v12M55 7v12" strokeWidth="9"/>
    <path d="M25 7v12M55 7v12" strokeWidth="4" stroke="#e2f8ff"/>
    <path className="mode-star" fill="#ffcd2a" stroke="#d5841d" strokeWidth="2.5"
      d="m40 35 4.8 8.2 9.4 1.7-6.7 7 .9 9-8.4-4.2-8.4 4.2.9-9-6.7-7 9.4-1.7Z"/>
  </g>,
  free: <g transform="rotate(-10 40 40)">
    <path fill="#a4a8ff" d="M4 56 9 30q3-17 21-13 9 3 20 0 18-4 21 13l5 26c2 14-10 19-18 9l-8-10H30l-8 10C14 75 2 70 4 56Z"/>
    <path fill="#f7fbff" d="M4 51 9 26q3-17 21-13 10 3 20 0 18-4 21 13l5 25c2 14-10 19-18 9l-8-10H30l-8 10C14 70 2 65 4 51Z"/>
    <path d="M17 32h16m-8-8v16" strokeWidth="7"/>
    <circle cx="52" cy="35" r="5.4" fill="#fc6a73" /><circle cx="61" cy="25" r="5" fill="#ffc632"/>
    <path d="M37 44h6" strokeWidth="3"/>
  </g>,
}

export default function ModeIcon({ mode }) {
  return (
    <svg className="mode-icon" aria-hidden="true" width="64" height="64" viewBox="0 0 80 80"
      fill="none" stroke="#152747" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      {artwork[mode]}
    </svg>
  )
}
