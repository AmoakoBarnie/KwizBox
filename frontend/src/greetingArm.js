import { BufferAttribute, MathUtils, Vector2 } from 'three'
import { armX, waveHand, wristHeight } from './waveHand.js'

// Inclusive vertex ranges of the free arm on youth_female_mascot.glb.
// Fitted along the skin / uniform colour boundary on the welded mesh.
// The hand and elbow both share faces with the dress. Reassign those
// faces to close the uniform before fitting the articulated arm.
const armRanges = [
  24999, 24999, 25007, 25013, 28545, 28545, 28547, 28549, 28552, 28620, 28818, 28819,
  28821, 28821, 28823, 28828, 28830, 28830, 28832, 28835, 28838, 28839, 28842, 28843,
  28847, 28849, 28853, 28857, 28861, 28868, 28870, 28875, 28882, 28883, 28956, 28956,
  29009, 29020, 29022, 29022, 29025, 29026, 29029, 29035, 29044, 29048, 29050, 29070,
  30067, 30067, 30085, 30088, 30107, 30110, 30113, 30117, 30119, 30204, 30758, 30758,
  30760, 30766, 30815, 30828, 30830, 30850, 30863, 30864, 30867, 30867, 30870, 30870,
  30874, 30912, 30996, 31011, 31161, 31162, 31164, 31167, 31172, 31173, 31175, 31285,
  31323, 31323, 31328, 31328, 31340, 31341, 31343, 31346, 31348, 31511, 31522, 31523,
  31526, 31527, 31532, 31548, 31551, 31588, 31592, 31608, 31611, 31612, 31614, 31617,
  31619, 31724, 31726, 31728, 31730, 31730, 31732, 31881, 31883, 31931, 31996, 31997,
  31999, 32009, 32011, 32012, 32014, 32014, 32017, 32098,
]

// Continue the senior girl's backpack strap through the section
// previously covered by her fist. The ends tuck underneath the buckles.
const strapRows = [
  // height, front, inner and outer edge
  [3.34, 0.269, -0.34, -0.46],
  [3.41, 0.383, -0.32, -0.47],
  [3.53, 0.438, -0.31, -0.47],
  [3.64, 0.462, -0.30, -0.46],
  [3.72, 0.391, -0.30, -0.46],
  [3.82, 0.237, -0.31, -0.44],
]

// The youth girl's original elbow and fist also left skin colour baked
// into the pleats immediately around the two openings. Bound those
// contact areas in the undeformed GLB, independent of the current pose.
function besideOldArm(position, i) {
  const z = position.getZ(i)
  if (z > -0.51) return false
  const x = position.getX(i), y = position.getY(i)
  return (y > 2.39 && y < 2.61 && x > 0 && x < 0.1) ||
    (y > 1.8 && y < 2.11 && x > 0.055 && x < 0.31 && z < -0.58)
}

export function freeArm(geometry, fit) {
  const { position } = geometry.attributes
  const count = position.count
  const arm = new Uint8Array(count)
  if (count !== (fit?.count ?? 32130)) return null
  const ranges = fit?.ranges ?? armRanges
  for (let i = 0; i < ranges.length; i += 2) {
    arm.fill(1, ranges[i], ranges[i + 1] + 1)
  }
  // Keep the sleeve and close the two openings in the dress. The old
  // fist is welded to the skirt and has no usable extended fingers.
  const indices = geometry.index.array
  const keep = [], patches = [], pleats = [], cuff = []
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2]
    const sum = arm[a] + arm[b] + arm[c]
    const y = Math.min(position.getY(a), position.getY(b), position.getY(c))
    if (!fit && !sum && y > 1.72 && y < 2.62 &&
      (besideOldArm(position, a) || besideOldArm(position, b) || besideOldArm(position, c))) {
      pleats.push({ i, fabric: true })
    } else if (sum === 0) keep.push(a, b, c)
    else if (fit && sum === 1) {
      // Close each cut edge onto its own fabric panel, keeping the
      // shoulder opening under the new arm and away from the pocket.
      const front = (position.getX(a) + position.getX(b) + position.getX(c)) / 3
      const anchor = fit.strap ? (front > 0.15 && fit.strap) : (y < 2.75 && fit.pocket)
      if (anchor) patches.push({ i, anchor })
      else patches.push({ i, anchor: [fit.offset[0] - 0.06, 2.98 + fit.offset[1], -0.585] })
    } else if (sum === 1 && y >= 2.7) cuff.push({ i, sleeve: true })
    else if (sum === 1) patches.push({ i, elbow: y > 2.25 })
  }
  if (patches.length !== (fit?.edges ?? 46) || (!fit && cuff.length !== 25)) return null
  // Give these faces their own fabric UVs. Never drag a shared edge
  // across the atlas or flatten the original folds and their normals.
  patches.unshift(...cuff)
  patches.push(...pleats)

  // Reindex the walking copy, keeping the cached GLB intact. Both
  // renderers consume one mesh with the same material and UV atlas.
  const original = [...new Set(keep)]
  const remap = new Uint16Array(count)
  original.forEach((id, i) => { remap[id] = i })
  const next = keep.map(id => remap[id])
  const { shape, digits, tones, tints } = waveHand()
  const lining = original.length + 3 * patches.length
  const base = lining + (fit?.strap ? strapRows.length * 4 : fit ? 0 : 4)
  if (fit) shape.translate(...fit.offset)
  const n = base + shape.attributes.position.count
  const mask = new Uint8Array(n)
  original.forEach((id, i) => { mask[i] = arm[id] })
  mask.fill(1, base)
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    if (name === 'skinWeight' || name === 'skinIndex') continue
    const size = attr.itemSize
    const array = new attr.array.constructor(n * size)
    function copy(to, from) {
      for (let j = 0; j < size; j++) array[to * size + j] = attr.array[from * size + j]
    }
    original.forEach((id, i) => copy(i, id))
    for (let j = 0; j < patches.length * 3; j++) {
      const { i } = patches[Math.floor(j / 3)]
      copy(original.length + j, name === 'uv' ? (fit?.fabric ?? 24863) : indices[i + j % 3])
    }
    for (let i = lining; i < base; i++) copy(i, fit?.strap ? 28354 : 24863)
    if (shape.attributes[name]) array.set(shape.attributes[name].array, base * size)
    else if (name !== 'uv') for (let i = base; i < n; i++) copy(i, fit?.fabric ?? 31807)
    geometry.setAttribute(name, new BufferAttribute(array, size, attr.normalized))
  }
  const color = new Float32Array(3 * n).fill(1)
  color.set(tints, 3 * base)
  geometry.setAttribute('color', new BufferAttribute(color, 3))
  const atlas = geometry.attributes.uv
  if (fit) {
    const [x, y, span] = fit.ramp
    tones.forEach((t, i) => atlas.setXY(base + i, (x + 0.5 + span * t) / 512, (y + 0.5) / 512))
  } else {
    // Transfer the original grip's skin island from knuckles to wrist.
    // Keep both coordinates inside the four landmarks, clear of the bag.
    const [knuckle, outer, wrist, heel] = [2256, 4230, 2248, 2200].map(id =>
      new Vector2().fromBufferAttribute(atlas, remap[id]))
    const top = new Vector2(), bottom = new Vector2()
    const points = shape.attributes.position
    tones.forEach((tone, i) => {
      const x = points.getX(i) - armX
      const y = points.getY(i) - wristHeight
      const across = MathUtils.clamp(0.22 + 0.55 * tone + 1.62 * x, 0, 1)
      const along = MathUtils.clamp(0.64 + 1.54 * y - 0.82 * x, 0, 1)
      top.lerpVectors(knuckle, outer, across)
      bottom.lerpVectors(wrist, heel, across)
      top.lerp(bottom, along)
      atlas.setXY(base + i, top.x, top.y)
    })
  }
  // The tight curves of the fingers catch much sharper highlights than
  // the grip. Store a minimum roughness only on the new arm, blending
  // the forearm into the palm over the width of the wrist.
  const finish = new Uint8Array(n)
  for (let i = 0; i < tones.length; i++) {
    const y = shape.attributes.position.getY(i) - (fit?.offset[1] ?? 0)
    const hand = 1 - MathUtils.smoothstep(y, wristHeight - 0.1, wristHeight + 0.075)
    finish[base + i] = Math.round(255 * (0.46 + 0.105 * hand))
    // The center of the younger girl's grip is warmer than its wrist.
    // Compensate for the cooler texels as the new palm turns toward us.
    if (!fit) {
      const offset = 3 * (base + i)
      color[offset] *= 1 + 0.082 * hand
      color[offset + 1] *= 1 + 0.019 * hand
      color[offset + 2] *= 1 - 0.085 * hand
    }
  }
  geometry.setAttribute('skinFinish', new BufferAttribute(finish, 1, true))
  for (let k = 0; k < patches.length; k++) {
    const { i, elbow, anchor, fabric, sleeve } = patches[k]
    for (let j = 0; j < 3; j++) {
      const slot = original.length + k * 3 + j
      next.push(slot)
      if (fabric) continue
      if (sleeve) {
        // Stitch the sleeve rim to a point inside the new upper arm.
        // Only the centre follows the shoulder. The rim stays on the shirt.
        atlas.copyAt(slot, atlas, remap[2248])
        if (arm[indices[i + j]]) {
          mask[slot] = 1
          geometry.attributes.position.setXYZ(slot, -0.045, 2.94, -0.57)
          geometry.attributes.normal.setXYZ(slot, 0.5, -0.86, 0)
        }
        continue
      }
      if (fit?.strap) geometry.attributes.normal.setXYZ(slot, 0.95, 0, -0.3)
      else geometry.attributes.normal.setXYZ(slot, 0, 0, -1)
      if (!arm[indices[i + j]]) continue
      if (anchor) geometry.attributes.position.setXYZ(slot, ...anchor)
      else if (elbow) geometry.attributes.position.setXYZ(slot, 0.04, 2.46, -0.56)
      else geometry.attributes.position.setXYZ(slot, 0.19, 1.95, -0.65)
    }
  }
  if (!fit) {
    // The original fist hid an unstitched UV seam. Line the opening
    // just inside the fabric so it stays closed through the turn.
    const { position: points, normal } = geometry.attributes
    points.setXYZ(lining, -0.12, 2.13, -0.594)
    points.setXYZ(lining + 1, 0.32, 2.13, -0.578)
    points.setXYZ(lining + 2, 0.32, 1.78, -0.64)
    points.setXYZ(lining + 3, -0.12, 1.78, -0.69)
    for (let i = lining; i < base; i++) normal.setXYZ(i, -0.25, 0.16, -0.95)
    // Borrow a clean strip of navy fabric beside the next pleat on
    // the 512px atlas. Project by position so the cut and its lining
    // sample the same weave as the surrounding triangles.
    for (let i = original.length + 3 * cuff.length; i < base; i++) {
      const u = 136 + 13 * points.getX(i)
      const v = 211 + 9 * (points.getY(i) - 1.78)
      atlas.setXY(i, u / 512, v / 512)
    }
    next.push(lining, lining + 1, lining + 2, lining, lining + 2, lining + 3)
  }
  if (fit?.strap) {
    const { position: points, normal } = geometry.attributes
    strapRows.forEach(([y, x, inner, outer], row) => {
      for (let column = 0; column < 4; column++) {
        const i = lining + 4 * row + column
        if (column === 3) {
          points.setXYZ(i, x - 0.136, y, outer + 0.02)
          normal.setXYZ(i, 0, 0, -1)
        } else {
          points.setXYZ(i, x - 0.018 * column + (column === 1 ? 0.012 : 0), y,
            inner + (outer - inner) * column / 2)
          normal.setXYZ(i, 0.94, (row - 2) * 0.12, -0.27 * column)
        }
        if (row && column) next.push(i - 5, i - 4, i, i - 5, i, i - 1)
      }
    })
  }
  for (const i of shape.index.array) next.push(base + i)
  geometry.setIndex(next)
  return { mask, base, digits }
}
