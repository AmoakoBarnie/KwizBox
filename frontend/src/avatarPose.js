import { AnimationClip, NumberKeyframeTrack, QuaternionKeyframeTrack } from 'three'

// Both renderers step the same mixer. Build two small preview clips on the
// cloned model, leaving the cached GLB and gameplay animations untouched.
export function previewClip(pose, root) {
  if (pose === 'nod') {
    // All four school rigs face +X. The neck bends around its local Z axis.
    const times = [0, 0.12, 0.3, 0.42, 0.62, 0.75, 1.2]
    const rotations = [0, -0.06, -0.28, -0.24, -0.04, 0, 0].flatMap(angle =>
      [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)])
    return new AnimationClip('nod', 1.2, [new QuaternionKeyframeTrack('head.quaternion', times, rotations)])
  }
  if (pose === 'jump') {
    const times = [0, 0.14, 0.28]
    const heights = [0, -0.055, 0]
    for (let i = 1; i <= 12; i++) {
      const t = i / 12
      times.push(0.28 + t * 0.44)
      heights.push(0.31 * 4 * t * (1 - t))
    }
    times.push(0.8, 0.92, 1.6)
    heights.push(-0.04, 0, 0)
    return new AnimationClip('jump', 1.6, [
      new NumberKeyframeTrack('.position[y]', times, heights.map(h => root.position.y + h)),
    ])
  }
  return null
}
