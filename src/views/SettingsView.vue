<template>
  <div v-if="engine.loaded && form.categories" class="settings">
    <nav class="toc">
      <button v-for="s in sections" :key="s.id" @click="jump(s.id)"><component :is="s.i" :size="16" />{{ $t('set.sec.' + s.id) }}</button>
    </nav>

    <div class="col">
      <div v-if="engine.global.restartRequired" class="banner">
        <TriangleAlert :size="18" />
        <div><b>{{ $t('set.restartTitle') }}</b><span>{{ $t('set.restartText') }}</span></div>
        <button class="btn btn-sm" :disabled="restarting" @click="restart"><RefreshCw :class="{ spin: restarting }" />{{ $t('set.restartBtn') }}</button>
      </div>

      <section id="appearance" class="card sec">
        <header><Palette :size="18" /><div><h3>{{ $t('set.sec.appearance') }}</h3><p>{{ $t('set.appearanceHint') }}</p></div></header>
        <div class="row">
          <div class="lbl"><b>{{ $t('set.theme') }}</b><span>{{ $t('set.themeHint') }}</span></div>
          <div class="seg">
            <button v-for="[id, ic] in themes" :key="id" :class="{ on: ui.theme === id }" @click="ui.theme = id"><component :is="ic" :size="14" />{{ $t('theme.' + id) }}</button>
          </div>
        </div>
        <div class="row">
          <div class="lbl"><b>{{ $t('set.accent') }}</b><span>{{ $t('set.accentHint') }}</span></div>
          <div class="swatches">
            <button v-for="[id, c] in accents" :key="id" class="swatch" :class="{ on: ui.accent === id }" :style="{ '--s': c }" :aria-label="$t('accent.' + id)" :title="$t('accent.' + id)" @click="ui.accent = id" />
          </div>
        </div>
        <div class="row">
          <div class="lbl"><b>{{ $t('set.density') }}</b><span>{{ $t('set.densityHint') }}</span></div>
          <div class="seg">
            <button :class="{ on: ui.density === 'comfortable' }" @click="ui.density = 'comfortable'"><Rows3 :size="14" />{{ $t('set.comfortable') }}</button>
            <button :class="{ on: ui.density === 'compact' }" @click="ui.density = 'compact'"><Rows2 :size="14" />{{ $t('set.compact') }}</button>
          </div>
        </div>
        <div class="row">
          <div class="lbl"><b>{{ $t('set.overview') }}</b><span>{{ $t('set.overviewHint') }}</span></div>
          <BaseSwitch v-model="ui.showOverview" />
        </div>
        <div class="row">
          <div class="lbl"><b>{{ $t('set.notify') }}</b><span>{{ $t('set.notifyHint') }}</span></div>
          <BaseSwitch v-model="form.notifications" />
        </div>
      </section>

      <section id="language" class="card sec">
        <header><Languages :size="18" /><div><h3>{{ $t('set.sec.language') }}</h3><p>{{ $t('set.languageHint') }}</p></div></header>
        <div class="langs">
          <button v-for="l in LOCALES" :key="l.code" class="lang" :class="{ on: locale === l.code }" :dir="l.dir" :lang="l.tag.split('-u-')[0]" @click="setLocale(l.code)">
            <b>{{ l.name }}</b><span>{{ l.code.toUpperCase() }}</span>
          </button>
        </div>
      </section>

      <section id="downloads" class="card sec">
        <header><FolderDown :size="18" /><div><h3>{{ $t('set.sec.downloads') }}</h3><p>{{ $t('set.downloadsHint') }}</p></div></header>
        <div class="row stack">
          <div class="lbl"><b>{{ $t('set.dlFolder') }}</b><span>{{ $t('set.dlFolderHint') }}</span></div>
          <div class="pathrow"><input v-model="form.downloadPath" class="input mono" spellcheck="false"><button class="btn" @click="picking = 'download'"><FolderOpen />{{ $t('common.browse') }}</button></div>
        </div>
        <div class="row">
          <div class="lbl"><b>{{ $t('set.startPaused') }}</b><span>{{ $t('set.startPausedHint') }}</span></div>
          <BaseSwitch v-model="form.startPaused" />
        </div>
        <div class="row">
          <div class="lbl"><b>{{ $t('set.seqDefault') }}</b><span>{{ $t('set.seqDefaultHint') }}</span></div>
          <BaseSwitch v-model="form.sequentialByDefault" />
        </div>
        <div class="row">
          <div class="lbl"><b>{{ $t('set.pieceStrategy') }}</b><span>{{ $t('set.pieceStrategyHint') }}</span></div>
          <select v-model="form.pieceStrategy" class="select input-sm strat">
            <option value="auto">{{ $t('set.strategyAuto') }}</option>
            <option value="rarest">{{ $t('set.strategyRarest') }}</option>
            <option value="sequential">{{ $t('set.strategySequential') }}</option>
          </select>
        </div>
      </section>

      <section id="categories" class="card sec">
        <header><ListOrdered :size="18" /><div><h3>{{ $t('sidebar.categories') }}</h3><p>{{ $t('set.categoriesHint') }}</p></div>
          <button class="btn btn-sm" style="margin-inline-start: auto" @click="addCategory"><Plus />{{ $t('set.add') }}</button></header>
        <div v-for="(c, i) in form.categories" :key="i" class="cat">
          <input v-model="c.color" type="color" class="color" :aria-label="$t('set.color')">
          <input v-model="c.name" class="input input-sm" :placeholder="$t('create.name')">
          <input v-model="c.path" class="input input-sm mono" :placeholder="$t('set.catFolder')" spellcheck="false">
          <button class="btn btn-sm btn-icon" :title="$t('common.browse')" @click="picking = i"><FolderOpen /></button>
          <button class="btn btn-sm btn-icon btn-ghost" :title="$t('set.delete')" @click="removeCategory(i)"><Trash2 /></button>
        </div>
        <p v-if="!form.categories.length" class="hint">{{ $t('set.noCategories') }}</p>
      </section>

      <section id="speed" class="card sec">
        <header><Gauge :size="18" /><div><h3>{{ $t('set.sec.speed') }}</h3><p>{{ $t('set.speedHint') }}</p></div></header>
        <div class="grid2">
          <label class="field">{{ $t('set.downLimit') }}<div class="unit"><input v-model.number="form.downloadLimit" type="number" min="0" class="input"><span>KiB/s</span></div></label>
          <label class="field">{{ $t('set.upLimit') }}<div class="unit"><input v-model.number="form.uploadLimit" type="number" min="0" class="input"><span>KiB/s</span></div></label>
        </div>
        <div class="alt">
          <div class="row">
            <div class="lbl"><b>{{ $t('set.altTitle') }}</b><span>{{ $t('set.altHint') }}</span></div>
            <BaseSwitch v-model="form.altSpeedActive" />
          </div>
          <div class="grid2">
            <label class="field">{{ $t('set.altDown') }}<div class="unit"><input v-model.number="form.altDownloadLimit" type="number" min="0" class="input"><span>KiB/s</span></div></label>
            <label class="field">{{ $t('set.altUp') }}<div class="unit"><input v-model.number="form.altUploadLimit" type="number" min="0" class="input"><span>KiB/s</span></div></label>
          </div>
        </div>
      </section>

      <section id="queue" class="card sec">
        <header><ListOrdered :size="18" /><div><h3>{{ $t('set.sec.queue') }}</h3><p>{{ $t('set.queueHint') }}</p></div></header>
        <div class="grid2">
          <label class="field">{{ $t('set.maxActive') }}<input v-model.number="form.maxActiveDownloads" type="number" min="0" class="input"><span class="hint">{{ $t('set.maxActiveHint') }}</span></label>
          <label class="field">{{ $t('set.stopRatio') }}<input v-model.number="form.seedRatioLimit" type="number" min="0" step="0.1" class="input"><span class="hint">{{ $t('set.stopRatioHint') }}</span></label>
        </div>
      </section>

      <section id="connection" class="card sec">
        <header><Network :size="18" /><div><h3>{{ $t('set.sec.connection') }}</h3><p>{{ $t('set.connectionHint') }}</p></div></header>
        <div class="grid2">
          <label class="field">{{ $t('bar.port') }}<input v-model.number="form.listenPort" type="number" min="0" max="65535" class="input"><span class="hint">{{ $t('set.portHint') }}</span></label>
          <label class="field">{{ $t('set.maxConns') }}<input v-model.number="form.maxConnsPerTorrent" type="number" min="5" class="input"></label>
        </div>
        <div class="row"><div class="lbl"><b>DHT</b><span>{{ $t('set.dhtHint') }}</span></div><BaseSwitch v-model="form.dht" /></div>
        <div class="row"><div class="lbl"><b>{{ $t('set.pex') }}</b><span>{{ $t('set.pexHint') }}</span></div><BaseSwitch v-model="form.pex" /></div>
        <div class="row"><div class="lbl"><b>{{ $t('set.lsd') }}</b><span>{{ $t('set.lsdHint') }}</span></div><BaseSwitch v-model="form.lsd" /></div>
        <div class="row"><div class="lbl"><b>UPnP / NAT-PMP</b><span>{{ $t('set.upnpHint') }}</span></div><BaseSwitch v-model="form.upnp" /></div>
        <div class="row"><div class="lbl"><b>{{ $t('set.utp') }}</b><span>{{ $t('set.utpHint') }}</span></div><BaseSwitch v-model="form.utp" /></div>
        <div class="row"><div class="lbl"><b>{{ $t('set.webSeeds') }}</b><span>{{ $t('set.webSeedsHint') }}</span></div><BaseSwitch v-model="form.webSeeds" /></div>
      </section>

      <section id="trackers" class="card sec">
        <header><Radio :size="18" /><div><h3>{{ $t('set.sec.trackers') }}</h3><p>{{ $t('set.trackersHint') }}</p></div>
          <button class="btn btn-sm" style="margin-inline-start: auto" @click="addPublic"><Plus />{{ $t('set.addPublic') }}</button></header>
        <textarea v-model="form.extraTrackersText" class="textarea mono" rows="5" spellcheck="false" placeholder="udp://tracker.example.org:1337/announce" style="font-size: 12px" />
      </section>

      <section id="shortcuts" class="card sec">
        <header><Keyboard :size="18" /><div><h3>{{ $t('set.sec.shortcuts') }}</h3></div></header>
        <div class="keys">
          <template v-for="[k, d] in shortcuts" :key="k"><span class="kbd wide">{{ k }}</span><span>{{ d }}</span></template>
        </div>
      </section>
    </div>

    <Transition name="save">
      <div v-if="dirty" class="savebar glass">
        <span>{{ $t('set.unsaved') }}</span>
        <button class="btn btn-sm" @click="load"><RotateCcw />{{ $t('set.discard') }}</button>
        <button class="btn btn-sm btn-primary" :disabled="saving" @click="save"><Save />{{ $t('set.save') }}</button>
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
import { Languages, Palette, FolderDown, Gauge, ListOrdered, Network, Radio, Keyboard, Sun, Moon, Monitor, FolderOpen, Plus, Trash2, Save, RotateCcw, RefreshCw, TriangleAlert, Rows3, Rows2 } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { api } from '../api'
import { t, LOCALES, locale, setLocale } from '../i18n'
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
  const r = await engine.run(() => api.saveSettings(payload()), t('set.saved'))
  saving.value = false
  if (r) { engine.settings = r.settings; load() }
}
async function restart () {
  restarting.value = true
  await engine.run(() => api.restartEngine(), t('toast.engineRestarted'))
  restarting.value = false
}

const addCategory = () => form.categories.push({ id: '', name: t('set.newCategory'), color: '#8b5cf6', path: '' })
const removeCategory = i => form.categories.splice(i, 1)
const addPublic = () => {
  const have = new Set((form.extraTrackersText || '').split(/\s+/).filter(Boolean))
  engine.publicTrackers.forEach(t => have.add(t))
  form.extraTrackersText = [...have].join('\n')
}

const accents = [['violet', '#8b5cf6'], ['blue', '#3b82f6'], ['emerald', '#10b981'], ['rose', '#f43f5e'], ['amber', '#f59e0b']]
const themes = [['dark', Moon], ['light', Sun], ['system', Monitor]]
const sections = [
  { id: 'appearance', i: Palette },
  { id: 'language', i: Languages },
  { id: 'downloads', i: FolderDown },
  { id: 'categories', i: ListOrdered },
  { id: 'speed', i: Gauge },
  { id: 'queue', i: ListOrdered },
  { id: 'connection', i: Network },
  { id: 'trackers', i: Radio },
  { id: 'shortcuts', i: Keyboard }
]
const jump = id => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
onMounted(() => { if (route.hash) nextTick(() => setTimeout(() => jump(route.hash.slice(1)), 250)) })

const shortcuts = computed(() => [
  ['Ctrl / ⌘ + K', t('header.palette')], ['Ctrl / ⌘ + O', t('header.add')], ['Ctrl / ⌘ + V', t('set.scPaste')],
  ['/', t('set.scSearch')], [t('set.scClickKeys'), t('set.scClick')], [t('set.scRightKey'), t('ctx.menu')],
  [t('key.delete'), t('set.scDelete')], ['Esc', t('set.scEsc')]
])
</script>

<style scoped>
.settings { display: grid; grid-template-columns: 200px minmax(0, 760px); gap: 28px; padding-top: 8px; align-items: start; justify-content: start; }
.toc { position: sticky; top: 8px; display: grid; gap: 2px; }
.toc button { display: flex; align-items: center; gap: 10px; padding: 8px 11px; border: 0; background: none; border-radius: var(--r-md); color: var(--text-2); font-weight: 560; font-size: 13.5px; text-align: start; }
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
.row select.strat { width: 210px; flex: none; }
.langs { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; padding: 12px 0 4px; border-top: 1px solid var(--border); }
.lang { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 14px; border-radius: var(--r-md); border: 1px solid var(--border); background: var(--surface-2); font-size: 14px; text-align: start; transition: all .15s; }
.lang b { font-weight: 620; }
.lang span { font-size: 11px; color: var(--text-3); font-weight: 700; letter-spacing: .06em; }
.lang:hover { border-color: var(--border-2); background: var(--surface-3); }
.lang.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
.swatch { width: 28px; height: 28px; border-radius: 50%; border: 0; background: var(--s); position: relative; transition: transform .2s var(--ease-spring); box-shadow: 0 4px 12px -3px var(--s); }
.swatch:hover { transform: scale(1.12); }
.swatch.on { outline: 2px solid var(--text); outline-offset: 3px; }
.pathrow { display: flex; gap: 8px; }
.cat { display: grid; grid-template-columns: 34px 1fr 1.4fr auto auto; gap: 8px; align-items: center; padding: 6px 0; border-top: 1px solid var(--border); }
.color { width: 34px; height: 32px; padding: 2px; border-radius: 9px; border: 1px solid var(--border-2); background: var(--surface-2); cursor: pointer; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; padding: 12px 0 4px; border-top: 1px solid var(--border); }
.unit { position: relative; } .unit span { position: absolute; inset-inline-end: 12px; top: 50%; transform: translateY(-50%); font-size: 12px; color: var(--text-3); pointer-events: none; }
.unit .input { padding-inline-end: 56px; }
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
