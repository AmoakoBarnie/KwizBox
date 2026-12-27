import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { offlineShellPlugin } from './build/offlineShellPlugin.js'

export default defineConfig({
  plugins: [
    react(),
    offlineShellPlugin(),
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
      '/quiz/learning': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/offline-pack': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/check': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/submit': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/leaderboard': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/challenge': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/quiz/progress': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      // Rewards wallet/missions and the theme shop: exact API paths so the
      // dev origin behaves like production (empty API base URL in dev).
      '/rewards/wallet': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/rewards/missions': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/shop/catalog': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/shop/purchase': { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/shop/equip': { target: 'http://127.0.0.1:8001', changeOrigin: true },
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
})
