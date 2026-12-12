import { defineStore } from 'pinia'
import { ref, shallowRef, computed } from 'vue'
import { api } from '../api'
import { useUi } from './ui'

export const FILTERS = [
  { id: 'all', label: 'All torrents', icon: 'Layers', test: () => true },
  { id: 'downloading', label: 'Downloading', icon: 'ArrowDownToLine', test: t => ['downloading', 'metadata', 'checking', 'stalled'].includes(t.status) },
  { id: 'seeding', label: 'Seeding', icon: 'Sprout', test: t => t.status === 'seeding' },
  { id: 'completed', label: 'Completed', icon: 'CircleCheckBig', test: t => t.progress >= 1 },
  { id: 'paused', label: 'Paused & queued', icon: 'Pause', test: t => ['paused', 'queued'].includes(t.status) },
  { id: 'active', label: 'Active', icon: 'Activity', test: t => t.downSpeed > 0 || t.upSpeed > 0 },
  { id: 'errored', label: 'Errors', icon: 'TriangleAlert', test: t => t.status === 'error' }
]

export const useEngine = defineStore('engine', () => {
  const ui = useUi()
  const torrents = shallowRef([])
  const global = ref({ downSpeed: 0, upSpeed: 0, downLimit: 0, upLimit: 0, altSpeedActive: false, peers: 0, port: null, dhtNodes: 0, freeSpace: null, totals: { downloaded: 0, uploaded: 0 }, session: { downloaded: 0, uploaded: 0 }, uptime: 0, restartRequired: false })
  const settings = ref(null)
  const history = shallowRef({ down: [], up: [] })
  const detail = shallowRef(null)
  const publicTrackers = ref([])
  const connected = ref(false)
  const loaded = ref(false)
  let ws; let retry = 0; let wanted = null

  const byId = computed(() => new Map(torrents.value.map(t => [t.id, t])))
  const counts = computed(() => {
    const c = {}
    for (const f of FILTERS) c[f.id] = torrents.value.filter(f.test).length
    return c
  })
  const categoryCounts = computed(() => {
    const c = {}
    for (const t of torrents.value) c[t.category || ''] = (c[t.category || ''] || 0) + 1
    return c
  })
  const categories = computed(() => settings.value?.categories || [])
  const categoryOf = id => categories.value.find(c => c.id === id) || null

  // ── websocket ────────────────────────────────────────────────────────
  function connect () {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    ws = new WebSocket(`${proto}://${location.host}/ws`)
    ws.onopen = () => {
      connected.value = true
      retry = 0
      if (wanted) ws.send(JSON.stringify({ type: 'subscribe', id: wanted }))
    }
    ws.onmessage = e => { try { handle(JSON.parse(e.data)) } catch (err) { console.error(err) } }
    ws.onclose = () => {
      connected.value = false
      setTimeout(connect, Math.min(4000, 400 * 2 ** retry++))
    }
    ws.onerror = () => ws.close()
  }

  function handle (m) {
    switch (m.type) {
      case 'hello':
        settings.value = m.settings
        history.value = { down: m.history.down, up: m.history.up }
        publicTrackers.value = m.publicTrackers || []
        torrents.value = m.torrents
        global.value = m.global
        loaded.value = true
        break
      case 'tick': {
        torrents.value = m.torrents
        global.value = m.global
        const h = history.value
        h.down.push(m.sample[0]); h.up.push(m.sample[1])
        if (h.down.length > 900) { h.down.shift(); h.up.shift() }
        history.value = { ...h }
        if (m.detail && m.detail.id === wanted) detail.value = m.detail
        break
      }
      case 'detail':
        if (m.detail && m.detail.id === wanted) detail.value = m.detail
        break
      case 'settings':
        settings.value = m.settings
        break
      case 'event':
        onEvent(m.event)
        break
    }
  }

  function subscribe (id) {
    if (wanted === id) return
    wanted = id
    detail.value = null
    if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'subscribe', id }))
  }

  function onEvent (e) {
    switch (e.type) {
      case 'added': ui.toast('info', 'Torrent added', e.name); break
      case 'completed':
        ui.toast('success', 'Download complete', e.name)
        if (settings.value?.notifications && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
          new Notification('Download complete', { body: e.name, icon: '/favicon.svg' })
        }
        break
      case 'created':
        ui.toast('success', 'Torrent created & seeding', e.name, { action: { label: 'Save .torrent', href: api.torrentFileUrl(e.id) }, timeout: 9000 })
        break
      case 'seedlimit': ui.toast('info', 'Seed limit reached', e.name); break
      case 'error': ui.toast('error', e.name ? `Error — ${e.name}` : 'Error', e.message); break
      case 'info': ui.toast('info', e.message); break
    }
  }

  // ── actions ──────────────────────────────────────────────────────────
  async function run (fn, ok) {
    try {
      const r = await fn()
      if (ok) ui.toast('success', ok)
      return r
    } catch (e) {
      ui.toast('error', 'Action failed', e.message)
      return null
    }
  }

  const ids = x => (Array.isArray(x) ? x : [x])
  const pause = x => run(() => api.bulk(ids(x), 'pause'))
  const resume = x => run(() => api.bulk(ids(x), 'resume'))
  const forceStart = x => run(() => api.bulk(ids(x), 'force'))
  const recheck = x => run(() => api.bulk(ids(x), 'recheck'), 'Re-checking data…')
  const reannounce = x => run(() => api.bulk(ids(x), 'reannounce'), 'Re-announced to trackers')
  const openFolder = x => run(() => api.bulk(ids(x), 'open-folder'))
  const queueMove = (x, where) => run(() => api.bulk(ids(x), where))
  const setCategory = (x, category) => run(() => api.bulk(ids(x), 'category', { category }))
  const remove = (x, deleteFiles) => run(() => api.bulk(ids(x), 'remove', { deleteFiles }), deleteFiles ? 'Removed with files' : 'Torrent removed')
  const toggleSequential = t => run(() => api.update(t.id, { sequential: !t.sequential }))
  const setFilePriorities = (id, map) => run(() => api.setFiles(id, map))

  async function pauseAll () { await pause(torrents.value.filter(t => !['paused', 'completed'].includes(t.status)).map(t => t.id)) }
  async function resumeAll () { await resume(torrents.value.filter(t => ['paused', 'completed', 'error'].includes(t.status)).map(t => t.id)) }

  async function saveSettings (patch) {
    settings.value = { ...settings.value, ...patch } // optimistic
    const r = await run(() => api.saveSettings(patch))
    if (r) settings.value = r.settings
    return r
  }
  const toggleAltSpeed = () => saveSettings({ altSpeedActive: !settings.value.altSpeedActive })

  return {
    torrents, byId, global, settings, history, detail, publicTrackers, connected, loaded, counts, categoryCounts, categories, categoryOf,
    connect, subscribe, pause, resume, forceStart, recheck, reannounce, openFolder, queueMove, setCategory, remove, toggleSequential,
    setFilePriorities, pauseAll, resumeAll, saveSettings, toggleAltSpeed, run
  }
})
