import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const workerPath = new URL('../src/service-worker.js', import.meta.url)

const manifest = {
  id: '/',
  name: 'KwizBox',
  short_name: 'KwizBox',
  description: 'Curriculum-aligned quizzes and downloaded practice for Ghanaian learners.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#ffffff',
  theme_color: '#0b7a4b',
  icons: [
    { src: '/kwizbox-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/kwizbox-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/kwizbox-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
  ],
}

// Hash the actual emitted bytes, including the worker implementation. A failed
// or mixed deployment cannot install a shell paired with another build's JS.
export function renderOfflineWorker(template, files) {
  const entries = files.map(({ url, source }) => ({
    url,
    integrity: `sha256-${createHash('sha256').update(source).digest('base64')}`,
  })).sort((a, b) => a.url.localeCompare(b.url))
  const version = createHash('sha256').update(template).update(JSON.stringify(entries)).digest('hex').slice(0, 20)
  return template
    .replace('__KWIZBOX_VERSION__', JSON.stringify(version))
    .replace('__KWIZBOX_PRECACHE__', JSON.stringify(entries))
}

export function offlineShellPlugin() {
  let config
  return {
    name: 'kwizbox-offline-shell',
    apply: 'build',
    enforce: 'post',
    configResolved(value) { config = value },
    generateBundle(_, bundle) {
      if (config.base !== '/') throw new Error('KwizBox offline shell requires the same-origin root base (/).')
      const index = bundle['index.html']
      if (!index || index.type !== 'asset') throw new Error('Offline shell requires a built index.html.')
      const manifestSource = `${JSON.stringify(manifest, null, 2)}\n`
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifestSource })
    },
    async writeBundle(options, bundle) {
      // Rollup/Vite can finish rewriting chunk bytes after generateBundle.
      // Hash the written files, not an intermediate in-memory chunk string.
      const outDir = resolve(options.dir || resolve(config.root, config.build.outDir))
      const names = Object.keys(bundle).filter((name) => name === 'index.html'
        || /^assets\/[^/]+\.(?:js|css)$/.test(name))
      names.push('favicon.ico', 'apple-touch-icon.png', 'kwizbox-logo.svg', 'manifest.webmanifest',
        ...manifest.icons.map(icon => icon.src.slice(1)))
      const files = await Promise.all(names.map(async (name) => ({
        url: `/${name}`, source: await readFile(resolve(outDir, name)),
      })))
      const template = await readFile(workerPath, 'utf8')
      await writeFile(resolve(outDir, 'sw.js'), renderOfflineWorker(template, files))
    },
  }
}
