import { useId } from 'react'

// Keep these short illustrations local so they work in a downloaded pack.
function Gravity() {
  const id = useId()
  return (
    <svg className="practice-figure" viewBox="0 0 340 122" role="img"
      aria-label="Gravity pulls a ball towards the centre of the Earth.">
      <defs>
        <radialGradient id={id + '-ocean'} cx=".48" cy=".1" r=".94">
          <stop stopColor="#39d7f2"/><stop offset=".54" stopColor="#238be0"/><stop offset=".95" stopColor="#0847a8"/>
        </radialGradient>
        <radialGradient id={id + '-ball'} cx=".31" cy=".23" r=".9">
          <stop stopColor="#fff8a6"/><stop offset=".48" stopColor="#ffbe39"/><stop offset="1" stopColor="#ef6e36"/>
        </radialGradient>
        <clipPath id={id + '-globe'}><circle cx="170" cy="265" r="178"/></clipPath>
      </defs>
      <g fill="white">
        {[[27,78],[227,14],[313,51],[118,47],[82,65],[278,84],[51,21],[276,28]].map(([x,y]) =>
          <path key={x} transform={`translate(${x} ${y})`} opacity=".74"
            d="M0-5Q1-1 4 0Q1 1 0 5Q-1 1-4 0Q-1-1 0-5"/>)}
      </g>
      <circle cx="170" cy="265" r="188" fill="#66e7fc" opacity=".15"/>
      <circle cx="170" cy="265" r="182" fill="#89edff" opacity=".35"/>
      <circle cx="170" cy="265" r="178" fill={`url(#${id}-ocean)`} stroke="#c0ffff" strokeWidth="2"/>
      <g clipPath={`url(#${id}-globe)`}>
        <path d="M68 104l13 6 21-4 16 1 11 8-10 5 16 6-2 10-25 15-42-15zM196 91l-16 7 7 7 24 1 7 6 21 4 3 11 27 6 14-24-31-27-46-2Z" fill="#41d5a4"/>
        <path d="M166 100l20 3m-32 17 28-2 9 3m-78-12 9-3 24-4m71 12 13 6"
          fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" opacity=".78"/>
      </g>
      <circle cx="170" cy="23" r="15" fill={`url(#${id}-ball)`} stroke="#ffd878" strokeWidth="1.5"/>
      <path d="M162 20q2-5 8-6" stroke="#fff6c6" strokeWidth="3" fill="none" strokeLinecap="round"/>
      <path className="practice-arrow" d="M170 45V72m-8-8 8 9 8-9" fill="none"
        stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
      <text x="193" y="62" fill="currentColor">Gravity</text>
      <text x="100" y="28" fill="white">Ball</text>
      <path d="M132 23h16" stroke="white"/>
    </svg>
  )
}

function WaterState({ state, x }) {
  // Model the same number of particles in each state. Spacing is illustrative.
  const points = {
    Solid: [[-24,10],[0,10],[24,10],[-24,34],[0,34],[24,34],[-24,58],[0,58],[24,58]],
    Liquid: [[-24,34],[-7,33],[12,31],[27,33],[-34,51],[-18,58],[-2,50],[14,58],[31,53]],
    Gas: [[-47,10],[-16,20],[11,9],[39,13],[8,36],[-46,37],[-27,55],[33,47],[2,62]],
  }
  return (
    <g transform={`translate(${x} 7)`}>
      {points[state].map(([cx, cy], i) =>
        <circle key={i} cx={cx} cy={cy} r="6" fill="currentColor" stroke="white" strokeWidth="1.3"/>)}
      <text x="0" y="93" textAnchor="middle" fill="white">{state}</text>
    </g>
  )
}

export default function PracticeDiagram({ visual }) {
  if (visual.kind === 'gravity') return <Gravity />
  const { parts, total, from, to } = visual
  if (visual.kind === 'fraction') {
    const width = 296 / total
    return (
      <svg className="practice-figure" viewBox="0 0 340 90" role="img"
        aria-label={`${parts} of ${total} equal parts shaded`}>
        {Array.from({ length: total }, (_, i) =>
          <rect key={i} x={23 + i * width} y="14" width={width - 3} height="34" rx="4"
            fill={i < parts ? 'currentColor' : 'none'} stroke="white" strokeWidth="1.5" />)}
        <text x="170" y="74" fill="white" textAnchor="middle">{parts} of {total} equal parts</text>
      </svg>
    )
  }
  return (
    <svg className="practice-figure" viewBox="0 0 340 112" role="img"
      aria-label={`Water changes from ${from.toLowerCase()} to ${to.toLowerCase()}.`}>
      <WaterState state={from} x={78} />
      <path className="practice-arrow" d="M150 44h38m-9-9 9 9-9 9" fill="none"
        stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <WaterState state={to} x={262} />
    </svg>
  )
}
