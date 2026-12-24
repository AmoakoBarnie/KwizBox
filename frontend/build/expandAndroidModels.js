import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// The four bundled GLBs use a single binary chunk with meshopt-compressed
// geometry and embedded textures. Expand only the Android build copies so
// even WebViews that block WebAssembly can load them under the bundled CSP.
const extension = 'EXT_meshopt_compression'
const align4 = length => Math.ceil(length / 4) * 4

export async function expandModel(file) {
  const end = 20 + file.readUInt32LE(12)
  const data = JSON.parse(file.toString('utf8', 20, end))
  if (!data.extensionsUsed?.includes(extension)) return file
  if (file.toString('ascii', 0, 4) !== 'glTF' || file.toString('ascii', end + 4, end + 7) !== 'BIN') {
    throw new Error('Expected a GLB with an embedded binary chunk')
  }
  await MeshoptDecoder.ready
  const source = file.subarray(end + 8)
  const blocks = []
  let offset = 0
  for (const view of data.bufferViews) {
    const encoded = view.extensions?.[extension]
    const input = encoded || view
    const start = input.byteOffset ?? 0
    if (input.buffer !== 0 || start + input.byteLength > source.length) {
      throw new Error('Unexpected mascot buffer layout')
    }
    const block = Buffer.alloc(align4(view.byteLength))
    const bytes = source.subarray(start, start + input.byteLength)
    if (encoded) {
      const { count, byteStride, mode, filter } = encoded
      if (count * byteStride !== view.byteLength) throw new Error('Invalid meshopt output size')
      MeshoptDecoder.decodeGltfBuffer(block, count, byteStride, bytes, mode, filter)
      delete view.extensions[extension]
      if (!Object.keys(view.extensions).length) delete view.extensions
    } else {
      bytes.copy(block)
    }
    view.buffer = 0
    view.byteOffset = offset
    blocks.push(block)
    offset += block.length
  }
  for (const key of ['extensionsUsed', 'extensionsRequired']) {
    if (data[key]) data[key] = data[key].filter(name => name !== extension)
    if (!data[key]?.length) delete data[key]
  }
  data.buffers = [{ byteLength: offset }]
  const json = Buffer.from(JSON.stringify(data))
  const padded = Buffer.alloc(align4(json.length), 0x20)
  json.copy(padded)
  const header = Buffer.from(file.subarray(0, 20))
  const binary = Buffer.from(file.subarray(end, end + 8))
  header.writeUInt32LE(28 + padded.length + offset, 8)
  header.writeUInt32LE(padded.length, 12)
  binary.writeUInt32LE(offset, 0)
  return Buffer.concat([header, padded, binary, ...blocks])
}

export async function expandAndroidModels(outDir) {
  const folder = join(outDir, 'assets/mascots-v2/animated')
  for (const name of await readdir(folder)) {
    if (!name.endsWith('.glb')) continue
    const path = join(folder, name)
    await writeFile(path, await expandModel(await readFile(path)))
  }
}
