import { BufferGeometry, Float32BufferAttribute } from 'three'

// Model units, with +X towards the thumb, +Z out of the palm and
// fingers along -Y. The elbow and wrist rings share their bone pivots.
export const elbowHeight = 2.71
export const wristHeight = 2.19
export const armX = -0.02
export const armZ = -0.62

export function waveHand() {
  const positions = [], triangles = [], curl = []
  // Each row is a cross-section [height, centre X, centre Z, X and Z radii].
  // Reuse the outline in both poses so the fingers relax without a swap.
  function surface(rows, sides, finger = false) {
    const first = positions.length / 3
    for (const [r, [y, cx, cz, rx, rz]] of rows.entries()) {
      for (let j = 0; j < sides; j++) {
        const a = 2 * Math.PI * j / sides
        const x = cx + rx * Math.cos(a), z = cz + rz * Math.sin(a)
        positions.push(armX + x, y, armZ + z)
        // Fingers curve into the palm between greetings.
        const bend = finger ? Math.max(0, wristHeight - y - 0.15) : 0
        curl.push(-cx * 0.82 * bend, 0.84 * bend ** 2, 1.2 * bend ** 2)
        if (!r) continue
        const i = first + (r - 1) * sides
        const u = i + j, v = i + (j + 1) % sides
        triangles.push(u, v, u + sides, v, v + sides, u + sides)
      }
    }
    const last = positions.length / 3 - sides
    for (let j = 1; j < sides - 1; j++) {
      triangles.push(first, first + j + 1, first + j, last, last + j, last + j + 1)
    }
  }

  // Taper into the sleeve above the elbow and broaden below the wrist.
  surface([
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
    [2.32, 0, 0, 0.089, 0.078],
    [2.23, 0, 0, 0.079, 0.064],
    [wristHeight, 0, 0, 0.081, 0.062],
    [2.15, 0.004, 0.002, 0.101, 0.068],
    [2.1, 0.002, 0.004, 0.122, 0.074],
    [2.04, -0.001, 0.003, 0.136, 0.067],
    [1.99, 0, 0, 0.135, 0.054],
    [1.971, 0.008, -0.002, 0.112, 0.042],
    [1.958, 0.013, -0.003, 0.082, 0.022],
  ], 20)

  // Knuckles, middle joints and rounded tips. The little finger starts
  // higher on the palm and the thumb is offset towards the viewer.
  for (const [root, spread, length, radius] of [
    [-0.096, -0.072, 0.17, 0.032],
    [-0.034, -0.027, 0.222, 0.037],
    [0.033, 0.017, 0.249, 0.039],
    [0.098, 0.065, 0.227, 0.037],
  ]) {
    surface([[0, 1.05], [0.21, 1], [0.48, 0.88], [0.56, 0.89], [0.78, 0.80],
      [0.88, 0.75], [0.94, 0.65], [0.985, 0.39], [1, 0.12]].map(([u, scale]) =>
      [2.021 - length * u, root + spread * u, 0.024 * u ** 2, radius * scale, radius * scale]), 12, true)
  }
  surface([
    [2.143, 0.065, 0.02, 0.041, 0.043],
    [2.105, 0.098, 0.031, 0.052, 0.055],
    [2.068, 0.13, 0.042, 0.054, 0.05],
    [2.04, 0.165, 0.052, 0.047, 0.04],
    [2.007, 0.198, 0.06, 0.043, 0.035],
    [1.977, 0.218, 0.067, 0.033, 0.029],
    [1.958, 0.223, 0.069, 0.021, 0.019],
    [1.95, 0.223, 0.069, 0.005, 0.005],
  ], 12, true)

  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3))
  shape.setIndex(triangles)
  shape.computeVertexNormals()
  return { shape, curl }
}
