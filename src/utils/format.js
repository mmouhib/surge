import { t, intlTag, isRtl } from '../i18n'

// In right-to-left text a "262 MB" run would render as "MB 262"; LRM marks pin it left-to-right.
const ltr = s => (isRtl() ? `\u200E${s}\u200E` : s)

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']

export function bytes (n, dp = 1) {
  n = Number(n) || 0
  if (n < 1) return ltr('0 B')
  const i = Math.min(UNITS.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  const v = n / 1024 ** i
  return ltr(`${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(dp)} ${UNITS[i]}`)
}

export const speed = n => (n >= 1 ? ltr(`${bytes(n).replace(/\u200E/g, '')}/s`) : ltr('0 B/s'))

// compact "1h 5m" style durations; unit letters come from the active language
const u = k => t(`unit.${k}`)

export function eta (ms) {
  if (ms == null || !Number.isFinite(ms)) return '∞'
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}${u('s')}`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}${u('m')} ${s % 60}${u('s')}`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}${u('h')} ${m % 60}${u('m')}`
  const d = Math.floor(h / 24)
  return `${d}${u('d')} ${h % 24}${u('h')}`
}

export function duration (ms) {
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400); const h = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60)
  return d ? `${d}${u('d')} ${h}${u('h')}` : h ? `${h}${u('h')} ${m}${u('m')}` : m ? `${m}${u('m')} ${s % 60}${u('s')}` : `${s}${u('s')}`
}

export const pct = (p, dp = 1) => `${(Math.min(1, Math.max(0, p || 0)) * 100).toFixed(p >= 1 || p === 0 ? 0 : dp)}%`

const rtfCache = {}
const rtf = () => (rtfCache[intlTag()] ||= new Intl.RelativeTimeFormat(intlTag(), { numeric: 'auto' }))
export function ago (ts) {
  if (!ts) return '—'
  const diff = (ts - Date.now()) / 1000
  const a = Math.abs(diff)
  if (a < 45) return t('time.justNow')
  if (a < 3600) return rtf().format(Math.round(diff / 60), 'minute')
  if (a < 86400) return rtf().format(Math.round(diff / 3600), 'hour')
  if (a < 86400 * 30) return rtf().format(Math.round(diff / 86400), 'day')
  return new Date(ts).toLocaleDateString(intlTag())
}

export const dateTime = ts => (ts ? new Date(ts).toLocaleString(intlTag(), { dateStyle: 'medium', timeStyle: 'short' }) : '—')

export const ratioStr = r => (r >= 100 ? '99+' : (r || 0).toFixed(2))

export function niceMax (v) {
  if (v <= 0) return 1024
  const p = 10 ** Math.floor(Math.log10(v))
  const f = v / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p
}

// Catmull-Rom → cubic bezier, gives silky speed curves
export function smoothPath (pts, tension = 0.18) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[i + 2] || p2
    const c1x = p1[0] + (p2[0] - p0[0]) * tension; const c1y = p1[1] + (p2[1] - p0[1]) * tension
    const c2x = p2[0] - (p3[0] - p1[0]) * tension; const c2y = p2[1] - (p3[1] - p1[1]) * tension
    d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
}

export const isSourceLike = s => isMagnetLike(s) || /^https?:\/\/\S+$/i.test((s || '').trim())
export const isMagnetLike = s => /^(magnet:\?|[a-f0-9]{40}$|https?:\/\/\S+\.torrent(\?|$))/i.test((s || '').trim())

const VIDEO = /\.(mp4|m4v|webm|mov|ogv|mkv)$/i
const AUDIO = /\.(mp3|m4a|aac|flac|wav|ogg|opus)$/i
const IMAGE = /\.(jpe?g|png|gif|webp|avif|svg)$/i
export function fileKind (name) {
  if (VIDEO.test(name)) return 'video'
  if (AUDIO.test(name)) return 'audio'
  if (IMAGE.test(name)) return 'image'
  if (/\.(zip|rar|7z|tar|gz|bz2|xz|iso|img|dmg)$/i.test(name)) return 'archive'
  if (/\.(pdf|epub|mobi|txt|md|nfo|docx?)$/i.test(name)) return 'doc'
  if (/\.(exe|msi|apk|deb|rpm|appimage|pkg)$/i.test(name)) return 'app'
  if (/\.(srt|vtt|ass|sub)$/i.test(name)) return 'subtitle'
  return 'file'
}
export const isPlayable = name => /\.(mp4|m4v|webm|mov|ogv|mp3|m4a|aac|flac|wav|ogg|opus|jpe?g|png|gif|webp|avif|svg)$/i.test(name)
