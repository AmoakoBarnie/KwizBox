import Campus from './Campus.jsx'
import { getOfflinePrefs } from '../offlinePractice.js'
import './TopicTrail.css'

// The same five-stop window is used in the free shop preview and the real journey.
// Individual topic states, mastery and quiz access always come from My Learning.
const heights = {
  classic: [74, 43, 66, 43, 74],
  mono: [80, 57, 44, 67, 46],
  ocean: [73, 42, 68, 46, 73],
  sunset: [43, 69, 55, 41, 64],
  royal: [70, 45, 67, 45, 70],
  neon: [67, 40, 67, 40, 67],
}

function track(points, straight) {
  return points.map(({ x, y }, i) => {
    if (!i) return `M${x} ${y}`
    if (straight) return `L${x} ${y}`
    const last = points[i - 1]
    const mid = (last.x + x) / 2
    return `C${mid} ${last.y} ${mid} ${y} ${x} ${y}`
  }).join(' ')
}

export default function TopicTrail({ theme, total, completed, selected, onPick, topics }) {
  const count = Math.min(5, total)
  const first = Math.max(0, Math.min(total - count, selected - 2))
  const stops = Array.from({ length: count }, (_, i) => ({
    n: i + first,
    x: 178 + (i - (count - 1) / 2) * 69,
    y: heights[theme][Math.floor((5 - count) / 2) + i],
  }))
  const angular = theme === 'neon' || theme === 'mono'
  const route = track(stops, angular)
  const progress = track(stops.filter(s => s.n <= completed), angular)
  const still = getOfflinePrefs().lowData || navigator.connection?.saveData
  return (
    <div className="topic-trail" data-trail={theme} data-still={still || undefined}
      role={onPick ? 'group' : 'img'} aria-label={onPick ? 'Choose a topic on the trail' : 'Sample trail, two topics mastered out of five'}>
      <Campus preview={theme} />
      <svg className="trail-route" viewBox="0 0 356 128" aria-hidden="true" preserveAspectRatio="none">
        <path className="trail-shadow" d={route} />
        <path className="trail-dots" d={route} />
        {progress && <path className="trail-filled" d={progress} />}
      </svg>
      {stops.map(({ x, y, n }) => {
        const done = n < completed
        const chosen = n === selected
        const style = { left: `${x / 356 * 100}%`, top: `${y / 128 * 100}%` }
        const marker = (
          <span className="trail-stone" data-complete={done || undefined} data-picked={chosen || undefined} aria-hidden="true">
            {done ? <svg viewBox="0 0 20 20"><path d="M3 10l5 5 9-10" fill="none" stroke="currentColor"
              strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg> : n + 1}
          </span>
        )
        return onPick ? (
          <button type="button" key={n} className="trail-stop" style={style} aria-pressed={chosen}
            aria-label={`Topic ${n + 1} of ${total}, ${topics[n].topic}, ${topics[n].status}`}
            onClick={() => onPick(n)}>{marker}</button>
        ) : <span key={n} className="trail-stop" style={style}>{marker}</span>
      })}
    </div>
  )
}
