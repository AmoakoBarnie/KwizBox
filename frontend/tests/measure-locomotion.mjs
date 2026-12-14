// Exercise the built homepage over a full turn in each direction. Read
// actual pixels so that an empty canvas or a sliding still image fails.
import { chromium } from 'playwright'
import { expect } from '@playwright/test'
import assert from 'node:assert/strict'

const base = process.argv[2] ?? 'http://127.0.0.1:5174'
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  for (const software of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 320, height: 800 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/auth/me', route => route.fulfill({ status: 401, json: {} }))
    await page.route('https://fonts.**/**', route => route.abort())
    await page.addInitScript(forceSoftware => {
      localStorage.setItem('kwiz_mascot_style', '2d')
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (kind, options) {
        if (kind !== 'webgl2') return get.call(this, kind, options)
        // Test only. Sampling may happen after Chrome discards the back buffer.
        return forceSoftware ? null : get.call(this, kind, { ...options, preserveDrawingBuffer: true })
      }
    }, software)
    await page.goto(base, { waitUntil: 'domcontentloaded' })
    const selector = '.mascot-track .mascot-3d[data-anim="walk"] canvas'
    await expect(page.locator(selector)).toHaveCount(2, { timeout: 20000 })
    const samples = await page.evaluate(async ({ selector, software }) => {
      const canvases = [...document.querySelectorAll(selector)]
      const rows = canvases.map(() => ({ x: [], frames: new Set(), clipped: 0 }))
      const start = performance.now()
      while (performance.now() - start < 8500) {
        await new Promise(resolve => requestAnimationFrame(resolve))
        const track = document.querySelector('.mascot-track').getBoundingClientRect()
        canvases.forEach((canvas, idx) => {
          const row = rows[idx]
          const box = canvas.getBoundingClientRect()
          const { width, height } = canvas
          let pixels
          if (software) {
            pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
          } else {
            const gl = canvas.getContext('webgl2')
            pixels = new Uint8Array(width * height * 4)
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          }
          let hash = 0, count = 0, left = width, right = 0
          for (let k = 3; k < pixels.length; k += 4) {
            if (pixels[k] < 64) continue
            const x = (k >> 2) % width
            left = Math.min(left, x)
            right = Math.max(right, x)
            hash = (hash * 31 + k + pixels[k - 3]) >>> 0
            count++
          }
          if (count < 1000) return
          row.frames.add(hash)
          row.x.push(box.left + box.width / 2)
          if (box.left + left * box.width / width < track.left - 1 ||
              box.left + right * box.width / width > track.right + 1) row.clipped++
        })
      }
      return rows.map(r => ({ span: Math.max(...r.x) - Math.min(...r.x),
        frames: r.frames.size, clipped: r.clipped }))
    }, { selector, software })
    console.log(software ? 'Software 3D' : 'WebGL 2', samples)
    for (const sample of samples) {
      assert.ok(sample.frames >= 4 && sample.span > 80)
      assert.equal(sample.clipped, 0)
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    await expect(page.locator('.mascot-2d')).toHaveCount(0)
    if (!software) {
      await page.locator(selector).first().evaluate(canvas => {
        canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
      })
      await expect(page.locator('.mascot-track canvas[data-renderer="software"]')).toHaveCount(1)
      await expect(page.locator(selector)).toHaveCount(2)
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
