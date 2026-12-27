// Only disposable, local data. Run after the Vite build and cargo build --bins.
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const backend = join(repo, 'backend-rust')

export async function withReviewedBatch(batch, exercise) {
  const dir = await mkdtemp(join(tmpdir(), 'kwizbox-reviewed-'))
  const database = join(dir, 'learning.db')
  let server, browser

  try {
    const catalogue = join(backend, 'src/reviewed_questions.json')
    const rows = JSON.parse(await readFile(catalogue, 'utf8'))
    const byId = new Map(rows.map(row => [row.id, row]))
    execFileSync(process.env.PYTHON || 'python3', ['-c', `
import sqlite3, sys
db = sqlite3.connect(sys.argv[1])
db.executescript(open(sys.argv[2]).read())
with db:
    db.execute(open(sys.argv[4]).read(), {"1": open(sys.argv[3]).read(), "2": sys.argv[5]})
`, database, join(backend, 'migrations/0001_initial_sqlite_schema.sql'), catalogue, join(backend, 'src/install_reviewed_authored.sql'), batch])

    const socket = createServer()
    socket.listen(0, '127.0.0.1')
    await once(socket, 'listening')
    const port = socket.address().port
    await new Promise(resolve => socket.close(resolve))
    const base = 'http://127.0.0.1:' + port
    server = spawn(resolve(process.env.KWIZBOX_RUST_BINARY || join(backend, 'target/debug/kwizbox-backend')), [], {
      cwd: dir, stdio: 'inherit',
      env: {
        ...process.env, PORT: String(port), ALLOWED_ORIGINS: base,
        DATABASE_URL: 'sqlite://' + database, JWT_SECRET: randomBytes(32).toString('hex'),
        KWIZBOX_REVIEWED_ONLY: '1', FRONTEND_DIST: join(repo, 'frontend/dist'),
        STATIC_QUESTIONS_DIR: join(repo, 'backend/static/questions'), RUST_LOG: 'warn',
      },
    })
    await expect.poll(async () => fetch(base + '/health').then(r => r.ok).catch(() => false),
      { timeout: 15000 }).toBe(true)
    browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
      args: ['--no-sandbox', '--disable-webgl'] })
    await exercise({ repo, browser, base, byId })
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      server.kill('SIGTERM')
      await once(server, 'exit')
    }
    await rm(dir, { recursive: true, force: true })
  }
}
