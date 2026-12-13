import { Canvas, useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { lazy, useLayoutEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { resolveClipName } from '../mascotClips.js'
import { supportsWebGL } from '../webglSupport.js'
import MascotBoundary from './MascotBoundary.jsx'
import './Mascot3D.css'

const SoftwareMascot = lazy(() => import('./SoftwareMascot.jsx'))
const MODEL_PATHS = {
  youth: {
    male: '/assets/mascots-v2/animated/youth_mascot.glb',
    female: '/assets/mascots-v2/animated/youth_female_mascot.glb',
  },
  shs: {
    male: '/assets/mascots-v2/animated/shs_mascot.glb',
    female: '/assets/mascots-v2/animated/shs_female_mascot.glb',
  },
}

// A viewport owns its skeleton, mixer and camera. The geometry and textures
// are shared by drei's loader cache, including when the renderer changes.
function createActor(model, fill) {
  const scene = cloneSkeleton(model.scene)
  const bounds = new THREE.Box3().setFromObject(scene)
  const height = bounds.max.y - bounds.min.y
  const pivot = new THREE.Group()
  scene.position.sub(bounds.getCenter(new THREE.Vector3()))
  pivot.add(scene)
  const camera = new THREE.PerspectiveCamera(35, 1, height / 100, height * 100)
  camera.position.z = height / (2 * fill * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
  camera.updateMatrixWorld()
  const mixer = new THREE.AnimationMixer(scene)
  return { pivot, camera, mixer }
}

// These aria-hidden mascots have no pointer interactions. Do not attach R3F's
// DOM event manager: its delayed renderer commit can otherwise connect to a
// cleared Canvas ref after a route or display-style change unmounts the canvas.
// Rendering and animation remain active; only unused hit testing is omitted.
const decorativeEvents = () => ({ enabled: false, priority: 0 })

function Model({ actor, still, facing, clip }) {
  useFrame((_, dt) => {
    if (!still) {
      actor.mixer.update(dt)
      actor.pivot.rotation.y = facing?.current ?? -Math.PI / 2
    }
  })
  return <primitive object={actor.pivot} name={clip} dispose={null} />
}

export default function Mascot3D({ type, gender, size, state, walking, facing, still, fill = 0.82 }) {
  // All four models use meshopt. Load only the requested model, without Draco.
  const model = useGLTF(MODEL_PATHS[type][gender], false, true)
  const actor = useMemo(() => createActor(model, fill), [model, fill])
  const [webgl, setWebgl] = useState(supportsWebGL)
  const wanted = walking ? 'walk' : state === 'thinking' ? 'idle' : state
  const clip = resolveClipName(model.animations.map(a => a.name), wanted)

  useLayoutEffect(() => {
    const animation = THREE.AnimationClip.findByName(model.animations, clip)
    if (!animation) return
    const action = actor.mixer.clipAction(animation).reset().play()
    // The GLBs face +X. Point the face at the +Z camera between turns.
    actor.pivot.rotation.y = still ? -Math.PI / 2 : facing?.current ?? -Math.PI / 2
    actor.mixer.update(still ? animation.duration * 0.25 : 0)
    return () => { action.stop() }
  }, [actor, model, clip, still, facing])

  const software = <SoftwareMascot actor={actor} size={size} still={still} facing={facing} clip={clip} />
  return (
    <div className="mascot-3d" data-anim={clip} data-model={gender} data-stage={type}
         style={{ width: size, height: size }} aria-hidden="true">
      {webgl ? (
        <MascotBoundary fallback={software}>
          <Canvas
            events={decorativeEvents}
            dpr={[1, 1.5]} frameloop={still ? 'demand' : 'always'}
            gl={{ alpha: true, antialias: true }}
            camera={actor.camera}
            onCreated={({ gl }) => {
              gl.setClearColor(0x000000, 0)
              gl.domElement.addEventListener('webglcontextlost', () => setWebgl(false), { once: true })
            }}
          >
            <ambientLight intensity={1.8} />
            <hemisphereLight intensity={1.5} color="#fff8ed" groundColor="#19324a" />
            <directionalLight position={[4, 7, 5]} intensity={2.4} color="#fff4df" />
            <directionalLight position={[-3, 3, -4]} intensity={1.0} color="#8ed8ff" />
            <Model actor={actor} still={still} facing={facing} clip={clip} />
          </Canvas>
        </MascotBoundary>
      ) : software}
    </div>
  )
}
