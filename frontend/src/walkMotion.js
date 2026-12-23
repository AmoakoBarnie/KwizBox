// Lengths use the original GLBs' units. Time is measured in alternating
// footsteps, with integers at mid-stance and half steps at double support.
export const HEIGHT = 4.9
const STEP_SECONDS = 0.53
const HEADING = 1.22
const HALF_STANCE = 0.5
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
      turning: u >= steps || u === 0,
      yaw: -Math.PI / 2 + sign * HEADING * (1 - 2 * turn),
    }
  }
  return { at, center, scale, steps, width }
}

// Interpolate between actual footprints, never between two moving ankles.
// A shoe stays on the same world point until the other foot takes the weight.
export function footprint(track, time, side, body, lead = 1, turnWidth = 0.45) {
  const offset = side === lead ? 0 : 1
  const start = Math.floor((time - offset + HALF_STANCE) / 2) * 2 + offset
  const u = clamp((time - start - HALF_STANCE) / (2 - 2 * HALF_STANCE))
  const from = track.at(start)
  const to = track.at(start + 2)
  // Around each weight transfer, both feet touch down briefly. Keep the
  // departing toe and arriving heel fixed until their roll has finished.
  const flight = clamp((u - 0.12) / 0.78)
  const t = smooth(flight)
  const yaw = mix(from.yaw, to.yaw, t)
  // Step out around the middle of the shoe when turning. Pivoting the
  // two ankles in place would sweep the toes through the opposite shoe.
  const turning = mix(+from.turning, +to.turning, t)
  const lateral = side * mix(0.273, turnWidth, turning)
  const back = mix(-0.065, 0.22, turning)
  const x = mix(from.x, to.x, t) - body.x + lateral * Math.sin(yaw) - back * Math.cos(yaw)
  const z = lateral * Math.cos(yaw) + back * Math.sin(yaw)
  const push = Math.sin(Math.PI * clamp(u / 0.61)) ** 2
  const land = Math.sin(Math.PI * clamp((u - 0.61) / 0.39)) ** 2
  const stride = 1 - 0.28 * turning
  return {
    x: x * Math.cos(body.yaw) - z * Math.sin(body.yaw),
    z: x * Math.sin(body.yaw) + z * Math.cos(body.yaw),
    yaw: yaw - body.yaw,
    roll: stride * (-0.29 * push + 0.16 * land),
    lift: Math.sin(Math.PI * flight) ** 2 * 0.16,
    turning,
  }
}

export function advance(clock, now, speed, lane = 0) {
  // Wait briefly for both hero meshes to draw their first frame. Otherwise
  // a faster download can use up the greeting before the hand is visible.
  if (lane && !clock.started) {
    clock.firstLane ??= lane
    clock.firstFrame ??= now
    if (clock.firstLane === lane && now - clock.firstFrame < 1200) return clock.time
    clock.started = true
  }
  // A backgrounded tab or a late frame must not teleport a walker.
  const dt = Math.min(130, Math.max(0, now - (clock.last ?? now)))
  clock.last = Math.max(now, clock.last ?? now)
  clock.time += dt * speed / (STEP_SECONDS * 1000)
  return clock.time
}
