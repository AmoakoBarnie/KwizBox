// A one-shot celebration. CSS composites the pieces without a React render loop.
const colours = ['#4fe1b4', '#ff9f90', '#ffd465', '#8ad5ff', '#fff']
const pieces = Array.from({ length: 32 }, (_, i) => ({
  left: (i * 37 % 100) + '%',
  backgroundColor: colours[i % colours.length],
  animationDelay: (i * 73 % 460) + 'ms',
  animationDuration: (1300 + (i * 139 % 630)) + 'ms',
  '--drift': ((i % 2 ? 1 : -1) * (24 + i * 13 % 80)) + 'px',
}))

export default function Confetti() {
  return (
    <div className="result-confetti" aria-hidden="true">
      {pieces.map((style, i) => <i key={i} style={style} />)}
    </div>
  )
}
