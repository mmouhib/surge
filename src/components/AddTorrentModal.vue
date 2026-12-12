<template>
  <BaseModal :title="$t('header.add')" :subtitle="$t('add.subtitle')" width="660px" @close="ui.modals.add = false">
    <div class="form" @drop.prevent="onDrop" @dragover.prevent>
      <div class="src">
        <div class="ta">
          <Link2 :size="16" class="ic" />
          <textarea
            ref="area" v-model="text" class="textarea" rows="3" spellcheck="false"
            :placeholder="$t('add.placeholder')"
          />
        </div>
        <button class="drop" type="button" @click="fileInput.click()">
          <FileUp :size="20" />
          <span class="dropt">{{ $t('add.drop') }}</span>
        </button>
        <input ref="fileInput" type="file" accept=".torrent,application/x-bittorrent" multiple hidden @change="addFiles($event.target.files); $event.target.value = ''">
      </div>

      <div v-if="files.length || invalid.length" class="chips">
        <span v-for="(f, i) in files" :key="f.name + i" class="chip file"><FileUp :size="12" />{{ f.name }}<button aria-label="Remove" @click="removeFile(i)"><X :size="12" /></button></span>
        <span v-if="invalid.length" class="chip bad" :title="invalid.join('\n')"><TriangleAlert :size="12" />{{ $t('add.unrecognized', { n: invalid.length }) }}</span>
      </div>

      <!-- preview of a single source -->
      <Transition name="swap" mode="out-in">
        <div v-if="previewing" key="l" class="pv loading"><Loader :size="16" class="spin" />{{ $t('add.reading') }}</div>
        <div v-else-if="previewError" key="e" class="pv err"><TriangleAlert :size="16" />{{ previewError }}</div>
        <div v-else-if="preview" key="p" class="pv card">
          <div class="ph">
            <Magnet :size="18" class="mg" />
            <div class="pn">
              <b class="truncate" :title="preview.name">{{ preview.name }}</b>
              <span class="faint">
                <template v-if="preview.hasMetadata">{{ $t('add.files', { n: preview.files.length, size: bytes(preview.size) }) }}</template>
                <template v-else>{{ $t('add.magnetNote') }}</template>
                <template v-if="preview.private"> · {{ $t('add.private') }}</template>
              </span>
            </div>
          </div>
          <div v-if="preview.exists" class="dup"><TriangleAlert :size="14" />{{ $t('add.exists') }}</div>
          <div v-if="hasFileChoice" class="fl">
            <div class="fh">
              <button class="cb" :class="{ on: allOn, mixed: !allOn && selectedCount }" @click="toggleAll" />
              <span>{{ $t('add.selFiles', { n: selectedCount, total: preview.files.length, size: bytes(selectedSize) }) }}</span>
            </div>
            <div class="fscroll">
              <label v-for="(f, i) in preview.files" :key="i" class="fi" :class="{ off: !prio[i] }">
                <button class="cb" :class="{ on: prio[i] }" @click.prevent="prio[i] = prio[i] ? 0 : 1" />
                <span class="truncate" :title="f.path">{{ f.path }}</span>
                <em class="tabular">{{ bytes(f.length) }}</em>
              </label>
            </div>
          </div>
        </div>
      </Transition>

      <div class="opts">
        <label class="field span2">
          {{ $t('add.saveTo') }}
          <div class="pathrow">
            <input class="input mono" :value="savePath || defaultPath" readonly @click="picking = true">
            <button class="btn" type="button" @click="picking = true"><FolderOpen />{{ $t('common.browse') }}</button>
            <button v-if="savePath" class="btn btn-ghost btn-icon" :title="$t('add.useDefault')" @click="savePath = ''"><X /></button>
          </div>
        </label>
        <label class="field">
          {{ $t('common.category') }}
          <select v-model="category" class="select">
            <option value="">{{ $t('common.none') }}</option>
            <option v-for="c in engine.categories" :key="c.id" :value="c.id">{{ $cat(c) }}</option>
          </select>
        </label>
        <div class="switches">
          <label class="sw"><BaseSwitch v-model="paused" />{{ $t('add.paused') }}</label>
          <label class="sw"><BaseSwitch v-model="sequential" />{{ $t('add.sequential') }}</label>
        </div>
      </div>
    </div>

    <template #footer>
      <span class="hint" style="margin-inline-end: auto">{{ total ? $t('add.ready', { n: total }) : $t('add.nothing') }}</span>
      <button class="btn" @click="ui.modals.add = false">{{ $t('common.cancel') }}</button>
      <button class="btn btn-primary" :disabled="!total || busy || (preview?.exists && single)" @click="submit">
        <Loader v-if="busy" class="spin" /><Plus v-else :stroke-width="2.6" />{{ busy ? $t('add.adding') : total > 1 ? $t('add.addMany', { n: total }) : $t('header.add') }}
      </button>
    </template>

    <FolderPicker v-if="picking" :start="savePath || defaultPath" :title="$t('add.pickTitle')" @close="picking = false" @pick="p => { savePath = p; picking = false }" />
  </BaseModal>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { Link2, FileUp, FolderOpen, X, Plus, TriangleAlert, Loader, Magnet } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { api } from '../api'
import { bytes, isSourceLike } from '../utils/format'
import { t, errText } from '../i18n'
import BaseModal from './BaseModal.vue'
import BaseSwitch from './BaseSwitch.vue'
import FolderPicker from './FolderPicker.vue'

const ui = useUi()
const engine = useEngine()

const text = ref(ui.addPrefill.text || '')
const files = ref([...(ui.addPrefill.files || [])])
const category = ref('')
const savePath = ref('')
const paused = ref(false)
const sequential = ref(!!engine.settings?.sequentialByDefault)
const busy = ref(false)
const picking = ref(false)
const preview = ref(null)
const previewing = ref(false)
const previewError = ref('')
const prio = ref([])
const fileInput = ref(null)
const area = ref(null)

const lines = computed(() => text.value.split(/\s+/).map(s => s.trim()).filter(Boolean))
const validLines = computed(() => lines.value.filter(isSourceLike))
const invalid = computed(() => lines.value.filter(l => !isSourceLike(l)))
const total = computed(() => validLines.value.length + files.value.length)
const single = computed(() => total.value === 1)
const defaultPath = computed(() => {
  const c = engine.categories.find(x => x.id === category.value)
  return c?.path || engine.settings?.downloadPath || ''
})

let timer; let seq = 0
async function runPreview () {
  preview.value = null; previewError.value = ''
  if (!single.value) return
  const my = ++seq
  previewing.value = true
  try {
    const p = files.value.length ? await api.previewFile(files.value[0]) : await api.preview(validLines.value[0])
    if (my !== seq) return
    preview.value = p
    prio.value = p.files.map(() => 1)
  } catch (e) { if (my === seq) previewError.value = e.message } finally { if (my === seq) previewing.value = false }
}
watch([text, files], () => { clearTimeout(timer); timer = setTimeout(runPreview, 350) }, { deep: true, immediate: true })

const selectedCount = computed(() => prio.value.filter(Boolean).length)
const selectedSize = computed(() => (preview.value?.files || []).reduce((s, f, i) => s + (prio.value[i] ? f.length : 0), 0))
const allOn = computed(() => prio.value.length > 0 && prio.value.every(Boolean))
const toggleAll = () => { const v = allOn.value ? 0 : 1; prio.value = prio.value.map(() => v) }
const hasFileChoice = computed(() => preview.value?.files?.length > 1)

function addFiles (list) {
  const ok = [...list].filter(f => /\.torrent$/i.test(f.name))
  if (ok.length < list.length) ui.toast('error', t('add.onlyTorrent'))
  files.value = [...files.value, ...ok]
}
const removeFile = i => { files.value = files.value.filter((_, j) => j !== i) }

async function submit () {
  if (!total.value || busy.value) return
  busy.value = true
  const common = { path: savePath.value || undefined, category: category.value, paused: paused.value, sequential: sequential.value }
  const filePrio = single.value && hasFileChoice.value && !allOn.value ? [...prio.value] : undefined
  if (filePrio && !filePrio.some(Boolean)) { busy.value = false; return ui.toast('error', t('add.selectOne')) }
  const errors = []
  try {
    if (validLines.value.length) {
      try { await api.add({ sources: validLines.value, ...common, filePrio }) } catch (e) { (e.data?.errors || [e]).forEach(x => errors.push(errText(x))) }
    }
    for (const f of files.value) {
      try { await api.upload(f, { ...common, filePrio }) } catch (e) { errors.push(`${f.name}: ${errText(e)}`) }
    }
  } finally { busy.value = false }
  if (errors.length) errors.forEach(m => ui.toast('error', t('add.couldNot'), m))
  if (errors.length < total.value) ui.modals.add = false
}

const onPaste = e => {
  const fl = [...(e.clipboardData?.files || [])]
  if (fl.length) { e.preventDefault(); addFiles(fl) }
}
onMounted(() => { area.value?.focus(); window.addEventListener('paste', onPaste) })
onBeforeUnmount(() => window.removeEventListener('paste', onPaste))
const onDrop = e => { if (e.dataTransfer?.files?.length) { e.stopPropagation(); addFiles(e.dataTransfer.files) } }
</script>

<style scoped>
.form { display: grid; gap: 14px; }
.src { display: grid; gap: 10px; }
.ta { position: relative; }
.ta .ic { position: absolute; inset-inline-start: 12px; top: 13px; color: var(--text-3); pointer-events: none; }
.ta textarea { padding-inline-start: 36px; font-family: var(--mono); font-size: 12.5px; min-height: 84px; }
.drop { display: flex; align-items: center; justify-content: center; gap: 12px; height: 58px; border-radius: var(--r-md); border: 1.5px dashed var(--border-2); background: transparent; color: var(--text-2); transition: all .2s; font-size: 13px; }
.drop:hover { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); color: var(--text); }
.drop .dropt { font-weight: 600; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip.file { padding-inline-end: 4px; color: var(--text); }
.chip button { display: grid; place-items: center; border: 0; background: var(--surface-3); width: 16px; height: 16px; border-radius: 50%; color: var(--text-2); padding: 0; }
.chip button:hover { background: var(--err); color: #fff; }
.chip.bad { color: var(--warn); }
.pv { padding: 14px; font-size: 13px; }
.pv.loading, .pv.err { display: flex; align-items: center; gap: 10px; color: var(--text-3); padding: 14px; }
.pv.err { color: var(--err); }
.ph { display: flex; align-items: center; gap: 12px; }
.mg { color: var(--accent); flex: none; }
.pn { display: grid; min-width: 0; }
.pn b { font-size: 14px; }
.pn span { font-size: 12px; }
.dup { display: flex; gap: 7px; align-items: center; margin-top: 10px; padding: 8px 10px; border-radius: var(--r-sm); color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); font-size: 12.5px; }
.fl { margin-top: 12px; border-top: 1px solid var(--border); padding-top: 10px; }
.fh { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; font-size: 12px; color: var(--text-3); font-weight: 600; }
.fscroll { max-height: 190px; overflow: auto; display: grid; }
.fi { display: flex; align-items: center; gap: 10px; padding: 5px 4px; border-radius: 6px; font-size: 12.5px; cursor: pointer; }
.fi:hover { background: var(--surface-2); }
.fi.off { opacity: .5; }
.fi span { flex: 1; min-width: 0; } .fi em { font-style: normal; color: var(--text-3); font-size: 12px; }
.cb { width: 17px; height: 17px; padding: 0; flex: none; border-radius: 5px; border: 1.5px solid var(--border-2); background: transparent; position: relative; }
.cb.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); border-color: transparent; }
.cb.on::after { content: ''; position: absolute; left: 4.5px; top: 1.5px; width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
.cb.mixed { border-color: var(--accent); }
.cb.mixed::after { content: ''; position: absolute; left: 3px; top: 6px; width: 8px; border-top: 2px solid var(--accent); }
.opts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: end; }
.span2 { grid-column: 1 / -1; }
.pathrow { display: flex; gap: 8px; }
.pathrow .input { cursor: pointer; }
.switches { display: flex; gap: 18px; align-items: center; height: 38px; }
.sw { display: flex; align-items: center; gap: 9px; font-size: 13px; color: var(--text-2); font-weight: 550; cursor: pointer; }
.swap-enter-active, .swap-leave-active { transition: opacity .15s, transform .2s var(--ease); }
.swap-enter-from { opacity: 0; transform: translateY(6px); } .swap-leave-to { opacity: 0; }
@media (max-width: 560px) { .opts { grid-template-columns: 1fr; } }
</style>
