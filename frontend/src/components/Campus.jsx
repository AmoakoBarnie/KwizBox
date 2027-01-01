import { useAuth } from '../auth.jsx'
import { accountTheme, knownTheme } from '../rewards.js'
import { themeScenes } from './ThemeScenes.jsx'

// The same skyline sits behind the walkers and the smaller play screens.
// All colours come from the active palette. No network assets or animation loop.
function Palm({ x, y, size = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size} ${Math.abs(size)})`}>
      <path fill="var(--palm)" d="M-10 113Q7 56-1 0L3-2Q14 56 2 114Z" />
      <g fill="var(--frond)">
        <path d="M0 1Q-47-24-59 28L-39 10l-1-6 5 3 16-7-2 4Z" />
        <path d="M0 1Q-11-39-48-27l16 7 4-3 1 5Z" />
        <path d="M0 1Q14-37 41-29L28-21l-6-2 2 4Z" />
        <path d="M0 1Q36-19 57 15L36 6l-6-6-1 4Z" />
        <path d="M-3 1Q27-2 28 39L17 24l1-6-5 1Z" />
        <path d="M1 1Q-24-5-33 42l13-18 1-8 3 3Z" />
      </g>
    </g>
  )
}

function School() {
  return (
    <g transform="translate(8 127)">
      <path stroke="#dfdbb7" strokeWidth="2" d="M64-22V2"/>
      <g className="campus-flag">
        <path fill="#ffd548" d="M65-22h24v15H65z"/>
        <path fill="#ec4345" d="M65-22h24v5H65z"/>
        <path fill="#119567" d="M65-12h24v5H65z"/>
        <path fill="#142033" d="m77-17.5.75 2.15 2.3.05-1.8 1.4.65 2.2-1.9-1.3-1.9 1.3.65-2.2-1.8-1.4 2.3-.05Z"/>
      </g>
      <path fill="var(--school-wall)" d="M0 34h145v44H0z"/>
      <path fill="var(--school-roof)" d="M-9 36 5 18h125l23 18z"/>
      <path stroke="var(--school-trim)" strokeWidth="4" d="M0 38h145M0 59h145"/>
      {[4, 18, 32, 91, 105, 119, 133].map(x => (
        <path key={x} fill="var(--school-window)" d={`M${x} 45h8v10h-8z m0 19h8v10h-8z`} />
      ))}
      <path fill="var(--school-front)" d="M44 20 64 1l21 19v58H44z"/>
      <path d="M40 24 64 1l25 23" fill="none" stroke="var(--school-roof)" strokeWidth="6" strokeLinejoin="round" />
      <circle cx="64" cy="26" r="9.5" fill="#fff1bd"/>
      <path d="M64 20v6l4 2" stroke="#38506a" strokeWidth="2" strokeLinecap="round" fill="none"/>
      <path fill="var(--school-trim)" d="M56 78V56a8 8 0 0 1 16 0v22Z"/>
    </g>
  )
}

export default function Campus({ compact = false, preview }) {
  const { user } = useAuth()
  const scene = preview ? knownTheme(preview) : accountTheme(user)
  const Landscape = themeScenes[scene]
  return (
    <span className="campus-view" data-scene={scene} aria-hidden="true">
      <span className="campus-stars" />
      {!Landscape && <span className="campus-sun" />}
      <svg className="campus-land" viewBox="0 0 480 270" fill="none">
        {Landscape ? <Landscape /> : <Schoolyard compact={compact} />}
      </svg>
    </span>
  )
}

function Schoolyard({ compact }) {
  return (
    <>
      <g fill="var(--cloud)">
        <path className="campus-cloud" d="M-16 77q5-12 22-11 13-23 34-7 19-6 26 9 21-1 26 9z"/>
        <path className="campus-cloud" d="M310 93q7-9 22-9 21-27 44-5 16-7 25 7 14-1 21 7Z"/>
        <path d="M125 109q7-8 21-8 15-21 31-1 15-1 25 9Z"/>
      </g>
      <path fill="var(--ridge)" d="M0 118Q46 100 105 139T237 130Q304 94 382 137Q428 110 480 104V225H0Z" />
      <path fill="var(--hill)" d="M0 156Q70 149 149 171T292 156Q354 123 404 153T480 132V237H0Z" />
      <Palm x={172} y={144} size={-.58} />
      {!compact && <>
        <School />
        <g transform="translate(100 114)">
          <path d="M0 0Q46 27 93 0" stroke="#fff3c6" strokeWidth="1.7" />
          <path fill="#f95856" d="M4 3l11 4-9 9Zm43 10 12-.8-5 12Z" />
          <path fill="#ffda50" d="M17 8l12 3-9 11Zm44 4 12-3-4 14Z" />
          <path fill="#24cd88" d="M31 12l12 1-7 11Zm44-4 12-5-2 13Z" />
        </g>
      </>}
      <Palm x={389} y={132} size={-.78} />
      <Palm x={446} y={91} size={1.12} />
      <path fill="var(--foliage)" d="M0 165q15-6 23 16 14-8 28 10 16-9 26 0 7-12 23-7 16-12 31 5 12-8 26 4 8-15 22-13 26-27 42 3 12-12 27 0 14-19 35-9 14-16 29-4 25-37 49-2 17-9 32 11 13-17 25-10 20-32 38-7 8-20 24-25v102H0Z"/>
      <path fill="var(--lawn)" d="M0 202q215-11 480-2v70H0Z"/>
      <path fill="var(--path)" d="M0 222q229-18 480-5v53H0Z"/>
      <path stroke="var(--path-light)" strokeWidth="3" strokeLinecap="round" d="M43 237h61m16-4h14m160-10h49m6 23h32m-175 6h68m131-26h24M5 246h46" />
      <path fill="var(--foliage)" d="M0 270v-46l18 19q0-13-4-18 18 12 18 24 11-18 33-17-13 6-13 17 20-5 36 21Zm480 0v-53l-18 24q-9-21-24-21 8 9 11 28-18-15-34-8 15 4 18 14-21-6-35 16Z"/>
    </>
  )
}
