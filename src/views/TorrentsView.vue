<template>
  <div class="view">
    <OverviewBand v-if="ui.showOverview && !emptyAll" />

    <div v-if="!emptyAll" class="toolbar">
      <template v-if="!ui.selection.length">
        <button class="check" :class="{ on: allSelected }" title="Select all" @click="toggleAll" />
        <button v-if="!ui.showOverview" class="btn btn-ghost btn-sm" @click="ui.showOverview = true"><LayoutDashboard />Overview</button>
        <div class="grow" />
        <div class="sort">
          <select v-model="ui.sort.key" class="select input-sm" aria-label="Sort by">
            <option v-for="s in SORTS" :key="s.k" :value="s.k">{{ s.l }}</option>
          </select>
          <button class="btn btn-sm btn-icon" :title="ui.sort.dir === 'asc' ? 'Ascending' : 'Descending'" @click="ui.sort.dir = ui.sort.dir === 'asc' ? 'desc' : 'asc'">
            <component :is="ui.sort.dir === 'asc' ? ArrowUpAZ : ArrowDownAZ" />
          </button>
          <button class="btn btn-sm btn-icon" :title="ui.density === 'compact' ? 'Comfortable rows' : 'Compact rows'" @click="ui.density = ui.density === 'compact' ? 'comfortable' : 'compact'">
            <component :is="ui.density === 'compact' ? Rows2 : Rows3" />
          </button>
        </div>
      </template>
      <template v-else>
        <button class="check on" title="Clear selection" @click="ui.selection = []"><X :size="13" :stroke-width="3" /></button>
        <b class="selcount">{{ ui.selection.length }} selected</b>
        <button v-if="bulkCanResume" class="btn btn-sm" @click="engine.resume(ui.selection)"><Play />Resume</button>
        <button v-if="bulkCanPause" class="btn btn-sm" @click="engine.pause(ui.selection)"><Pause />Pause</button>
        <div class="catwrap" @click.stop>
          <button class="btn btn-sm" @click="catMenu = !catMenu"><Tag />Category<ChevronDown :size="14" /></button>
          <div v-if="catMenu" class="catmenu glass" @mouseleave="catMenu = false">
            <button @click="engine.setCategory(ui.selection, ''); catMenu = false">None</button>
            <button v-for="c in engine.categories" :key="c.id" @click="engine.setCategory(ui.selection, c.id); catMenu = false"><i :style="{ background: c.color }" />{{ c.name }}</button>
          </div>
        </div>
        <div class="grow" />
        <button class="btn btn-sm btn-danger" @click="ui.removeIds = [...ui.selection]"><Trash2 />Remove</button>
      </template>
    </div>

    <TransitionGroup v-if="list.length" tag="div" name="list" class="list" :class="{ compact: ui.density === 'compact' }">
      <TorrentRow
        v-for="t in list" :key="t.id" :t="t" :category="catOf(t)" :compact="ui.density === 'compact'"
        :selected="sel.has(t.id)" :active="ui.drawerId === t.id"
        @select="onSelect(t, $event)" @toggle="onToggle(t)" @menu="onMenu(t, $event)"
        @pause="engine.pause(t.id)" @resume="engine.resume(t.id)" @folder="engine.openFolder(t.id)"
      />
    </TransitionGroup>

    <!-- first run -->
    <div v-if="emptyAll" class="hero">
      <div class="orb"><div class="orb-in"><Magnet :size="44" :stroke-width="1.8" /></div></div>
      <h2>Nothing downloading yet</h2>
      <p>Paste a magnet link anywhere, drop a <b>.torrent</b> file onto this window, or add one below. Surge handles queueing, per-file priorities and streaming for you.</p>
      <div class="cta">
        <button class="btn btn-primary" @click="ui.openAdd()"><Plus :stroke-width="2.6" />Add torrent</button>
        <button class="btn" @click="ui.modals.create = true"><FilePlus2 />Create torrent</button>
      </div>
      <div class="tips">
        <div><span class="kbd">Ctrl</span><span class="kbd">V</span><em>Paste a magnet link</em></div>
        <div><span class="kbd">/</span><em>Search</em></div>
        <div><span class="kbd">Ctrl</span><span class="kbd">K</span><em>Command palette</em></div>
      </div>
    </div>

    <div v-else-if="onlyPlaceholders" class="none">
      <SearchX :size="34" :stroke-width="1.6" />
      <h3>No torrents match</h3>
      <p>Try a different filter or clear your search.</p>
      <button class="btn btn-sm" @click="ui.filter = 'all'; ui.category = null; ui.search = ''">Reset filters</button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Plus, Link2, FilePlus2, ArrowDownAZ, ArrowUpAZ, Rows3, Rows2, Play, Pause, Trash2, X, ChevronDown, SearchX, Magnet, LayoutDashboard, Tag } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine, FILTERS } from '../stores/engine'
import OverviewBand from '../components/OverviewBand.vue'
import TorrentRow from '../components/TorrentRow.vue'

const ui = useUi()
const engine = useEngine()

const SORTS = [
  { k: 'addedAt', l: 'Date added' }, { k: 'name', l: 'Name' }, { k: 'progress', l: 'Progress' }, { k: 'size', l: 'Size' },
  { k: 'downSpeed', l: 'Download speed' }, { k: 'upSpeed', l: 'Upload speed' }, { k: 'eta', l: 'Time remaining' },
  { k: 'ratio', l: 'Ratio' }, { k: 'queuePos', l: 'Queue order' }
]
const cmp = {
  name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
  eta: (a, b) => (a.eta ?? Infinity) - (b.eta ?? Infinity)
}

const list = computed(() => {
  const f = FILTERS.find(x => x.id === ui.filter) || FILTERS[0]
  let l = engine.torrents.filter(f.test)
  if (ui.category !== null) l = l.filter(t => (t.category || '') === ui.category)
  const words = ui.search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length) l = l.filter(t => words.every(w => t.name.toLowerCase().includes(w) || t.id.startsWith(w)))
  const c = cmp[ui.sort.key] || ((a, b) => (a[ui.sort.key] ?? 0) - (b[ui.sort.key] ?? 0))
  const dir = ui.sort.dir === 'asc' ? 1 : -1
  return [...l].sort((a, b) => c(a, b) * dir || a.queuePos - b.queuePos)
})

const sel = computed(() => new Set(ui.selection))
const allSelected = computed(() => list.value.length > 0 && list.value.every(t => sel.value.has(t.id)))
let anchor = null

function onSelect (t, e) {
  if (e.shiftKey && anchor) {
    const ids = list.value.map(x => x.id)
    const a = ids.indexOf(anchor); const b = ids.indexOf(t.id)
    if (a >= 0 && b >= 0) { ui.selection = ids.slice(Math.min(a, b), Math.max(a, b) + 1); return }
  }
  if (e.ctrlKey || e.metaKey) { ui.toggleSelect(t.id); anchor = t.id; return }
  anchor = t.id
  ui.selection = []
  ui.openDrawer(t.id)
}
function onToggle (t) { ui.toggleSelect(t.id); anchor = t.id }
function onMenu (t, e) {
  const ids = sel.value.has(t.id) ? [...ui.selection] : [t.id]
  const r = e.currentTarget?.getBoundingClientRect?.()
  const fromButton = e.type === 'click' && r
  ui.ctx = { x: fromButton ? r.left : e.clientX, y: fromButton ? r.bottom + 4 : e.clientY, ids }
  e.stopPropagation()
}
function toggleAll () { ui.selection = allSelected.value ? [] : list.value.map(t => t.id) }

const selTorrents = computed(() => ui.selection.map(id => engine.byId.get(id)).filter(Boolean))
const bulkCanResume = computed(() => selTorrents.value.some(t => ['paused', 'completed', 'error', 'queued'].includes(t.status)))
const bulkCanPause = computed(() => selTorrents.value.some(t => !['paused', 'completed'].includes(t.status)))
const catMenu = ref(false)

const emptyAll = computed(() => engine.loaded && engine.torrents.length === 0)
const onlyPlaceholders = computed(() => !emptyAll.value && list.value.length === 0)
const catOf = t => (t.category ? engine.categoryOf(t.category) : null)
</script>

<style scoped>
.view { padding-top: 6px; container: view / inline-size; }
.toolbar { display: flex; align-items: center; gap: 10px; min-height: 38px; margin-bottom: 10px; position: sticky; top: -4px; z-index: 5; padding: 4px 2px; }
.grow { flex: 1; }
.check { width: 22px; height: 22px; margin: 0 5px 0 14px; border-radius: 7px; border: 1.5px solid var(--border-2); background: transparent; display: grid; place-items: center; padding: 0; color: #fff; flex: none; transition: all .15s; }
.check:hover { border-color: var(--accent); }
.check.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); border-color: transparent; }
.selcount { font-size: 13.5px; margin-right: 6px; white-space: nowrap; }
.sort { display: flex; gap: 8px; align-items: center; }
.sort .select { width: 170px; }
.list { display: grid; gap: 10px; container: list / inline-size; position: relative; }
.list.compact { gap: 6px; }
.list-move { transition: transform .4s var(--ease); }
.list-enter-active { transition: all .4s var(--ease); }
.list-leave-active { transition: all .25s var(--ease); position: absolute; width: 100%; z-index: 0; }
.list-enter-from { opacity: 0; transform: translateY(14px) scale(.98); }
.list-leave-to { opacity: 0; transform: translateX(-30px); }
.catwrap { position: relative; }
.catmenu { position: absolute; top: 36px; left: 0; z-index: 20; min-width: 170px; padding: 6px; border-radius: var(--r-md); display: grid; }
.catmenu button { display: flex; align-items: center; gap: 9px; padding: 7px 10px; border: 0; background: none; border-radius: var(--r-sm); text-align: left; font-size: 13px; }
.catmenu button:hover { background: var(--surface-3); }
.catmenu i { width: 9px; height: 9px; border-radius: 50%; }

.hero { display: grid; justify-items: center; text-align: center; padding: 6vh 20px 40px; max-width: 620px; margin: 0 auto; }
.hero h2 { margin: 26px 0 8px; font-size: 26px; letter-spacing: -.03em; }
.hero p { margin: 0 0 24px; color: var(--text-2); line-height: 1.6; font-size: 14.5px; }
.cta { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
.cta .btn { --h: 42px; padding: 0 20px; font-size: 14px; }
.tips { display: flex; flex-wrap: wrap; gap: 18px; justify-content: center; margin-top: 34px; color: var(--text-3); font-size: 12.5px; }
.tips div { display: flex; align-items: center; gap: 5px; }
.tips em { font-style: normal; margin-left: 6px; }
.orb { position: relative; width: 120px; height: 120px; border-radius: 50%; display: grid; place-items: center; background: conic-gradient(from 180deg, var(--accent), var(--accent-3), var(--accent-2), var(--accent)); animation: spin 14s linear infinite; filter: blur(0.3px); box-shadow: 0 0 80px -10px var(--accent); }
.orb-in { width: 108px; height: 108px; border-radius: 50%; display: grid; place-items: center; background: var(--bg); color: var(--accent); animation: spin 14s linear infinite reverse; }
.none { display: grid; justify-items: center; gap: 4px; text-align: center; padding: 70px 20px; color: var(--text-3); }
.none h3 { margin: 8px 0 0; color: var(--text); font-size: 17px; }
.none p { margin: 0 0 10px; }
</style>
