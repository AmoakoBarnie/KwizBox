import {
  Bone, Float32BufferAttribute, MathUtils, Skeleton, SkinnedMesh,
  Uint16BufferAttribute, Vector3,
} from 'three'
import { footprint } from './walkMotion.js'

// The GLBs share a short 14-joint skeleton with no ankles. Fit the walking
// skeleton to each mesh's actual joints (+X forward, +Y up, +Z left).
// Shoe angles in radians level the heel and forefoot in the bind pose.
const fits = {
  youth: {
    male: {
      hip: 2.16, knee: 1.28, center: 0.06, seam: 1.7,
      left:  { hip: [0.06, 0.21], knee: [-0.03, 0.24], ankle: [-0.1, 0.31], yaw: 0.29, pitch: 0, height: 0.32 },
      right: { hip: [0.06, -0.35], knee: [-0.04, -0.38], ankle: [-0.1, -0.47], yaw: -0.29, pitch: 0, height: 0.32 },
    },
    female: {
      hip: 2.16, knee: 1.28, center: 0, seam: 1.49, skirt: true,
      left:  { hip: [0, 0.19], knee: [-0.08, 0.21], ankle: [-0.12, 0.28], yaw: 0.05, pitch: 0.118, height: 0.275 },
      right: { hip: [0, -0.35], knee: [-0.1, -0.4], ankle: [-0.13, -0.5], yaw: -0.12, pitch: 0.129, height: 0.268 },
    },
  },
  shs: {
    male: {
      hip: 2.44, knee: 1.42, center: 0.16, seam: 1.82,
      left:  { hip: [0.18, 0.24], knee: [0.1, 0.3], ankle: [-0.04, 0.34], yaw: 0.29, pitch: -0.009, height: 0.32 },
      right: { hip: [0.15, -0.32], knee: [0.12, -0.36], ankle: [0.018, -0.48], yaw: -0.42, pitch: -0.008, height: 0.313 },
    },
    female: {
      hip: 2.44, knee: 1.45, center: 0.05, seam: 1.84, skirt: true,
      left:  { hip: [-0.04, 0.17], knee: [-0.17, 0.16], ankle: [-0.33, 0.09], yaw: -0.055, pitch: 0.031, height: 0.308 },
      right: { hip: [0.19, -0.24], knee: [0.3, -0.24], ankle: [0.28, -0.3], yaw: 0.06, pitch: 0.027, height: 0.312 },
    },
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
    const lateral = z + 0.08 - (fit === fits.shs.female ? 0.28 * x : 0)
    const thigh = lateral > 0 ? 2 : 5
    // Cloth shared by the two legs follows the pelvis. Fade the split
    // across the inseam so neighbouring triangles never pull apart.
    const seam = smooth(y, fit.seam - 0.35, fit.seam + 0.19)
    const outer = smooth(Math.abs(lateral), 0, 0.3)
    const body = fit.skirt
      ? 0.65 * smooth(y, fit.seam - 0.55, fit.seam + 0.03) + 0.35 * smooth(y, fit.seam, fit.seam + 0.36)
      : seam * (1 - outer) + outer * smooth(y, fit.seam - 0.1, fit.hip + 0.06)
    const upper = smooth(y, fit.knee - 0.25, fit.knee + 0.25)
    const shoe = 1 - smooth(y, 0.32, 0.61)
    // Keep hands on the straps and in pockets. Only the free hand swings.
    const arm = fit === fits.youth.female
      ? smooth(z, 0.46, 0.76) * smooth(y, 1.85, 2.26) * (1 - smooth(y, 3, 3.42)) : 0
    const head = smooth(y, 3.46, 3.78)
    if (body === 1) {
      joints.setXYZW(i, 0, 1, 8, 0)
      weights.setXYZW(i, 1 - head - arm, head, arm, 0)
    } else if (fit.skirt && y > fit.seam - 0.46) {
      // A continuous hem travels with both thighs. Never assign opposite
      // sides of a triangle to two independently moving knees.
      const blend = smooth(y, fit.seam - 0.46, fit.seam - 0.02)
      const far = blend * (1 - smooth(Math.abs(lateral), -0.56, 0.56))
      const shin = (1 - upper) * (1 - blend)
      joints.setXYZW(i, 0, thigh, thigh + 1, thigh === 2 ? 5 : 2)
      weights.setXYZW(i, body, (1 - body) * (1 - far - shin), (1 - body) * shin, (1 - body) * far)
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
  const leg = side === 1 ? fit.left : fit.right
  const thigh = joint(mesh, leg.hip[0], fit.hip, leg.hip[1])
  const shin = joint(mesh, leg.knee[0], fit.knee, leg.knee[1])
  const shoe = joint(mesh, leg.ankle[0], 0.32, leg.ankle[1])
  const upper = segment(thigh, shin), lower = segment(shin, shoe)
  const hip = new Vector3(), knee = new Vector3(), axis = new Vector3(), bend = new Vector3()
  // Keep a small amount of flex even at full extension.
  const reach = upper.length + lower.length - 0.012

  function place({ track, time, body, lead }, sway) {
    const foot = footprint(track, time, side, body, lead)
    shoe.position.set(foot.x, leg.height + foot.lift, foot.z)
    shoe.rotation.set(0, foot.yaw, foot.roll + leg.pitch, 'YXZ')
    shoe.rotateY(leg.yaw)
    hip.set(0, 0, side * 0.24 + sway)
    return shoe.position.y + Math.sqrt(reach ** 2 - foot.x ** 2 - (foot.z - hip.z) ** 2)
  }

  function bendKnee(height) {
    hip.y = height
    // Two-bone IK. Project the forward axis into the knee's bend plane,
    // then solve the triangle while holding the planted shoe fixed.
    axis.subVectors(shoe.position, hip)
    const d = axis.length()
    axis.normalize()
    const along = (upper.length ** 2 - lower.length ** 2 + d ** 2) / (2 * d)
    const radius = Math.sqrt(Math.max(0, upper.length ** 2 - along ** 2))
    bend.set(1, 0, side * 0.06)
    bend.addScaledVector(axis, -bend.dot(axis)).normalize()
    knee.copy(hip).addScaledVector(axis, along).addScaledVector(bend, radius)
    upper.aim(hip, knee)
    lower.aim(knee, shoe.position)
  }
  return { place, bendKnee }
}

export function createWalkRig(source, type, gender) {
  const fit = fits[type][gender]
  const mesh = new SkinnedMesh(skin(source.geometry, fit), source.material)
  const torso = joint(mesh, fit.center, fit.hip, -0.08)
  const head = joint(mesh, 0, 3.62, 0)
  const left = makeLeg(mesh, fit, 1), right = makeLeg(mesh, fit, -1)
  const arm = joint(mesh, 0, 3.22, 0.56)
  mesh.updateMatrixWorld(true)
  mesh.bind(new Skeleton([...mesh.children]))
  mesh.frustumCulled = false
  function pose(frame) {
    const phase = Math.PI * (frame.time + (frame.lead === -1 ? 1 : 0))
    const swing = Math.sin(phase)
    const sway = 0.055 * Math.cos(phase)
    // Smooth minimum of both legs' reachable heights transfers weight
    // between soles without a hard knee lock at double support.
    const a = left.place(frame, sway), b = right.place(frame, sway)
    const height = (a + b - Math.hypot(a - b, 0.04)) / 2
    left.bendKnee(height)
    right.bendKnee(height)
    const drop = height - fit.hip
    torso.position.set(0, height, sway)
    torso.rotation.set(0.018 * Math.cos(phase), 0.075 * swing, -0.025)
    head.position.set(0.04 - fit.center, 3.62 + drop, 0.08 + sway * 0.65)
    head.rotation.y = 0.025 * swing
    arm.position.set(0.04 - fit.center, 3.22 + drop, 0.64 + sway)
    arm.rotation.z = 0.16 * swing
  }
  return { mesh, pose }
}
