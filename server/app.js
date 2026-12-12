import express from 'express'
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Engine, HttpError, PUBLIC_TRACKERS } from './engine.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST = path.resolve(__dirname, '../dist')

export const defaultDataDir = () => process.env.SURGE_DATA || path.join(os.homedir(), '.surge')

/**
 * Start the Surge engine + HTTP/WebSocket server.
 * Returns { engine, server, host, port, close() }. Used by the CLI (index.js) and the Electron shell.
 */
export async function startServer ({ host = '127.0.0.1', port = 8787, dataDir = defaultDataDir(), fallbackToRandomPort = false } = {}) {
const HOST = host
const engine = new Engine(dataDir)
await engine.init()

const app = express()
app.disable('x-powered-by')

// ── Protect the local API from other websites (CSRF / DNS rebinding) ─────────────
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])
const loopbackOnly = LOCAL.has(HOST)
const hostOk = req => !loopbackOnly || LOCAL.has((req.headers.host || '').replace(/:\d+$/, '').toLowerCase())
const originOk = req => {
  const o = req.headers.origin
  if (!o) return true
  try {
    const u = new URL(o)
    return LOCAL.has(u.hostname) || (!loopbackOnly && u.host === req.headers.host)
  } catch { return false }
}
app.use((req, res, next) => {
  if (!hostOk(req) || !originOk(req)) return res.status(403).json({ error: 'Forbidden origin', code: 'forbiddenOrigin' })
  next()
})

// Locks the UI down to its own origin (no inline/remote scripts); media streams come from our own API.
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "media-src 'self'", "font-src 'self' data:", "connect-src 'self' ws://127.0.0.1:* ws://localhost:*",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"
].join('; ')
app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) res.setHeader('Content-Security-Policy', CSP)
  next()
})

const json = express.json({ limit: '2mb' })
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// ── WebSocket push channel ──────────────────────────────────────────────────────
const server = createServer(app)
const wss = new WebSocketServer({ noServer: true })
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)) }
const broadcast = msg => wss.clients.forEach(ws => send(ws, msg))

server.on('upgrade', (req, socket, head) => {
  if (new URL(req.url, 'http://x').pathname !== '/ws' || !hostOk(req) || !originOk(req)) return socket.destroy()
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req))
})

wss.on('connection', ws => {
  ws.subscribed = null
  ws.isAlive = true
  ws.on('pong', () => { ws.isAlive = true })
  send(ws, { type: 'hello', settings: engine.settings, history: engine.history, ...engine.snapshot(), publicTrackers: PUBLIC_TRACKERS })
  ws.on('message', raw => {
    try {
      const msg = JSON.parse(raw)
      if (msg.type === 'subscribe') {
        ws.subscribed = typeof msg.id === 'string' ? msg.id : null
        if (ws.subscribed) send(ws, { type: 'detail', detail: engine.detail(ws.subscribed) })
      }
    } catch { /* ignore */ }
  })
})
const pingTimer = setInterval(() => wss.clients.forEach(ws => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; ws.ping() }), 30_000)

const pushState = snap => {
  snap ||= engine.snapshot()
  for (const ws of wss.clients) {
    const msg = { type: 'tick', ...snap, sample: [snap.global.downSpeed, snap.global.upSpeed] }
    if (ws.subscribed) msg.detail = engine.detail(ws.subscribed)
    send(ws, msg)
  }
}
engine.on('tick', pushState)
engine.on('event', e => broadcast({ type: 'event', event: e }))

// ── REST API ───────────────────────────────────────────────────────────────────
const api = express.Router()

api.get('/bootstrap', (req, res) => res.json({ settings: engine.settings, ...engine.snapshot(), history: engine.history, publicTrackers: PUBLIC_TRACKERS }))

api.get('/settings', (req, res) => res.json(engine.settings))
api.put('/settings', json, wrap(async (req, res) => {
  const out = await engine.updateSettings(req.body || {})
  broadcast({ type: 'settings', settings: out.settings })
  pushState()
  res.json(out)
}))
api.post('/engine/restart', wrap(async (req, res) => {
  await engine.restartEngine()
  pushState()
  res.json({ ok: true })
}))

const addOpts = b => ({
  path: typeof b.path === 'string' && b.path ? b.path : undefined,
  category: b.category || '',
  paused: typeof b.paused === 'boolean' ? b.paused : undefined,
  sequential: typeof b.sequential === 'boolean' ? b.sequential : undefined,
  filePrio: b.filePrio
})

api.post('/torrents/preview', json, wrap(async (req, res) => res.json(await engine.preview(req.body?.source))))
api.post('/torrents/preview-file', express.raw({ type: '*/*', limit: '20mb' }), wrap(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'Empty file', 'emptyFile')
  res.json(await engine.preview(req.body))
}))

api.post('/torrents', json, wrap(async (req, res) => {
  const sources = (Array.isArray(req.body?.sources) ? req.body.sources : [req.body?.source]).filter(Boolean)
  if (!sources.length) throw new HttpError(400, 'Nothing to add', 'nothingToAdd')
  const added = []; const errors = []
  for (const s of sources) {
    try { added.push(await engine.add(s, addOpts(req.body))) } catch (e) { errors.push({ source: String(s).slice(0, 80), error: e.message, code: e.code, params: e.params }) }
  }
  pushState()
  res.status(added.length ? 201 : 400).json({ added, errors })
}))

api.post('/torrents/upload', express.raw({ type: '*/*', limit: '20mb' }), wrap(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'Empty file', 'emptyFile')
  const q = req.query
  const opts = {
    path: q.path || undefined,
    category: q.category || '',
    paused: q.paused === undefined ? undefined : q.paused === '1',
    sequential: q.sequential === undefined ? undefined : q.sequential === '1',
    filePrio: q.prio ? String(q.prio).split(',').map(Number) : undefined
  }
  const t = await engine.add(req.body, opts)
  pushState()
  res.status(201).json(t)
}))

api.post('/torrents/create', json, wrap(async (req, res) => {
  const b = req.body || {}
  const t = await engine.createFrom(b.path, b)
  pushState()
  res.status(201).json(t)
}))

const act = {
  pause: id => engine.pause(id),
  resume: id => engine.resume(id),
  force: id => engine.forceStart(id),
  recheck: id => engine.recheck(id),
  reannounce: id => engine.reannounce(id),
  top: id => engine.moveInQueue(id, 'top'),
  bottom: id => engine.moveInQueue(id, 'bottom'),
  up: id => engine.moveInQueue(id, 'up'),
  down: id => engine.moveInQueue(id, 'down'),
  'open-folder': id => engine.openFolder(id)
}

api.post('/torrents/bulk', json, wrap(async (req, res) => {
  const { ids, action, deleteFiles, category } = req.body || {}
  if (!Array.isArray(ids)) throw new HttpError(400, 'ids required')
  for (const id of ids) {
    if (action === 'remove') await engine.remove(id, { deleteFiles: !!deleteFiles })
    else if (action === 'category') engine.update(id, { category })
    else if (act[action]) await act[action](id)
    else throw new HttpError(400, 'Unknown action', 'badAction')
  }
  pushState()
  res.json({ ok: true })
}))

api.post('/torrents/:id/action', json, wrap(async (req, res) => {
  const fn = act[req.body?.action]
  if (!fn) throw new HttpError(400, 'Unknown action', 'badAction')
  await fn(req.params.id)
  pushState()
  res.json({ ok: true })
}))

api.patch('/torrents/:id', json, wrap(async (req, res) => {
  const out = engine.update(req.params.id, req.body || {})
  pushState()
  res.json(out)
}))

api.put('/torrents/:id/files', json, wrap(async (req, res) => {
  engine.setFilePriorities(req.params.id, req.body?.priorities)
  pushState()
  res.json({ ok: true })
}))

api.delete('/torrents/:id', wrap(async (req, res) => {
  await engine.remove(req.params.id, { deleteFiles: req.query.deleteFiles === '1' })
  pushState()
  res.json({ ok: true })
}))

api.get('/torrents/:id/detail', (req, res) => {
  const d = engine.detail(req.params.id)
  if (!d) throw new HttpError(404, 'Torrent not found', 'notFound')
  res.json(d)
})

api.get('/torrents/:id/file', wrap(async (req, res) => {
  const f = engine.torrentFilePath(req.params.id)
  if (!f) throw new HttpError(404, 'The .torrent file is not available yet (waiting for metadata)', 'torrentFileUnavailable')
  const name = (engine.records.get(req.params.id).name || 'torrent').replace(/[^\w.\- ]+/g, '_')
  res.download(f, `${name}.torrent`)
}))

// ── streaming / downloading a file with HTTP range support ─────────────────────
const MIME = {
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime', ogv: 'video/ogg',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif',
  pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', nfo: 'text/plain; charset=utf-8',
  vtt: 'text/vtt', srt: 'text/plain; charset=utf-8', json: 'application/json'
}

api.get('/torrents/:id/files/:idx/stream', wrap(async (req, res) => {
  const idx = Number(req.params.idx)
  const { rec, meta, live, diskPath } = engine.fileForStream(req.params.id, idx)
  const size = meta.length
  const ext = path.extname(meta.path).slice(1).toLowerCase()
  const download = req.query.download === '1'
  let start = 0; let end = size - 1
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
  if (m && size > 0) {
    if (m[1] === '' && m[2] !== '') { start = Math.max(0, size - Number(m[2])) } else {
      start = m[1] === '' ? 0 : Number(m[1])
      if (m[2] !== '') end = Math.min(size - 1, Number(m[2]))
    }
    if (start > end || start >= size) { res.status(416).set('Content-Range', `bytes */${size}`).end(); return }
    res.status(206).set('Content-Range', `bytes ${start}-${end}/${size}`)
  }
  let stream
  if (live) stream = live.createReadStream({ start, end })
  else if (diskPath && fs.existsSync(diskPath) && fs.statSync(diskPath).size >= size) stream = fs.createReadStream(diskPath, { start, end })
  else throw new HttpError(409, 'This torrent is stopped — resume it to stream or download this file', 'torrentStopped')
  const safeName = path.basename(meta.path).replace(/["\r\n]/g, '_')
  res.set({
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': String(end - start + 1),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
    'X-Content-Type-Options': 'nosniff'
  })
  const done = () => stream.destroy()
  res.on('close', done)
  stream.on('error', () => res.destroy())
  stream.pipe(res)
  void rec
}))

// ── file-system browser (for picking save folders / content to share) ───────────
let driveCache = null
const drives = () => {
  if (process.platform !== 'win32') return []
  return (driveCache ||= 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => `${l}:\\`).filter(d => fs.existsSync(d)))
}

api.get('/fs', wrap(async (req, res) => {
  const home = os.homedir()
  const p = req.query.path ? path.resolve(String(req.query.path)) : home
  const withFiles = req.query.files === '1'
  let entries
  try { entries = await fsp.readdir(p, { withFileTypes: true }) } catch (e) { throw new HttpError(400, `Cannot open folder: ${e.code || e.message}`, 'cannotOpenFolder', { reason: e.code || e.message }) }
  const list = []
  for (const e of entries) {
    if (e.name.startsWith('$') || e.name === 'System Volume Information') continue
    const isDir = e.isDirectory()
    if (!isDir && !withFiles) continue
    let size = null
    if (!isDir) { try { size = (await fsp.stat(path.join(p, e.name))).size } catch { /* ignore */ } }
    list.push({ name: e.name, dir: isDir, size })
  }
  list.sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }))
  const parent = path.dirname(p) !== p ? path.dirname(p) : null
  const places = [['Home', home], ['Downloads', path.join(home, 'Downloads')], ['Documents', path.join(home, 'Documents')], ['Desktop', path.join(home, 'Desktop')], ['Videos', path.join(home, 'Videos')], ['Music', path.join(home, 'Music')], ['Surge folder', engine.settings.downloadPath]]
    .filter(([, d]) => fs.existsSync(d)).map(([name, d]) => ({ name, path: d }))
  res.json({ path: p, parent, entries: list, places, drives: drives(), sep: path.sep })
}))

api.post('/fs/mkdir', json, wrap(async (req, res) => {
  const p = req.body?.path
  if (typeof p !== 'string' || !path.isAbsolute(p)) throw new HttpError(400, 'Absolute path required', 'absolutePath')
  await fsp.mkdir(p, { recursive: true })
  res.json({ path: p })
}))

app.use('/api', api)
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))

// ── static UI (production build) ───────────────────────────────────────────────
if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }))
  app.use((req, res) => res.sendFile(path.join(DIST, 'index.html')))
} else {
  app.use((req, res) => res.type('text').send('Surge API is running. The UI has not been built yet — run `npm run build`, or use `npm run dev` and open http://localhost:5173'))
}

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  const status = err.status || (err.type === 'entity.too.large' ? 413 : 500)
  if (status >= 500) console.error(err)
  res.status(status).json({ error: err.message || 'Internal error', ...(err instanceof HttpError ? { code: err.code, params: err.params } : {}) })
})

const listen = p => new Promise((resolve, reject) => {
  const onErr = err => reject(err)
  server.once('error', onErr)
  server.listen(p, HOST, () => { server.removeListener('error', onErr); resolve() })
})
try {
  await listen(port)
} catch (err) {
  if (err.code === 'EADDRINUSE' && fallbackToRandomPort) await listen(0)
  else throw Object.assign(err, { requestedPort: port })
}
server.on('error', err => console.error(err))

let closed = false
return {
  engine,
  server,
  host: HOST,
  port: server.address().port,
  async close () {
    if (closed) return
    closed = true
    clearInterval(pingTimer)
    wss.clients.forEach(ws => ws.terminate())
    wss.close()
    await Promise.race([engine.shutdown(), new Promise(resolve => setTimeout(resolve, 8000))])
    server.close()
    server.closeAllConnections?.()
  }
}
}
