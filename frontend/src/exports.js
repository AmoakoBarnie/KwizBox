import { Capacitor, registerPlugin } from '@capacitor/core'

const exportsPlugin = registerPlugin('KwizBoxExports')
export const nativeExports = Capacitor.getPlatform() === 'android' && Capacitor.isNativePlatform()

async function encode(blob) {
  if (blob.size > 8 * 1024 * 1024) throw new Error('File exceeds the 8 MB Android export limit.')
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(new Error('Could not read export.'))
    reader.readAsDataURL(blob)
  })
}

export async function shareResult(text, image) {
  await exportsPlugin.share({ text, ...(image && { png: await encode(image) }) })
}

export async function downloadBlob(blob, filename) {
  if (nativeExports) {
    const result = await exportsPlugin.save({ filename, data: await encode(blob) })
    if (result.cancelled) throw new DOMException('Save cancelled', 'AbortError')
    return
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
