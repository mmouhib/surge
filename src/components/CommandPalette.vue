<template>
  <Teleport to="body">
    <div class="backdrop" @mousedown.self="close">
      <div class="pal glass" role="dialog" aria-label="Command palette">
        <div class="in">
          <Search :size="18" />
          <input ref="input" v-model="q" placeholder="Search torrents or type a command…" spellcheck="false" @keydown="onKey">
          <span class="kbd">Esc</span>
        </div>
        <div ref="listEl" class="list">
          <template v-for="g in groups" :key="g.name">
            <div class="grp">{{ g.name }}</div>
            <button v-for="r in g.items" :key="r.n" class="it" :class="{ on: r.n === idx }" @mousemove="idx = r.n" @click="r.f()">
              <span class="ic"><component :is="r.i" :size="16" /></span>
              <span class="tx truncate">{{ r.t }}</span>
              <span v-if="r.meta" class="meta">{{ r.meta }}</span>
              <span v-if="r.k" class="kbd">{{ r.k }}</span>
              <CornerDownLeft v-if="r.n === idx" :size="14" class="enter" />
            </button>
          </template>
          <div v-if="!results.length" class="empty">No results for “{{ q }}”</div>
        </div>
        <div class="foot"><span><span class="kbd">↑</span><span class="kbd">↓</span> navigate</span><span><span class="kbd">↵</span> select</span></div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Search, Plus, FilePlus2, ChartNoAxesCombined, Settings, Layers, Palette, Pause, Play, Turtle, LayoutDashboard, Sun, Moon, CornerDownLeft } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine, FILTERS } from '../stores/engine'
import { icons, STATUS } from '../utils/icons'
import { pct } from '../utils/format'

const ui = useUi()
const engine = useEngine()
const router = useRouter()

const q = ref('')
const idx = ref(0)
const input = ref(null)
const listEl = ref(null)

const close = () => { ui.modals.palette = false }
const run = fn => () => { close(); fn() }

const actions = computed(() => [
  { g: 'Actions', t: 'Add torrent', i: Plus, k: 'Ctrl O', f: run(() => ui.openAdd()) },
  { g: 'Actions', t: 'Create torrent from a file or folder', i: FilePlus2, f: run(() => { ui.modals.create = true }) },
  { g: 'Actions', t: 'Pause all torrents', i: Pause, f: run(() => engine.pauseAll()) },
  { g: 'Actions', t: 'Resume all torrents', i: Play, f: run(() => engine.resumeAll()) },
  { g: 'Actions', t: `${engine.settings?.altSpeedActive ? 'Disable' : 'Enable'} turtle mode (alternative speed limits)`, i: Turtle, f: run(() => engine.toggleAltSpeed()) },
  { g: 'Go to', t: 'Torrents', i: Layers, f: run(() => router.push('/')) },
  { g: 'Go to', t: 'Statistics', i: ChartNoAxesCombined, f: run(() => router.push('/stats')) },
  { g: 'Go to', t: 'Settings', i: Settings, f: run(() => router.push('/settings')) },
  ...FILTERS.map(f => ({ g: 'Filter', t: `Show ${f.label.toLowerCase()}`, i: icons[f.icon], f: run(() => { ui.filter = f.id; ui.category = null; router.push('/') }) })),
  { g: 'Appearance', t: 'Cycle theme (dark · light · system)', i: ui.theme === 'light' ? Sun : Moon, f: run(() => ui.cycleTheme()) },
  { g: 'Appearance', t: `${ui.showOverview ? 'Hide' : 'Show'} overview band`, i: LayoutDashboard, f: run(() => { ui.showOverview = !ui.showOverview }) },
  ...['violet', 'blue', 'emerald', 'rose', 'amber'].map(a => ({ g: 'Appearance', t: `Accent: ${a}`, i: Palette, f: run(() => { ui.accent = a }) }))
])

const results = computed(() => {
  const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const match = s => words.every(w => s.toLowerCase().includes(w))
  const acts = actions.value.filter(a => match(a.t + ' ' + a.g))
  const tor = words.length
    ? engine.torrents.filter(t => match(t.name)).slice(0, 8).map(t => ({ g: 'Torrents', t: t.name, i: STATUS[t.status]?.icon || Search, meta: `${STATUS[t.status]?.label} · ${pct(t.progress)}`, f: run(() => { router.push('/'); ui.selection = [t.id]; ui.openDrawer(t.id, 'overview') }) }))
    : []
  return [...tor, ...acts].slice(0, 30)
})
const groups = computed(() => {
  const out = []
  results.value.forEach((r, i) => {
    let g = out.find(x => x.name === r.g)
    if (!g) out.push(g = { name: r.g, items: [] })
    g.items.push({ ...r, n: i })
  })
  return out
})

watch(q, () => { idx.value = 0 })
watch(idx, async () => { await nextTick(); listEl.value?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }) })
function onKey (e) {
  if (e.key === 'ArrowDown') { e.preventDefault(); idx.value = Math.min(results.value.length - 1, idx.value + 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); idx.value = Math.max(0, idx.value - 1) }
  else if (e.key === 'Enter') { e.preventDefault(); results.value[idx.value]?.f() }
  else if (e.key === 'Escape') { e.stopPropagation(); close() }
}
onMounted(() => input.value?.focus())
</script>

<style scoped>
.backdrop { position: fixed; inset: 0; z-index: 120; display: flex; justify-content: center; align-items: flex-start; padding: 12vh 16px 16px; background: rgba(3, 4, 10, .5); backdrop-filter: blur(5px); animation: fade-in .15s; }
.pal { width: min(620px, 100%); border-radius: var(--r-xl); overflow: hidden; animation: pop-in .22s var(--ease); display: flex; flex-direction: column; max-height: 66vh; }
.in { display: flex; align-items: center; gap: 12px; padding: 0 16px; height: 56px; border-bottom: 1px solid var(--border); color: var(--text-3); }
.in input { flex: 1; border: 0; background: none; outline: 0; font-size: 16px; color: var(--text); }
.list { overflow: auto; padding: 6px; min-height: 0; }
.grp { padding: 10px 12px 5px; font-size: 10.5px; text-transform: uppercase; letter-spacing: .09em; color: var(--text-3); font-weight: 700; }
.it { display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px 12px; border: 0; background: none; border-radius: var(--r-md); text-align: left; font-size: 13.5px; font-weight: 520; }
.it.on { background: color-mix(in srgb, var(--accent) 18%, transparent); }
.ic { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; background: var(--surface-2); color: var(--text-2); flex: none; }
.it.on .ic { background: var(--accent); color: #fff; }
.tx { flex: 1; min-width: 0; }
.meta { font-size: 12px; color: var(--text-3); }
.enter { color: var(--text-3); }
.empty { padding: 36px; text-align: center; color: var(--text-3); }
.foot { display: flex; gap: 18px; padding: 9px 16px; border-top: 1px solid var(--border); font-size: 12px; color: var(--text-3); }
.foot > span { display: flex; align-items: center; gap: 4px; }
</style>
