/** The preview, download and file share all use the same local 4:5 PNG. */
const W = 1080
const H = 1350
const ink = '#10233f'
const gold = ['#ffe889', '#ffbf41', '#d98612']
const blue = ['#9fe7ff', '#61beff', '#347dd7']
const mint = ['#96f6c3', '#48dcb2', '#11977c']

function gradient(ctx, top, bottom, from, to) {
  const fill = ctx.createLinearGradient(0, top, 0, bottom)
  fill.addColorStop(0, from)
  fill.addColorStop(1, to)
  return fill
}

function panel(ctx, x, y, width, height, radius, fill) {
  ctx.fillStyle = fill
  ctx.beginPath()
  const right = x + width
  const bottom = y + height
  ctx.moveTo(x + radius, y)
  ctx.arcTo(right, y, right, bottom, radius)
  ctx.arcTo(right, bottom, x, bottom, radius)
  ctx.arcTo(x, bottom, x, y, radius)
  ctx.arcTo(x, y, right, y, radius)
  ctx.closePath()
  ctx.fill()
}

// Match the raised, two-tone tiles on Choose how to play.
function tile(ctx, x, y, width, height, radius, [top, base, rim]) {
  panel(ctx, x, y + 9, width, height, radius, rim)
  panel(ctx, x, y, width, height, radius, gradient(ctx, y, y + height, top, base))
  ctx.save()
  ctx.clip()
  ctx.fillStyle = '#ffffff2b'
  ctx.beginPath()
  ctx.arc(x, y - 70, 165, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function text(ctx, value, x, y, size, width, color, weight = 800) {
  const family = 'Poppins, system-ui, sans-serif'
  ctx.font = weight + ' ' + size + 'px ' + family
  const measured = ctx.measureText(value).width
  if (measured > width) ctx.font = weight + ' ' + Math.floor(size * width / measured) + 'px ' + family
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(value, x, y, width)
}

// The star's four tips are curved like the glints on the campus skyline.
function glint(ctx, x, y, radius, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(radius, radius)
  ctx.fillStyle = color
  ctx.fill(new Path2D('M0 -1 Q.08 -.08 1 0 Q.08 .08 0 1 Q-.08 .08 -1 0 Q-.08 -.08 0 -1Z'))
  ctx.restore()
}

async function artwork() {
  // The build pins this lazy chunk in the offline shell. No result data is
  // sent anywhere. An unavailable illustration must not prevent sharing.
  const image = async (url) => {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  }
  const campus = import('./art/share-campus.webp?inline').then(module => image(module.default))
  return Promise.all([campus.catch(() => null), image('/kwizbox-logo.svg').catch(() => null)])
}

function header(ctx, campus, logo, mode) {
  const panelTop = 476
  const radius = 64
  // Cover the full curve on both sides without stretching the school.
  const height = panelTop + radius
  if (campus) {
    const width = Math.max(W, height * campus.naturalWidth / campus.naturalHeight)
    ctx.drawImage(campus, (W - width) / 2, 0, width, width * campus.naturalHeight / campus.naturalWidth)
  } else {
    panel(ctx, 0, 0, W, height, 0, gradient(ctx, 0, height, '#0089ee', '#99efff'))
  }
  ctx.save()
  ctx.shadowColor = '#09395355'
  ctx.shadowOffsetY = 9
  ctx.shadowBlur = 5
  if (logo) ctx.drawImage(logo, 186, 43, 708, 224)
  else text(ctx, 'KwizBox', 540, 153, 134, 730, '#ffffff')
  ctx.restore()
  glint(ctx, 148, 128, 33, '#ffffff')
  glint(ctx, 927, 98, 21, '#fff5ab')
  glint(ctx, 416, 272, 16, '#ffffff')
  panel(ctx, 0, panelTop, W, H, radius, gradient(ctx, panelTop, 1290, '#143961', '#0c1c35'))
  const color = mode === 'Daily Challenge' ? gold : mode === 'Free Play' ? mint : blue
  ctx.font = '800 40px Poppins, system-ui, sans-serif'
  const w = Math.min(820, ctx.measureText(mode).width + 112)
  panel(ctx, (W - w) / 2 - 8, 421, w + 16, 117, 58, ink)
  tile(ctx, (W - w) / 2, 429, w, 92, 46, color)
  text(ctx, mode, 540, 478, 40, w - 60, ink)
}

function points(ctx, score) {
  const number = String(score)
  ctx.font = '900 205px Poppins, system-ui, sans-serif'
  const width = Math.min(526, ctx.measureText(number).width)
  glint(ctx, 540 - width / 2 - 151, 790, 34, '#ffda58')
  glint(ctx, 540 + width / 2 + 157, 786, 25, '#ffda58')
  glint(ctx, 540 + width / 2 + 190, 845, 12, '#fff')
  ctx.save()
  ctx.shadowColor = '#b56509'
  ctx.shadowOffsetY = 8
  text(ctx, number, 467, 814, 205, 526, gradient(ctx, 717, 893, '#fff19f', '#ffba2d'), 900)
  ctx.restore()
  text(ctx, 'pts', 553 + width / 2, 843, 65, 132, '#ffffff')
}

function wovenEdge(ctx) {
  // Repeat the diamond and chevron from the game's KenteFrame.
  ctx.fillStyle = '#ffce4e'
  ctx.fillRect(0, H - 21, W, 21)
  for (let x = 0; x < W; x += 120) {
    ctx.save()
    ctx.translate(x, H - 21)
    ctx.fillStyle = '#099764'
    ctx.fillRect(0, 0, 54, 21)
    ctx.fillStyle = '#ea5246'
    ctx.fillRect(60, 0, 54, 21)
    ctx.fillStyle = ink
    ctx.fill(new Path2D('M0 0H24L36 10.5 24 21H0L12 10.5ZM72 10.5L87 0 102 10.5 87 21Z'))
    ctx.restore()
  }
}

export async function buildShareCardPng(card) {
  const [campus, logo] = await artwork()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is not available')

  header(ctx, campus, logo, card.mode)
  const heading = card.nickname || 'My quiz result'
  const detail = card.course
  text(ctx, heading, 540, detail ? 595 : 622, 64, 952, '#ffffff')
  if (detail) text(ctx, detail, 540, 663, 40, 984, '#afe5ff', 700)
  points(ctx, card.score)

  const stats = [
    [card.correct + '/' + card.total, 'Correct', mint],
    [card.pct + '%', 'Accuracy', blue],
    [card.streak, 'Best streak', gold],
  ]
  stats.forEach(([value, label, color], index) => {
    const x = 199 + 341 * index
    tile(ctx, x - 157, 934, 314, 174, 36, color)
    text(ctx, value, x, 997, 74, 282, ink, 900)
    text(ctx, label, x, 1067, 35, 282, ink)
  })

  const note = [card.status, 'Quiz grade ' + card.grade, card.date].filter(Boolean).join('   ·   ')
  text(ctx, note, 540, 1181, 36, 960, '#f1f7ff', 700)
  const address = card.url.replace(/^https:\/\//, '').replace(/^([^/]+)\/$/, '$1')
  text(ctx, 'Play at ' + address, 540, 1261, 42, 976, '#83f6c7')
  wovenEdge(ctx)

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('Could not encode the PNG'))
    }, 'image/png')
  })
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}

/**
 * Share a PNG through the Web Share API when the platform accepts files.
 * Returns 'shared' | 'downloaded'; throws AbortError if the user cancels.
 */
export async function sharePngBlob(blob, filename, text) {
  const file = typeof File !== 'undefined'
    ? new File([blob], filename, { type: 'image/png' })
    : null

  if (file && navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'KwizBox Result', text })
    return 'shared'
  }
  return downloadBlob(blob, filename)
}
