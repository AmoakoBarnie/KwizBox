// Short local earcons use the existing Web Audio approach. A rounded wooden
// attack identifies controls. A softer bell carries answers and achievements.
// Each strike is [pitch in Hz, offset, decay, peak level, optional end pitch].
const tap = (pitch, end, level = .065) => [[pitch, 0, .067, level, end]]
const lift = (low, high) => [[low, 0, .115, .072], [high, .058, .16, .069]]
const sparkle = (pitches, spacing = .079) => pitches.map((hz, i) =>
  [hz, i * spacing, i === pitches.length - 1 ? .46 : .24, i === 0 ? .105 : .084])

export const cues = {
  click: tap(626, 370),
  select: tap(500, 748, .081),
  toggle: lift(460, 614),
  back: tap(510, 280, .086),
  open: lift(392, 523),
  close: lift(523, 392),
  confirm: lift(587, 880),
  error: [[323, 0, .135, .086, 270], [285, .11, .2, .08, 260]],
  start: sparkle([392, 523, 784], .086),
  next: [[440, 0, .105, .066, 660], [740, .045, .105, .04]],
  correct: [[587, 0, .18, .105], [880, .085, .29, .098]],
  wrong: [[415, 0, .16, .083, 349], [311, .107, .25, .085, 277]],
  streak: sparkle([587, 880, 1175]),
  combo: sparkle([587, 740, 880], .048),
  mission: sparkle([392, 523, 659, 1047], .091),
  badge: sparkle([523, 784, 988, 1175]),
  complete: sparkle([392, 494, 587, 784], .103),
  perfect: sparkle([523, 659, 784, 1047, 1319], .095),
  download: [[784, 0, .13, .068], [523, .071, .14, .074], [659, .162, .23, .078]],
  delete: [[472, 0, .157, .074, 182]],
  connected: lift(370, 554),
  disconnected: lift(554, 370),
  joined: sparkle([440, 659, 880], .068),
  message: [[726, 0, .115, .052, 818], [968, .085, .18, .058]],
  sent: [[485, 0, .134, .058, 930]],
  hint: [[660, 0, .24, .075], [988, .069, .29, .045]],
  reveal: lift(659, 784),
  purchase: sparkle([988, 1319, 1175], .052),
  equip: lift(523, 880),
  mascot: [[490, 0, .137, .076, 762], [683, .13, .17, .061, 983]],
}

export const quietCues = new Set(['correct', 'wrong', 'error'])
export const decorations = new Set(['click', 'select', 'toggle', 'open', 'close', 'back', 'next'])
export const celebrations = new Set(['mission', 'badge', 'complete', 'perfect', 'purchase'])

// A quiet, quick partial adds a mallet transient without a harsh buzzer.
// Schedule on the audio clock so foreground thread load cannot stretch a cue.
export function renderCue(context, output, name, track) {
  const now = context.currentTime
  for (const [hz, offset, length, level, end] of cues[name]) {
    const at = now + offset
    for (const partial of [false, true]) {
      const oscillator = context.createOscillator()
      const voice = context.createGain()
      const ratio = partial ? 2.013 : 1
      const duration = partial ? Math.min(.076, length * .65) : length
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(hz * ratio, at)
      if (end) oscillator.frequency.exponentialRampToValueAtTime(end * ratio, at + duration)
      voice.gain.setValueAtTime(0, at)
      voice.gain.linearRampToValueAtTime(partial ? level * .16 : level, at + .004)
      voice.gain.exponentialRampToValueAtTime(.0001, at + duration)
      oscillator.connect(voice).connect(output)
      track(oscillator, voice)
      oscillator.start(at)
      oscillator.stop(at + duration + .004)
    }
  }
}
