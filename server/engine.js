// Surge engine — wraps WebTorrent with queueing, persistence, per-file priorities
// and the live statistics the UI needs.
import { EventEmitter } from 'node:events'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import WebTorrent from 'webtorrent'
import net from 'node:net'
import parseTorrent, { toTorrentFile } from 'parse-torrent'
import { installFastPicker } from './picker.js'

// Above this many pieces, WebTorrent's rarest-first request loop costs more CPU than the network can feed
// (measured: see tools/bench.mjs), so "auto" switches those torrents to sequential piece order.
export const AUTO_SEQUENTIAL_PIECES = 4000
const SETTINGS_DEFAULTS_VERSION = 2

export const PUBLIC_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.tracker.cl:1337/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://open.stealth.si:80/announce',
  'udp://exodus.desync.com:6969/announce',
  'wss://tracker.openwebtorrent.com'
]

export const DEFAULT_SETTINGS = {
  downloadPath: path.join(os.homedir(), 'Downloads', 'Surge'),
  categories: [
    { id: 'movies', name: 'Movies', color: '#f43f5e', path: '' },
    { id: 'music', name: 'Music', color: '#a78bfa', path: '' },
    { id: 'software', name: 'Software', color: '#22d3ee', path: '' },
    { id: 'books', name: 'Books', color: '#fbbf24', path: '' }
  ],
  // queueing & limits (KiB/s, 0 = unlimited)
  maxActiveDownloads: 5,
  seedRatioLimit: 0,
  downloadLimit: 0,
  uploadLimit: 0,
  altDownloadLimit: 200,
  altUploadLimit: 50,
  altSpeedActive: false,
  // connection
  listenPort: 0, // 0 = pick a random free port once, then remember it
  maxConnsPerTorrent: 100,
  dht: true,
  lsd: true,
  pex: true,
  upnp: true,
  utp: true,
  webSeeds: true,
  // behaviour
  extraTrackers: [],
  sequentialByDefault: false,
  pieceStrategy: 'auto', // auto | rarest | sequential
  startPaused: false,
  notifications: true
}

const RESTART_KEYS = ['listenPort', 'maxConnsPerTorrent', 'dht', 'lsd', 'pex', 'upnp', 'utp']

const PERSIST_FIELDS = [
  'id', 'name', 'magnet', 'path', 'category', 'addedAt', 'completedAt', 'paused', 'forced',
  'sequential', 'filePrio', 'size', 'selSize', 'selDone', 'complete', 'hasMetadata', 'files',
  'fileDone', 'numPieces', 'pieceLength', 'meta', 'bitfield', 'uploaded', 'downloaded',
  'queuePos', 'ignoreSeedLimit'
]

const CLIENT_CODES = {
  AZ: 'Vuze', BI: 'BiglyBT', BT: 'BitTorrent', DE: 'Deluge', FD: 'Free Download Manager',
  FW: 'FrostWire', KG: 'KGet', KT: 'KTorrent', LT: 'libtorrent', lt: 'libTorrent',
  qB: 'qBittorrent', TR: 'Transmission', UT: 'µTorrent', UM: 'µTorrent Mac', UW: 'µTorrent Web',
  WW: 'WebTorrent', WD: 'WebTorrent Desktop', XL: 'Xunlei', TL: 'Tribler', LW: 'LimeWire',
  SZ: 'Shareaza', BC: 'BitComet', BL: 'BitLord', SD: 'Thunder', PD: 'Pando', RT: 'Retriever'
}

export function clientName (peerId) {
  if (!peerId) return 'Unknown'
  let s = String(peerId)
  if (/^[0-9a-f]{40}$/i.test(s)) s = Buffer.from(s, 'hex').toString('latin1')
  const m = /^-([A-Za-z]{2})(\w{4})-/.exec(s)
  if (m) {
    const name = CLIENT_CODES[m[1]] || m[1]
    const v = m[2].replace(/^0+(?=\d)/, '')
    return /^\d{4}$/.test(m[2]) ? `${name} ${m[2].split('').join('.').replace(/^0\./, '')}` : `${name} ${v}`
  }
  if (s.startsWith('M') && /^M\d-\d+-\d+--/.test(s)) return 'BitTorrent'
  return 'Unknown'
}

const clamp = (v, min, max, def) => {
  v = Number(v)
  return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : def
}
const bool = (v, def) => (typeof v === 'boolean' ? v : def)

function sanitizeSettings (patch, cur) {
  const s = { ...cur }
  if (typeof patch.downloadPath === 'string' && path.isAbsolute(patch.downloadPath)) s.downloadPath = path.normalize(patch.downloadPath)
  if (Array.isArray(patch.categories)) {
    s.categories = patch.categories
      .filter(c => c && typeof c.name === 'string' && c.name.trim())
      .slice(0, 50)
      .map(c => ({
        id: String(c.id || c.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'cat',
        name: c.name.trim().slice(0, 40),
        color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#8b5cf6',
        path: typeof c.path === 'string' && (c.path === '' || path.isAbsolute(c.path)) ? c.path : ''
      }))
  }
  const ints = {
    maxActiveDownloads: [0, 100], seedRatioLimit: [0, 1000], downloadLimit: [0, 10_000_000],
    uploadLimit: [0, 10_000_000], altDownloadLimit: [0, 10_000_000], altUploadLimit: [0, 10_000_000],
    listenPort: [0, 65535], maxConnsPerTorrent: [5, 2000]
  }
  for (const [k, [lo, hi]] of Object.entries(ints)) if (k in patch) s[k] = clamp(patch[k], lo, hi, cur[k])
  for (const k of ['altSpeedActive', 'dht', 'lsd', 'pex', 'upnp', 'utp', 'webSeeds', 'sequentialByDefault', 'startPaused', 'notifications']) {
    if (k in patch) s[k] = bool(patch[k], cur[k])
  }
  if (['auto', 'rarest', 'sequential'].includes(patch.pieceStrategy)) s.pieceStrategy = patch.pieceStrategy
  if (Array.isArray(patch.extraTrackers)) {
    s.extraTrackers = [...new Set(patch.extraTrackers.map(x => String(x).trim()).filter(x => /^(udp|http|https|ws|wss):\/\//i.test(x)))].slice(0, 100)
  }
  return s
}

const portFree = port => new Promise(resolve => {
  const srv = net.createServer()
  srv.once('error', () => resolve(false))
  srv.once('listening', () => srv.close(() => resolve(true)))
  srv.listen(port) // no host: bind exactly like WebTorrent does (dual-stack), or a busy port can look free
})

async function randomFreePort () {
  for (let i = 0; i < 25; i++) {
    const p = 30000 + Math.floor(Math.random() * 30000)
    if (await portFree(p)) return p
  }
  return 0
}

async function writeJson (file, data) {
  const tmp = file + '.tmp'
  await fs.writeFile(tmp, JSON.stringify(data))
  await fs.rename(tmp, file)
}

async function readJson (file, def) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')) } catch { return def }
}

// WebTorrent can report negative/oversized values for tiny files that share pieces with neighbours
const fileBytes = f => Math.max(0, Math.min(f.length, f.downloaded || 0))

const topLevel = p => String(p).split(/[\\/]/)[0]

function inside (base, target) {
  const rel = path.relative(base, target)
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)
}

// `code` (+ optional `params`) is a stable identifier the UI turns into a localized message
export class HttpError extends Error {
  constructor (status, message, code, params) { super(message); this.status = status; this.code = code; this.params = params }
}

export class Engine extends EventEmitter {
  constructor (dataDir) {
    super()
    this.dataDir = dataDir
    this.settings = structuredClone(DEFAULT_SETTINGS)
    this.records = new Map()
    this.client = null
    this.history = { down: [], up: [] }
    this.totals = { downloaded: 0, uploaded: 0 }
    this.startedAt = Date.now()
    this.freeSpace = null
    this.restartRequired = false
    this._dirty = false
    this._ticks = 0
    this._detailCache = new Map()
  }

  // ───────────────────────── lifecycle ─────────────────────────
  async init () {
    await fs.mkdir(path.join(this.dataDir, 'torrents'), { recursive: true })
    const rawSettings = await readJson(path.join(this.dataDir, 'settings.json'), {})
    // one-time migration of old defaults (they were saved verbatim by earlier versions)
    if ((rawSettings.defaultsVersion || 1) < SETTINGS_DEFAULTS_VERSION && rawSettings.maxConnsPerTorrent === 55) rawSettings.maxConnsPerTorrent = DEFAULT_SETTINGS.maxConnsPerTorrent
    this.settings = sanitizeSettings(rawSettings, DEFAULT_SETTINGS)
    this.settings.defaultsVersion = SETTINGS_DEFAULTS_VERSION
    if ((rawSettings.defaultsVersion || 1) < SETTINGS_DEFAULTS_VERSION) await this._saveSettings()
    const state = await readJson(path.join(this.dataDir, 'state.json'), { records: [], totals: {} })
    this.totals = { downloaded: state.totals?.downloaded || 0, uploaded: state.totals?.uploaded || 0 }
    for (const r of state.records || []) {
      if (!r?.id) continue
      this.records.set(r.id, this._hydrate(r))
    }
    await fs.mkdir(this.settings.downloadPath, { recursive: true }).catch(() => {})
    this._createClient(await this._resolvePort())
    this._timer = setInterval(() => this._tick(), 1000)
    this._tick()
  }

  _hydrate (r) {
    const rec = {
      id: r.id, name: r.name || r.id, magnet: null, path: this.settings.downloadPath, category: '',
      addedAt: Date.now(), completedAt: null, paused: false, forced: false, sequential: false,
      filePrio: null, size: 0, selSize: 0, selDone: 0, complete: false, hasMetadata: false,
      files: [], fileDone: [], numPieces: 0, pieceLength: 0, meta: {}, bitfield: null,
      uploaded: 0, downloaded: 0, queuePos: this.records.size, ignoreSeedLimit: false,
      ...Object.fromEntries(PERSIST_FIELDS.filter(k => k in r).map(k => [k, r[k]]))
    }
    Object.assign(rec, { t: null, starting: false, queued: false, error: null, warning: null, trackers: new Map(), lastRecv: 0, lastSent: 0 })
    return rec
  }

  // A stable port makes router forwarding / UPnP behave. Pick one at random the first time and remember it;
  // if it is busy later (another client, a second Surge), use a free one for this session only.
  async _resolvePort () {
    let port = this.settings.listenPort
    if (!port) {
      port = await randomFreePort()
      if (port) { this.settings.listenPort = port; await this._saveSettings() }
      return port
    }
    return (await portFree(port)) ? port : 0
  }

  _createClient (port = 0) {
    const s = this.settings
    const limit = this._effectiveLimits()
    this.client = new WebTorrent({
      torrentPort: port,
      maxConns: s.maxConnsPerTorrent,
      dht: s.dht,
      lsd: s.lsd,
      utPex: s.pex,
      natUpnp: s.upnp,
      natPmp: s.upnp,
      utp: s.utp,
      webSeeds: s.webSeeds,
      downloadLimit: limit.down ? limit.down * 1024 : -1,
      uploadLimit: limit.up ? limit.up * 1024 : -1
    })
    this.client.enableWebSeeds = s.webSeeds
    this.client.on('error', err => this.emit('event', { type: 'error', message: `Engine error: ${err.message}` }))
  }

  _effectiveLimits () {
    const s = this.settings
    return s.altSpeedActive ? { down: s.altDownloadLimit, up: s.altUploadLimit } : { down: s.downloadLimit, up: s.uploadLimit }
  }

  _applyLimits () {
    const l = this._effectiveLimits()
    this.client.throttleDownload(l.down ? l.down * 1024 : -1)
    this.client.throttleUpload(l.up ? l.up * 1024 : -1)
  }

  // tolerate a client that already destroyed itself after a fatal error
  _destroyClient () {
    return new Promise(resolve => {
      if (!this.client || this.client.destroyed) return resolve()
      try { this.client.destroy(() => resolve()) } catch { resolve() }
    })
  }

  async restartEngine () {
    await Promise.all([...this.records.values()].map(r => this._stop(r)))
    await this._destroyClient()
    this._createClient(await this._resolvePort())
    this.restartRequired = false
    this.emit('event', { type: 'info', code: 'engineRestarted', message: 'Engine restarted with new connection settings' })
  }

  async shutdown () {
    clearInterval(this._timer)
    await Promise.all([...this.records.values()].map(r => this._stop(r)))
    await this._save(true)
    await this._destroyClient()
  }

  // ───────────────────────── persistence ─────────────────────────
  _touch () { this._dirty = true }

  async _save (force = false) {
    if (!this._dirty && !force) return
    this._dirty = false
    const records = [...this.records.values()].map(r => {
      const o = Object.fromEntries(PERSIST_FIELDS.map(k => [k, r[k]]))
      return o
    })
    await writeJson(path.join(this.dataDir, 'state.json'), { records, totals: this.totals }).catch(() => {})
  }

  async _saveSettings () {
    await writeJson(path.join(this.dataDir, 'settings.json'), this.settings).catch(() => {})
  }

  _torrentFile (id) { return path.join(this.dataDir, 'torrents', `${id}.torrent`) }

  // ───────────────────────── settings ─────────────────────────
  getSettings () { return this.settings }

  async updateSettings (patch) {
    const before = this.settings
    this.settings = sanitizeSettings(patch, before)
    if (RESTART_KEYS.some(k => before[k] !== this.settings[k])) this.restartRequired = true
    this.client.enableWebSeeds = this.settings.webSeeds
    this._applyLimits()
    if (before.pieceStrategy !== this.settings.pieceStrategy) for (const r of this.records.values()) if (r.t?.ready) r.t.strategy = this._strategyFor(r)
    await this._saveSettings()
    return { settings: this.settings, restartRequired: this.restartRequired }
  }

  // ───────────────────────── adding ─────────────────────────
  async resolveSource (source) {
    if (Buffer.isBuffer(source)) return { parsed: await parseTorrent(source), buffer: source }
    const s = String(source || '').trim()
    if (!s) throw new HttpError(400, 'Nothing to add', 'nothingToAdd')
    if (/^https?:\/\//i.test(s)) {
      const res = await fetch(s, { signal: AbortSignal.timeout(20_000), redirect: 'follow' })
      if (!res.ok) throw new HttpError(400, `Could not fetch torrent (HTTP ${res.status})`, 'fetchFailed', { status: res.status })
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length > 20 * 1024 * 1024) throw new HttpError(400, 'Torrent file is too large', 'tooLarge')
      try { return { parsed: await parseTorrent(buf), buffer: buf } } catch { throw new HttpError(400, 'URL did not return a valid .torrent file', 'badTorrentUrl') }
    }
    try {
      const parsed = await parseTorrent(s)
      return { parsed, buffer: null, magnet: /^magnet:/i.test(s) ? s : `magnet:?xt=urn:btih:${parsed.infoHash}` }
    } catch {
      throw new HttpError(400, 'Not a valid magnet link, info hash or .torrent URL', 'badSource')
    }
  }

  async preview (source) {
    const { parsed, buffer } = await this.resolveSource(source)
    const files = (parsed.files || []).map((f, i) => ({ index: i, path: f.path, length: f.length }))
    return {
      infoHash: parsed.infoHash,
      name: parsed.name || parsed.infoHash,
      size: parsed.length || 0,
      hasMetadata: !!buffer,
      files,
      trackers: parsed.announce || [],
      comment: parsed.comment || '',
      private: !!parsed.private,
      created: parsed.created ? +new Date(parsed.created) : null,
      createdBy: parsed.createdBy || '',
      exists: this.records.has(parsed.infoHash)
    }
  }

  _resolveSavePath (opts) {
    const cat = this.settings.categories.find(c => c.id === opts.category)
    const p = opts.path || (cat && cat.path) || this.settings.downloadPath
    if (!path.isAbsolute(p)) throw new HttpError(400, 'Save location must be an absolute path', 'badSavePath')
    return path.normalize(p)
  }

  async add (source, opts = {}) {
    const { parsed, buffer, magnet } = await this.resolveSource(source)
    const id = parsed.infoHash
    if (this.records.has(id)) throw new HttpError(409, `Already in your list: ${parsed.name || id}`, 'duplicate', { name: parsed.name || id })
    const savePath = this._resolveSavePath(opts)
    await fs.mkdir(savePath, { recursive: true })
    const rec = this._hydrate({
      id,
      name: parsed.name || id,
      magnet: buffer ? null : magnet,
      path: savePath,
      category: this.settings.categories.some(c => c.id === opts.category) ? opts.category : '',
      paused: opts.paused ?? this.settings.startPaused,
      sequential: opts.sequential ?? this.settings.sequentialByDefault,
      filePrio: Array.isArray(opts.filePrio) ? opts.filePrio.map(n => clamp(n, 0, 2, 1)) : null,
      queuePos: Math.max(-1, ...[...this.records.values()].map(r => r.queuePos)) + 1
    })
    if (buffer) {
      await fs.writeFile(this._torrentFile(id), buffer)
      this._applyParsed(rec, parsed)
    }
    this.records.set(id, rec)
    this._touch()
    this.emit('event', { type: 'added', id, name: rec.name })
    this._schedule()
    return this.summary(rec)
  }

  _applyParsed (rec, parsed) {
    rec.name = parsed.name || rec.name
    rec.size = parsed.length || 0
    rec.hasMetadata = true
    rec.files = (parsed.files || []).map(f => ({ path: f.path, name: f.name, length: f.length }))
    rec.numPieces = parsed.pieces?.length || 0
    rec.pieceLength = parsed.pieceLength || 0
    rec.meta = {
      comment: parsed.comment || '', createdBy: parsed.createdBy || '', private: !!parsed.private,
      created: parsed.created ? +new Date(parsed.created) : null
    }
    if (rec.filePrio && rec.filePrio.length !== rec.files.length) rec.filePrio = null
    this._recount(rec)
  }

  // Recompute selected size/progress from file snapshots (used when not running)
  _recount (rec) {
    let sel = 0; let done = 0
    rec.files.forEach((f, i) => {
      if (rec.filePrio && rec.filePrio[i] === 0) return
      sel += f.length
      done += Math.min(f.length, rec.fileDone[i] || 0)
    })
    rec.selSize = sel
    rec.selDone = done
    if (rec.hasMetadata && !rec.t) rec.complete = sel > 0 && done >= sel
  }

  async createFrom (input, opts = {}) {
    if (typeof input !== 'string' || !path.isAbsolute(input) || !existsSync(input)) throw new HttpError(400, 'Choose an existing file or folder', 'badContent')
    const announce = Array.isArray(opts.trackers) && opts.trackers.length ? opts.trackers : PUBLIC_TRACKERS
    const seedOpts = {
      name: opts.name || undefined,
      comment: opts.comment || undefined,
      private: !!opts.private,
      announce,
      strategy: 'rarest',
      urlList: Array.isArray(opts.webSeeds) && opts.webSeeds.length ? opts.webSeeds : undefined
    }
    if (opts.pieceLength) seedOpts.pieceLength = Number(opts.pieceLength)
    this.emit('event', { type: 'info', code: 'hashing', name: path.basename(input), message: `Hashing “${path.basename(input)}”…` })
    return new Promise((resolve, reject) => {
      let t
      try {
        t = this.client.seed(input, seedOpts, async torrent => {
          try {
            // webtorrent hands back the *existing* torrent when the hash is a duplicate: never overwrite its record
            if (this.records.has(torrent.infoHash)) throw new HttpError(409, 'A torrent with identical content is already in your list', 'createDuplicate')
            const buf = Buffer.from(torrent.torrentFile)
            await fs.writeFile(this._torrentFile(torrent.infoHash), buf)
            const parsed = await parseTorrent(buf)
            const rec = this._hydrate({
              id: torrent.infoHash, path: torrent.path, paused: false, complete: true,
              category: this.settings.categories.some(c => c.id === opts.category) ? opts.category : '',
              queuePos: Math.max(-1, ...[...this.records.values()].map(r => r.queuePos)) + 1,
              bitfield: Buffer.from(torrent.bitfield.buffer).toString('base64'),
              addedAt: Date.now(), completedAt: Date.now()
            })
            this._applyParsed(rec, parsed)
            rec.fileDone = rec.files.map(f => f.length)
            this._recount(rec)
            rec.complete = true
            rec.t = torrent
            this._attach(rec, torrent)
            this.records.set(rec.id, rec)
            this._touch()
            this.emit('event', { type: 'created', id: rec.id, name: rec.name })
            resolve(this.summary(rec))
          } catch (err) { reject(err) }
        })
        t.once('error', err => reject(/duplicate/i.test(err.message) ? new HttpError(409, 'A torrent with identical content is already in your list', 'createDuplicate') : new HttpError(400, err.message)))
      } catch (err) { reject(err) }
    })
  }

  // ───────────────────────── running torrents ─────────────────────────
  async _start (rec) {
    if (rec.t || rec.starting || this.client.destroyed) return
    rec.starting = true
    rec.error = null
    try {
      const file = this._torrentFile(rec.id)
      const haveFile = existsSync(file)
      const source = haveFile ? await fs.readFile(file) : rec.magnet || `magnet:?xt=urn:btih:${rec.id}`
      await fs.mkdir(rec.path, { recursive: true })
      const opts = {
        path: rec.path,
        strategy: this._strategyFor(rec),
        deselect: true, // we select files explicitly so priorities can be changed later
        announce: this.settings.extraTrackers.length ? [...this.settings.extraTrackers] : undefined
      }
      // Resume instantly from the saved piece map when the data is still on disk
      if (haveFile && rec.bitfield) {
        const root = rec.files.length ? topLevel(rec.files[0].path) : rec.name
        if (existsSync(path.join(rec.path, root))) opts.bitfield = Buffer.from(rec.bitfield, 'base64')
      }
      if (this.records.get(rec.id) !== rec) return
      const t = this.client.add(source, opts)
      rec.t = t
      rec.lastRecv = 0
      rec.lastSent = 0
      rec.trackers = new Map()
      this._attach(rec, t)
    } catch (err) {
      rec.error = err.message
    } finally {
      rec.starting = false
    }
  }

  _attach (rec, t) {
    t.on('metadata', () => this._onMetadata(rec, t))
    t.on('ready', () => this._onReady(rec, t))
    t.on('warning', w => { rec.warning = String(w?.message || w) })
    t.on('error', err => {
      if (rec.t === t) rec.t = null
      rec.error = String(err?.message || err)
      this.emit('event', { type: 'error', id: rec.id, name: rec.name, message: rec.error })
    })
    t.on('close', () => { if (rec.t === t) rec.t = null })
    if (t.metadata) { this._onMetadata(rec, t) }
    if (t.ready) { this._onReady(rec, t) }
  }

  // Effective piece-selection order for a torrent: the per-torrent "sequential" switch wins, then the global setting;
  // "auto" keeps rarest-first (best for the swarm) unless the torrent has so many pieces that it becomes the bottleneck.
  _strategyFor (rec) {
    if (rec.sequential) return 'sequential'
    const mode = this.settings.pieceStrategy
    if (mode === 'sequential' || mode === 'rarest') return mode
    return rec.numPieces > AUTO_SEQUENTIAL_PIECES ? 'sequential' : 'rarest'
  }

  async _onMetadata (rec, t) {
    if (rec.t !== t) return
    installFastPicker(t) // before the first request is made
    const first = !rec.hasMetadata
    try {
      const parsed = await parseTorrent(Buffer.from(t.torrentFile))
      this._applyParsed(rec, parsed)
    } catch {
      rec.name = t.name; rec.size = t.length; rec.hasMetadata = true
      rec.files = t.files.map(f => ({ path: f.path, name: f.name, length: f.length }))
    }
    if (rec.t === t) t.strategy = this._strategyFor(rec) // piece count is known now (magnet links learn it here)
    if (first) {
      await fs.writeFile(this._torrentFile(rec.id), Buffer.from(t.torrentFile)).catch(() => {})
      this.emit('event', { type: 'metadata', id: rec.id, name: rec.name })
    }
    this._touch()
  }

  _onReady (rec, t) {
    if (rec.t !== t) return
    t.strategy = this._strategyFor(rec)
    this._applySelection(rec, t)
    // keep announced trackers' stats
    this._hookTrackers(rec, t)
  }

  _applySelection (rec, t) {
    t.files.forEach((f, i) => {
      const prio = rec.filePrio ? rec.filePrio[i] ?? 1 : 1
      f.deselect()
      if (prio > 0) f.select(prio === 2 ? 1 : 0)
    })
  }

  _hookTrackers (rec, t) {
    const tr = t.discovery?.tracker
    if (!tr || tr.__surge) return
    tr.__surge = true
    tr.on('update', data => {
      rec.trackers.set(data.announce, { status: 'working', seeds: data.complete ?? null, peers: data.incomplete ?? null, at: Date.now() })
    })
    tr.on('warning', err => {
      const m = String(err?.message || err)
      const url = (t.announce || []).find(u => m.includes(u.replace(/\/announce$/, '')) || m.includes(u))
      if (url) rec.trackers.set(url, { ...(rec.trackers.get(url) || {}), status: 'error', message: m.slice(0, 200), at: Date.now() })
    })
  }

  _snapshot (rec, t) {
    try {
      if (t.bitfield && t.metadata) {
        rec.bitfield = Buffer.from(t.bitfield.buffer).toString('base64')
        rec.fileDone = t.files.map(f => (f.done ? f.length : fileBytes(f)))
      }
    } catch { /* torrent may be half destroyed */ }
  }

  async _stop (rec) {
    const t = rec.t
    if (!t) return
    if (t.ready) this._snapshot(rec, t)
    rec.t = null
    await new Promise(resolve => {
      const timer = setTimeout(resolve, 4000)
      try { t.destroy(() => { clearTimeout(timer); resolve() }) } catch { clearTimeout(timer); resolve() }
    })
    this._touch()
  }

  // ───────────────────────── scheduler ─────────────────────────
  _schedule () {
    const max = this.settings.maxActiveDownloads
    const recs = [...this.records.values()].sort((a, b) => a.queuePos - b.queuePos)
    let slots = max > 0 ? max : Infinity
    for (const r of recs) {
      if (r.paused || r.error) {
        r.queued = false
        if (r.t) this._stop(r)
        continue
      }
      if (r.complete || r.forced) {
        r.queued = false
        if (!r.t) this._start(r)
        continue
      }
      if (slots > 0) {
        slots--
        r.queued = false
        if (!r.t) this._start(r)
      } else {
        r.queued = true
        if (r.t) this._stop(r)
      }
    }
  }

  _measure (rec, now) {
    const t = rec.t
    if (!t || !t.ready) return
    const dr = Math.max(0, t.received - rec.lastRecv)
    const du = Math.max(0, t.uploaded - rec.lastSent)
    rec.lastRecv = t.received
    rec.lastSent = t.uploaded
    rec.downloaded += dr
    rec.uploaded += du
    this.totals.downloaded += dr
    this.totals.uploaded += du
    this.session.downloaded += dr
    this.session.uploaded += du

    let sel = 0; let done = 0
    t.files.forEach((f, i) => {
      if (rec.filePrio && rec.filePrio[i] === 0) return
      sel += f.length
      done += f.done ? f.length : fileBytes(f)
    })
    rec.selSize = sel
    rec.selDone = done
    const was = rec.complete
    rec.complete = sel > 0 && done >= sel
    if (!was && rec.complete) {
      rec.completedAt = now
      this._snapshot(rec, t)
      this._touch()
      this.emit('event', { type: 'completed', id: rec.id, name: rec.name })
    } else if (was && !rec.complete) {
      rec.completedAt = null
    }
  }

  _tick () {
    const now = Date.now()
    this._ticks++
    for (const rec of this.records.values()) this._measure(rec, now)

    // seeding ratio limit
    const limit = this.settings.seedRatioLimit
    if (limit > 0) {
      for (const rec of this.records.values()) {
        if (rec.complete && !rec.paused && !rec.ignoreSeedLimit && this._ratio(rec) >= limit) {
          rec.paused = true
          this._touch()
          this.emit('event', { type: 'seedlimit', id: rec.id, name: rec.name, message: `Reached seed ratio ${limit} — stopped` })
        }
      }
    }

    this._schedule()

    const down = this.client.downloadSpeed
    const up = this.client.uploadSpeed
    this.history.down.push(down)
    this.history.up.push(up)
    if (this.history.down.length > 900) { this.history.down.shift(); this.history.up.shift() }

    // periodic persistence of piece maps for running torrents
    if (this._ticks % 30 === 0) {
      for (const rec of this.records.values()) if (rec.t?.ready) this._snapshot(rec, rec.t)
      this._touch()
    }
    if (this._ticks % 10 === 1) this._updateFreeSpace()
    this._save()

    this._detailCache.clear()
    this.emit('tick', this.snapshot())
  }

  async _updateFreeSpace () {
    try {
      const s = await fs.statfs(this.settings.downloadPath)
      this.freeSpace = Number(s.bavail) * Number(s.bsize)
    } catch { this.freeSpace = null }
  }

  // ───────────────────────── views ─────────────────────────
  get session () { return (this._session ||= { downloaded: 0, uploaded: 0 }) }

  _ratio (rec) {
    return rec.uploaded / (rec.downloaded || rec.selSize || rec.size || 1)
  }

  _status (rec) {
    const t = rec.t
    if (rec.error) return 'error'
    if (rec.paused) return rec.complete ? 'completed' : 'paused'
    if (rec.queued) return 'queued'
    if (!t) return rec.hasMetadata ? 'checking' : 'metadata'
    if (!t.metadata) return 'metadata'
    if (!t.ready) return 'checking'
    if (rec.complete) return t.uploadSpeed > 0 || t.numPeers > 0 ? 'seeding' : 'seeding'
    return t.downloadSpeed > 0 || t.numPeers > 0 ? 'downloading' : 'stalled'
  }

  summary (rec) {
    const t = rec.t
    const live = !!(t && t.ready)
    const down = live ? t.downloadSpeed : 0
    const up = live ? t.uploadSpeed : 0
    const remaining = Math.max(0, rec.selSize - rec.selDone)
    const trackerVals = [...rec.trackers.values()]
    return {
      id: rec.id,
      name: rec.name,
      status: this._status(rec),
      error: rec.error || null,
      size: rec.size,
      selSize: rec.selSize,
      done: rec.selDone,
      progress: rec.selSize ? Math.min(1, rec.selDone / rec.selSize) : 0,
      downSpeed: down,
      upSpeed: up,
      eta: !rec.complete && down > 0 ? (remaining / down) * 1000 : null,
      ratio: this._ratio(rec),
      downloaded: rec.downloaded,
      uploaded: rec.uploaded,
      peers: t ? t.numPeers : 0,
      seeds: t ? t.wires.filter(w => w.isSeeder).length : 0,
      swarmSeeds: trackerVals.reduce((m, v) => Math.max(m, v.seeds || 0), 0),
      swarmPeers: trackerVals.reduce((m, v) => Math.max(m, v.peers || 0), 0),
      category: rec.category,
      addedAt: rec.addedAt,
      completedAt: rec.completedAt,
      path: rec.path,
      files: rec.files.length,
      paused: rec.paused,
      queued: rec.queued,
      forced: rec.forced,
      sequential: rec.sequential,
      queuePos: rec.queuePos,
      hasMetadata: rec.hasMetadata,
      isPrivate: !!rec.meta?.private
    }
  }

  snapshot () {
    const all = [...this.records.values()]
    const torrents = all.map(r => this.summary(r)).sort((a, b) => a.queuePos - b.queuePos)
    const limits = this._effectiveLimits()
    let dhtNodes = 0
    try { dhtNodes = this.client.dht?.nodes?.toArray?.().length || 0 } catch { /* ignore */ }
    return {
      t: Date.now(),
      global: {
        downSpeed: this.client.downloadSpeed,
        upSpeed: this.client.uploadSpeed,
        downLimit: limits.down,
        upLimit: limits.up,
        altSpeedActive: this.settings.altSpeedActive,
        peers: all.reduce((n, r) => n + (r.t ? r.t.numPeers : 0), 0),
        port: this.client.address()?.port || null,
        dhtNodes,
        dht: this.settings.dht,
        freeSpace: this.freeSpace,
        totals: this.totals,
        session: this.session,
        uptime: Date.now() - this.startedAt,
        restartRequired: this.restartRequired
      },
      torrents
    }
  }

  detail (id) {
    if (this._detailCache.has(id)) return this._detailCache.get(id)
    const rec = this.records.get(id)
    if (!rec) return null
    const t = rec.t
    const live = !!(t && t.ready)
    const files = rec.files.map((f, i) => {
      const lf = live ? t.files[i] : null
      const downloaded = lf ? (lf.done ? f.length : fileBytes(lf)) : Math.min(f.length, rec.fileDone[i] || 0)
      return {
        index: i, path: f.path, name: f.name || f.path.split(/[\\/]/).pop(), length: f.length, downloaded,
        progress: f.length ? downloaded / f.length : 1,
        priority: rec.filePrio ? rec.filePrio[i] ?? 1 : 1
      }
    })
    const peers = live
      ? t.wires.map(w => {
        const total = t.pieces.length || 1
        let have = 0
        if (w.isSeeder) have = total
        else if (w.peerPieces) { for (let i = 0; i < total; i++) if (w.peerPieces.get(i)) have++ }
        return {
          addr: w.type === 'webSeed' ? (w.url || 'web seed') : `${w.remoteAddress || '?'}:${w.remotePort || ''}`,
          type: w.type || 'tcp',
          client: w.type === 'webSeed' ? 'Web seed' : clientName(w.peerId),
          downSpeed: w.downloadSpeed(),
          upSpeed: w.uploadSpeed(),
          downloaded: w.downloaded,
          uploaded: w.uploaded,
          progress: have / total,
          peerChoking: !!w.peerChoking,
          peerInterested: !!w.peerInterested,
          amChoking: !!w.amChoking,
          amInterested: !!w.amInterested
        }
      })
      : []
    const announce = live ? (t.announce || []) : []
    const trackers = announce.map(url => {
      const st = rec.trackers.get(url)
      return { url, status: st?.status || (live ? 'pending' : 'idle'), seeds: st?.seeds ?? null, peers: st?.peers ?? null, message: st?.message || '', at: st?.at || null }
    })
    const out = {
      id,
      info: {
        hash: rec.id,
        magnet: live ? t.magnetURI : (rec.magnet || `magnet:?xt=urn:btih:${rec.id}`),
        path: rec.path,
        pieceLength: rec.pieceLength,
        numPieces: rec.numPieces,
        comment: rec.meta?.comment || '',
        createdBy: rec.meta?.createdBy || '',
        created: rec.meta?.created || null,
        isPrivate: !!rec.meta?.private,
        warning: rec.warning || null,
        strategy: this._strategyFor(rec),
        strategyAuto: !rec.sequential && this.settings.pieceStrategy === 'auto',
        wired: live ? t.numPeers : 0,
        queuedPeers: live ? t._queue?.length || 0 : 0,
        received: live ? t.received : 0,
        hasData: existsSync(path.join(rec.path, rec.files.length ? topLevel(rec.files[0].path) : rec.name))
      },
      files,
      peers,
      trackers,
      sources: { dht: this.settings.dht && !rec.meta?.private, pex: this.settings.pex && !rec.meta?.private, lsd: this.settings.lsd && !rec.meta?.private },
      pieces: this._pieceMap(rec)
    }
    this._detailCache.set(id, out)
    return out
  }

  _pieceMap (rec) {
    const total = rec.numPieces
    if (!total) return { total: 0, buckets: [] }
    let bf = null
    if (rec.t?.bitfield) bf = rec.t.bitfield
    else if (rec.bitfield) {
      const buf = Buffer.from(rec.bitfield, 'base64')
      bf = { get: i => ((buf[i >> 3] >> (7 - (i & 7))) & 1) === 1 }
    }
    const n = Math.min(total, 720)
    const buckets = new Array(n).fill(0)
    if (bf) {
      const counts = new Array(n).fill(0); const sizes = new Array(n).fill(0)
      for (let i = 0; i < total; i++) {
        const b = Math.min(n - 1, Math.floor(i * n / total))
        sizes[b]++
        if (bf.get(i)) counts[b]++
      }
      for (let b = 0; b < n; b++) buckets[b] = sizes[b] ? Math.round((counts[b] / sizes[b]) * 100) / 100 : 0
    }
    return { total, buckets }
  }

  // ───────────────────────── commands ─────────────────────────
  rec (id) {
    const r = this.records.get(id)
    if (!r) throw new HttpError(404, 'Torrent not found', 'notFound')
    return r
  }

  pause (id) {
    const r = this.rec(id)
    r.paused = true
    r.forced = false
    this._touch(); this._schedule()
  }

  resume (id) {
    const r = this.rec(id)
    r.paused = false
    r.error = null
    r.ignoreSeedLimit = true
    this._touch(); this._schedule()
  }

  forceStart (id) {
    const r = this.rec(id)
    r.paused = false; r.forced = true; r.error = null
    this._touch(); this._schedule()
  }

  async recheck (id) {
    const r = this.rec(id)
    await this._stop(r)
    r.bitfield = null
    r.fileDone = []
    r.complete = false
    r.completedAt = null
    r.paused = false
    r.error = null
    this._recount(r)
    this._touch(); this._schedule()
  }

  reannounce (id) {
    const r = this.rec(id)
    const tr = r.t?.discovery?.tracker
    if (tr?.update) tr.update()
  }

  moveInQueue (id, where) {
    const list = [...this.records.values()].sort((a, b) => a.queuePos - b.queuePos)
    const idx = list.findIndex(r => r.id === id)
    if (idx < 0) throw new HttpError(404, 'Torrent not found', 'notFound')
    const [item] = list.splice(idx, 1)
    const to = { top: 0, bottom: list.length, up: Math.max(0, idx - 1), down: Math.min(list.length, idx + 1) }[where] ?? idx
    list.splice(to, 0, item)
    list.forEach((r, i) => { r.queuePos = i })
    this._touch(); this._schedule()
  }

  update (id, patch) {
    const r = this.rec(id)
    if ('category' in patch) r.category = this.settings.categories.some(c => c.id === patch.category) ? patch.category : ''
    if ('sequential' in patch) {
      r.sequential = !!patch.sequential
      if (r.t?.ready) r.t.strategy = this._strategyFor(r)
    }
    this._touch()
    return this.summary(r)
  }

  setFilePriorities (id, map) {
    const r = this.rec(id)
    if (!r.hasMetadata) throw new HttpError(409, 'Waiting for metadata', 'noMetadata')
    const prio = r.filePrio ? [...r.filePrio] : r.files.map(() => 1)
    for (const [k, v] of Object.entries(map || {})) {
      const i = Number(k)
      if (Number.isInteger(i) && i >= 0 && i < prio.length) prio[i] = clamp(v, 0, 2, 1)
    }
    r.filePrio = prio.every(p => p === 1) ? null : prio
    if (r.t?.ready) {
      this._applySelection(r, r.t)
      this._measure(r, Date.now())
    } else this._recount(r)
    this._touch(); this._schedule()
  }

  async remove (id, { deleteFiles = false } = {}) {
    const r = this.rec(id)
    await this._stop(r)
    this.records.delete(id)
    await fs.rm(this._torrentFile(id), { force: true }).catch(() => {})
    if (deleteFiles) await this._deleteData(r)
    this.records.forEach(x => { if (x.queuePos > r.queuePos) x.queuePos-- })
    this._touch()
    this.emit('event', { type: 'removed', id, name: r.name })
  }

  async _deleteData (r) {
    const roots = r.files.length ? [...new Set(r.files.map(f => topLevel(f.path)))] : [r.name]
    for (const name of roots) {
      const target = path.resolve(r.path, name)
      if (inside(path.resolve(r.path), target)) await fs.rm(target, { recursive: true, force: true }).catch(() => {})
    }
  }

  async openFolder (id) {
    const r = this.rec(id)
    const root = r.files.length ? topLevel(r.files[0].path) : r.name
    let target = path.resolve(r.path, root)
    if (!existsSync(target)) target = r.path
    const [cmd, args] = process.platform === 'win32'
      ? ['explorer.exe', existsSync(target) && target !== r.path ? ['/select,', target] : [target]]
      : process.platform === 'darwin' ? ['open', ['-R', target]] : ['xdg-open', [path.dirname(target)]]
    spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
  }

  torrentFilePath (id) {
    this.rec(id)
    const f = this._torrentFile(id)
    return existsSync(f) ? f : null
  }

  // resolve a file so the HTTP layer can stream it
  fileForStream (id, index) {
    const r = this.rec(id)
    const meta = r.files[index]
    if (!meta) throw new HttpError(404, 'File not found', 'fileNotFound')
    const lf = r.t?.ready ? r.t.files[index] : null
    const diskPath = path.resolve(r.path, meta.path)
    return { rec: r, meta, live: lf, diskPath: inside(path.resolve(r.path), diskPath) ? diskPath : null }
  }

  async selectForStream (id, index) {
    const r = this.rec(id)
    if (r.paused) { r.paused = false; this._schedule() }
  }
}
