import { BufferAttribute } from 'three'
import { waveHand } from './waveHand.js'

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

export function freeArm(geometry) {
  const { position } = geometry.attributes
  const count = position.count
  const arm = new Uint8Array(count)
  if (count !== 32130) return null
  for (let i = 0; i < armRanges.length; i += 2) {
    arm.fill(1, armRanges[i], armRanges[i + 1] + 1)
  }
  // Keep the sleeve and close the two openings in the dress. The old
  // fist is welded to the skirt and has no usable extended fingers.
  const indices = geometry.index.array
  const keep = [], patches = []
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2]
    const sum = arm[a] + arm[b] + arm[c]
    const y = Math.min(position.getY(a), position.getY(b), position.getY(c))
    if (sum === 0 || y >= 2.96) keep.push(a, b, c)
    else if (sum === 1 && y < 2.7) patches.push({ i, elbow: y > 2.25 })
  }
  if (patches.length !== 46) return null

  // Reindex the walking copy, keeping the cached GLB intact. Both
  // renderers consume one mesh with the same material and UV atlas.
  const original = [...new Set(keep)]
  const remap = new Uint16Array(count)
  original.forEach((id, i) => { remap[id] = i })
  const next = keep.map(id => remap[id])
  const { shape, digits, tones } = waveHand()
  const lining = original.length + 3 * patches.length
  const base = lining + 4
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
      copy(original.length + j, name === 'uv' ? 24863 : indices[i + j % 3])
    }
    for (let i = lining; i < base; i++) copy(i, 24863)
    if (shape.attributes[name]) array.set(shape.attributes[name].array, base * size)
    else if (name !== 'uv') for (let i = base; i < n; i++) copy(i, 31807)
    geometry.setAttribute(name, new BufferAttribute(array, size, attr.normalized))
  }
  // Sample the bag hand itself. These landmarks span the shadow
  // beside its strap, the knuckles and the outer edge of its wrist.
  const atlas = geometry.attributes.uv
  const shade = remap[2256], light = remap[4230]
  const u = atlas.getX(shade), v = atlas.getY(shade)
  const du = atlas.getX(light) - u, dv = atlas.getY(light) - v
  tones.forEach((tone, i) => atlas.setXY(base + i, u + tone * du, v + tone * dv))
  for (let k = 0; k < patches.length; k++) {
    const { i, elbow } = patches[k]
    for (let j = 0; j < 3; j++) {
      const slot = original.length + k * 3 + j
      next.push(slot)
      geometry.attributes.normal.setXYZ(slot, 0, 0, -1)
      if (!arm[indices[i + j]]) continue
      if (elbow) geometry.attributes.position.setXYZ(slot, 0.04, 2.46, -0.56)
      else geometry.attributes.position.setXYZ(slot, 0.19, 1.95, -0.65)
    }
  }
  // The original fist hid an unstitched UV seam. Line the opening
  // just inside the fabric so it stays closed through the turn.
  const { position: points, normal } = geometry.attributes
  points.setXYZ(lining, -0.12, 2.13, -0.594)
  points.setXYZ(lining + 1, 0.32, 2.13, -0.578)
  points.setXYZ(lining + 2, 0.32, 1.78, -0.64)
  points.setXYZ(lining + 3, -0.12, 1.78, -0.69)
  for (let i = lining; i < base; i++) normal.setXYZ(i, -0.25, 0.16, -0.95)
  next.push(lining, lining + 1, lining + 2, lining, lining + 2, lining + 3)
  for (const i of shape.index.array) next.push(base + i)
  geometry.setIndex(next)
  return { mask, base, digits }
}
