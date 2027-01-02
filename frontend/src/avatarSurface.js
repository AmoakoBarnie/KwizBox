import { CanvasTexture } from 'three'
import { styles, uniformFor } from './avatarStyles.js'

// A single painted atlas covers the entire character, including the eyes,
// crest, shoes and school colours. Associate each texel with the original
// surface once, so e.g. the leather satchel never becomes part of the face.
const surfaces = new WeakMap()
const SIDE = 512
const SKIN = 1, SHIRT = 2, FABRIC = 3, BAG = 4
function region(x, y, z, r, g, b, senior, girl) {
  const waist = senior ? (girl ? 3.21 : 2.86) : (girl ? 2.94 : 2.56)
  const collar = senior ? 3.80 : 3.56
  const a = Math.abs(z)
  const blue = b > r * 1.26 && b > g * 1.21 && b < 165
  const brown = r > 42 && r > g * 1.19 && g > b * 0.97 && r - b > 18 && g > 18
  if (y > collar - 0.09 && x > -0.35 && brown && (senior || z < 0.18 || y > 3.64)) {
    // Retain the dark curls, brows, eyes, beads and bright uniform piping.
    if (y < (senior ? 4.86 : 4.69) && (x > 0 || a < 0.48) && r < 230) return SKIN
  }
  // Sleeves, hands and the brown shoulder strap share nearly identical
  // pixels. Use the bent arm's changing depth and the grip on each model.
  if (brown && !senior && z > 0.06 && y > 2.89 && y < 3.37 && x > 0.55) return SKIN
  if (brown && !senior && z > 0.135 && y > 1.88 && y < collar + 0.12) {
    const elbow = z > 0.43 && y > (girl ? 2.81 : 2.71) && y < 3.23 &&
      x > -0.22 && (r > 109 || (z > 0.52 && y > 2.82))
    const grip = x > (girl ? 0.29 : 0.34) && y > (girl ? 2.97 : 2.87) &&
      y < (girl ? 3.43 : 3.34) && (r > 116 || x > 0.52)
    return (elbow || grip) ? SKIN : BAG
  }
  const grip = senior && girl && x > 0.18 && a > 0.22 && y > 3.02 && y < 3.79
  if (brown && y > 0.73 && y < collar && r < 210 &&
      (a > 0.42 || grip || (y < 1.93 && (girl || !senior)) || (y > collar - 0.14 && a < 0.16))) return SKIN
  if (blue && senior && (x < -0.27 || (y > waist && a > 0.21))) return BAG
  if (blue && y > 0.4 && y < waist + 0.15) return FABRIC
  if (y > waist - 0.15 && y < collar + 0.38 && r > 86 && Math.min(g, b) > r * 0.72 &&
      b < r * 1.35 && Math.max(r, g, b) - Math.min(r, g, b) < 59) return SHIRT
  return 0
}

function surface(mesh, type, gender) {
  const { geometry, material } = mesh
  const image = material.map.image
  if (surfaces.has(image)) return surfaces.get(image)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0, SIDE, SIDE)
  const base = ctx.getImageData(0, 0, SIDE, SIDE).data
  const labels = new Uint8Array(SIDE * SIDE)
  const height = new Float32Array(labels.length)
  const lateral = new Float32Array(labels.length)
  const { uv, position: pos } = geometry.attributes
  const index = geometry.index
  // Rasterize in UV space, including a small margin for bilinear filtering.
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2)
    const u = uv.getX(a) * SIDE - 0.5, v = uv.getY(a) * SIDE - 0.5
    const du = uv.getX(b) * SIDE - 0.5 - u, dv = uv.getY(b) * SIDE - 0.5 - v
    const eu = uv.getX(c) * SIDE - 0.5 - u, ev = uv.getY(c) * SIDE - 0.5 - v
    const area = du * ev - dv * eu
    if (Math.abs(area) < 1e-7) continue
    const l = Math.max(0, Math.floor(u + Math.min(0, du, eu)))
    const t = Math.max(0, Math.floor(v + Math.min(0, dv, ev)))
    const r = Math.min(SIDE - 1, Math.ceil(u + Math.max(0, du, eu)))
    const d = Math.min(SIDE - 1, Math.ceil(v + Math.max(0, dv, ev)))
    for (let j = t; j <= d; j++) for (let k = l; k <= r; k++) {
      const wb = ((k - u) * ev - (j - v) * eu) / area
      const wc = ((j - v) * du - (k - u) * dv) / area
      const wa = 1 - wb - wc
      const n = j * SIDE + k
      const edge = Math.min(wa, wb, wc)
      if (edge < -0.3 || (edge < 0 && height[n])) continue
      const x = pos.getX(a) * wa + pos.getX(b) * wb + pos.getX(c) * wc
      const y = pos.getY(a) * wa + pos.getY(b) * wb + pos.getY(c) * wc
      const z = pos.getZ(a) * wa + pos.getZ(b) * wb + pos.getZ(c) * wc
      labels[n] = region(x, y, z, base[n*4], base[n*4+1], base[n*4+2], type === 'shs', gender === 'female')
      height[n] = y
      lateral[n] = z
    }
  }
  // Extend shadows and seams one texel into unused atlas margins.
  for (let n = SIDE; n < labels.length - SIDE; n++) {
    if (height[n] || base[n*4] < 12) continue
    for (const neighbour of [n-1,n+1,n-SIDE,n+SIDE]) {
      if (!labels[neighbour] || !height[neighbour]) continue
      if (Math.abs(base[n*4] - base[neighbour*4]) > 30) continue
      labels[n] = labels[neighbour]
      break
    }
  }
  const result = { base, labels, height, lateral }
  surfaces.set(image, result)
  return result
}

const rgb = hex => [1, 3, 5].map(n => parseInt(hex.slice(n, n + 2), 16))
export function tailor(mesh, type, gender, look) {
  const uniform = uniformFor(look.outfit)
  const recolour = uniform.id !== 'classic'
  const skin = styles.skin.find(([id]) => id === look.skin)
  const bag = look.accessory === 'school_bag'
  if (!recolour && (!skin || skin[0] === 'warm') && !bag) return null
  const { base, labels, height, lateral } = surface(mesh, type, gender)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  const ctx = canvas.getContext('2d')
  const result = ctx.createImageData(SIDE, SIDE)
  const pixels = result.data
  pixels.set(base)
  const shirt = rgb(uniform.shirt), cloth = rgb(uniform.fabric), trim = rgb(uniform.trim)
  const weave = [trim, cloth, trim, [29, 33, 45], cloth]
  const satchel = rgb('#0b8996')
  const complexion = skin && skin[0] !== 'warm' ? rgb(skin[2]) : null
  const hem = gender === 'female' ? (type === 'shs' ? 1.91 : 1.53) : (type === 'shs' ? 0.49 : 1.58)
  for (let i = 0; i < labels.length; i++) {
    const offset = i * 4
    const light = (base[offset] * 0.33 + base[offset+1] * 0.50 + base[offset+2] * 0.17)
    let colour, scale
    if (labels[i] === SKIN && complexion) {
      colour = complexion
      scale = light / 96
    } else if (labels[i] === SHIRT && recolour) {
      const y = height[i] - (type === 'shs' ? 3.46 : 3.16)
      const across = lateral[i]
      const distance = Math.abs(across)
      // Each set has its own woven trim, continuous across UV islands.
      let stripe = false
      if (uniform.id === 'royal') stripe = Math.abs(y + distance * 0.37 - 0.13) < 0.022
      if (uniform.id === 'neon') stripe = Math.abs(y - distance * 0.48 + 0.13) < 0.026
      if (uniform.id === 'ocean') stripe = Math.abs(y - 0.058 * Math.cos(across * 14)) < 0.025
      if (uniform.id === 'sunset') stripe = Math.abs(y + across * 0.44) < 0.05
      if (uniform.id === 'mono') stripe = Math.abs(y) < 0.035 || Math.abs(y + 0.09) < 0.018
      if (uniform.id === 'forest') stripe = distance > 0.48 && Math.abs(y - 0.06) < 0.048
      if (uniform.id === 'cocoa') stripe = distance < 0.023 && y < 0.26
      colour = stripe ? trim : shirt
      if (uniform.id === 'heritage' && (distance < 0.069 || (distance > 0.41 && Math.abs(y - 0.05) < 0.052))) {
        const band = Math.floor((distance < 0.07 ? y : across) * 23)
        colour = weave[((band % 5) + 5) % 5]
      }
      scale = (light / 236) ** 1.7
    } else if (labels[i] === FABRIC && recolour) {
      const y = height[i] - hem
      const edging = y > 0 && (y < 0.046 || (y > 0.075 && y < 0.093))
      colour = edging ? trim : cloth
      scale = Math.min(1.42, light / 42)
    } else if (labels[i] === BAG && bag) {
      colour = satchel
      scale = Math.min(1.4, light / (type === 'shs' ? 39 : 65))
    } else continue
    for (let j = 0; j < 3; j++) pixels[offset + j] = colour[j] * scale
  }
  ctx.putImageData(result, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.flipY = mesh.material.map.flipY
  texture.colorSpace = mesh.material.map.colorSpace
  return texture
}
