// CLI entry: `npm start` — runs Surge headless and serves the web UI.
import { startServer, defaultDataDir } from './app.js'

const HOST = process.env.HOST || '127.0.0.1'
const PORT = Number(process.env.PORT) || 8787
const DATA_DIR = defaultDataDir()

let surge
try {
  surge = await startServer({ host: HOST, port: PORT, dataDir: DATA_DIR })
} catch (err) {
  console.error(err.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Set PORT=<number> to use another.` : err)
  process.exit(1)
}

console.log(`\n  ⚡ Surge is running\n  ➜ http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${surge.port}\n  data: ${DATA_DIR}\n`)

let closing = false
const shutdown = async () => {
  if (closing) return
  closing = true
  console.log('\nSaving state…')
  await surge.close()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.on('uncaughtException', err => console.error('uncaught', err))
process.on('unhandledRejection', err => console.error('unhandled', err))
