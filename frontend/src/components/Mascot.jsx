import { isSeniorClass } from '../classLevels.js'
import { lazy, Suspense, useSyncExternalStore } from 'react'
import MascotBoundary from './MascotBoundary.jsx'

import { supportsModelDecoder } from '../webglSupport.js'

// Meshopt initializes WebAssembly on import. Reserve the layout on older
// WebViews that disallow decoding, before loading the renderer itself.
const Mascot3D = lazy(async () => {
  if (import.meta.env.MODE === 'android' || await supportsModelDecoder()) return import('./Mascot3D.jsx')
  return { default: ({ size }) => (
    <div aria-hidden="true" data-mascot-unavailable="decoder" style={{ width: size, height: size }} />
  ) }
})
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
  avatar, type, fill,
}) {
  const still = useStillMascots()
  const stage = type === 'shs' || isSeniorClass(classLevel) ? 'shs' : 'youth'
  const model = (gender || avatar?.gender) === 'female' ? 'female' : 'male'
  const space = <div aria-hidden="true" style={{ width: size, height: size }} />
  return (
    <MascotBoundary key={stage + model} fallback={space}>
      <Suspense fallback={space}>
        <Mascot3D type={stage} gender={model} size={size} fill={fill}
          state={state} walk={walk} still={still} />
      </Suspense>
    </MascotBoundary>
  )
}
