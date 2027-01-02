import { isSeniorClass } from '../classLevels.js'
import { lazy, Suspense, useSyncExternalStore } from 'react'
import MascotBoundary from './MascotBoundary.jsx'

const Mascot3D = lazy(() => import('./Mascot3D.jsx'))
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
function subscribe(listener) {
  motion.addEventListener('change', listener)
  return () => motion.removeEventListener('change', listener)
}

export function useStillMascots() {
  return useSyncExternalStore(subscribe, () => motion.matches)
}

// Reserve the same space during loading and on asset errors. A broken model
// must never replace the rest of the screen or change a future visit.
export default function Mascot({
  state = 'thinking', size = 120, gender, classLevel, walk,
  avatar, type, fill, turn = 0, paused = false,
}) {
  const still = useStillMascots()
  const stage = type === 'shs' || isSeniorClass(classLevel) ? 'shs' : 'youth'
  const model = (gender || avatar?.gender) === 'female' ? 'female' : 'male'
  const space = <div aria-hidden="true" style={{ width: size, height: size }} />
  return (
    <MascotBoundary key={stage + model} fallback={space}>
      <Suspense fallback={space}>
        <Mascot3D type={stage} gender={model} size={size} fill={fill}
          state={state} walk={walk} still={still} freeze={paused} avatar={avatar} turn={turn} />
      </Suspense>
    </MascotBoundary>
  )
}
