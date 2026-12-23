import { Float32BufferAttribute, MathUtils } from 'three'

// Bind-space facial landmarks. The four heads have different tilts,
// eye sizes and offsets. Each eye is [lateral, height, half-width].
const faces = {
  youth: {
    male:   [[0.18, 4.18, 0.094], [-0.18, 4.23, 0.091], [-0.02, 3.98, 0.18]],
    female: [[0.11, 4.19, 0.091], [-0.21, 4.15, 0.092], [-0.04, 3.95, 0.133]],
  },
  shs: {
    male:   [[0.11, 4.39, 0.063], [-0.14, 4.37, 0.063], [-0.015, 4.2, 0.117]],
    female: [[0.16, 4.4, 0.066], [-0.10, 4.44, 0.065], [0.018, 4.23, 0.105]],
  },
}
const smooth = MathUtils.smoothstep
const falloff = (d, a, b) => 1 - smooth(Math.abs(d), a, b)
const pulse = (t, start, up, down, end) => smooth(t, start, up) * (1 - smooth(t, down, end))

// Build relative morphs once per source mesh. Both WebGL and the CPU
// renderer apply these displacements before skinning the skeleton.
export function fitExpressions(geometry, type, gender, interactive) {
  const [left, right, mouth] = faces[type][gender]
  const p = geometry.attributes.position
  const target = name => {
    const a = new Float32BufferAttribute(new Float32Array(p.count * 3), 3)
    a.name = name
    return a
  }
  const blink = target('blink'), smile = target('smile')
  const across = interactive && target('lookAcross')
  const up = interactive && target('lookUp')
  const tilt = (left[1] - right[1]) / (left[0] - right[0])
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    if (y < 3.75 || x < 0.17) continue
    const front = smooth(x, 0.17, 0.32)
    const [center, height, width] = z > (left[0] + right[0]) / 2 ? left : right
    const lateral = (z - center) / width
    const vertical = y - height - tilt * (z - center)
    // Bring the upper lid down farther than the lower lid rises.
    const eye = front * falloff(lateral, 0.8, 1.48) * falloff(vertical / width, 0.69, 1.58)
    blink.setXYZ(i, -0.012 * eye, -eye * (0.955 * vertical + width * (0.13 - 0.1 * lateral * lateral)), 0)
    // The eyes are painted onto the head. Move the central eye
    // surface with a smooth falloff before the eyelids and brows.
    if (interactive) {
      const iris = front * falloff(lateral, 0.38, 1.05) * falloff(vertical / width, 0.25, 0.88)
      const shift = width * 0.22 * iris
      across.setXYZ(i, shift * Math.sign(center) * 0.18, -tilt * shift, -shift)
      up.setXYZ(i, 0, 0.64 * shift, 0)
    }
    const u = (z - mouth[0]) / mouth[2]
    const v = y - mouth[1] - tilt * (z - mouth[0])
    const cheek = front * falloff(u, 1, 1.87) * falloff(v, 0.036, 0.118)
    smile.setXYZ(i, 0.014 * cheek, cheek * (0.028 * smooth(Math.abs(u), 0, 1) - 0.006), 0.013 * u * cheek)
  }
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = [blink, smile]
  return interactive ? [across, up] : []
}

export function expression(time, female, steps, greeting, reaction) {
  // Offset the pair, and vary the interval between blinks.
  const t = (time + (female ? 0 : 3.2)) % 14.8
  const blink = pulse(t, 3.8, 3.94, 3.99, 4.21) + pulse(t, 10.25, 10.37, 10.42, 10.68)
  const hello = greeting ? pulse(time, 0.35, 1.23, 2.57, 3.54) : 0
  // On compact tracks lower the hand before the first pivot.
  const wave = female && greeting && steps >= 3
    ? pulse(time, 0.45, 1.31, steps === 3 ? 1.95 : 2.99, steps === 3 ? 2.87 : 3.97) : 0
  const u = time % (steps + 2)
  const glance = pulse(u, steps - 0.42, steps + 0.69, steps + 1.27, steps + 2)
  const smile = Math.max(hello, 0.68 * glance, reaction === 'celebrate' ? 1 : 0.15)
  return { blink, smile, hello, wave, glance }
}
