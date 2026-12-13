// Test the actual Android-mode bundle/CSP with a local served-shell browser
// model. This does not claim APK installation, Keystore or device acceptance.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = resolve(root, 'dist')
const metadata = JSON.parse(await readFile(resolve(dist, 'kwizbox-build.json'), 'utf8'))
if (metadata.platform !== 'android' || metadata.apiOrigin !== 'https://kwizbox-gh.fly.dev') {
  throw new Error('First build the Android-mode frontend with its exact approved API origin')
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }
const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname)
    let file = resolve(dist, `.${path}`)
    if (file !== dist && !file.startsWith(`${dist}${sep}`)) {
      response.writeHead(403).end()
      return
    }
    try {
      if (!(await stat(file)).isFile()) file = resolve(dist, 'index.html')
    } catch {
      if (extname(path)) { response.writeHead(404).end(); return }
      file = resolve(dist, 'index.html')
    }
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' })
    response.end(await readFile(file))
  } catch { response.writeHead(500).end() }
})
let child
let timer
try {
  await new Promise((ready, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', ready)
  })
  const base = `http://127.0.0.1:${server.address().port}`
  console.log(`Testing actual Android bundle/CSP at ${base}; API responses are fixtures.`)
  process.exitCode = await new Promise((done, reject) => {
    child = spawn(process.execPath, [fileURLToPath(new URL('e2e-m3-offline.mjs', import.meta.url)), base], {
      cwd: root, env: process.env, stdio: 'inherit',
    })
    timer = setTimeout(() => child.kill('SIGTERM'), 120000)
    child.once('error', reject)
    child.once('exit', code => done(code ?? 1))
  })
} finally {
  clearTimeout(timer)
  child?.kill('SIGTERM')
  await new Promise(done => server.close(done))
}
