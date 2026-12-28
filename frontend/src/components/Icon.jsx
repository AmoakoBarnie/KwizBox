import './Icon.css'

// All artwork ships with the app shell. No font, network fetch or emoji
// support is required, including the first time a saved pack is reopened.
const star = 'M12 1.7l3.2 6.7 7.3 1-5.3 5.2 1.3 7.3L12 18.4l-6.5 3.5 1.3-7.3-5.3-5.2 7.3-1z'
const speaker = <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
const calendar = <>
  <rect x="2" y="4" width="20" height="18" rx="4" fill="#fff3d7"/>
  <path fill="#ef7853" d="M2 10V8a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v2z"/>
  <path stroke="#623e3d" d="M7 2v4m10-4v4"/>
</>
const books = <>
  <path fill="#68bffd" d="M2 5q5-2 10 1v15q-5-3-10-1z"/>
  <path fill="#caeeff" d="M22 5q-5-2-10 1v15q5-3 10-1z"/>
  <path stroke="#26679a" strokeWidth="1.4" d="M5 9l4 .6M5 13l4 .6m6-4 4-.6m-4 4.6 4-.6"/>
</>
const gem = <>
  <path fill="#7ddfff" d="M6 3h12l5 7-11 12L1 10z"/>
  <path fill="#5595ed" d="M1 10h6l5 12zm22 0h-6l-5 12z"/>
  <path fill="#d9fbff" d="M6 3h6l-5 7H1zm6 0h6l-1 7z"/>
  <path fill="#adeefe" d="M7 10l5-7 5 7z"/>
</>
const trophy = <>
  <path stroke="#ef9520" strokeWidth="2.6" d="M7 5H2c0 5 1 7 6 7m9-7h5c0 5-1 7-6 7m-4 2v5"/>
  <path fill="#ffcc4e" d="M5 2h14v5q0 9-7 9T5 7z"/>
  <path fill="#eb8c20" d="M18 2h1v5q0 9-7 9 5-3 6-14M7 19h10l1 3H6z"/>
  <path d={star} transform="translate(7.5 4) scale(.375)" fill="#a45912"/>
  <path stroke="#fff2b5" d="M7 4v3"/>
</>
const globe = <>
  <circle cx="12" cy="12" r="10.5" fill="#5cb9fc"/>
  <g stroke="#113f76" strokeWidth="1.45">
    <ellipse cx="12" cy="12" rx="4.6" ry="9.7"/>
    <path d="M2.5 12h19M5 6q7 3 14 0M5 18q7-3 14 0"/>
  </g>
</>
const sun = <>
  <circle cx="12" cy="12" r="5.8" fill="#ffd04d"/>
  <path stroke="#f7a925" d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>
</>
const bulb = <>
  <path fill="#ffd557" d="M8 17c0-4-4-4-4-9a8 8 0 0 1 16 0c0 5-4 5-4 9z"/>
  <path stroke="#bd681b" d="M10 9l2 2 2-2m-2 2v5"/>
  <path stroke="currentColor" d="M9 19h6m-5 3h4"/>
</>

function medal(metal) {
  return <>
    <path fill="#fb755b" d="M3 1h6l5 9H8z"/>
    <path fill="#44bba3" d="M21 1h-6l-5 9h6z"/>
    <circle cx="12" cy="14.5" r="8.5" fill={metal}/>
    <circle cx="12" cy="14.5" r="6.4" stroke="#fff" strokeOpacity=".6" strokeWidth="1"/>
    <path d={star} transform="translate(6.6 9) scale(.45)" fill="#573714" fillOpacity=".8"/>
  </>
}

const artwork = {
  trophy, globe, gem, sun, bulb, books,
  gold: medal('#ffc845'), silver: medal('#c3d3e4'), bronze: medal('#ed9556'),
  star: <path d={star} fill="#ffcb41" stroke="#e99625" strokeWidth="1"/>,
  flame: <>
    <path fill="#f87336" d="M11 1c1 6-8 9-7 15a8.2 8.2 0 0 0 16-1c0-4-2-7-4-8 0 3-1 3-2 4 1-4 0-7-3-10z"/>
    <path fill="#ffdb63" d="M12 12c0 3-4 4-4 7a4 4 0 0 0 8 0q0-2-4-7"/>
  </>,
  bolt: <path fill="#ffd550" stroke="#e79017" strokeWidth="1" d="M14 1L3 14h7l-1 9L21 9h-8z"/>,
  coin: <>
    <circle cx="12" cy="12" r="11.3" fill="#ffcd41"/>
    <circle cx="12" cy="12" r="8.9" stroke="#d68415" strokeWidth="1.6"/>
    <path stroke="#824b12" strokeWidth="2.6" d="M9 7v10m6.6-10-6 5 6 5"/>
  </>,
  crown: <>
    <path fill="#ffc84b" d="M1 5l6 5 5-8 5 8 6-5-3 12H4z"/>
    <path stroke="#ed8b27" strokeWidth="3" d="M5 20h14"/>
    <path fill="#b6582d" d="M12 9l2 3-2 3-2-3z"/>
  </>,
  target: <>
    <circle cx="11" cy="13" r="10" fill="#fb7562"/>
    <circle cx="11" cy="13" r="6.3" stroke="#fff5e2" strokeWidth="2.5"/>
    <circle cx="11" cy="13" r="2" fill="#fff5e2"/>
    <path stroke="#173d56" d="M11 13L21 3"/><path fill="#4ed1c0" d="M16 8V4l4-4v4h4l-4 4z"/>
  </>,
  chart: <><rect x="2" y="13" width="5" height="9" rx="1.4" fill="#51cfa8"/><rect x="9.5" y="8" width="5" height="14" rx="1.4" fill="#65bcfc"/><rect x="17" y="2" width="5" height="20" rx="1.4" fill="#ffc554"/></>,
  calendar: <>{calendar}<path stroke="#08776b" strokeWidth="2.3" d="M8 15l3 3 5-5"/></>,
  month: <>{calendar}<path stroke="#316399" strokeWidth="2.6" strokeDasharray=".3 4.7" d="M7 13.5h11M7 18h11"/></>,
  notes: <>
    <rect x="4" y="3" width="16" height="20" rx="3" fill="#96cffa"/>
    <rect x="8" y="1" width="8" height="5" rx="2" fill="#457aa2"/>
    <path stroke="#1e527d" d="M8 10h8m-8 4h8m-8 4h4"/>
  </>,
  cap: <>
    <path fill="#4586d9" d="M5 11v6q7 6 14 0v-6z"/>
    <path fill="#94ceff" d="M.5 9L12 3l11.5 6L12 15z"/>
    <path stroke="#f4b83c" d="M12 9l10 1v7"/>
  </>,
  school: <>
    <path fill="#ffe4a7" d="M3 9h18v12H3z"/>
    <path fill="#ec8251" d="M1 10L12 2l11 8z"/>
    <path stroke="#72412c" strokeWidth="2.5" d="M6 13v4m6-4v4m6-4v4M2 21h20"/>
  </>,
  plant: <>
    <path fill="#66dcb3" d="M12 13Q12 2 23 2q0 11-11 11"/>
    <path fill="#28aa7f" d="M12 17Q12 6 1 6q0 11 11 11"/>
    <path stroke="#129667" d="M12 11v11"/>
  </>,
  science: <>
    <path stroke="currentColor" d="M8 2h8m-6 0v7L3 20q-1 2 2 2h14q3 0 2-2L14 9V2"/>
    <path fill="#4aced4" d="M9 13q3 3 6 0l4.2 7H4.8z"/>
  </>,
  laptop: <><rect x="3" y="3" width="18" height="14" rx="2" fill="#72c1f9"/><path stroke="#1b4977" d="M10 7l-3 3 3 3m4-6 3 3-3 3"/><path stroke="currentColor" strokeWidth="3" d="M2 20h20"/></>,
  math: <g stroke="currentColor"><path d="M3 7h8M7 3v8M14 7h7m-17 8 6 6m-6 0 6-6m4-3h7m-7 5h7"/></g>,
  palette: <>
    <path fill="#f7cca3" d="M12 1C-1 1-4 19 9 23q6 1 4-4c-1-4 10 0 10-8Q23 1 12 1"/>
    <circle cx="6" cy="12" r="2" fill="#218973"/><circle cx="9" cy="7" r="2" fill="#e76958"/><circle cx="15" cy="6" r="2" fill="#7261c1"/><circle cx="19" cy="11" r="2" fill="#1178c7"/>
  </>,
  ball: <><circle cx="12" cy="12" r="11" fill="#b2ebdb"/><path fill="#116854" d="M12 6l6 4-2 7H8l-2-7z"/><path stroke="#116854" d="M12 7V2m4 15 2 3M8 17l-2 3m0-10L2 9m16 1 4-1"/></>,
  compass: <><circle cx="12" cy="12" r="10" stroke="currentColor"/><path fill="#f68667" d="M18 6l-3.5 8.5-8.5 3.5 3.5-8.5z"/><circle cx="12" cy="12" r="1.5" fill="white"/></>,
  pen: <path stroke="currentColor" d="M3 21l2-6L18 2l4 4L9 19zM15 5l4 4M4 20l3-3"/>,
  tools: <path stroke="currentColor" d="M13 11l-10 9 2 2 10-9A7 7 0 0 0 22 5l-5 5-3-3 5-5a7 7 0 0 0-6 9zM3 3l6 6m6 6 6 6"/>,
  people: <g stroke="currentColor"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2q0-5 7-5t7 5v2M16 4a3.5 3.5 0 0 1 0 7m2 4q4 0 4 5"/></g>,
  chat: <path stroke="currentColor" d="M6 18l-3 4V6q0-3 3-3h12q3 0 3 3v9q0 3-3 3zM8 9h8m-8 4h5"/>,
  france: <><path fill="#3961b9" d="M1 4h8v16H1z"/><path fill="white" d="M9 4h6v16H9z"/><path fill="#ef5260" d="M15 4h8v16h-8z"/></>,
  ghana: <><path fill="#ea3e4d" d="M0 4h24v6H0z"/><path fill="#ffcf38" d="M0 9h24v6H0z"/><path fill="#20af77" d="M0 15h24v5H0z"/><path d={star} transform="translate(8.4 8.4) scale(.3)" fill="#10241f"/></>,
  waves: <path stroke="#46b9ea" strokeWidth="2.5" d="M2 8q2-3 5 0t5 0 5 0 5 0M2 13q2-3 5 0t5 0 5 0 5 0M2 18q2-3 5 0t5 0 5 0 5 0"/>,
  sunset: <><path fill="#fc8554" d="M3 15a9 9 0 0 1 18 0z"/><path stroke="#fbbc50" d="M2 16h20M6 20h12"/></>,
  mono: <><circle stroke="currentColor" cx="12" cy="12" r="9.5"/><path fill="currentColor" d="M12 3a9 9 0 0 1 0 18z"/></>,
  lock: <g stroke="currentColor"><rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/></g>,
  shield: <path stroke="currentColor" d="M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8.5 11l2.5 2.5 4.5-5"/>,
  settings: <g stroke="currentColor"><circle cx="12" cy="12" r="3.3"/><path d="M10 2h4l.6 2.3 2 .9 2.2-1.1 2.4 3.4-1.6 1.8.5 2.2 2 1.1-1 4.1-2.5-.1-1.5 1.6.3 2.4-3.8 1.5-1.6-1.9-2.1-.1-1.5 1.8-3.8-1.8.6-2.4-1.2-1.9-2.2-.5V11l2.2-.7.8-2.1-1.2-2 3-2.8 2.2 1z"/></g>,
  sound: <>{speaker}<path stroke="currentColor" d="M16 9q2 3 0 6m3-10q6 7 0 14"/></>,
  mute: <>{speaker}<path stroke="currentColor" d="M16 9l6 6m0-6-6 6"/></>,
  moon: <path fill="#acedff" d="M19 19A10.5 10.5 0 0 1 8 1a11 11 0 0 0 14 14z"/>,
  headphones: <g stroke="currentColor"><path d="M3 14v-2a9 9 0 1 1 18 0v2"/><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/></g>,
  pause: <path fill="currentColor" d="M5 3h5v18H5zm9 0h5v18h-5z"/>,
  play: <path fill="currentColor" d="M6 4q0-2 2-1l13 8q2 1 0 2L8 21q-2 1-2-1z"/>,
  controller: <path stroke="currentColor" d="M8 6h8q4 0 5 5l1 6q0 5-6-1H8q-6 6-6 1l1-6q1-5 5-5zm-2 5h4m-2-2v4m7-1h.1m2-2h.1"/>,
  check: <path stroke="currentColor" strokeWidth="2.6" d="M4 12l5 5L20 6"/>,
  close: <path stroke="currentColor" d="M6 6l12 12M6 18 18 6"/>,
  correct: <><circle fill="#30bf8b" cx="12" cy="12" r="11"/><path stroke="white" strokeWidth="2.5" d="M6.5 12l4 4 7-8"/></>,
  wrong: <><circle fill="#dc5262" cx="12" cy="12" r="11"/><path stroke="white" strokeWidth="2.5" d="M8 8l8 8m-8 0 8-8"/></>,
  online: <circle fill="#35ce93" cx="12" cy="12" r="7"/>,
  alert: <><path fill="#ffca52" d="M10 4q2-4 4 0l9 15q1 2-2 2H3q-3 0-2-2z"/><path stroke="#59370c" d="M12 9v4m0 4v.2"/></>,
  refresh: <path stroke="currentColor" d="M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6m6 5a9 9 0 0 1-16 4l-2-3m0 6v-6h6"/>,
  shop: <path stroke="currentColor" d="M5 8h14l2 14H3zM8 11V6a4 4 0 0 1 8 0v5"/>,
  time: <g stroke="currentColor"><circle cx="12" cy="13" r="8.5"/><path d="M10 1h4m-2 4V2m0 6v5l3 2m4-9 1-1"/></g>,
  offline: <path stroke="currentColor" d="M3 3l18 18M2 9q2-2 4-2m4-2q7-1 12 4M5 13q3-3 6-2m5 0 3 2M8 17q4-3 8 0m-4 3h.1"/>,
  duel: <path stroke="currentColor" d="M3 3l4 1 14 17m0-18-4 1-6 7M3 21l7-8m-7 1 7 7m4 0 7-7"/>,
  finish: <path stroke="currentColor" d="M5 22V3m0 1q4-3 8-1t8 0v10q-4 2-8 0t-8 1"/>,
  link: <path stroke="currentColor" d="M8 10l-4 4a4.2 4.2 0 0 0 6 6l4-4m2-2 4-4a4.2 4.2 0 0 0-6-6l-4 4m-2 8 8-8"/>,
  copy: <g stroke="currentColor"><rect x="8" y="8" width="13" height="14" rx="2"/><path d="M15 5V2H3v13h2"/></g>,
  download: <path stroke="currentColor" d="M12 2v13m-6-6 6 6 6-6M3 16v5h18v-5"/>,
  share: <g stroke="currentColor"><circle cx="5" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8 10.5l7-4m-7 7 7 4"/></g>,
  picture: <g stroke="currentColor"><rect x="2" y="3" width="20" height="18" rx="3"/><circle cx="8" cy="9" r="2"/><path d="M3 18l5-4 4 3 5-7 5 7"/></g>,
  cookie: <path stroke="currentColor" d="M13 2a5 5 0 0 0 5 6q0 4 4 5A10 10 0 1 1 13 2zM8 8h.2M7 14h.2m5 3h.2m1-5h.2"/>,
}

export function Icon({ name, label }) {
  return (
    <svg className="kw-icon" viewBox="0 0 24 24" width="1.16em" height="1.16em"
      fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      focusable="false">
      {artwork[name]}
    </svg>
  )
}

// API icon strings are kept for older clients. Render from stable level
// numbers and league names so a previous server cannot reintroduce glyphs.
const levels = ['plant', 'star', 'target', 'books', 'bulb', 'science', 'trophy', 'bolt', 'gem', 'crown']
const leagues = { Bronze: 'bronze', Silver: 'silver', Gold: 'gold', Platinum: 'trophy', Diamond: 'gem' }

export function LevelIcon({ level }) {
  return <Icon name={levels[level - 1] || 'star'} />
}

export function LeagueIcon({ league }) {
  return <Icon name={leagues[league] || 'gold'} />
}
