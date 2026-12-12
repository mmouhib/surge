import { defineStore } from 'pinia'
import { ref, shallowRef, computed } from 'vue'
import { api } from '../api'
import { useUi } from './ui'
import { t, errText } from '../i18n'

export const FILTERS = [
  { id: 'all', labelKey: 'filter.all', icon: 'Layers', test: () => true },
  { id: 'downloading', labelKey: 'filter.downloading', icon: 'ArrowDownToLine', test: t => ['downloading', 'metadata', 'checking', 'stalled'].includes(t.status) },
  { id: 'seeding', labelKey: 'filter.seeding', icon: 'Sprout', test: t => t.status === 'seeding' },
  { id: 'completed', labelKey: 'filter.completed', icon: 'CircleCheckBig', test: t => t.progress >= 1 },
  { id: 'paused', labelKey: 'filter.paused', icon: 'Pause', test: t => ['paused', 'queued'].includes(t.status) },
  { id: 'active', labelKey: 'filter.active', icon: 'Activity', test: t => t.downSpeed > 0 || t.upSpeed > 0 },
  { id: 'errored', labelKey: 'filter.errored', icon: 'TriangleAlert', test: t => t.status === 'error' }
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
      case 'added': ui.toast('info', t('toast.added'), e.name); break
      case 'completed':
        ui.toast('success', t('toast.completed'), e.name)
        if (settings.value?.notifications && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
          new Notification(t('toast.completed'), { body: e.name, icon: '/favicon.svg' })
        }
        break
      case 'created':
        ui.toast('success', t('toast.created'), e.name, { action: { label: t('toast.saveTorrent'), href: api.torrentFileUrl(e.id) }, timeout: 9000 })
        break
      case 'seedlimit': ui.toast('info', t('toast.seedLimit'), e.name); break
      case 'error': ui.toast('error', e.name ? t('toast.errorNamed', { name: e.name }) : t('toast.error'), e.message); break
      case 'info': ui.toast('info', e.code ? t(`event.${e.code}`, { name: e.name }) : e.message); break
    }
  }

  // ── actions ──────────────────────────────────────────────────────────
  async function run (fn, ok) {
    try {
      const r = await fn()
      if (ok) ui.toast('success', typeof ok === 'function' ? ok() : ok)
      return r
    } catch (e) {
      ui.toast('error', t('toast.actionFailed'), errText(e))
      return null
    }
  }

  const ids = x => (Array.isArray(x) ? x : [x])
  const pause = x => run(() => api.bulk(ids(x), 'pause'))
  const resume = x => run(() => api.bulk(ids(x), 'resume'))
  const forceStart = x => run(() => api.bulk(ids(x), 'force'))
  const recheck = x => run(() => api.bulk(ids(x), 'recheck'), () => t('toast.rechecking'))
  const reannounce = x => run(() => api.bulk(ids(x), 'reannounce'), () => t('toast.reannounced'))
  const openFolder = x => run(() => api.bulk(ids(x), 'open-folder'))
  const queueMove = (x, where) => run(() => api.bulk(ids(x), where))
  const setCategory = (x, category) => run(() => api.bulk(ids(x), 'category', { category }))
  const remove = (x, deleteFiles) => run(() => api.bulk(ids(x), 'remove', { deleteFiles }), () => t(deleteFiles ? 'toast.removedFiles' : 'toast.removed'))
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
