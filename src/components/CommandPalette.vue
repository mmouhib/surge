<template>
  <Teleport to="body">
    <div class="backdrop" @mousedown.self="close">
      <div class="pal glass" role="dialog" :aria-label="$t('header.palette')">
        <div class="in">
          <Search :size="18" />
          <input ref="input" v-model="q" :placeholder="$t('pal.placeholder')" spellcheck="false" @keydown="onKey">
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
          <div v-if="!results.length" class="empty">{{ $t('pal.noResults', { q }) }}</div>
        </div>
        <div class="foot"><span><span class="kbd">↑</span><span class="kbd">↓</span> {{ $t('pal.navigate') }}</span><span><span class="kbd">↵</span> {{ $t('pal.select') }}</span></div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Search, Plus, FilePlus2, ChartNoAxesCombined, Settings, Layers, Palette, Pause, Play, Turtle, Globe, LayoutDashboard, Sun, Moon, CornerDownLeft } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine, FILTERS } from '../stores/engine'
import { t, LOCALES, locale, setLocale } from '../i18n'
import { icons, STATUS, statusLabel } from '../utils/icons'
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
  { g: t('pal.gActions'), t: t('header.add'), i: Plus, k: 'Ctrl O', f: run(() => ui.openAdd()) },
  { g: t('pal.gActions'), t: t('pal.create'), i: FilePlus2, f: run(() => { ui.modals.create = true }) },
  { g: t('pal.gActions'), t: t('pal.pauseAll'), i: Pause, f: run(() => engine.pauseAll()) },
  { g: t('pal.gActions'), t: t('pal.resumeAll'), i: Play, f: run(() => engine.resumeAll()) },
  { g: t('pal.gActions'), t: engine.settings?.altSpeedActive ? t('pal.turtleOff') : t('pal.turtleOn'), i: Turtle, f: run(() => engine.toggleAltSpeed()) },
  { g: t('pal.gGoTo'), t: t('nav.torrents'), i: Layers, f: run(() => router.push('/')) },
  { g: t('pal.gGoTo'), t: t('nav.statistics'), i: ChartNoAxesCombined, f: run(() => router.push('/stats')) },
  { g: t('pal.gGoTo'), t: t('nav.settings'), i: Settings, f: run(() => router.push('/settings')) },
  ...FILTERS.map(f => ({ g: t('pal.gFilter'), t: t('pal.showFilter', { name: t(f.labelKey) }), i: icons[f.icon], f: run(() => { ui.filter = f.id; ui.category = null; router.push('/') }) })),
  { g: t('pal.gAppearance'), t: t('pal.cycleTheme'), i: ui.theme === 'light' ? Sun : Moon, f: run(() => ui.cycleTheme()) },
  { g: t('pal.gAppearance'), t: ui.showOverview ? t('pal.hideOverview') : t('pal.showOverview'), i: LayoutDashboard, f: run(() => { ui.showOverview = !ui.showOverview }) },
  ...['violet', 'blue', 'emerald', 'rose', 'amber'].map(a => ({ g: t('pal.gAppearance'), t: t('pal.accent', { name: t(`accent.${a}`) }), i: Palette, f: run(() => { ui.accent = a }) })),
  ...LOCALES.filter(l => l.code !== locale.value).map(l => ({ g: t('pal.gLanguage'), t: t('pal.language', { name: l.name }), i: Globe, f: run(() => setLocale(l.code)) }))
])

const results = computed(() => {
  const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const match = s => words.every(w => s.toLowerCase().includes(w))
  const acts = actions.value.filter(a => match(a.t + ' ' + a.g))
  const tor = words.length
    ? engine.torrents.filter(x => match(x.name)).slice(0, 8).map(x => ({ g: t('pal.gTorrents'), t: x.name, i: STATUS[x.status]?.icon || Search, meta: `${statusLabel(x.status)} · ${pct(x.progress)}`, f: run(() => { router.push('/'); ui.selection = [x.id]; ui.openDrawer(x.id, 'overview') }) }))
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
.it { display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px 12px; border: 0; background: none; border-radius: var(--r-md); text-align: start; font-size: 13.5px; font-weight: 520; }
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
