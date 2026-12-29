// Deterministic pieces make one short burst. No timers or frame loop.
const pieces = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37 % 100) + '%',
  animationDelay: (i * 73 % 460) + 'ms',
  animationDuration: (1300 + (i * 139 % 630)) + 'ms',
  '--drift': ((i % 2 ? 1 : -1) * (24 + i * 13 % 80)) + 'px',
  '--size': (10 + i * 17 % 13) + 'px',
}))

const sparks = {
  classic: <path d="m12 0 3.5 7.7L24 9l-6 6 1.4 8.6L12 19l-7.4 4.6L6 15 0 9l8.5-1.3Z"/>,
  mono: <path d="M12 1v22M2 6l20 12M2 18 22 6M8 4l4 3 4-3M8 20l4-3 4 3M3 11l5-1-1-5m14 8-5 1 1 5"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>,
  ocean: <>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.7" fillOpacity=".28"/>
    <path d="M6 11q0-4 5-5" stroke="#fff" fill="none" strokeWidth="2.4" strokeLinecap="round"/>
  </>,
  sunset: <path d="M22 1Q25 21 2 23 0 4 22 1Z"/>,
  royal: <><path d="M0 8 5 2H19L24 8 12 23Z"/><path d="M0 8h24L12 23Zm6 0 6-6 6 6" fill="#fff" opacity=".45"/></>,
  neon: <path d="M10 0h11l-7 9h8L5 24l4-11H2Z"/>,
}

export default function Confetti({ theme }) {
  return (
    <div className="result-confetti" data-burst={theme} aria-hidden="true">
      {pieces.map((style, i) => (
        <svg key={i} style={style} viewBox="0 0 24 24" fill="currentColor" focusable="false">
          {sparks[theme]}
        </svg>
      ))}
    </div>
  )
}
