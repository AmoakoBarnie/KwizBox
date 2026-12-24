import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { MeshBasicMaterial } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { expandModel } from '../build/expandAndroidModels.js'

async function parse(bytes, compressed) {
  const loader = new GLTFLoader()
  if (compressed) loader.setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({
    name: 'skipTextures',
    loadMaterial: async () => new MeshBasicMaterial(),
  }))
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
}

for (const name of ['youth', 'youth_female', 'shs', 'shs_female']) {
  test('Android ' + name + ' loads the same skin and animation without a meshopt decoder', async () => {
    const file = await readFile(new URL('../public/assets/mascots-v2/animated/' + name + '_mascot.glb', import.meta.url))
    const expanded = await expandModel(file)
    assert.equal(expanded.length, expanded.readUInt32LE(8))
    assert.equal(expanded.includes('EXT_meshopt_compression'), false)
    const original = await parse(file, true)
    const decoded = await parse(expanded, false)
    const skin = gltf => gltf.scene.getObjectByProperty('isSkinnedMesh', true).geometry
    for (const key of ['position', 'skinIndex', 'skinWeight']) {
      assert.deepEqual(skin(decoded).attributes[key].array, skin(original).attributes[key].array)
    }
    assert.deepEqual(skin(decoded).index.array, skin(original).index.array)
    assert.ok(decoded.animations.length)
    const clips = gltf => gltf.animations.map(({ name, duration }) => [name, duration])
    assert.deepEqual(clips(decoded), clips(original))
  })
}
