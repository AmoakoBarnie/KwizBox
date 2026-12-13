// Start Vite and browser children together so sandbox/network namespaces agree.
// Usage: node tests/run-gameplay-browser.mjs [e2e-m3-offline.mjs ...]
// Optional local browser: PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const availableSuites = ['e2e-gameplay-audit.mjs', 'e2e-gameplay-ui.mjs', 'e2e-m3-offline.mjs']
const selectedSuites = process.argv.slice(2)
if (selectedSuites.some(name => !availableSuites.includes(name))) {
  throw new Error(`Select a fixture suite from: ${availableSuites.join(', ')}`)
}
const suites = selectedSuites.length ? selectedSuites : availableSuites
const unmocked = []
let activeChild
let server
let interrupted

function stop(signal) {
  interrupted = signal
  activeChild?.kill(signal)
}
const onInterrupt = () => stop('SIGINT')
const onTerminate = () => stop('SIGTERM')
process.on('SIGINT', onInterrupt)
process.on('SIGTERM', onTerminate)

function runSuite(name, base) {
  return new Promise((resolve, reject) => {
    // Async spawn keeps this process's Vite server responsive to the browser.
    const child = spawn(process.execPath, [fileURLToPath(new URL(name, import.meta.url)), base], {
      cwd: root,
      env: process.env,
      stdio: 'inherit',
    })
    activeChild = child
    const timeout = setTimeout(() => child.kill('SIGTERM'), 120000)
    child.once('error', error => {
      clearTimeout(timeout)
      activeChild = undefined
      reject(error)
    })
    child.once('exit', (code, signal) => {
      clearTimeout(timeout)
      activeChild = undefined
      if (code === 0) resolve()
      else reject(new Error(`${name} failed (${signal || `exit ${code}`})`))
    })
  })
}

try {
  server = await createServer({
    root,
    // Fixtures must never be redirected to a configured deployed API.
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify('') },
    server: { host: '127.0.0.1', port: 0, strictPort: true, open: false, hmr: false },
    plugins: [{
      name: 'isolated-gameplay-regressions',
      configResolved(config) { config.server.proxy = {} },
      configureServer(vite) {
        vite.middlewares.use((request, response, next) => {
          const path = new URL(request.url, 'http://127.0.0.1').pathname
          if (/^\/(auth|curriculum|health)(\/|$)/.test(path)
              || /^\/quiz\/(pack|offline-pack|check|submit|leaderboard|challenge|progress|streak-calendar|league)(\/|$)/.test(path)) {
            unmocked.push(`${request.method} ${path}`)
            response.writeHead(501, { 'Content-Type': 'application/json' })
            response.end(JSON.stringify({ detail: 'Unmocked test API request; backend access disabled' }))
            return
          }
          next()
        })
      },
    }],
  })
  await server.listen()
  const address = server.httpServer.address()
  if (!address || typeof address === 'string' || address.address !== '127.0.0.1') {
    throw new Error('Browser regression server must bind only to loopback')
  }
  const base = `http://127.0.0.1:${address.port}`
  console.log(`Isolated gameplay browser server: ${base}`)
  for (const suite of suites) {
    if (interrupted) throw new Error(`Interrupted by ${interrupted}`)
    console.log(`Running ${suite}`)
    await runSuite(suite, base)
  }
  if (unmocked.length) throw new Error(`Unmocked API traffic: ${unmocked.join(', ')}`)
  console.log(`${suites.length} gameplay browser suites passed; all API traffic stayed in fixtures.`)
} catch (error) {
  console.error(error)
  process.exitCode = interrupted === 'SIGINT' ? 130 : interrupted === 'SIGTERM' ? 143 : 1
} finally {
  activeChild?.kill('SIGTERM')
  if (server) await server.close()
  process.off('SIGINT', onInterrupt)
  process.off('SIGTERM', onTerminate)
}
