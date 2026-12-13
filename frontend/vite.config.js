import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const android = mode === 'android'
  const apiOrigin = 'https://kwizbox-gh.fly.dev'
  if (android && loadEnv(mode, process.cwd(), '').VITE_API_URL !== apiOrigin) {
    throw new Error(`Android requires VITE_API_URL=${apiOrigin}; it must match the native allowlist.`)
  }
  return {
  plugins: [
    react(),
    ...(android ? [{
      name: 'bundled-android-shell',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'kwizbox-build.json',
          source: JSON.stringify({ schemaVersion: 1, platform: 'android', apiOrigin }) + '\n' })
      },
      transformIndexHtml(html) {
        // Meshopt's bundled decoder compiles WebAssembly. Permit that narrow
        // capability without enabling string evaluation or remote scripts.
        const csp = `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${apiOrigin}; font-src 'self' data:; connect-src 'self' blob: ${apiOrigin}; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-src 'none'`
        return {
          html: html.replace(/\s*<link\b[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/g, ''),
          tags: [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' }],
        }
      },
    }] : []),
    // Service-worker generation remains disabled. Restoring offline cold-start
    // needs the separate BUG-035 cache/auth design and migration tests.
  ],
  server: {
  port: 5173,
  host: "::",
  allowedHosts: [
      'localhost',
      '127.0.0.1',
      '.trycloudflare.com',
    ],
    proxy: {
      // API routes only — page navigations (/quiz?..., /choose-quiz, etc.) are
      // served by Vite dev as SPA index.html; do NOT blanket-proxy /quiz/*.
      '/auth': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/pack': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/offline-pack': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/check': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/submit': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/leaderboard': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/challenge': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      // Admin API endpoints only — the /admin page is a Vite dev SPA route
      '/admin/token': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/me': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/dashboard': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/users': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/questions': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/school-codes': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/leaderboard': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/monitor': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/settings': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/audit': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/admins': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/cleanup': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/admin/export': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/curriculum': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/health': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/media': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      // Live duel relay (WebSocket). Same-origin in dev so the HttpOnly auth
      // cookie is sent on the handshake, exactly like the fetch API.
      '/ws': { target: 'ws://127.0.0.1:8001', ws: true, changeOrigin: true },
    },
  },
  build: { outDir: 'dist' }
  }
})
