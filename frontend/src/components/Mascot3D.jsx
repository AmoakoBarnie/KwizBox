import { Canvas, useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { lazy, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { previewClip } from '../avatarPose.js'
import { resolveClipName } from '../mascotClips.js'
import { createWalkRig } from '../walkRig.js'
import { HEIGHT } from '../walkMotion.js'
import { supportsWebGL } from '../webglSupport.js'
import MascotBoundary from './MascotBoundary.jsx'
import { dressAvatar } from '../avatarGear.js'
import { defaultLook } from '../avatarStyles.js'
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
function createActor(model, fill, type, gender, walking, interactive) {
  if (walking) {
    // Orthographic projection keeps a planted sole at a fixed screen pixel
    // throughout a turn, including when the foot is closer to the camera.
    const half = HEIGHT / (2 * fill)
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 20)
    camera.manual = true
    camera.position.z = 8
    camera.updateMatrixWorld()
    const pivot = new THREE.Group()
    const rig = createWalkRig(model.scene.getObjectByProperty('isSkinnedMesh', true), type, gender, interactive)
    rig.mesh.position.y = -HEIGHT / 2
    pivot.add(rig.mesh)
    return { pivot, camera, rig }
  }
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

function subscribeVisibility(listener) {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

const hidden = () => document.hidden

function Model({ actor, still, walk, clip, setResolution }) {
  const budget = useRef({ frames: 0, elapsed: 0 })
  useFrame((_, dt) => {
    if (!still) {
      // Adjust only after a sustained change, ignoring tab switches.
      const sample = budget.current
      if (dt > 0 && dt < 0.5) {
        sample.elapsed += dt
        if (++sample.frames === 45) {
          const fps = sample.frames / sample.elapsed
          if (fps < 30) setResolution(1)
          else if (fps > 53) setResolution(current => Math.min(1.5, current + 0.25))
          sample.elapsed = sample.frames = 0
        }
      }
      if (walk) renderStep(actor, walk, performance.now())
      else actor.mixer.update(dt)
    }
  })
  return <primitive object={actor.pivot} name={clip} dispose={null} />
}

function renderStep(actor, walk, now) {
  const frame = walk.frame(now)
  if (!frame) return
  actor.pivot.rotation.y = frame.body.yaw
  actor.rig.pose(frame, walk)
}

export default function Mascot3D({ type, gender, size, state, walk, still, freeze, avatar, turn = 0, fill = 0.82 }) {
  // All four models use meshopt. Load only the requested model, without Draco.
  const model = useGLTF(MODEL_PATHS[type][gender], false, true)
  const walking = Boolean(walk)
  const interactive = walk?.interactive
  const { skin, hair, hat, outfit, accessory } = { ...defaultLook, ...avatar }
  const actor = useMemo(() => {
    const actor = createActor(model, fill, type, gender, walking, interactive)
    const mesh = actor.pivot.getObjectByProperty('isSkinnedMesh', true)
    actor.dress = () => dressAvatar(mesh, type, gender, { skin, hair, hat, outfit, accessory })
    return actor
  }, [model, fill, type, gender, walking, interactive, skin, hair, hat, outfit, accessory])
  useLayoutEffect(() => actor.dress(), [actor])
  const [resolution, setResolution] = useState(1.5)
  const paused = useSyncExternalStore(subscribeVisibility, hidden) || freeze
  const [webgl, setWebgl] = useState(supportsWebGL)
  const wanted = walking ? 'walk' : state === 'thinking' ? 'idle' : state
  const clip = wanted === 'nod' || wanted === 'jump'
    ? wanted : resolveClipName(model.animations.map(a => a.name), wanted)

  useLayoutEffect(() => {
    if (actor.rig) return actor.rig.dispose
    const preview = previewClip(clip, actor.mixer.getRoot())
    const animation = preview || THREE.AnimationClip.findByName(model.animations, clip)
    if (!animation) return
    const action = actor.mixer.clipAction(animation).reset().play()
    // The GLBs face +X. Point the face at the +Z camera between turns.
    actor.pivot.rotation.y = -Math.PI / 2 + turn
    // Freeze toggles the frame loop only. Sample a still pose on a new
    // selection while frozen, without restarting the clip on pause/resume.
    actor.mixer.update(still || freeze ? animation.duration * 0.25 : 0)
    return () => {
      action.stop()
      if (preview) actor.mixer.uncacheClip(preview)
    }
  }, [actor, model, clip, still, turn])

  const software = <SoftwareMascot turn={turn} actor={actor} size={size} still={still || paused} walk={walk} renderStep={renderStep} clip={clip} />
  return (
    <div className="mascot-3d" data-anim={clip} data-model={gender} data-stage={type} data-outfit={outfit} data-hair={hair} data-hat={hat} data-accessory={accessory} data-skin={skin}
         style={{ width: size, height: size }} aria-hidden="true">
      {webgl ? (
        <MascotBoundary fallback={software}>
          <Canvas
            dpr={[1, resolution]} frameloop={still || paused ? 'demand' : 'always'}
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
            <Model key={turn} actor={actor} still={still || paused} walk={walk} clip={clip} setResolution={setResolution} />
          </Canvas>
        </MascotBoundary>
      ) : software}
    </div>
  )
}
