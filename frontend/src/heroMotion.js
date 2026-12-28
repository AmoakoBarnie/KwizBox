// One shared clock, two independent greetings. Time is in footsteps.
// A tap changes the upper body only, never the distance walked.
const clamp = x => Math.max(-1, Math.min(1, x))
const ease = x => {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}
const pulse = (t, rise, hold, end) => ease(t / rise) * ease((end - t) / (end - hold))

export function createHeroMotion() {
  const walkers = new Map()
  let target
  return {
    point(x, y, until = Infinity) { target = { x, y, until } },
    clear() { target = null },
    greet(lane, time) {
      const actor = walkers.get(lane)
      // Finish the current greeting before accepting another.
      if (!actor || time - actor.start < 3.1) return false
      actor.start = time
      return true
    },
    sample(lane, time, now, x, eyeY, steps) {
      let actor = walkers.get(lane)
      if (!actor) {
        actor = { start: -Infinity, last: now, x: 0, y: 0, focus: 0 }
        walkers.set(lane, actor)
      }
      const dt = Math.max(0, Math.min(130, now - actor.last))
      actor.last = now
      if (target && now >= target.until) target = null
      const glide = 1 - Math.exp(-dt / 95)
      actor.x += ((target ? clamp((target.x - x) / 85) : 0) - actor.x) * glide
      actor.y += ((target ? clamp((eyeY - target.y) / 90) : 0) - actor.y) * glide
      actor.focus += ((target ? 1 : 0) - actor.focus) * (1 - Math.exp(-dt / 180))

      const elapsed = time - actor.start
      const tap = pulse(elapsed, 0.72, 2.27, 3.1)
      const nod = pulse(elapsed, 0.34, 0.36, 0.75)
      // At a turn the pair is side by side and briefly faces the camera.
      // The leader looks across first and the other answers a beat later.
      const half = steps + 2
      const leader = Math.floor(time / half) % 2 === 0 ? 1 : -1
      const turn = time % half - steps
      const partner = walkers.get(-lane)
      const together = partner && now - partner.last < 450
      const available = together ? (1 - tap) * (1 - pulse(time - partner.start, 0.72, 2.27, 3.1)) : 0
      const delay = leader === lane ? 0 : 0.3
      const meet = available * pulse(turn - 0.12 - delay, 0.55, 0.98, 1.54)
      const reply = available * pulse(turn - 0.53 - delay, 0.32, 0.34, 0.73)
      const follow = (1 - meet) * (1 - tap)
      return {
        tap, nod, meet, reply, focus: actor.focus * follow,
        gazeX: actor.x * follow - lane * meet, gazeY: actor.y * follow,
      }
    },
  }
}
