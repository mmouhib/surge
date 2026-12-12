import { defineStore } from 'pinia'
import { ref, reactive, watch } from 'vue'

const KEY = 'surge.ui'
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } })()

let toastId = 0

export const useUi = defineStore('ui', () => {
  // ── persisted preferences
  const theme = ref(saved.theme || 'dark') // dark | light | system
  const accent = ref(saved.accent || 'violet')
  const density = ref(saved.density || 'comfortable')
  const showOverview = ref(saved.showOverview ?? true)
  const sort = reactive({ key: saved.sort?.key || 'addedAt', dir: saved.sort?.dir || 'desc' })
  const chartRange = ref(saved.chartRange || 120)

  watch([theme, accent, density, showOverview, () => sort.key, () => sort.dir, chartRange], () => {
    localStorage.setItem(KEY, JSON.stringify({
      theme: theme.value, accent: accent.value, density: density.value, showOverview: showOverview.value,
      sort: { key: sort.key, dir: sort.dir }, chartRange: chartRange.value
    }))
  })

  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  function applyTheme () {
    const dark = theme.value === 'dark' || (theme.value === 'system' && mq.matches)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.accent = accent.value
    window.surgeDesktop?.setTheme(dark ? 'dark' : 'light')
  }
  watch([theme, accent], applyTheme, { immediate: true })
  mq.addEventListener?.('change', applyTheme)

  // ── session state
  const filter = ref('all')
  const category = ref(null)
  const search = ref('')
  const selection = ref([])
  const drawerId = ref(null)
  const drawerTab = ref('overview')
  const modals = reactive({ add: false, create: false, palette: false })
  const addPrefill = ref({ text: '', files: [] })
  const removeIds = ref(null)
  const media = ref(null)
  const ctx = ref(null)
  const toasts = ref([])
  const sidebarOpen = ref(false)
  const dragging = ref(false)

  function openAdd (prefill = {}) {
    addPrefill.value = { text: prefill.text || '', files: prefill.files || [] }
    modals.add = true
  }

  function openDrawer (id, tab) {
    drawerId.value = id
    if (tab) drawerTab.value = tab
  }
  function closeDrawer () { drawerId.value = null }

  function toggleSelect (id, additive = true) {
    const s = new Set(selection.value)
    if (!additive) { selection.value = [id]; return }
    s.has(id) ? s.delete(id) : s.add(id)
    selection.value = [...s]
  }

  function toast (kind, title, message = '', opts = {}) {
    const id = ++toastId
    const t = { id, kind, title, message, action: opts.action || null, timeout: opts.timeout ?? (kind === 'error' ? 7000 : 4200) }
    toasts.value = [...toasts.value.slice(-4), t]
    if (t.timeout) setTimeout(() => dismissToast(id), t.timeout)
    return id
  }
  function dismissToast (id) { toasts.value = toasts.value.filter(t => t.id !== id) }

  function cycleTheme () {
    theme.value = theme.value === 'dark' ? 'light' : theme.value === 'light' ? 'system' : 'dark'
  }

  return {
    theme, accent, density, showOverview, sort, chartRange, filter, category, search, selection, drawerId, drawerTab,
    modals, addPrefill, removeIds, media, ctx, toasts, sidebarOpen, dragging,
    openAdd, openDrawer, closeDrawer, toggleSelect, toast, dismissToast, cycleTheme
  }
})
