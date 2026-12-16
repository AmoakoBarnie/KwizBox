import { BufferGeometry, Float32BufferAttribute } from 'three'

// Model space. +X points to the thumb, +Z out of the palm and -Y
// along the fingers. All distances below the wrist are measured from it.
export const elbowHeight = 2.71
export const wristHeight = 2.19
export const armX = -0.02
export const armZ = -0.62

const circle = (n, fn) => Array.from({ length: n }, (_, j) =>
  fn(j, Math.cos(2 * Math.PI * j / n), Math.sin(2 * Math.PI * j / n)))

// Centre, lateral spread, knuckle height below wrist, free length,
// radius and resting flexion. The little finger curls the furthest.
const fingers = [
  [0.089, 0.054, 0.228, 0.202, 0.029, 0.86],
  [0.027, 0.009, 0.233, 0.224, 0.030, 1.03],
  [-0.033, -0.033, 0.224, 0.205, 0.028, 1.23],
  [-0.087, -0.071, 0.209, 0.158, 0.024, 1.41],
]

// Round the thumb web after joining it to the palm. Use the same
// neighbours for the base and the offset so both poses stay smooth.
function softenWeb(triangles, rim, positions, curl) {
  const links = new Map(rim.map(id => [id, []]))
  for (let i = 0; i < triangles.length; i++) {
    links.get(triangles[i])?.push(triangles[i % 3 === 2 ? i - 2 : i + 1])
  }
  for (const data of [positions, curl]) {
    for (let pass = 0; pass < 4; pass++) {
      const before = data.slice()
      for (const [id, adjacent] of links) {
        for (let axis = 0; axis < 3; axis++) {
          const mean = adjacent.reduce((sum, j) => sum + before[3 * j + axis], 0) / adjacent.length
          data[id * 3 + axis] += 0.55 * (mean - before[id * 3 + axis])
        }
      }
    }
  }
}

export function waveHand() {
  const positions = [], triangles = [], curl = [], tones = []
  function point(x, d, z, tone = 0.58, dx = 0, dd = 0, dz = 0) {
    positions.push(armX + x, wristHeight - d, armZ + z)
    curl.push(dx, -dd, dz)
    return tones.push(tone) - 1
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

  // The elbow and wrist rings share their respective bone pivots.
  let ring
  for (const [y, cx, cz, rx, rz] of [
    [3.06, -0.025, 0.081, 0.084, 0.084],
    [2.97, -0.025, 0.064, 0.121, 0.115],
    [2.85, -0.02, 0.029, 0.123, 0.12],
    [2.77, -0.012, 0.009, 0.12, 0.116],
    [2.738, -0.007, 0.004, 0.115, 0.112],
    [elbowHeight, 0, 0, 0.114, 0.112],
    [2.68, 0, 0, 0.112, 0.11],
    [2.64, 0, 0, 0.112, 0.111],
    [2.56, 0, 0, 0.115, 0.109],
    [2.45, 0, 0, 0.105, 0.097],
    [2.32, 0, 0, 0.087, 0.079],
    [2.23, 0, 0, 0.075, 0.062],
    [wristHeight, 0, 0, 0.072, 0.054],
  ]) {
    const next = circle(40, (_, c, s) => point(cx + rx * c, wristHeight - y, cz + rz * s))
    if (ring) join(ring, next)
    else cap([...next].reverse(), point(cx, wristHeight - y, cz))
    ring = next
  }

  // Round at the wrist, flatten towards the row of knuckles. Raise
  // the pads on either side and cup the middle of the palm.
  const palm = [[0.025, 0.075, 0.053], [0.054, 0.083, 0.057],
    [0.083, 0.094, 0.059], [0.114, 0.103, 0.057], [0.144, 0.111, 0.054],
    [0.166, 0.115, 0.048], [0.185, 0.117, 0.046], [0.2, 0.118, 0.042],
    [0.218, 0.118, 0.035]].map(([d, w, h], row) => {
    const flat = Math.min(1, (d / 0.21) ** 2)
    const loop = circle(40, (j, c, s) => {
      if (row > 1 && row < 5 && (j === 39 || j < 4)) return null
      const t = Math.min(j, 40 - j)
      const across = Math.min(1, Math.max(-1, (10 - t) / 8))
      const x = c + (across * 0.93 + 0.07 * c - c) * flat
      const depth = s + (Math.sign(s) * Math.min(1, Math.abs(s) * 2.7) - s) * flat
      const pad = 0.027 * Math.sin(Math.PI * d / 0.22) * (x > 0 ? 1.4 : 1)
      const fold = row === 5 ? 0.004 * Math.max(0, s) : 0
      const z = h * depth + (depth > 0 ? pad * (x * x - 0.16) * depth : 0) - fold
      const arch = flat * (0.013 - 0.023 * x * x + 0.013 * x)
      return point(w * x, d + arch + (row === 5 ? 0.009 * x * s : 0), z, 0.51 + 0.28 * s - 48 * fold)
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
  const rim = [...thumb]
  for (const [x, d, z, r, tilt] of [
    [0.13, 0.112, 0.029, 0.044, 0.20], [0.151, 0.138, 0.052, 0.038, 0.59],
    [0.162, 0.16, 0.062, 0.035, 0.78], [0.173, 0.18, 0.064, 0.036, 0.86],
    [0.181, 0.19, 0.068, 0.032, 0.91], [0.195, 0.212, 0.074, 0.032, 1],
    [0.201, 0.225, 0.076, 0.029, 1.1], [0.206, 0.234, 0.077, 0.024, 1.15],
    [0.21, 0.242, 0.078, 0.015, 1.15],
  ]) {
    const flex = Math.max(0, (d - 0.12) / 0.128)
    thumb = join(thumb, circle(20, j => {
      const a = (j - 3) * Math.PI / 10
      const u = r * Math.cos(a), v = r * Math.sin(a)
      const turn = 0.38 * flex
      return point(x + u * Math.sin(tilt), d - u * Math.cos(tilt), z + v,
        0.6 + 0.18 * Math.sin(a), -0.061 * flex + u * (Math.sin(tilt + turn) - Math.sin(tilt)),
        0.03 * flex + u * (Math.cos(tilt) - Math.cos(tilt + turn)), 0.050 * flex)
    }))
    if (d <= 0.138) rim.push(...thumb)
  }
  cap(thumb, point(0.213, 0.248, 0.078, 0.72, -0.061, 0.03, 0.05))

  // Share each web between adjacent finger loops, including its edge
  // on the back of the hand. No separate cylinders inside the palm.
  const webs = [[ring[2], ring[1], ring[0], ring[39], ring[38]]]
  for (const j of [6, 10, 14]) {
    const x = positions[3 * ring[j]] - armX
    const d = wristHeight - positions[3 * ring[j] + 1]
    webs.push([ring[j], point(x, d + 0.004, 0.018, 0.36), point(x, d + 0.006, 0, 0.26),
      point(x, d + 0.004, -0.018, 0.36), ring[40 - j]])
  }
  webs.push(ring.slice(18, 23))

  fingers.forEach(([root, spread, base, length, radius, flexion], i) => {
    const j = 2 + 4 * i
    let loop = [...webs[i].slice(0, 3).reverse(), ...ring.slice(j + 1, j + 4),
      ...webs[i + 1], ...ring.slice(37 - j, 40 - j), webs[i][4], webs[i][3]]
    let last = 0, restD = 0, restZ = 0
    // Rows give distance along the digit, girth and fraction of total bend.
    for (const [u, width, flex] of [
      [0.135, 1, 0.22], [0.26, 0.92, 0.22], [0.385, 0.96, 0.22], [0.44, 0.94, 0.43],
      [0.505, 0.88, 0.69], [0.635, 0.84, 0.69], [0.70, 0.85, 0.83], [0.765, 0.79, 1],
      [0.84, 0.8, 1], [0.89, 0.76, 1], [0.94, 0.64, 1], [0.98, 0.41, 1], [1, 0, 1],
    ]) {
      // Fold each segment about its own joint in the relaxed pose.
      const bend = flexion * flex
      restD += length * (u - last) * Math.cos(bend)
      restZ += length * (u - last) * Math.sin(bend)
      last = u
      function sample(c, s) {
        const r = radius * width
        const fan = spread * (u + 0.19 * Math.sin(Math.PI * u))
        const x = root + fan + r * c
        const d = base + u * length
        const z = 0.004 + (0.014 + i * 0.007) * u ** 2 + r * s
        const crease = (u === 0.44 || u === 0.70) && s > 0
        const nail = u >= 0.74 && u < 0.98 && s < -0.67
        const tone = (nail ? 0.97 : 0.59 + 0.18 * s) - (crease ? 0.27 : 0)
        return point(x, d, z, tone, 0.14 * spread * u - fan,
          base + restD - r * s * Math.sin(bend) - d,
          0.004 + restZ + r * s * Math.cos(bend) - z)
      }
      if (width) loop = join(loop, circle(16, (_, c, s) => sample(c, s)))
      else cap(loop, sample(0, 0))
    }
  })

  softenWeb(triangles, rim, positions, curl)
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3))
  shape.setIndex(triangles)
  shape.computeVertexNormals()
  return { shape, curl, tones }
}
