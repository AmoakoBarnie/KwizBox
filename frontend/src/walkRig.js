import {
  Bone, Float32BufferAttribute, MathUtils, Quaternion, Skeleton, SkinnedMesh,
  Uint16BufferAttribute, Vector3,
} from 'three'
import { armX, armZ, elbowHeight, wristHeight } from './waveHand.js'
import { sleeveFits } from './sleeveFits.js'
import { freeArm } from './greetingArm.js'
import { expression, fitExpressions } from './mascotExpression.js'
import { footprint } from './walkMotion.js'

// The GLBs share a short 14-joint skeleton with no ankles. Fit the walking
// skeleton to each mesh's actual joints (+X forward, +Y up, +Z left).
// Shoe angles in radians level the heel and forefoot in the bind pose.
const fits = {
  youth: {
    male: {
      hip: 2.16, knee: 1.28, center: 0.06, seam: 1.7,
      left:  { hip: [0.06, 0.21], knee: [-0.03, 0.24], ankle: [-0.1, 0.31], yaw: 0.29, pitch: 0 },
      right: { hip: [0.06, -0.35], knee: [-0.04, -0.38], ankle: [-0.1, -0.47], yaw: -0.29, pitch: 0 },
    },
    female: {
      hip: 2.16, knee: 1.28, center: 0, seam: 1.49, skirt: true,
      left:  { hip: [0, 0.19], knee: [-0.08, 0.21], ankle: [-0.12, 0.28], yaw: 0.05, pitch: 0.118 },
      right: { hip: [0, -0.35], knee: [-0.1, -0.4], ankle: [-0.13, -0.5], yaw: -0.12, pitch: 0.129 },
    },
  },
  shs: {
    male: {
      turnWidth: 0.415, hip: 2.44, knee: 1.42, center: 0.16, seam: 1.82,
      left:  { hip: [0.18, 0.24], knee: [0.1, 0.3], ankle: [-0.04, 0.34], yaw: 0.29, pitch: -0.009 },
      right: { hip: [0.15, -0.32], knee: [0.12, -0.36], ankle: [0.018, -0.48], yaw: -0.42, pitch: -0.008 },
    },
    female: {
      turnWidth: 0.405, hip: 2.44, knee: 1.45, center: 0.05, seam: 1.84, skirt: true,
      left:  { hip: [-0.04, 0.17], knee: [-0.17, 0.16], ankle: [-0.33, 0.09], yaw: -0.055, pitch: 0.031 },
      right: { hip: [0.19, -0.24], knee: [0.3, -0.24], ankle: [0.28, -0.3], yaw: 0.06, pitch: 0.027 },
    },
  },
}
// The wrist and cuff occupy slots 12 and 13, followed by the digits.
const firstDigit = 14
const smooth = MathUtils.smoothstep
const walkingGeometry = new WeakMap(), heroGeometry = new WeakMap()

// Tabulate the ankle height needed to touch the floor at each shoe pitch.
// A forward roll moves the contact from metatarsals to toes. Integrating
// the contact radius gives the horizontal offset for a no-slip roll.
function soleProfile(geometry, leg, shoeIndex) {
  const { position, skinIndex } = geometry.attributes
  const angles = 32 // hundredths of a radian on either side of flat
  const heights = new Float32Array(angles * 2 + 1)
  const offsets = new Float32Array(heights.length)
  const cos = Math.cos(leg.yaw), sin = Math.sin(leg.yaw)
  const sole = []
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0.17 || skinIndex.getW(i) !== shoeIndex) continue
    const x = position.getX(i) - leg.ankle[0], z = position.getZ(i) - leg.ankle[1]
    sole.push([x * cos + z * sin, 0.32 - position.getY(i)])
  }
  for (let i = 0; i < heights.length; i++) {
    const pitch = leg.pitch + (i - angles) / 100
    const c = Math.cos(pitch), s = Math.sin(pitch)
    let height = 0
    for (const [x, down] of sole) height = Math.max(height, down * c - x * s)
    heights[i] = height
    if (i) offsets[i] = offsets[i - 1] - (heights[i - 1] + height) / 200
  }
  return roll => {
    const index = MathUtils.clamp(angles + roll * 100, 0, angles * 2)
    const i = Math.min(Math.floor(index), heights.length - 2)
    const sample = values => MathUtils.lerp(values[i], values[i + 1], index - i)
    return { height: sample(heights), forward: sample(offsets) - offsets[angles] }
  }
}

function skin(source, fit, type, gender, interactive) {
  const cache = interactive ? heroGeometry : walkingGeometry
  if (cache.has(source)) return cache.get(source)
  const geometry = source.clone()
  const youngGirl = fit === fits.youth.female
  const sleeve = interactive && !youngGirl ? sleeveFits[gender === 'male' ? type : 'shs_female'] : null
  const free = youngGirl || sleeve ? freeArm(geometry, sleeve) : null
  const offset = sleeve?.offset ?? [0, 0, 0]
  const eyes = fitExpressions(geometry, type, gender, interactive)
  const points = geometry.attributes.position
  const drapeMotion = new Float32BufferAttribute(new Float32Array(points.count * 3), 3)
  drapeMotion.name = 'followThrough'
  geometry.morphAttributes.position.push(drapeMotion)
  if (interactive) {
    const chest = new Float32BufferAttribute(new Float32Array(points.count * 3), 3)
    chest.name = 'inhale'
    const collar = type === 'shs' ? 3.77 : 3.51
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i)
      const lift = smooth(y, fit.hip + 0.2, collar - 0.36) * (1 - smooth(y, collar, collar + 0.22))
      // Expand the ribs and lift the shoulders without moving the hips.
      if (!free?.mask[i]) chest.setXYZ(i, 0.048 * (x - fit.center) * lift, 0.023 * lift, 0.013 * z * lift)
    }
    geometry.morphAttributes.position.push(...eyes, chest)
  }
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
    let body = seam * (1 - outer) + outer * smooth(y, fit.seam - 0.1, fit.hip + 0.06)
    let blend = 0
    let hem = 0
    if (fit.skirt) {
      // The hem and knee overlap in height. Inside the knee radius keep
      // the calf on its own leg. Farther out, let the fabric share both
      // thighs and follow the pelvis lower down. All lengths are GLB units.
      const { knee } = lateral > 0 ? fit.left : fit.right
      const cloth = smooth(Math.hypot(x - knee[0], z - knee[1]), 0.21, 0.38)
      hem = cloth * smooth(y, fit.knee - 0.13, fit.seam) * (1 - smooth(y, fit.seam, fit.hip + 0.1))
      const drape = smooth(y, fit.knee - 0.33 * cloth, fit.seam + 0.22 - 0.19 * cloth)
      body = 0.65 * drape + 0.35 * smooth(y, fit.seam, fit.seam + 0.36)
      blend = smooth(y, fit.knee - 0.04, fit.seam + 0.15 - 0.21 * cloth)
    }
    const upper = smooth(y, fit.knee - 0.25, fit.knee + 0.25)
    // Fit secondary motion to the lower bag, loose fabric and ponytail.
    // Keep the shoulder straps and the knee vertices on the existing rig.
    const bag = type === 'shs'
      ? (1 - smooth(x, -0.61, -0.31)) * smooth(y, 2.36, 2.75) * (1 - smooth(y, 3, 3.73))
      : smooth(z, 0.48, 0.72) * smooth(y, 1.8, 2.13) * (1 - smooth(y, 2.56, 3.05))
    const hair = youngGirl ? (1 - smooth(x, -0.48, -0.3)) * smooth(y, 3.25, 3.45) * (1 - smooth(y, 3.6, 4.4)) : 0
    const arm = free?.mask[i] || 0
    if (!arm) drapeMotion.setXYZ(i, -0.042 * hem + 0.029 * bag,
      0.035 * bag + 0.009 * hem, 0.037 * hem + 0.082 * hair + 0.018 * bag)
    const collar = type === 'shs' ? 3.74 + 0.12 * smooth(Math.abs(z), 0.2, 0.46) : 3.46
    const head = Math.max(smooth(y, collar, collar + (type === 'shs' ? 0.22 : 0.32)), hair)
    if (arm) {
      // Blend the palm into the lower forearm at the wrist. The elbow
      // sections and individual fingers receive their own weights below.
      const wrist = 1 - smooth(y - offset[1], wristHeight - 0.05, wristHeight + 0.055)
      joints.setXYZW(i, 12, 0, 11, 0)
      weights.setXYZW(i, wrist, 0, 1 - wrist, 0)
    } else if (body === 1) {
      // Lift the fabric nearest the cuff with the upper arm. Fade back
      // into the shirt before reaching the torso, collar or bag.
      const cuff = free ? smooth(-z, 0.41, 0.64) *
        (1 - smooth(Math.abs(x - offset[0] + 0.04), 0.18, 0.3)) *
        (1 - smooth(Math.abs(y - offset[1] - 3.10), 0.13, 0.48)) : 0
      joints.setXYZW(i, 0, 1, cuff ? 13 : 0, 0)
      weights.setXYZW(i, (1 - head) * (1 - cuff), head, (1 - head) * cuff, 0)
    } else if (y > fit.knee - 0.25) {
      // Keep both thighs influencing the shared hem. The remaining two
      // slots interpolate from shin to kneecap to thigh. The cap follows
      // the angle bisector to preserve volume at deep bends.
      const far = blend * (1 - smooth(Math.abs(lateral), -0.46, 0.46))
      const lower = (1 - upper) * (1 - blend)
      const higher = 1 - far - lower
      const cap = 2 * Math.min(lower, higher)
      const limb = lower > higher ? thigh + 1 : thigh
      joints.setXYZW(i, 0, limb, thigh === 2 ? 9 : 10, thigh === 2 ? 5 : 2)
      weights.setXYZW(i, body, (1 - body) * Math.abs(higher - lower), (1 - body) * cap, (1 - body) * far)
    } else {
      const shoe = 1 - smooth(y, 0.32, 0.61)
      joints.setXYZW(i, 0, thigh, thigh + 1, thigh + 2)
      weights.setXYZW(i, body, (1 - body) * upper, (1 - body) * (1 - upper - shoe), (1 - body) * shoe)
    }
  }
  // Each digit adds a three-joint chain sharing the palm at its first ring.
  free?.digits.forEach(({ start, weights: strip }, digit) => {
    const first = firstDigit + digit * 3
    strip.forEach((coordinate, k) => {
      const i = free.base + start + k
      const lower = Math.min(2, Math.floor(coordinate))
      const blend = coordinate - lower
      joints.setXYZW(i, lower ? first + lower - 1 : 12, first + lower, 0, 0)
      weights.setXYZW(i, 1 - blend, blend, 0, 0)
    })
  })
  free?.sections.forEach(({ start, end }, section) => {
    const bone = firstDigit + free.digits.length * 3 + section
    for (let i = free.base + start; i < free.base + end; i++) {
      joints.setXYZW(i, bone, 0, 0, 0)
      weights.setXYZW(i, 1, 0, 0, 0)
    }
  })
  geometry.setAttribute('skinIndex', joints)
  geometry.setAttribute('skinWeight', weights)
  const skin = {
    geometry,
    digits: free?.digits, sections: free?.sections, offset,
    leftSole: soleProfile(geometry, fit.left, 4),
    rightSole: soleProfile(geometry, fit.right, 7),
  }
  cache.set(source, skin)
  return skin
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
  const swivel = new Quaternion()
  return {
    length,
    aim(start, target, yaw) {
      bone.position.copy(start)
      bone.quaternion.setFromUnitVectors(rest, direction.subVectors(target, start).normalize())
      // Turn around the fitted segment, keeping both endpoints fixed.
      // The bone points down, so its axial rotation has the opposite sign.
      bone.quaternion.premultiply(swivel.setFromAxisAngle(direction, -yaw))
    },
  }
}

function makeLeg(mesh, fit, side, sole) {
  const leg = side === 1 ? fit.left : fit.right
  const thigh = joint(mesh, leg.hip[0], fit.hip, leg.hip[1])
  const shin = joint(mesh, leg.knee[0], fit.knee, leg.knee[1])
  const shoe = joint(mesh, leg.ankle[0], 0.32, leg.ankle[1])
  const cap = new Bone()
  cap.position.copy(shin.position)
  const upper = segment(thigh, shin), lower = segment(shin, shoe)
  const hip = new Vector3(), knee = new Vector3(), axis = new Vector3(), bend = new Vector3()
  // Keep a small amount of flex even at full extension.
  const reach = upper.length + lower.length - 0.012
  let turn = 0, lift = 0

  function place({ track, time, body, lead }, sway, twist) {
    const foot = footprint(track, time, side, body, lead, fit.turnWidth)
    const contact = sole(foot.roll)
    shoe.position.set(foot.x + contact.forward * Math.cos(foot.yaw), contact.height + foot.lift,
      foot.z - contact.forward * Math.sin(foot.yaw))
    shoe.rotation.set(0, foot.yaw, foot.roll + leg.pitch, 'YXZ')
    shoe.rotateY(leg.yaw)
    hip.set(side * twist, 0, side * 0.255 + sway)
    // A planted shoe stays facing its footprint while the body turns.
    // Steer the knee in that same direction, with a small outward bias.
    lift = foot.lift
    turn = foot.yaw
    const heading = turn - side * 0.055
    bend.set(Math.cos(heading), 0, -Math.sin(heading))
    const dx = shoe.position.x - hip.x, dz = shoe.position.z - hip.z
    return shoe.position.y + Math.sqrt(reach ** 2 - dx ** 2 - dz ** 2)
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
    bend.addScaledVector(axis, -bend.dot(axis)).normalize()
    knee.copy(hip).addScaledVector(axis, along).addScaledVector(bend, radius)
    upper.aim(hip, knee, 0.55 * turn)
    lower.aim(knee, shoe.position, 0.9 * turn)
    cap.position.copy(knee)
    cap.quaternion.slerpQuaternions(thigh.quaternion, shin.quaternion, 0.5)
  }
  function shadow(walk, yaw) {
    // Project the midpoint of the actual sole. Its apparent length
    // shortens as the walker faces the camera during a pivot.
    const forward = Math.cos(yaw + turn)
    const center = shoe.position.x * Math.cos(yaw) + shoe.position.z * Math.sin(yaw)
    walk.contact(side === 1 ? 0 : 1, center + 0.16 * forward, lift, 0.54 + 0.56 * Math.abs(forward))
  }
  return { place, bendKnee, cap, shadow }
}

// Each actor owns the joint transforms. Only the bind data is shared.
function rigFingers(wrist, digits, bones) {
  const chains = digits.map(({ name, pivots }) => {
    let parent = wrist
    return pivots.map(([x, y, z], i) => {
      const [px, py, pz] = pivots[i - 1] ?? [0, 0, 0]
      parent = joint(parent, x - px, y - py, z - pz)
      parent.name = name + (i + 1)
      bones.push(parent)
      return parent
    })
  })
  return (wave, beat) => {
    const [base, knuckle, end] = chains[0]
    const tuck = 1 - smooth(wave, 0.07, 0.75)
    // Rotate the thumb across the palm before curling its two smaller joints.
    base.rotation.set(-0.10 * tuck, -0.23 * tuck, -0.18 * tuck + 0.065 * wave * Math.sin(beat))
    knuckle.rotation.z = -0.33 * tuck - 0.05 * wave * Math.cos(beat)
    end.rotation.x = -0.22 * tuck - 0.065 * wave * (1 + Math.cos(beat - 0.4))
    // The index opens first. The little finger folds first on return.
    for (let i = 1; i < chains.length; i++) {
      const { spread, bend } = digits[i]
      const [root, middle, tip] = chains[i]
      const open = smooth(wave, 0.08 + i * 0.042, 0.73 + i * 0.047)
      const lag = beat - 0.28 * i
      // The outer fingers keep a little more curl even in the open pose.
      const relaxed = 0.085 + 0.064 * i + 0.021 * (i - 1) ** 2
      const flex = bend * (1 - open) + open * (relaxed - 0.12 * Math.sin(lag))
      root.rotation.set(-0.28 * flex, 0, spread * (0.18 + open * (0.78 + 0.12 * Math.cos(lag))), 'ZXY')
      middle.rotation.x = -0.46 * flex
      tip.rotation.x = -0.26 * flex - 0.035 * open * Math.cos(lag)
    }
  }
}

// Round the elbow with a circular arc tangent to both parts of the arm.
// Rotating complete cross-sections avoids the pinched inside and flat
// outside produced by averaging transformed vertices at a bent joint.
function rigArm(sections, torso, arm, forearm, bones) {
  const rings = sections.map(({ y }) => {
    const ring = joint(forearm, 0, y - elbowHeight, 0)
    bones.push(ring)
    return ring
  })
  const down = new Vector3(0, -1, 0), upper = new Vector3()
  const inverse = new Quaternion(), turn = new Quaternion(), chord = new Quaternion()
  const span = elbowHeight - sections[sections.length - 1].y
  const top = sections[0].y - elbowHeight
  return wave => {
    // Locate the inside of the cuff in forearm space, relative to the elbow.
    upper.set(-0.025, 0.105 + 0.022 * wave, 0.026 + 0.08 * wave).applyQuaternion(torso.quaternion)
      .applyQuaternion(inverse.copy(arm.quaternion).invert()).sub(forearm.position)
      .applyQuaternion(inverse.copy(forearm.quaternion).invert())
    const length = upper.length()
    upper.multiplyScalar(-1 / length)
    turn.setFromUnitVectors(down, upper)
    const angle = down.angleTo(upper)
    // The arc's inner radius stays positive even at full flexion.
    const straight = angle < 1e-5
    const radius = straight ? 0 : span / Math.tan(angle / 2)
    for (let i = 0; i < rings.length; i++) {
      const { position, quaternion } = rings[i]
      const d = sections[i].y - elbowHeight
      if (d >= span) {
        quaternion.copy(turn)
        position.copy(upper).multiplyScalar(-MathUtils.lerp(span, length, (d - span) / (top - span)))
      } else {
        // Walk the arc backwards from the straight forearm. The chord
        // points along the tangent halfway between the two sections.
        const f = (d + span) / (2 * span)
        quaternion.identity().slerp(turn, f)
        chord.identity().slerp(turn, f / 2)
        const distance = straight ? 2 * span * f : 2 * radius * Math.sin(angle * f / 2)
        position.copy(down).applyQuaternion(chord).multiplyScalar(-distance)
        position.y -= span
      }
    }
  }
}

export function createWalkRig(source, type, gender, interactive = false) {
  const fit = fits[type][gender]
  const { geometry, leftSole, rightSole, digits, sections, offset } = skin(source.geometry, fit, type, gender, interactive)
  const [dx, dy, dz] = offset
  // Never enable vertex colors on a material shared with the original GLB.
  const material = digits ? source.material.clone() : source.material
  if (digits) {
    material.vertexColors = true
    // Keep the source material's finish on the original grip, clothing
    // and face. The diffuse-only software path uses the same skin tints.
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float skinFinish; varying float vFinish;\n' +
        shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n vFinish = skinFinish;')
      shader.fragmentShader = 'varying float vFinish;\n' +
        shader.fragmentShader.replace('#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n roughnessFactor = max(roughnessFactor, vFinish);')
    }
  }
  const mesh = new SkinnedMesh(geometry, material)
  const torso = joint(mesh, fit.center, fit.hip, -0.08)
  const head = joint(mesh, 0, 3.62, 0)
  const left = makeLeg(mesh, fit, 1, leftSole), right = makeLeg(mesh, fit, -1, rightSole)
  const arm = joint(mesh, -0.03 + dx, 3.12 + dy, -0.53 + dz)
  mesh.add(left.cap, right.cap)
  const forearm = joint(arm, armX + 0.03, elbowHeight - 3.12, armZ + 0.53)
  const wrist = digits && joint(forearm, 0, wristHeight - elbowHeight, 0)
  const shoulder = arm.position.clone().sub(torso.position)
  const cuff = digits && joint(torso, ...shoulder.toArray())
  const shortSleeve = fit === fits.youth.female
  const elbowPoint = new Vector3()
  const raised = new Quaternion(), yaw = new Quaternion(), inverse = new Quaternion()
  const zAxis = new Vector3(0, 0, 1), yAxis = new Vector3(0, 1, 0)
  const bones = [...mesh.children, forearm]
  if (digits) bones.push(wrist, cuff)
  const fingers = digits && rigFingers(wrist, digits, bones)
  const bendArm = digits && rigArm(sections, torso, arm, forearm, bones)
  mesh.updateMatrixWorld(true)
  mesh.bind(new Skeleton(bones))
  mesh.frustumCulled = false
  function pose(frame, walk) {
    const phase = Math.PI * (frame.time + (frame.lead === -1 ? 1 : 0))
    const swing = Math.sin(phase)
    // The pelvis leads with the stepping leg while the shoulders counter-rotate.
    const sway = 0.085 * Math.cos(phase - 0.15)
    const twist = -0.037 * swing
    // Smooth minimum of both legs' reachable heights transfers weight
    // between soles without a hard knee lock at double support.
    const a = left.place(frame, sway, twist), b = right.place(frame, sway, twist)
    const height = (a + b - Math.hypot(a - b, 0.04)) / 2
    if (walk?.contact) {
      left.shadow(walk, frame.body.yaw)
      right.shadow(walk, frame.body.yaw)
    }
    left.bendKnee(height)
    right.bendKnee(height)
    const drop = height - fit.hip
    const female = gender === 'female'
    const { blink, smile, hello, wave: autoWave, glance } = expression(
      frame.time, female, frame.track.steps, frame.greeting, frame.reaction)
    const { tap = 0, nod = 0, meet = 0, reply = 0, focus = 0, gazeX = 0, gazeY = 0 } =
      interactive ? frame.attention ?? {} : {}
    const wave = Math.max(tap, type === 'youth' ? autoWave : 0)
    const expressionSmile = Math.max(smile, tap, meet)
    mesh.morphTargetInfluences[0] = blink
    mesh.morphTargetInfluences[1] = expressionSmile
    mesh.morphTargetInfluences[2] = 0.73 * Math.sin(phase - 0.8) + 0.27 * Math.cos(2 * phase - 1.15)
    const breath = Math.sin(frame.time * 0.89 + (female ? 0 : 2))
    if (interactive) {
      mesh.morphTargetInfluences[3] = gazeX * (1 - blink)
      mesh.morphTargetInfluences[4] = gazeY * (1 - blink)
      mesh.morphTargetInfluences[5] = breath
    }
    const facing = -Math.PI / 2 - frame.body.yaw
    const look = Math.max(0.62 * hello, 0.73 * wave, 0.46 * glance, 0.93 * tap,
      0.94 * meet, 0.68 * focus)
    torso.position.set(0, height, sway)
    torso.rotation.set(0.03 * Math.cos(phase),
      0.09 * swing + facing * (0.24 * look + 0.22 * tap), -0.025 + 0.009 * breath)
    head.position.set(0.04 - fit.center, 3.62 + drop + 0.013 * breath, 0.08 + sway * 0.65)
    const support = frame.reaction === 'encourage' ? 0.075 * Math.sin(phase) : 0
    const pitch = hello * Math.sin((frame.time - 1.1) * 4) * 0.085 + support
    const glanceYaw = (female ? 1 : -1) * 0.17 * glance * (1 - meet) * (1 - tap)
    const aim = facing * look + glanceYaw + gazeX * (0.23 + 0.28 * meet)
    head.rotation.set((female ? -1 : 1) * 0.055 * expressionSmile,
      0.025 * swing + MathUtils.clamp(aim, -1.2, 1.2),
      pitch + 0.15 * gazeY - 0.14 * nod - 0.17 * reply - 0.022 * Math.cos(phase * 2 - 0.35), 'YXZ')
    if (!fingers) return
    // Let the fingertips follow the wrist with a short delay.
    const beat = 6.55 * (frame.time - 1.36)
    fingers(wave, beat)
    // Translate the whole limb once. A per-vertex breath offset rotates
    // with each section and would compress the inside of a bent elbow.
    arm.position.copy(shoulder)
    if (interactive) arm.position.y += 0.023 * breath
    arm.position.applyQuaternion(torso.quaternion).add(torso.position)
    const rock = Math.sin(beat)
    // Keep the forearm close during the lift and return on narrow screens.
    const margin = (frame.track.width - frame.track.center) / frame.track.scale - frame.body.x
    const tight = 1 - smooth(margin, 1.15, 1.9)
    const reach = 0.53 * wave - 1.05 * wave * (1 - wave)
    const tapYaw = facing - torso.rotation.y + 0.8 - 0.28 * tight
    arm.rotation.set(0.15 + 0.205 * wave, reach + tap * (tapYaw - reach),
      0.13 * Math.sin(phase - 0.22) * (1 - wave) + 1.45 * wave, 'YXZ')
    // Raise the elbow first, then oscillate the open hand about its
    // own wrist. Preserve the palm's direction through both sweeps.
    forearm.rotation.set(0.045, 0, 0.23)
    // At the right turn the elbow travels across the screen even when
    // the feet are planted. Steer the hand from the projected elbow so
    // the inner sweep misses the cheek and the outer sweep stays in view.
    const compact = tight * smooth(tap, 0.84, 1)
    const wide = 0.39 - 0.12 * rock
    let tilt = wide - (0.41 + 0.015 * facing - 0.10 * rock) * tight * tap
    if (compact > 0) {
      elbowPoint.copy(forearm.position).applyQuaternion(arm.quaternion)
        .applyQuaternion(torso.quaternion).add(arm.position)
      const elbowX = elbowPoint.x * Math.cos(frame.body.yaw) + elbowPoint.z * Math.sin(frame.body.yaw)
      const aimX = 0.82 - 0.03 * rock
      tilt = MathUtils.lerp(tilt, Math.asin(MathUtils.clamp((aimX - elbowX) / 0.82, -0.55, 0.55)), compact)
    }
    raised.setFromAxisAngle(zAxis, Math.PI - tilt)
    raised.premultiply(yaw.setFromAxisAngle(yAxis, -frame.body.yaw - torso.rotation.y - 0.08 + 0.11 * Math.cos(beat - 0.3)))
    raised.premultiply(inverse.copy(arm.quaternion).invert())
    forearm.quaternion.slerp(raised, wave)
    // Forearm rotation turns the palm. The wrist flexes and sweeps
    // sideways, lagging the elbow slightly at each change of direction.
    wrist.rotation.set((-0.075 + 0.10 * Math.cos(beat)) * wave, 0,
      (0.18 * (1 - compact) + (0.27 - 0.12 * compact) * Math.sin(beat - 0.17)) * wave)
    arm.quaternion.premultiply(torso.quaternion)
    const tuck = tight * Math.sin(Math.PI * tap)
    arm.quaternion.premultiply(yaw.setFromAxisAngle(yAxis, -0.61 * tuck))
    cuff.position.copy(shoulder)
    cuff.position.y += (shortSleeve ? 0.067 : 0.125) * wave
    cuff.rotation.x = (shortSleeve ? 0.27 : 0.36) * wave
    bendArm(wave)
  }
  function dispose() {
    mesh.skeleton.dispose()
    if (digits) material.dispose()
  }
  return { mesh, pose, dispose }
}
