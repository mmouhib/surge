// Piece-selection benchmark: seeds a random file from one process and downloads it from another over loopback,
// comparing stock rarest-first, Surge's picker and sequential at several piece sizes.
//   npm run bench                       defaults: 128 MB, pieces 16/256/2048 KB
//   node tools/bench.mjs --size 256 --pieces 64,512 --timeout 60
// Loopback is far faster than any internet link, so absolute numbers are a CPU-bound *ceiling*: they show how much
// engine overhead each strategy adds, not what you will see on a real swarm.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import WebTorrent from 'webtorrent'
import { installFastPicker } from '../server/picker.js'

const here = fileURLToPath(import.meta.url)
const opt = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : def }
const role = opt('role')
const QUIET = { dht: false, lsd: false, tracker: false, natUpnp: false, natPmp: false, utp: false }

// ── role: seeder ─────────────────────────────────────────────────────────────
if (role === 'seeder') {
  const [file, pieceLength, out] = process.argv.slice(4)
  const client = new WebTorrent(QUIET)
  client.seed(file, { pieceLength: Number(pieceLength), announce: [] }, t => {
    fs.writeFileSync(out, t.torrentFile)
    console.log(JSON.stringify({ ready: true, port: client.address().port, pieces: t.pieces.length }))
  })
} else if (role === 'leecher') {
  // ── role: leecher ──────────────────────────────────────────────────────────
  const [torrentFile, port, strategy, picker, outDir, timeoutSec] = process.argv.slice(4)
  const client = new WebTorrent(QUIET)
  const t = client.add(fs.readFileSync(torrentFile), { path: outDir, strategy, deselect: true }) // same options as the Surge engine
  if (picker === 'surge') t.on('metadata', () => installFastPicker(t))
  let start = 0
  t.on('ready', () => { t.files.forEach(f => f.select()); start = performance.now() })
  t.once('infoHash', () => t.addPeer(`127.0.0.1:${port}`))
  t.on('done', () => {
    const sec = (performance.now() - start) / 1000
    console.log(JSON.stringify({ seconds: sec, mbps: t.length / 1048576 / sec, pieces: t.pieces.length }))
    client.destroy(() => process.exit(0))
  })
  setTimeout(() => {
    const sec = (performance.now() - start) / 1000
    console.log(JSON.stringify({ dnf: true, seconds: sec, mbps: t.downloaded / 1048576 / sec, pieces: t.pieces.length }))
    process.exit(0)
  }, Number(timeoutSec) * 1000)
} else {
  // ── driver ─────────────────────────────────────────────────────────────────
  const { AUTO_SEQUENTIAL_PIECES } = await import('../server/engine.js')
  const sizeMB = Number(opt('size', 128))
  const pieceKBs = opt('pieces', '16,256,2048').split(',').map(Number)
  const timeout = Number(opt('timeout', 45))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'surge-bench-'))
  const file = path.join(dir, 'bench.bin')
  const VARIANTS = [
    { label: 'rarest, stock', strategy: 'rarest', picker: 'stock' },
    { label: 'rarest, Surge picker', strategy: 'rarest', picker: 'surge' },
    { label: 'sequential', strategy: 'sequential', picker: 'stock' }
  ]
  const spawnRole = (r, args) => spawn(process.execPath, [here, '--role', r, ...args], { stdio: ['ignore', 'pipe', 'inherit'] })
  const firstJson = child => new Promise((resolve, reject) => {
    let buf = ''
    child.stdout.on('data', d => { buf += d; const l = buf.split('\n').find(x => x.startsWith('{')); if (l) resolve(JSON.parse(l)) })
    child.on('close', () => reject(new Error('child exited without a result')))
  })

  try {
    console.log(`Preparing ${sizeMB} MB of random data…`)
    const chunk = Buffer.alloc(1 << 20); const fd = fs.openSync(file, 'w')
    for (let i = 0; i < sizeMB; i++) fs.writeSync(fd, crypto.randomFillSync(chunk))
    fs.closeSync(fd)

    const rows = []
    for (const kb of pieceKBs) {
      const torrent = path.join(dir, `b${kb}.torrent`)
      const seeder = spawnRole('seeder', [file, String(kb * 1024), torrent])
      const seed = await firstJson(seeder)
      for (const v of VARIANTS) {
        const dl = path.join(dir, 'dl'); fs.rmSync(dl, { recursive: true, force: true })
        const leecher = spawnRole('leecher', [torrent, String(seed.port), v.strategy, v.picker, dl, String(timeout)])
        const r = await firstJson(leecher)
        fs.rmSync(dl, { recursive: true, force: true })
        rows.push({ kb, pieces: seed.pieces, variant: v.label, ...r })
        process.stdout.write('.')
      }
      seeder.kill()
    }
    console.log('\n')
    console.log('piece size  pieces   strategy               result                auto picks')
    console.log('----------  -------  ---------------------  --------------------  ----------')
    for (const r of rows) {
      const res = r.dnf ? `DNF in ${timeout}s (~${r.mbps.toFixed(1)} MB/s)` : `${r.mbps.toFixed(0)} MB/s (${r.seconds.toFixed(1)}s)`
      const auto = r.pieces > AUTO_SEQUENTIAL_PIECES ? 'sequential' : 'rarest'
      console.log(`${String(r.kb + ' KB').padEnd(10)}  ${String(r.pieces).padEnd(7)}  ${r.variant.padEnd(21)}  ${res.padEnd(20)}  ${r.variant === 'sequential' ? '' : auto}`)
    }
    console.log(`\n"auto" switches to sequential above ${AUTO_SEQUENTIAL_PIECES} pieces.`)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
