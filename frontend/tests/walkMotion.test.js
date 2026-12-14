import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { Vector3, MeshBasicMaterial } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { advance, makeTrack } from '../src/walkMotion.js'
import { createWalkRig } from '../src/walkRig.js'

test('quiz speed changes integrate from the current stride, even after a pause', () => {
  const clock = { time: 0 }
  advance(clock, 10000, 1)
  for (let i = 1; i <= 5; i++) advance(clock, 10000 + 106 * i, 1)
  assert.ok(Math.abs(clock.time - 1) < 1e-6)
  assert.equal(advance(clock, 10530, 1.3), 1)
  assert.ok(Math.abs(advance(clock, 10636, 1.3) - 1.26) < 1e-6)
  assert.ok(advance(clock, 20000, 0.8) < 1.5)
})

test('paired walkers turn together and keep their spacing across phone and desktop widths', () => {
  for (const width of [240, 284, 354, 640]) {
    const [a, b] = [-1, 1].map(lane => makeTrack(width, 220, 0.88, lane))
    let last
    for (let i = 0; i <= (a.steps + 2) * 100; i++) {
      const time = i / 50
      const pose = a.at(time)
      assert.equal(pose.x, b.at(time).x)
      assert.ok(b.center - a.center >= 95)
      if (last) {
        assert.ok(Math.abs(pose.yaw - last.yaw) < 0.04)
        assert.ok(Math.abs(pose.x - last.x) * a.scale < 1.5)
      }
      last = pose
    }
    assert.ok(a.at(a.steps).x * a.scale - a.at(0).x * a.scale >= width - 194)
  }
})

// Exercise the real skinned vertices. Ignore the embedded WebP material
// because this check needs only the geometry and joint positions.
async function loadModel(name) {
  const file = await readFile(new URL('../public/assets/mascots-v2/animated/' + name + '_mascot.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipTexture', loadMaterial() {
    return Promise.resolve(new MeshBasicMaterial())
  } }))
  const data = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
  return data.scene.getObjectByProperty('isSkinnedMesh', true)
}

for (const type of ['youth', 'shs']) {
  for (const gender of ['male', 'female']) {
    test(type + ' ' + gender + ' planted soles hold through a stride and a turn', async () => {
      const source = await loadModel(type + (gender === 'female' ? '_female' : ''))
      const { mesh, pose } = createWalkRig(source, type, gender)
      assert.notEqual(mesh.geometry, source.geometry)
      const { position, skinIndex } = mesh.geometry.attributes
      const lead = gender === 'male' ? 1 : -1
      const track = makeTrack(284, 220, 0.88, -lead)
      const p = new Vector3()
      for (const side of [-1, 1]) {
        const sole = []
        for (let i = 0; i < position.count; i++) {
          if (position.getY(i) < 0.06 && skinIndex.getW(i) === (side > 0 ? 4 : 7)) sole.push(i)
        }
        assert.ok(sole.length > 30)
        for (let step = side === lead ? 0 : 1; step < 2 * (track.steps + 2); step += 2) {
          let anchor
          for (const offset of [-0.5, -0.25, 0, 0.25, 0.5, 1]) {
            const time = step + offset
            const body = track.at(time)
            pose({ time, body, track, lead })
            mesh.rotation.y = body.yaw
            mesh.position.x = body.x
            mesh.updateMatrixWorld(true)
            let bottom = Infinity
            const xs = sole.map(i => {
              mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld)
              bottom = Math.min(bottom, p.y)
              return p.x * track.scale
            })
            if (offset === 1) assert.ok(bottom > 0.15, 'swing foot clears ground')
            else {
              anchor ??= xs
              assert.ok(Math.abs(bottom) < 0.025, 'supporting foot reaches floor')
              assert.ok(xs.every((x, i) => Math.abs(x - anchor[i]) < 0.1), 'visible shoe slides during contact')
            }
          }
        }
      }
    })
  }
}
