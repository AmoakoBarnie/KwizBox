// Use a real audio graph. The analyser taps the output before the headless
// browser's speaker mute, without replacing oscillators, codecs or clocks.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const origin = new URL(process.argv[2] || 'http://127.0.0.1:5174')
if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)) {
  throw new Error('Audio regressions require a disposable loopback origin')
}
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox'],
})
try {
  const context = await browser.newContext({
    viewport: { width: 320, height: 680 }, reducedMotion: 'reduce', hasTouch: true,
  })
  await context.addInitScript(() => {
    const probe = window.audioProbe = { contexts: 0, notes: [], loops: [] }
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (target, ...args) {
      if (target instanceof AudioDestinationNode) {
        const meter = this.context.createAnalyser()
        connect.call(this, meter)
        probe.peak = () => {
          const signal = new Float32Array(meter.fftSize)
          meter.getFloatTimeDomainData(signal)
          return Math.max(...signal.map(Math.abs))
        }
      }
      return connect.call(this, target, ...args)
    }
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args)
        probe.contexts++
      }
      createOscillator() {
        const source = super.createOscillator()
        const start = source.start.bind(source)
        source.start = (...args) => { probe.notes.push(source.frequency.value); start(...args) }
        return source
      }
      createBufferSource() {
        const source = super.createBufferSource()
        const start = source.start.bind(source)
        source.start = (...args) => {
          if (source.loop) probe.loops.push(source.playbackRate.value)
          start(...args)
        }
        return source
      }
    }
  })
  const errors = []
  let musicRequests = 0
  let listening = false
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin.origin) return route.abort()
    if (url.pathname.startsWith('/audio/')) musicRequests++
    if (url.pathname === '/auth/me') return route.fulfill({ status: 401, json: { detail: 'Guest' } })
    if (url.pathname === '/quiz/pack') return route.fulfill({
      headers: { 'X-Quiz-Player': 'anonymous', 'X-Quiz-Attempt-Id': 'audio-test' },
      json: [1, 2].map(id => ({
        id, class_level: 'B4', difficulty: 'Easy', question: 'Choose an answer',
        subject: listening ? 'English' : 'Mathematics', options: ['A', 'B', 'C', 'D'],
        ...(listening && { question_type: 'listening', audio: {
          category: 'Listening', url: '/listening/u6-0' + id + '.mp3',
        } }),
      })),
    })
    if (url.pathname === '/quiz/check') return route.fulfill({ json: {
      is_correct: route.request().postDataJSON().selected_index === 0,
      correct_index: 0, explanation: 'Answer checked.',
    } })
    return route.continue()
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => errors.push(error.message))
  const sound = page.getByRole('button', { name: 'Audio controls', exact: true })
  const mute = page.getByRole('button', { name: /^(Mute|Unmute) sounds$/ })
  const panel = page.getByRole('dialog', { name: 'Sound settings' })
  const audible = () => page.waitForFunction(() => window.audioProbe.peak?.() > .0001)
  const silent = () => page.waitForFunction(() => window.audioProbe.peak?.() === 0)
  const notes = () => page.evaluate(() => window.audioProbe.notes.length)
  await page.goto(origin.href)
  await expect(sound).toBeVisible()
  assert.equal(await page.evaluate(() => window.audioProbe.contexts), 0)
  assert.equal(musicRequests, 0)
  for (const width of [320, 360, 390, 414]) {
    await page.setViewportSize({ width, height: 680 })
    await expect.poll(() => page.evaluate(expectedWidth => {
      if (innerWidth !== expectedWidth) return false
      const controls = ['.page-emblem .theme-mark', '.sound-settings-toggle', '.sound-toggle', '.theme-toggle']
        .map(selector => document.querySelector(selector).getBoundingClientRect())
      return controls.every((box, i) => box.right <= innerWidth && (!i || controls[i - 1].right < box.left))
    }, width), { message: 'Crest and sound controls fit at ' + width + 'px' }).toBe(true)
  }
  await page.setViewportSize({ width: 320, height: 680 })
  await sound.tap()
  await expect(panel).toBeVisible()
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth))
  await audible()
  assert.deepEqual(await page.evaluate(() => window.audioProbe.loops), [1])
  assert.equal(musicRequests, 1)
  await page.waitForFunction(async () => !!(await caches.match('/audio/kwizbox-theme-v1.mp3')))
  const quiet = panel.getByRole('checkbox', { name: 'Quiet mode' })
  await quiet.check()
  await silent()
  await panel.getByRole('button', { name: 'Preview effect' }).click()
  await expect(panel.getByRole('status').filter({ hasText: 'Playing an answer' })).toBeVisible()
  assert.equal(await notes(), 4)
  await silent()
  await quiet.uncheck()
  await audible()
  await page.keyboard.press('Escape')
  await expect(sound).toBeFocused()
  await mute.tap()
  await silent()
  assert.equal(await page.evaluate(() => window.audioProbe.contexts), 1)
  await page.reload()
  await expect(mute).toHaveAccessibleName('Unmute sounds')
  assert.equal(await page.evaluate(() => window.audioProbe.contexts), 0)
  // The dev server serves the 3D scene as a lazy module. Let the page
  // finish loading before simulating a network loss during music playback.
  await expect(page.locator('.mascot-3d canvas')).toHaveCount(2, { timeout: 20000 })
  await context.setOffline(true)
  await mute.tap()
  await audible()
  assert.equal(musicRequests, 1, 'Offline music comes from the previously verified copy')
  await context.setOffline(false)
  console.log('PASS gesture, audible MP3, narrow controls, quiet preview, persistent mute and cached playback')

  await page.setViewportSize({ width: 414, height: 896 })
  await page.goto(new URL('/quiz?class_level=B4&subject=Mathematics', origin).href)
  const options = page.locator('button.option')
  await options.first().click()
  await expect(page.locator('.next-btn')).toBeVisible()
  await page.waitForFunction(() => window.audioProbe.loops.length === 1)
  assert.ok(await page.evaluate(() => window.audioProbe.loops[0] < 1))
  assert.equal(await notes(), 4, 'Only the checked answer cue plays')
  await page.locator('.next-btn').click()
  await expect(page.locator('.qcount')).toHaveText('2/2')
  await page.waitForFunction(() => window.audioProbe.notes.length > 4)
  const before = await notes()
  await options.nth(1).click()
  await expect(page.locator('.practice-feedback')).toContainText('Correct answer')
  assert.equal(await notes(), before + 4)
  console.log('PASS quieter quiz mix, one cue for each answer and a question transition')

  listening = true
  await page.goto(new URL('/quiz?class_level=B4&subject=English&listening=true', origin).href)
  await sound.click()
  await page.keyboard.press('Escape')
  await page.locator('.listening-play').click()
  await expect(page.locator('.listening-play')).toContainText('Pause')
  await page.locator('.theme-toggle').click()
  assert.equal(await notes(), 0, 'Controls cannot play over a recording')
  await page.locator('.listening-play').click()
  await page.locator('.theme-toggle').click()
  await page.waitForFunction(() => window.audioProbe.notes.length > 0)
  assert.deepEqual(await page.evaluate(() => window.audioProbe.loops), [])
  assert.deepEqual(errors, [])
  console.log('PASS lesson recording takes priority and the listening round stays music-free')
} finally {
  await browser.close()
}
