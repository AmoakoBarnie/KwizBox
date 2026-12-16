import { BufferAttribute } from 'three'

// Inclusive vertex ranges of the free arm on youth_female_mascot.glb.
// Fitted along the skin / uniform colour boundary on the welded mesh.
// The hand and elbow both share faces with the dress. Reassign those
// faces to close each side separately before moving the arm.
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
  if (count !== 32130) return arm
  for (let i = 0; i < armRanges.length; i += 2) {
    arm.fill(1, armRanges[i], armRanges[i + 1] + 1)
  }
  // Four small caps, one on either side of each point of contact.
  const patches = []
  const indices = geometry.index.array
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2]
    const sum = arm[a] + arm[b] + arm[c]
    if (!sum || sum === 3) continue
    const y = Math.min(position.getY(a), position.getY(b), position.getY(c))
    if (y >= 2.7) continue // Preserve the sleeve and shoulder seam.
    const side = sum === 2 ? 1 : 0
    const corner = arm[a] !== side ? 0 : arm[b] !== side ? 1 : 2
    patches.push({ i, corner, side, elbow: y > 2.25 })
  }
  if (patches.length !== 110) return arm.fill(0)
  // Cap faces need separate UVs. Otherwise the new edges cut across
  // unrelated islands of the texture atlas. Reuse a local colour sample.
  const n = count + patches.length * 3
  const mask = new Uint8Array(n)
  mask.set(arm)
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const size = attr.itemSize
    const array = new attr.array.constructor(n * size)
    array.set(attr.array)
    for (let k = 0; k < patches.length; k++) {
      const { i, corner, side } = patches[k]
      for (let j = 0; j < 3; j++) {
        const sample = side ? 31807 : 24863
        const index = name === 'uv' || j === corner ? sample : indices[i + j]
        const start = index * size
        array.set(attr.array.subarray(start, start + size), (count + k * 3 + j) * size)
      }
    }
    geometry.setAttribute(name, new BufferAttribute(array, size, attr.normalized))
  }
  const { position: p, normal } = geometry.attributes
  for (let k = 0; k < patches.length; k++) {
    const { i, corner, side, elbow } = patches[k]
    const base = count + k * 3
    mask.fill(side, base, base + 3)
    indices.set([base, base + 1, base + 2], i)
    // The new inside surface of the arm faces the dress (+Z).
    // Smooth the shading across the entire patch, including UV seams.
    const sign = side ? 1 : -1
    for (let j = 0; j < 3; j++) {
      normal.setXYZ(base + j, 0, 0, sign)
    }
    if (elbow) p.setXYZ(base + corner, 0.04, 2.46, side ? -0.59 : -0.56)
    else p.setXYZ(base + corner, 0.19, 1.95, side ? -0.675 : -0.65)
  }
  return mask
}
