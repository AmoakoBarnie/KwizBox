import { BufferGeometry, Float32BufferAttribute } from 'three'

// Model space. +X points to the thumb, +Z out of the palm and -Y
// along the fingers. All distances below the wrist are measured from it.
export const elbowHeight = 2.71
export const wristHeight = 2.19
export const armX = -0.02
export const armZ = -0.62

const circle = (n, fn) => Array.from({ length: n }, (_, j) =>
  fn(j, Math.cos(2 * Math.PI * j / n), Math.sin(2 * Math.PI * j / n)))

// Match the short, rounded digits and thick wrist of the bag hand.
// The palm and the joints use the same local frame and proportions.
const width = 1.08, length = 0.94, thickness = 1.18
const fingerShapes = [
  // name, root X, start, length, radius, resting bend, spread, tip drift
  ['index', 0.090, 0.226, 0.184, 0.030, 1.38, 0.163, -0.010],
  ['middle', 0.028, 0.234, 0.206, 0.031, 1.59, 0.021, -0.003],
  ['ring', -0.033, 0.225, 0.188, 0.029, 1.77, -0.052, 0.005],
  ['little', -0.088, 0.203, 0.147, 0.026, 1.93, -0.245, 0.011],
]

// Soft anatomical landmarks. The profile reaches zero at its boundary,
// so adjacent rings can blend without a hard change of slope.
function pad(distance, radius) {
  const t = Math.max(0, 1 - (distance / radius) ** 2)
  return t * t
}

// Soften the thumb and finger webs after joining them to the palm.
function softenWeb(triangles, rim, positions) {
  const links = new Map(rim.map(id => [id, []]))
  for (let i = 0; i < triangles.length; i++) {
    links.get(triangles[i])?.push(triangles[i % 3 === 2 ? i - 2 : i + 1])
  }
  for (let pass = 0; pass < 4; pass++) {
    const before = positions.slice()
    for (const [id, adjacent] of links) {
      for (let axis = 0; axis < 3; axis++) {
        const mean = adjacent.reduce((sum, j) => sum + before[3 * j + axis], 0) / adjacent.length
        positions[id * 3 + axis] += 0.55 * (mean - before[id * 3 + axis])
      }
    }
  }
}

export function waveHand() {
  const positions = [], triangles = [], tones = [], tints = [], digits = []
  function point(x, d, z, tone = 0.58, shade = 1, nail = 0, flush = 0) {
    const taper = Math.max(0, Math.min(1, (d + 0.13) / 0.13))
    positions.push(armX + x * (1 + (width - 1) * taper),
      wristHeight - (d > 0 ? length * d : d), armZ + z * (1 + (thickness - 1) * taper))
    // Multiply the original skin texture in linear light. Keep nail
    // beds translucent in appearance and add warmth to the finger pads.
    tints.push(shade + 0.47 * nail + 0.09 * flush, shade + 0.65 * nail,
      shade + 0.91 * nail + 0.04 * flush)
    return tones.push(Math.max(0, Math.min(1, tone))) - 1
  }
  // Record one continuous strip per digit. Its root ring blends into
  // the palm, then the other rings follow their two nearest joints.
  function digit(name, pivots, bend, spread) {
    const weights = [], start = tones.length
    digits.push({ name, start, weights, bend, spread,
      pivots: pivots.map(([x, d, z]) => [x * width, -d * length, z * thickness]) })
    return weight => {
      while (weights.length < tones.length - start) weights.push(weight)
    }
  }
  function join(a, b, socket = false) {
    for (let j = 0; j < a.length; j++) {
      // Leave an opening on the radial side for the thumb.
      if (socket && (j >= 38 || j < 4)) continue
      const k = (j + 1) % a.length
      triangles.push(a[j], a[k], b[j], a[k], b[k], b[j])
    }
    return b
  }
  function cap(loop, tip) {
    loop.forEach((v, i) => triangles.push(v, loop[(i + 1) % loop.length], tip))
  }

  // Keep the bind rings parallel. The rig places the upper rings along
  // a tangent arc at the elbow, leaving the lower forearm and hand free.
  const sections = []
  let ring
  for (const [y, rx, rz] of [
    [3.31, 0.065, 0.063],
    [3.24, 0.114, 0.113],
    [3.17, 0.132, 0.130],
    [3.11, 0.134, 0.132],
    [3.05, 0.133, 0.132],
    [2.99, 0.131, 0.129],
    [2.93, 0.129, 0.124],
    [2.91, 0.128, 0.122],
    [2.885, 0.126, 0.120],
    [2.86, 0.124, 0.118],
    [2.835, 0.121, 0.115],
    [2.81, 0.118, 0.113],
    [2.785, 0.115, 0.111],
    [2.76, 0.112, 0.109],
    [2.735, 0.109, 0.107],
    [elbowHeight, 0.108, 0.106],
    [2.685, 0.108, 0.1065],
    [2.66, 0.109, 0.108],
    [2.635, 0.111, 0.110],
    [2.61, 0.113, 0.111],
    [2.585, 0.114, 0.111],
    [2.56, 0.114, 0.109],
    [2.535, 0.113, 0.107],
    [2.51, 0.112, 0.104],
    [2.46, 0.107, 0.098],
    [2.41, 0.101, 0.091],
    [2.36, 0.094, 0.084],
    [2.31, 0.088, 0.076],
    [2.265, 0.084, 0.069],
    [2.23, 0.081, 0.064],
    [2.21, 0.080, 0.061],
    [wristHeight, 0.080, 0.059],
  ]) {
    // Match the grip side's tapered forearm. The thumb side is fuller
    // just below the elbow and flattens as it reaches the wrist.
    const forearm = pad(y - 2.51, 0.23), upper = pad(y - 3.05, 0.4)
    const next = circle(40, (_, c, s) => {
      const radial = 1 - 0.04 * upper + 0.055 * c * forearm
      const depth = 1 - 0.045 * upper - 0.045 * forearm * c * c
      return point(rx * c * radial, wristHeight - y, rz * s * depth,
        0.48 - 0.19 * s + 0.11 * c - 0.06 * pad(y - elbowHeight, 0.14),
        1 + 0.065 * c - 0.035 * pad(y - 2.20, 0.04) * Math.max(0, s) - 0.09 * pad(y - 3.13, 0.18))
    })
    if (ring) join(ring, next)
    else cap([...next].reverse(), point(0, wristHeight - y, 0))
    if (y >= 2.51) sections.push({ y, start: next[0], end: tones.length })
    ring = next
  }

  // The fleshy thumb pad and outer heel sit on either side of the
  // hollow of the palm. Offset successive rings along the two folds.
  const palm = [
    [0.024, 0.083, 0.058], [0.052, 0.091, 0.059], [0.078, 0.100, 0.059],
    [0.104, 0.109, 0.057], [0.131, 0.115, 0.054], [0.153, 0.119, 0.052],
    [0.162, 0.120, 0.051], [0.170, 0.121, 0.050], [0.186, 0.122, 0.048],
    [0.202, 0.120, 0.041], [0.218, 0.116, 0.033],
  ].map(([d, w, h], row) => {
    const flat = Math.min(1, (d / 0.218) ** 2)
    const loop = circle(40, (j, c, s) => {
      if (row > 1 && row < 5 && (j === 39 || j < 4)) return null
      const t = Math.min(j, 40 - j)
      const across = Math.min(1, Math.max(-1, (10 - t) / 8))
      const x = c + (across * 0.93 + 0.07 * c - c) * flat
      const depth = s + (Math.sign(s) * Math.min(1, Math.abs(s) * 2.7) - s) * flat
      const arch = flat * (0.014 - 0.026 * x * x + 0.014 * x)
      const palmSide = Math.max(0, depth), back = Math.max(0, -depth)
      const heel = pad(d - 0.094, 0.103)
      const muscle = heel * (0.020 * pad(x - 0.53, 0.69) + 0.012 * pad(x + 0.67, 0.63))
      const hollow = 0.006 * pad(x + 0.1, 0.60) * pad(d - 0.129, 0.088)
      // The short distal crease fades before it reaches the index pad.
      const fold = row === 6 ? palmSide * pad(x + 0.49, 0.76) : 0
      const seam = pad(x - 0.01 - 45 * (d - 0.051) ** 2, 0.19) * heel * palmSide
      const curve = (0.009 * x + 0.017 * x * x) * pad(d - 0.162, 0.06) * palmSide
      // Round the four knuckles individually. The metacarpals taper
      // down towards the wrist, with a slight valley between each pair.
      const crest = (1 - Math.cos(Math.PI * 4 * x)) * 0.5
      const knuckle = crest * pad(d - 0.189, 0.075)
      const z = h * depth + palmSide * (muscle - hollow + 0.002 * knuckle)
        - 0.0007 * fold - 0.0013 * seam - back * (0.006 * knuckle + 0.004 * crest * heel)
      const tone = 0.44 + 0.26 * s + 0.16 * knuckle + 5 * muscle - 0.19 * fold - 0.24 * seam
      // Leave room for the thumb to oppose the fingers as they curl.
      const web = 0.009 * pad(x - 1, 0.25) * pad(d - 0.161, 0.059)
      const valley = (1 - crest) * pad(d - 0.223, 0.047)
      const shade = 1 + 0.07 * palmSide - 0.08 * fold - 0.16 * seam - 0.20 * valley
      return point(w * x, d + arch + curve + web, z, tone, shade, 0, 0.17 * palmSide)
    })
    ring = join(ring, loop, row >= 2 && row <= 5)
    return ring
  })

  // The rim of the opening becomes the thumb. Rotate the cross-sections
  // from the side of the palm towards the tip. The lower edge forms the web.
  let thumb = [...palm[1].slice(38), ...palm[1].slice(0, 5),
    palm[2][4], palm[3][4], palm[4][4],
    ...palm[5].slice(0, 5).reverse(), ...palm[5].slice(38).reverse(),
    palm[4][38], palm[3][38], palm[2][38]]
  const rim = [...thumb, ...palm[8], ...palm[9]]
  const thumbWeights = digit('thumb', [[0.109, 0.12, 0.031], [0.16, 0.14, 0.048],
    [0.18, 0.19, 0.068]])
  for (const [x, d, z, r, tilt, weight] of [
    [0.138, 0.107, 0.026, 0.041, 0.18, 0.43], [0.159, 0.13, 0.045, 0.038, 0.51, 1.17],
    [0.169, 0.154, 0.057, 0.036, 0.68, 1.83], [0.18, 0.178, 0.064, 0.035, 1.04, 2.12],
    [0.185, 0.190, 0.067, 0.033, 1.15, 2.5], [0.190, 0.202, 0.070, 0.032, 1.21, 2.88],
    [0.196, 0.217, 0.075, 0.032, 1.24, 3], [0.200, 0.232, 0.078, 0.029, 1.27, 3],
    [0.202, 0.241, 0.080, 0.024, 1.3, 3], [0.204, 0.249, 0.082, 0.015, 1.32, 3],
  ]) {
    thumb = join(thumb, circle(20, j => {
      const a = (j - 3) * Math.PI / 10
      const s = Math.sin(a), crease = d === 0.19 ? Math.max(0, s) ** 2 : 0
      const u = r * Math.cos(a), v = r * s - 0.00045 * crease
      const nail = pad(d - 0.225, 0.035) * pad(s + 1, 0.56)
      // Narrow the web-facing side of the thumb at its base.
      const edge = Math.max(0, -Math.cos(a)) * pad(d - 0.13, 0.065)
      const reach = pad(d - 0.253, 0.125)
      return point(x + u * Math.sin(tilt) + 0.009 * edge + 0.023 * reach,
        d - u * Math.cos(tilt) - 0.005 * edge + 0.011 * reach, z + v - 0.002 * nail,
        0.53 + 0.24 * s - 0.069 * crease + 0.7 * nail,
        1 + 0.06 * s - 0.038 * crease - 0.24 * edge, nail, pad(d - 0.222, 0.041))
    }))
    thumbWeights(weight)
    if (d <= 0.138) rim.push(...thumb)
  }
  cap(thumb, point(0.228, 0.264, 0.083, 0.72))
  thumbWeights(3)

  // Share each web between adjacent finger loops, including its edge
  // on the back of the hand. No separate cylinders inside the palm.
  const webs = [[ring[2], ring[1], ring[0], ring[39], ring[38]]]
  for (const j of [6, 10, 14]) {
    const x = (positions[3 * ring[j]] - armX) / width
    const d = (wristHeight - positions[3 * ring[j] + 1]) / length
    webs.push([ring[j], point(x, d + 0.004, 0.018, 0.36, 0.78), point(x, d + 0.006, 0, 0.26, 0.69),
      point(x, d + 0.004, -0.018, 0.36, 0.78), ring[40 - j]])
  }
  webs.push(ring.slice(18, 23))

  fingerShapes.forEach(([name, root, base, size, radius, bend, spread, drift], i) => {
    const j = 2 + 4 * i
    let loop = [...webs[i].slice(0, 3).reverse(), ...ring.slice(j + 1, j + 4),
      ...webs[i + 1], ...ring.slice(37 - j, 40 - j), webs[i][4], webs[i][3]]
    rim.push(...loop)
    const fingerWeights = digit(name, [0, 0.44, 0.70].map(u =>
      [root, base + u * size, 0.004]), bend, spread)
    // Distance, radius and joint coordinate (0 wrist, 1 knuckle,
    // 2 middle joint, 3 end joint). Blend across the creases.
    for (const [u, girth, weight] of [
      [0.11, 1, 0.74], [0.20, 0.98, 1], [0.31, 0.948, 1.13], [0.39, 0.934, 1.35],
      [0.44, 0.925, 1.5], [0.49, 0.906, 1.65], [0.56, 0.866, 1.87], [0.65, 0.837, 2.26],
      [0.70, 0.824, 2.5], [0.75, 0.805, 2.74], [0.81, 0.78, 2.94], [0.88, 0.76, 3],
      [0.93, 0.71, 3], [0.967, 0.58, 3], [0.99, 0.34, 3],
    ]) {
      loop = join(loop, circle(16, (_, c, s) => {
        // Fuller pads between the flexion creases, a slight ridge on
        // the back of each joint and a short, flattened nail bed.
        const front = Math.max(0, s), back = Math.max(0, -s)
        const joint = pad(u - 0.44, 0.11) + pad(u - 0.7, 0.085)
        const crease = (u === 0.44 || u === 0.7) ? front ** 2 : 0
        const nail = pad(u - 0.863, 0.143) * pad(1 - back, 0.54)
        const pulp = front * pad(u - 0.85, 0.19)
        const tip = pad(u - 1, 0.66)
        const r = radius * girth
        // Broad faces and narrower sides follow the grip's softened planes.
        const z = 0.004 + r * s * (0.90 + 0.15 * c * c) + radius * (0.07 * pulp
          - 0.009 * crease - 0.048 * back * joint - 0.07 * nail + 0.12 * tip)
        const tone = 0.48 + 0.24 * s + 0.77 * nail + 0.16 * pulp - 0.069 * crease
        const shade = 1 + 0.09 * front - 0.015 * crease - 0.25 * pad(u, 0.33) * c * c
        const x = root + drift * u * u + r * c * (1 + 0.12 * s * s)
        return point(x, base + u * size + 0.0005 * c * joint, z,
          tone, shade, nail, pulp + 0.18 * joint)
      }))
      if (u <= 0.2) rim.push(...loop)
      fingerWeights(weight)
    }
    cap(loop, point(root + drift, base + size, 0.008, 0.73))
    fingerWeights(3)
  })

  softenWeb(triangles, rim, positions)
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3))
  shape.setIndex(triangles)
  shape.computeVertexNormals()
  return { shape, sections, digits, tones, tints }
}
