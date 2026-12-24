import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { offlineShellPlugin } from './build/offlineShellPlugin.js'

// The Android app ships a bundled shell. Its document origin is Capacitor's
// localhost https scheme, so every request must target the one compiled API
// origin. Never accept an origin from the environment or from the bundle.
const ANDROID_API_ORIGIN = 'https://kwizbox-gh.fly.dev'

/**
 * Restrictive CSP for the bundled Android shell.
 * - wasm-unsafe-eval is required only by the Meshopt decoder (WebAssembly
 *   compilation of a bundled binary). It does not enable string-based eval.
 * - No remote scripts, no remote document navigation, no ws/wss: native
 *   traffic goes through the OkHttp transport, not the WebView.
 */
function androidCsp(apiOrigin) {
  return [
    `default-src 'self'`,
    `script-src 'self' 'wasm-unsafe-eval'`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${apiOrigin}`,
    `font-src 'self' data:`,
    `connect-src 'self' blob: ${apiOrigin}`,
    `media-src 'self' blob:`,
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'none'`,
    `frame-src 'none'`,
  ].join('; ')
}

export default defineConfig(({ mode }) => {
  const android = mode === 'android'
  const env = loadEnv(mode, process.cwd(), '')
  const apiOrigin = android ? ANDROID_API_ORIGIN : (env.VITE_API_URL || '').replace(/\/$/, '')

  if (android && env.VITE_API_URL !== ANDROID_API_ORIGIN) {
    throw new Error(`Android requires VITE_API_URL=${ANDROID_API_ORIGIN}; it must match the native allowlist.`)
  }

  const plugins = [react()]
  if (android) {
    // Build marker: scripts/verify-android-config.mjs and the APK inspector
    // prove this artifact is the bundled Android shell, not the website.
    // The service worker is deliberately not emitted for Android.
    plugins.push({
      name: 'bundled-android-shell',
      async writeBundle({ dir }) {
        const { expandAndroidModels } = await import('./build/expandAndroidModels.js')
        await expandAndroidModels(dir)
      },
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'kwizbox-build.json',
          source: JSON.stringify({
            schemaVersion: 1,
            platform: 'android',
            apiOrigin: ANDROID_API_ORIGIN,
            serviceWorker: false,
          }) + '\n',
        })
      },
      transformIndexHtml(html) {
        // No remote fonts in the Android bundle.
        const cleaned = html.replace(/\s*<link\b[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/g, '')
        return {
          html: cleaned,
          tags: [{
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: androidCsp(ANDROID_API_ORIGIN) },
            injectTo: 'head-prepend',
          }],
        }
      },
    })
  } else {
    // Web only: the BUG-035 offline shell. Never emitted for Android.
    plugins.push(offlineShellPlugin())
  }

  return {
    plugins,
    server: {
      port: 5173,
      host: '::',
      allowedHosts: ['localhost', '127.0.0.1', '.trycloudflare.com'],
      proxy: {
        // API routes only — page navigations (/quiz?..., /choose-quiz, etc.) are
        // served by Vite dev as SPA index.html; do NOT blanket-proxy /quiz/*.
        '/auth': { target: 'http://127.0.0.1:8001', changeOrigin: true },
        '/auth/family': { target: 'http://127.0.0.1:8001', changeOrigin: true },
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
    build: { outDir: 'dist' },
  }
})
