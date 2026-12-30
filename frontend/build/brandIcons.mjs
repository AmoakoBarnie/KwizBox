// Run from frontend/ after changing public/favicon.svg. The app never needs
// Chromium at runtime and the normal Vite build uses the checked-in icons.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const book = await readFile('public/favicon.svg', 'utf8')
const android = 'android/app/src/main/res'
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
})

try {
  const page = await browser.newPage()

  // Rasterize directly from the original paths even for 16px tabs.
  async function icon(size, inset = 0, radius = null) {
    const data = await page.evaluate(async ({ book, size, inset, radius }) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d')
      if (radius !== null) {
        ctx.fillStyle = '#FFFFFF'
        ctx.roundRect(0, 0, size, size, radius)
        ctx.fill()
      }
      const image = new Image()
      image.src = 'data:image/svg+xml,' + encodeURIComponent(book)
      await image.decode()
      ctx.drawImage(image, inset, inset, size - inset * 2, size - inset * 2)
      return canvas.toDataURL().split(',')[1]
    }, { book, size, inset, radius })
    return Buffer.from(data, 'base64')
  }

  // ICO directory followed by a PNG at each native desktop size.
  const sizes = [16, 32, 48]
  const header = Buffer.alloc(6 + sizes.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  const images = []
  let offset = header.length
  for (const [index, size] of sizes.entries()) {
    const png = await icon(size)
    const entry = 6 + index * 16
    header[entry] = header[entry + 1] = size
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(png.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    images.push(png)
    offset += png.length
  }
  await writeFile('public/favicon.ico', Buffer.concat([header, ...images]))
  await writeFile('public/apple-touch-icon.png', await icon(180, 22, 0))
  await writeFile('public/kwizbox-192.png', await icon(192, 6))
  await writeFile('public/kwizbox-512.png', await icon(512, 16))
  await writeFile('public/kwizbox-maskable.png', await icon(512, 80, 0))

  // Android reserves a central 66dp circle on a 108dp adaptive foreground.
  for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const dir = android + '/mipmap-' + density
    await writeFile(dir + '/ic_launcher.png', await icon(48 * scale, 6 * scale, 11 * scale))
    await writeFile(dir + '/ic_launcher_round.png', await icon(48 * scale, 7 * scale, 24 * scale))
    await writeFile(dir + '/ic_launcher_foreground.png', await icon(108 * scale, 25 * scale))
  }
} finally {
  await browser.close()
}
