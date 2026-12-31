import { useEffect, useRef } from 'react'
import { Matrix4, Vector3 } from 'three'

// The four GLBs contain one opaque, indexed skinned mesh each. Rasterize
// the actual posed triangles with the embedded base colour when WebGL 2 is
// unavailable. The canvas only receives the final depth-tested pixels.
function createRenderer(canvas, { pivot, camera }) {
  const mesh = pivot.getObjectByProperty('isSkinnedMesh', true)
  const { attributes, index } = mesh.geometry
  const { position, uv } = attributes
  const tint = mesh.material.vertexColors && attributes.color?.array
  const size = canvas.width
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  const depth = new Float32Array(size * size)
  const pixels = image.data
  const texture = document.createElement('canvas')
  const side = 512
  texture.width = texture.height = side
  const source = texture.getContext('2d')
  source.drawImage(mesh.material.map.image, 0, 0, side, side)
  const colors = source.getImageData(0, 0, side, side).data
  const point = new Vector3()
  const projection = new Matrix4()
  const inverse = new Matrix4()
  const light = new Vector3()
  const direction = new Vector3(0.4, 0.7, 1).normalize()
  const extra = []
  pivot.traverse(object => {
    if (object.userData.avatarGear) extra.push(object)
  })
  const count = Math.max(position.count, ...extra.map(o => o.geometry.attributes.position.count))
  const shade = new Float32Array(count)
  const x = new Float32Array(count)
  const y = new Float32Array(count)
  const z = new Float32Array(count)
  const u = new Float32Array(count)
  const v = new Float32Array(count)
  for (let i = 0; i < position.count; i++) {
    u[i] = Math.min(side - 1, Math.max(0, uv.getX(i) * side - 0.5))
    v[i] = Math.min(side - 1, Math.max(0, uv.getY(i) * side - 0.5))
  }

  function triangle(a, b, c, solid) {
    const dx = x[b] - x[a], dy = y[b] - y[a]
    const ex = x[c] - x[a], ey = y[c] - y[a]
    const area = dx * ey - dy * ex
    if (area >= 0) return // Back faces in screen coordinates with Y pointing down.
    const left = Math.max(0, Math.ceil(Math.min(x[a], x[b], x[c])))
    const right = Math.min(size - 1, Math.floor(Math.max(x[a], x[b], x[c])))
    const top = Math.max(0, Math.ceil(Math.min(y[a], y[b], y[c])))
    const bottom = Math.min(size - 1, Math.floor(Math.max(y[a], y[b], y[c])))
    for (let py = top; py <= bottom; py++) {
      for (let px = left; px <= right; px++) {
        // Barycentric weights interpolate depth and texture across each face.
        const wb = ((px - x[a]) * ey - (py - y[a]) * ex) / area
        const wc = ((py - y[a]) * dx - (px - x[a]) * dy) / area
        const wa = 1 - wb - wc
        if (wa < 0 || wb < 0 || wc < 0) continue
        const i = py * size + px
        const distance = wa * z[a] + wb * z[b] + wc * z[c]
        if (distance >= depth[i]) continue
        depth[i] = distance
        if (solid) {
          const intensity = wa * shade[a] + wb * shade[b] + wc * shade[c]
          for (let channel = 0; channel < 3; channel++) {
            pixels[4 * i + channel] = 255 * Math.sqrt(solid[3 * a + channel]) * intensity
          }
          pixels[4 * i + 3] = 255
          continue
        }
        const tx = Math.round(wa * u[a] + wb * u[b] + wc * u[c])
        const ty = Math.round(wa * v[a] + wb * v[b] + wc * v[c])
        const offset = (ty * side + tx) * 4
        const brightness = wa * shade[a] + wb * shade[b] + wc * shade[c]
        for (let channel = 0; channel < 3; channel++) {
          // Approximate linear-light hand tints in the canvas's sRGB space.
          const factor = tint ? Math.sqrt(wa * tint[3 * a + channel] +
            wb * tint[3 * b + channel] + wc * tint[3 * c + channel]) : 1
          pixels[4 * i + channel] = colors[offset + channel] * brightness * factor
        }
        pixels[4 * i + 3] = 255
      }
    }
  }

  return () => {
    pivot.updateMatrixWorld(true)
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld)
    // Approximate diffuse lighting in object space without a second skinning pass.
    light.copy(direction).transformDirection(inverse.copy(mesh.matrixWorld).invert())
    for (let i = 0; i < position.count; i++) {
      shade[i] = 0.86 + 0.31 * Math.max(0, point.fromBufferAttribute(attributes.normal, i).dot(light))
      mesh.getVertexPosition(i, point).applyMatrix4(projection)
      x[i] = (1 + point.x) * size / 2
      y[i] = (1 - point.y) * size / 2
      z[i] = point.z
    }
    depth.fill(Infinity)
    pixels.fill(0)
    for (let i = 0; i < index.count; i += 3) {
      triangle(index.getX(i), index.getX(i + 1), index.getX(i + 2))
    }
    for (const piece of extra) {
      const { attributes: attr, index: faces } = piece.geometry
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(piece.matrixWorld)
      light.copy(direction).transformDirection(inverse.copy(piece.matrixWorld).invert())
      for (let i = 0; i < attr.position.count; i++) {
        shade[i] = 0.72 + 0.45 * Math.max(0, point.fromBufferAttribute(attr.normal, i).dot(light))
        point.fromBufferAttribute(attr.position, i).applyMatrix4(projection)
        x[i] = (1 + point.x) * size / 2
        y[i] = (1 - point.y) * size / 2
        z[i] = point.z
      }
      for (let i = 0; i < faces.count; i += 3) {
        triangle(faces.getX(i), faces.getX(i + 1), faces.getX(i + 2), attr.color.array)
      }
    }
    ctx.putImageData(image, 0, 0)
  }
}

export default function SoftwareMascot({ actor, size, still, walk, renderStep, clip, turn }) {
  const canvas = useRef()
  const resolution = Math.min(size > 200 ? 480 : 256, Math.round(size * 2))
  useEffect(() => {
    const draw = createRenderer(canvas.current, actor)
    let handle
    let last = performance.now()
    function frame(now) {
      // Limit work on unaccelerated devices. Reduced motion draws once.
      if (now - last >= (walk ? 1000 / 24 : 100)) {
        if (walk) renderStep(actor, walk, now)
        else actor.mixer.update(Math.min((now - last) / 1000, 0.25))
        draw()
        last = now
      }
      handle = requestAnimationFrame(frame)
    }
    if (walk) renderStep(actor, walk, last)
    draw()
    if (!still) handle = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(handle)
  }, [actor, resolution, still, walk, renderStep, clip, turn])
  return <canvas ref={canvas} data-renderer="software" width={resolution} height={resolution} />
}
