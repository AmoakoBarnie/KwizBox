// Lengths use the original GLBs' units. Time is measured in alternating
// footsteps, with integers at mid-stance and half steps at double support.
export const HEIGHT = 4.9
const STEP_SECONDS = 0.53
const HEADING = 1.22
const HALF_STANCE = 0.56
const clamp = x => Math.min(1, Math.max(0, x))
const smooth = x => x * x * (3 - 2 * x)
const mix = (a, b, t) => a + (b - a) * t

// The pair travels together. Reserve space for both silhouettes at the
// edges and fit a whole number of steps to the actual available width.
export function makeTrack(width, size, fill, lane = 0) {
  const scale = size * fill / HEIGHT
  const gap = lane ? Math.min(size * 0.47, width * 0.4) : 0
  const distance = Math.max(0, width - gap - size * 0.41)
  const steps = Math.max(1, Math.ceil(distance / (0.92 * scale)))
  const half = steps + 2
  const step = distance / steps / scale
  const center = (width + lane * gap) / 2
  function at(time) {
    const t = ((time % (2 * half)) + 2 * half) % (2 * half)
    const sign = t < half ? 1 : -1
    const u = t % half
    // Smooth acceleration on the first and last step, then two shorter
    // turning steps. The body and shoes rotate in 3D through the front.
    const travel = steps === 1 ? smooth(clamp(u))
      : u < 1 ? u * u * (2 - u)
      : u >= steps ? steps
      : u > steps - 1 ? steps - (steps - u) ** 2 * (2 - (steps - u)) : u
    const turn = smooth(clamp((u - steps) / 2))
    return {
      x: sign * (travel - steps / 2) * step,
      yaw: -Math.PI / 2 + sign * HEADING * (1 - 2 * turn),
    }
  }
  return { at, center, scale, steps, width }
}

// Interpolate between actual footprints, never between two moving ankles.
// A shoe stays on the same world point until the other foot takes the weight.
export function footprint(track, time, side, body, lead = 1) {
  const offset = side === lead ? 0 : 1
  const start = Math.floor((time - offset + HALF_STANCE) / 2) * 2 + offset
  const u = clamp((time - start - HALF_STANCE) / (2 - 2 * HALF_STANCE))
  const from = track.at(start)
  const to = track.at(start + 2)
  const t = smooth(u)
  const yaw = mix(from.yaw, to.yaw, t)
  const lateral = side * 0.245
  const x = mix(from.x, to.x, t) - body.x + lateral * Math.sin(yaw)
  const z = lateral * Math.cos(yaw)
  const lift = Math.sin(Math.PI * u) ** 2
  const roll = -0.32 * lift * Math.cos(Math.PI * u)
  return {
    x: x * Math.cos(body.yaw) - z * Math.sin(body.yaw),
    y: 0.32 + lift * (0.21 + 0.08 * Math.cos(Math.PI * u)),
    z: x * Math.sin(body.yaw) + z * Math.cos(body.yaw),
    yaw: yaw - body.yaw, roll,
  }
}

export function advance(clock, now, speed) {
  // A backgrounded tab or a late frame must not teleport a walker.
  const dt = Math.min(130, Math.max(0, now - (clock.last ?? now)))
  clock.last = Math.max(now, clock.last ?? now)
  clock.time += dt * speed / (STEP_SECONDS * 1000)
  return clock.time
}
