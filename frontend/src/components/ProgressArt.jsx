import { Icon } from './Icon.jsx'

// These small illustrations use the same dark keyline as the theme emblems.
const awards = {
  star: <>
    <path fill="#e38727" d="M32 5 41 21 60 24 47 38 49 57 32 49 15 57 17 38 4 24 23 21Z" />
    <path fill="#ffdb40" d="M32 3 41 19 60 22 46 36 49 54 32 45 15 54 18 36 4 22 23 19Z" />
    <path fill="#ffab18" stroke="none" d="m32 8 7 13-7 10 23-7-11 11-12-4 14 19-14-7V31L18 50l2-15 12-4-23-7 16-3Z" />
    <path d="m12 24 13-2 7-13" stroke="#fffddd" strokeWidth="3.6" />
    <path d="M30 34q2 3 5 0" strokeWidth="2.6" />
    <path d="M25 28v2m14-2v2" strokeWidth="3.8" />
  </>,
  target: <>
    <circle cx="28" cy="37" r="24" fill="#a83252" />
    <circle cx="28" cy="34" r="24" fill="#ff635a" />
    <circle cx="28" cy="34" r="17" fill="#fffbea" stroke="#cb2842" strokeWidth="2" />
    <circle cx="28" cy="34" r="10" fill="#fa494b" stroke="none" />
    <circle cx="28" cy="34" r="4" fill="#ffdfa0" stroke="none" />
    <path d="M8 31q2-11 13-16" stroke="#ffcec7" />
    <path d="m28 34 24-23" strokeWidth="7" />
    <path d="m28 34 24-23" stroke="#ffe594" strokeWidth="3" />
    <path fill="#19ddb7" d="m41 14 13-12v9l8 1-12 12-9-1Z" />
    <path stroke="#126678" strokeWidth="2.2" d="m42 22 12-11" />
  </>,
  flame: <>
    <path fill="#ff5534" d="M30 3c11 4 15 15 13 25q6-3 6-12c20 24 4 44-17 44C11 60-2 40 16 20q-1 8 4 10C19 18 33 16 30 3Z" />
    <path fill="#ffad19" stroke="none" d="M34 15c1 12-15 15-8 26q-9-1-10-9-8 19 14 25 21 0 19-23-5 8-10 7c6-11 0-20-5-26Z" />
    <path fill="#fffbbd" stroke="none" d="M33 33c1 9-10 9-8 18q2 7 9 6 10-3 5-13-1 4-4 4 3-9-2-15Z" />
    <path d="M34 11q2 8-5 13M13 36v4" stroke="#fff6bc" />
  </>,
}

export function StatArt({ name }) {
  return (
    <svg aria-hidden="true" className="stat-art" viewBox="0 0 64 64" fill="none" stroke="#192446"
      strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
      {awards[name]}
      <path className="stat-glint" fill="#fffce3" strokeWidth="1.2"
        d="M10 4q0 6 6 7-6 1-6 7-1-6-6-7 5-1 6-7Zm43 37q0 5 5 6-5 1-5 6-1-5-5-6 4-1 5-6Z" />
    </svg>
  )
}

// Decorative only. The 3D model remains the live account avatar.
export function MascotStage() {
  return (
    <svg className="mascot-stage" viewBox="0 0 130 130" aria-hidden="true" fill="none"
      stroke="currentColor" strokeLinecap="round">
      <circle cx="65" cy="63" r="43" fill="#061338" fillOpacity=".34" strokeOpacity=".55" />
      <circle cx="65" cy="63" r="39" strokeWidth="2" strokeDasharray="54 9 6 10" />
      <path fill="#092342" strokeWidth="1.6" d="M27 114v5a38 7 0 1 0 76 0v-5Z" />
      <ellipse cx="65" cy="114" rx="38" ry="7" fill="currentColor" fillOpacity=".52" strokeWidth="2" />
      <ellipse cx="65" cy="114" rx="24" ry="3.4" fill="#08132b" fillOpacity=".62" stroke="none" />
      <g className="stage-glints" fill="#fffbd2">
        <path d="M30 28q1 9 8 10-7 1-8 10-1-9-8-10 7-1 8-10ZM98 73q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8Z" />
        <circle cx="35" cy="87" r="2.3" /><circle cx="92" cy="29" r="2.5" />
      </g>
    </svg>
  )
}

export function BadgeMedal({ badge, earned }) {
  return (
    <span className="badge-medal" data-earned={earned} role="img" aria-label={earned ? 'Earned' : 'Locked'}>
      <svg viewBox="0 0 120 128" aria-hidden="true" stroke="#1c2041" strokeWidth="3.6" strokeLinejoin="round" fill="none">
        <path fill="var(--medal-ribbon)" d="m31 70-17 52 22-7 14 11 10-49 10 49 14-11 22 7-17-52Z" />
        <path stroke="#fff7c8" strokeWidth="3" d="m27 111 11-34m55 34L82 77" />
        <circle cx="60" cy="56" r="48" fill="#a8562c" />
        <circle cx="60" cy="51" r="48" fill="#ffc53d" />
        <path fill="#fff497" stroke="none" d="M15 49A45 45 0 0 1 92 19L52 87ZM103 40q8 32-30 52Z" />
        <path stroke="#fffce4" strokeWidth="4" strokeLinecap="round" d="M22 41Q27 19 53 12m35 67 3-4" />
        <circle cx="60" cy="51" r="35" fill="#cf752a" stroke="#924820" strokeWidth="2" />
        <circle cx="60" cy="54" r="32" fill="var(--medal-face)" stroke="#fff9bd" strokeWidth="2.5" />
        <path d="m17 57 5-5 5 5-5 5Zm76 0 5-5 5 5-5 5Z" fill="var(--medal-ribbon)" strokeWidth="2" />
        {earned && <path className="medal-glint" d="M93 5q0 14 12 15-12 1-12 15-2-14-13-15Q91 19 93 5ZM17 69q1 10 9 11-8 1-9 11-1-10-9-11 8-1 9-11Z" fill="#fffde8" strokeWidth="2" />}
      </svg>
      {earned && awards[badge.icon]
        ? <StatArt name={badge.icon} />
        : <Icon name={earned ? badge.icon : 'lock'} />}
    </span>
  )
}
