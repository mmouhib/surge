<template>
  <div v-if="engine.loaded && form.categories" class="settings">
    <nav class="toc">
      <button v-for="s in sections" :key="s.id" @click="jump(s.id)"><component :is="s.i" :size="16" />{{ s.l }}</button>
    </nav>

    <div class="col">
      <div v-if="engine.global.restartRequired" class="banner">
        <TriangleAlert :size="18" />
        <div><b>Restart the engine to apply connection changes</b><span>Active transfers pause for a few seconds and resume automatically.</span></div>
        <button class="btn btn-sm" :disabled="restarting" @click="restart"><RefreshCw :class="{ spin: restarting }" />Restart engine</button>
      </div>

      <section id="appearance" class="card sec">
        <header><Palette :size="18" /><div><h3>Appearance</h3><p>Saved on this device and applied instantly.</p></div></header>
        <div class="row">
          <div class="lbl"><b>Theme</b><span>Match your system or pick a side</span></div>
          <div class="seg">
            <button v-for="[id, l, ic] in themes" :key="id" :class="{ on: ui.theme === id }" @click="ui.theme = id"><component :is="ic" :size="14" />{{ l }}</button>
          </div>
        </div>
        <div class="row">
          <div class="lbl"><b>Accent color</b><span>Used for highlights, progress and focus</span></div>
          <div class="swatches">
            <button v-for="[id, c] in accents" :key="id" class="swatch" :class="{ on: ui.accent === id }" :style="{ '--s': c }" :aria-label="id" @click="ui.accent = id" />
          </div>
        </div>
        <div class="row">
          <div class="lbl"><b>List density</b><span>Compact fits more torrents on screen</span></div>
          <div class="seg">
            <button :class="{ on: ui.density === 'comfortable' }" @click="ui.density = 'comfortable'"><Rows3 :size="14" />Comfortable</button>
            <button :class="{ on: ui.density === 'compact' }" @click="ui.density = 'compact'"><Rows2 :size="14" />Compact</button>
          </div>
        </div>
        <div class="row">
          <div class="lbl"><b>Show overview band</b><span>Live speed chart above the torrent list</span></div>
          <BaseSwitch v-model="ui.showOverview" />
        </div>
        <div class="row">
          <div class="lbl"><b>Desktop notifications</b><span>Tell me when a download completes while this tab is hidden</span></div>
          <BaseSwitch v-model="form.notifications" />
        </div>
      </section>

      <section id="downloads" class="card sec">
        <header><FolderDown :size="18" /><div><h3>Downloads</h3><p>Where files go and how new torrents start.</p></div></header>
        <div class="row stack">
          <div class="lbl"><b>Default download folder</b><span>Categories can override this</span></div>
          <div class="pathrow"><input v-model="form.downloadPath" class="input mono" spellcheck="false"><button class="btn" @click="picking = 'download'"><FolderOpen />Browse</button></div>
        </div>
        <div class="row">
          <div class="lbl"><b>Add torrents in paused state</b><span>Review file selection before starting</span></div>
          <BaseSwitch v-model="form.startPaused" />
        </div>
        <div class="row">
          <div class="lbl"><b>Sequential download by default</b><span>Downloads pieces in order — better for streaming, worse for swarm health</span></div>
          <BaseSwitch v-model="form.sequentialByDefault" />
        </div>
      </section>

      <section id="categories" class="card sec">
        <header><ListOrdered :size="18" /><div><h3>Categories</h3><p>Group torrents and optionally give each its own folder.</p></div>
          <button class="btn btn-sm" style="margin-left: auto" @click="addCategory"><Plus />Add</button></header>
        <div v-for="(c, i) in form.categories" :key="i" class="cat">
          <input v-model="c.color" type="color" class="color" aria-label="Color">
          <input v-model="c.name" class="input input-sm" placeholder="Name">
          <input v-model="c.path" class="input input-sm mono" placeholder="Default folder (optional)" spellcheck="false">
          <button class="btn btn-sm btn-icon" title="Browse" @click="picking = i"><FolderOpen /></button>
          <button class="btn btn-sm btn-icon btn-ghost" title="Delete" @click="removeCategory(i)"><Trash2 /></button>
        </div>
        <p v-if="!form.categories.length" class="hint">No categories yet.</p>
      </section>

      <section id="speed" class="card sec">
        <header><Gauge :size="18" /><div><h3>Speed limits</h3><p>In KiB/s — use 0 for unlimited. Applies instantly after saving.</p></div></header>
        <div class="grid2">
          <label class="field">Download limit<div class="unit"><input v-model.number="form.downloadLimit" type="number" min="0" class="input"><span>KiB/s</span></div></label>
          <label class="field">Upload limit<div class="unit"><input v-model.number="form.uploadLimit" type="number" min="0" class="input"><span>KiB/s</span></div></label>
        </div>
        <div class="alt">
          <div class="row">
            <div class="lbl"><b>Alternative limits (turtle mode)</b><span>Toggle quickly from the sidebar — great for video calls</span></div>
            <BaseSwitch v-model="form.altSpeedActive" />
          </div>
          <div class="grid2">
            <label class="field">Alt download<div class="unit"><input v-model.number="form.altDownloadLimit" type="number" min="0" class="input"><span>KiB/s</span></div></label>
            <label class="field">Alt upload<div class="unit"><input v-model.number="form.altUploadLimit" type="number" min="0" class="input"><span>KiB/s</span></div></label>
          </div>
        </div>
      </section>

      <section id="queue" class="card sec">
        <header><ListOrdered :size="18" /><div><h3>Queue & seeding</h3><p>Keep bandwidth focused on a few torrents at a time.</p></div></header>
        <div class="grid2">
          <label class="field">Max active downloads<input v-model.number="form.maxActiveDownloads" type="number" min="0" class="input"><span class="hint">0 = unlimited. Extra torrents wait in the queue.</span></label>
          <label class="field">Stop seeding at ratio<input v-model.number="form.seedRatioLimit" type="number" min="0" step="0.1" class="input"><span class="hint">0 = seed forever.</span></label>
        </div>
      </section>

      <section id="connection" class="card sec">
        <header><Network :size="18" /><div><h3>Connection</h3><p>Changes here need an engine restart.</p></div></header>
        <div class="grid2">
          <label class="field">Listening port<input v-model.number="form.listenPort" type="number" min="0" max="65535" class="input"><span class="hint">0 picks a random port each start. Forward a fixed port on your router for best speeds.</span></label>
          <label class="field">Max connections per torrent<input v-model.number="form.maxConnsPerTorrent" type="number" min="5" class="input"></label>
        </div>
        <div class="row"><div class="lbl"><b>DHT</b><span>Find peers without a tracker</span></div><BaseSwitch v-model="form.dht" /></div>
        <div class="row"><div class="lbl"><b>Peer exchange (PEX)</b><span>Learn about peers from other peers</span></div><BaseSwitch v-model="form.pex" /></div>
        <div class="row"><div class="lbl"><b>Local peer discovery</b><span>Find peers on your LAN</span></div><BaseSwitch v-model="form.lsd" /></div>
        <div class="row"><div class="lbl"><b>UPnP / NAT-PMP</b><span>Automatically open the listening port on your router</span></div><BaseSwitch v-model="form.upnp" /></div>
        <div class="row"><div class="lbl"><b>µTP transport</b><span>Congestion-friendly UDP connections</span></div><BaseSwitch v-model="form.utp" /></div>
        <div class="row"><div class="lbl"><b>Web seeds</b><span>Download from HTTP sources embedded in torrents</span></div><BaseSwitch v-model="form.webSeeds" /></div>
      </section>

      <section id="trackers" class="card sec">
        <header><Radio :size="18" /><div><h3>Extra trackers</h3><p>Appended to every new torrent to find more peers (ignored for private torrents).</p></div>
          <button class="btn btn-sm" style="margin-left: auto" @click="addPublic"><Plus />Add public list</button></header>
        <textarea v-model="form.extraTrackersText" class="textarea mono" rows="5" spellcheck="false" placeholder="udp://tracker.example.org:1337/announce" style="font-size: 12px" />
      </section>

      <section id="shortcuts" class="card sec">
        <header><Keyboard :size="18" /><div><h3>Keyboard shortcuts</h3></div></header>
        <div class="keys">
          <template v-for="[k, d] in shortcuts" :key="k"><span class="kbd wide">{{ k }}</span><span>{{ d }}</span></template>
        </div>
      </section>
    </div>

    <Transition name="save">
      <div v-if="dirty" class="savebar glass">
        <span>You have unsaved changes</span>
        <button class="btn btn-sm" @click="load"><RotateCcw />Discard</button>
        <button class="btn btn-sm btn-primary" :disabled="saving" @click="save"><Save />Save changes</button>
      </div>
    </Transition>

    <FolderPicker
      v-if="picking !== null" :start="picking === 'download' ? form.downloadPath : form.categories[picking]?.path || form.downloadPath"
      @close="picking = null"
      @pick="p => { picking === 'download' ? (form.downloadPath = p) : (form.categories[picking].path = p); picking = null }"
    />
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { Palette, FolderDown, Gauge, ListOrdered, Network, Radio, Keyboard, Sun, Moon, Monitor, FolderOpen, Plus, Trash2, Save, RotateCcw, RefreshCw, TriangleAlert, Rows3, Rows2 } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { api } from '../api'
import BaseSwitch from '../components/BaseSwitch.vue'
import FolderPicker from '../components/FolderPicker.vue'

const ui = useUi()
const engine = useEngine()
const route = useRoute()

const form = reactive({})
const original = ref('')
const picking = ref(null) // 'download' | category index
const saving = ref(false)
const restarting = ref(false)

function load () {
  const s = JSON.parse(JSON.stringify(engine.settings || {}))
  s.extraTrackersText = (s.extraTrackers || []).join('\n')
  Object.keys(form).forEach(k => delete form[k])
  Object.assign(form, s)
  original.value = JSON.stringify(payload())
}
function payload () {
  const { extraTrackersText, ...rest } = form
  return { ...rest, extraTrackers: (extraTrackersText || '').split(/\s+/).filter(Boolean) }
}
watch(() => engine.loaded, v => { if (v) load() }, { immediate: true })
const dirty = computed(() => engine.settings && JSON.stringify(payload()) !== original.value)

async function save () {
  saving.value = true
  const r = await engine.run(() => api.saveSettings(payload()), 'Settings saved')
  saving.value = false
  if (r) { engine.settings = r.settings; load() }
}
async function restart () {
  restarting.value = true
  await engine.run(() => api.restartEngine(), 'Engine restarted')
  restarting.value = false
}

const addCategory = () => form.categories.push({ id: '', name: 'New category', color: '#8b5cf6', path: '' })
const removeCategory = i => form.categories.splice(i, 1)
const addPublic = () => {
  const have = new Set((form.extraTrackersText || '').split(/\s+/).filter(Boolean))
  engine.publicTrackers.forEach(t => have.add(t))
  form.extraTrackersText = [...have].join('\n')
}

const accents = [['violet', '#8b5cf6'], ['blue', '#3b82f6'], ['emerald', '#10b981'], ['rose', '#f43f5e'], ['amber', '#f59e0b']]
const themes = [['dark', 'Dark', Moon], ['light', 'Light', Sun], ['system', 'System', Monitor]]
const sections = [
  { id: 'appearance', l: 'Appearance', i: Palette },
  { id: 'downloads', l: 'Downloads', i: FolderDown },
  { id: 'categories', l: 'Categories', i: ListOrdered },
  { id: 'speed', l: 'Speed limits', i: Gauge },
  { id: 'queue', l: 'Queue & seeding', i: ListOrdered },
  { id: 'connection', l: 'Connection', i: Network },
  { id: 'trackers', l: 'Trackers', i: Radio },
  { id: 'shortcuts', l: 'Shortcuts', i: Keyboard }
]
const jump = id => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
onMounted(() => { if (route.hash) nextTick(() => setTimeout(() => jump(route.hash.slice(1)), 250)) })

const shortcuts = [
  ['Ctrl / ⌘ + K', 'Command palette'], ['Ctrl / ⌘ + O', 'Add torrent'], ['Ctrl / ⌘ + V', 'Paste a magnet link anywhere to add it'],
  ['/', 'Focus search'], ['Click · Ctrl+Click · Shift+Click', 'Open · toggle · range-select torrents'], ['Right-click', 'Context menu'],
  ['Delete', 'Remove selected torrents'], ['Esc', 'Close panel / clear selection']
]
</script>

<style scoped>
.settings { display: grid; grid-template-columns: 200px minmax(0, 760px); gap: 28px; padding-top: 8px; align-items: start; justify-content: start; }
.toc { position: sticky; top: 8px; display: grid; gap: 2px; }
.toc button { display: flex; align-items: center; gap: 10px; padding: 8px 11px; border: 0; background: none; border-radius: var(--r-md); color: var(--text-2); font-weight: 560; font-size: 13.5px; text-align: left; }
.toc button:hover { background: var(--surface-2); color: var(--text); }
.col { display: grid; gap: 16px; padding-bottom: 90px; }
.sec { padding: 6px 20px 18px; scroll-margin-top: 10px; }
.sec header { display: flex; align-items: center; gap: 12px; padding: 14px 0 10px; color: var(--accent); }
.sec header div { color: var(--text); } h3 { margin: 0; font-size: 15.5px; font-weight: 650; } header p { margin: 1px 0 0; font-size: 12.5px; color: var(--text-3); }
.row { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 12px 0; border-top: 1px solid var(--border); }
.row.stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.lbl { display: grid; gap: 1px; min-width: 0; } .lbl b { font-size: 13.5px; font-weight: 620; } .lbl span { font-size: 12px; color: var(--text-3); }
.seg { display: inline-flex; padding: 3px; border-radius: var(--r-md); background: var(--surface-2); border: 1px solid var(--border); flex: none; }
.seg button { display: flex; align-items: center; gap: 6px; border: 0; background: transparent; color: var(--text-3); height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; font-weight: 650; }
.seg button.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: #fff; box-shadow: var(--shadow-sm); }
.swatches { display: flex; gap: 10px; }
.swatch { width: 28px; height: 28px; border-radius: 50%; border: 0; background: var(--s); position: relative; transition: transform .2s var(--ease-spring); box-shadow: 0 4px 12px -3px var(--s); }
.swatch:hover { transform: scale(1.12); }
.swatch.on { outline: 2px solid var(--text); outline-offset: 3px; }
.pathrow { display: flex; gap: 8px; }
.cat { display: grid; grid-template-columns: 34px 1fr 1.4fr auto auto; gap: 8px; align-items: center; padding: 6px 0; border-top: 1px solid var(--border); }
.color { width: 34px; height: 32px; padding: 2px; border-radius: 9px; border: 1px solid var(--border-2); background: var(--surface-2); cursor: pointer; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; padding: 12px 0 4px; border-top: 1px solid var(--border); }
.unit { position: relative; } .unit span { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); font-size: 12px; color: var(--text-3); pointer-events: none; }
.unit .input { padding-right: 56px; }
.alt { margin-top: 8px; }
.alt .row { border-top: 1px solid var(--border); }
.alt .grid2 { border: 0; padding-top: 0; }
.keys { display: grid; grid-template-columns: auto 1fr; gap: 10px 16px; align-items: center; font-size: 13px; color: var(--text-2); padding-top: 6px; border-top: 1px solid var(--border); padding-top: 14px; }
.kbd.wide { justify-self: start; padding: 0 8px; }
.banner { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: var(--r-lg); color: var(--warn); background: color-mix(in srgb, var(--warn) 11%, transparent); border: 1px solid color-mix(in srgb, var(--warn) 35%, transparent); }
.banner div { display: grid; flex: 1; } .banner b { color: var(--text); font-size: 13.5px; } .banner span { font-size: 12.5px; color: var(--text-2); }
.savebar { position: fixed; left: 50%; bottom: 52px; transform: translateX(-50%); z-index: 70; display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 18px; border-radius: 999px; font-size: 13px; font-weight: 600; }
.save-enter-active, .save-leave-active { transition: all .35s var(--ease-spring); }
.save-enter-from, .save-leave-to { opacity: 0; transform: translate(-50%, 30px); }
@media (max-width: 1100px) { .settings { grid-template-columns: minmax(0, 1fr); } .toc { display: none; } }
@media (max-width: 640px) { .grid2 { grid-template-columns: 1fr; } .row { flex-wrap: wrap; } .cat { grid-template-columns: 34px 1fr auto auto; } .cat .mono { grid-column: 1 / -1; order: 5; } }
</style>
