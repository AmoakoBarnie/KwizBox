import {
  Bone, Float32BufferAttribute, MathUtils, Skeleton, SkinnedMesh,
  Uint16BufferAttribute, Vector3,
} from 'three'
import { footprint } from './walkMotion.js'

// The GLBs share a short 14-joint skeleton with no ankle joints. For walking,
// bind the same textured mesh to a separate rig with hips, knees and shoes.
// Landmarks are in the meshes' bind space (+X forward, +Y up, +Z left).
// Each ankle is [forward, lateral] at height 0.32, left then right.
const fits = {
  youth: {
    male:   { hip: 2.01, knee: 1.15, ankles: [[-0.10, 0.31], [-0.10, -0.47]] },
    female: { hip: 2.01, knee: 1.14, ankles: [[-0.12, 0.28], [-0.13, -0.50]], hem: 1.39 },
  },
  shs: {
    male:   { hip: 2.37, knee: 1.31, ankles: [[-0.03, 0.35], [0.02, -0.48]] },
    female: { hip: 2.36, knee: 1.29, ankles: [[-0.33, 0.12], [0.25, -0.30]], hem: 1.65 },
  },
}
const smooth = MathUtils.smoothstep
const walkingGeometry = new WeakMap()

function skin(source, fit) {
  if (walkingGeometry.has(source)) return walkingGeometry.get(source)
  const geometry = source.clone()
  const points = geometry.attributes.position
  const joints = new Uint16BufferAttribute(new Uint16Array(points.count * 4), 4)
  const weights = new Float32BufferAttribute(new Float32Array(points.count * 4), 4)
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i)
    // The senior girl's feet are staggered in the source pose.
    const left = fit === fits.shs.female ? z - 0.28 * x > -0.08 : z > -0.08
    const thigh = left ? 2 : 5
    const hem = fit.hem ?? fit.hip
    const body = smooth(y, hem - 0.18, hem + 0.16)
    const upper = smooth(y, fit.knee - 0.2, fit.knee + 0.2)
    const shoe = 1 - smooth(y, 0.32, 0.56)
    // Keep hands on the straps and in pockets. Only the free hand swings.
    const arm = fit === fits.youth.female
      ? smooth(z, 0.48, 0.71) * smooth(y, 1.85, 2.15) * (1 - smooth(y, 3, 3.42)) : 0
    const head = smooth(y, 3.46, 3.78)
    if (body === 1) {
      joints.setXYZW(i, 0, 1, 8, 0)
      weights.setXYZW(i, 1 - head - arm, head, arm, 0)
    } else {
      joints.setXYZW(i, 0, thigh, thigh + 1, thigh + 2)
      weights.setXYZW(i, body, (1 - body) * upper, (1 - body) * (1 - upper - shoe), (1 - body) * shoe)
    }
  }
  geometry.setAttribute('skinIndex', joints)
  geometry.setAttribute('skinWeight', weights)
  walkingGeometry.set(source, geometry)
  return geometry
}

function joint(mesh, x, y, z) {
  const bone = new Bone()
  bone.position.set(x, y, z)
  mesh.add(bone)
  return bone
}

function segment(bone, end) {
  const rest = end.position.clone().sub(bone.position)
  const length = rest.length()
  rest.normalize()
  const direction = new Vector3()
  return {
    length,
    aim(start, target) {
      bone.position.copy(start)
      bone.quaternion.setFromUnitVectors(rest, direction.subVectors(target, start).normalize())
    },
  }
}

function makeLeg(mesh, fit, side) {
  const [x, z] = fit.ankles[side === 1 ? 0 : 1]
  const thigh = joint(mesh, 0, fit.hip, side * 0.25)
  const shin = joint(mesh, x / 2 + 0.05, fit.knee, z)
  const shoe = joint(mesh, x, 0.32, z)
  const upper = segment(thigh, shin), lower = segment(shin, shoe)
  const hip = new Vector3(), knee = new Vector3(), axis = new Vector3(), bend = new Vector3()

  return function pose({ track, time, body, lead }, drop, sway) {
    const foot = footprint(track, time, side, body, lead)
    shoe.position.set(foot.x, foot.y, foot.z)
    shoe.rotation.set(0, foot.yaw, foot.roll, 'YXZ')
    hip.set(0, fit.hip + drop, side * 0.24 + sway)
    // Two-bone IK. Project the forward axis into the knee's bend plane,
    // then solve the triangle while holding the planted shoe fixed.
    axis.subVectors(shoe.position, hip)
    const d = axis.length()
    axis.normalize()
    const along = (upper.length ** 2 - lower.length ** 2 + d ** 2) / (2 * d)
    const height = Math.sqrt(Math.max(0, upper.length ** 2 - along ** 2))
    bend.set(1, 0, 0).addScaledVector(axis, -axis.x).normalize()
    knee.copy(hip).addScaledVector(axis, along).addScaledVector(bend, height)
    upper.aim(hip, knee)
    lower.aim(knee, shoe.position)
  }
}

export function createWalkRig(source, type, gender) {
  const fit = fits[type][gender]
  const mesh = new SkinnedMesh(skin(source.geometry, fit), source.material)
  const torso = joint(mesh, 0, fit.hip, 0)
  const head = joint(mesh, 0, 3.62, 0)
  const left = makeLeg(mesh, fit, 1), right = makeLeg(mesh, fit, -1)
  const arm = joint(mesh, 0, 3.22, 0.56)
  mesh.updateMatrixWorld(true)
  mesh.bind(new Skeleton([...mesh.children]))
  // The animated silhouette can extend outside the original bind bounds.
  mesh.frustumCulled = false
  function pose(frame) {
    const phase = Math.PI * (frame.time + (frame.lead === -1 ? 1 : 0))
    const swing = Math.sin(phase)
    const sway = 0.065 * Math.cos(phase)
    const drop = -0.095 + 0.055 * Math.cos(2 * phase)
    torso.position.set(0, fit.hip + drop, sway)
    torso.rotation.set(0.018 * Math.cos(phase), 0.075 * swing, -0.025)
    head.position.set(0.04, 3.62 + drop, sway * 0.65)
    head.rotation.y = 0.025 * swing
    arm.position.set(0.04, 3.22 + drop, 0.56 + sway)
    arm.rotation.z = 0.21 * swing
    left(frame, drop, sway)
    right(frame, drop, sway)
  }
  return { mesh, pose }
}
