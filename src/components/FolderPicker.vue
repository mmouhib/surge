<template>
  <BaseModal :title="title || $t('picker.title')" width="760px" @close="emit('close')">
    <div class="picker">
      <aside>
        <button v-for="p in data?.places || []" :key="p.path" @click="load(p.path)"><component :is="placeIcon(p.name)" :size="15" />{{ placeName(p.name) }}</button>
        <div v-if="data?.drives?.length" class="lbl">{{ $t('picker.drives') }}</div>
        <button v-for="d in data?.drives || []" :key="d" @click="load(d)"><HardDrive :size="15" />{{ d }}</button>
      </aside>
      <section>
        <div class="path">
          <button class="btn btn-sm btn-icon" :disabled="!data?.parent" :title="$t('picker.up')" @click="load(data.parent)"><ArrowUp /></button>
          <input v-model="pathInput" class="input input-sm mono" spellcheck="false" @keydown.enter="load(pathInput)">
          <button class="btn btn-sm btn-icon" :title="$t('picker.reload')" @click="load(pathInput)"><RefreshCw :class="{ spin: loading }" /></button>
          <button class="btn btn-sm btn-icon" :title="$t('picker.newFolder')" @click="creating = !creating"><FolderPlus /></button>
          <button class="btn btn-sm" :class="{ active: showHidden }" :title="$t('picker.hiddenTitle')" @click="showHidden = !showHidden"><Eye />{{ $t('picker.hidden') }}</button>
        </div>
        <div v-if="crumbs.length" class="crumbs">
          <template v-for="(c, i) in crumbs" :key="c.path"><span v-if="i" class="sep">›</span><button @click="load(c.path)">{{ c.name }}</button></template>
        </div>
        <form v-if="creating" class="mk" @submit.prevent="mkdir">
          <input v-model="newName" class="input input-sm" :placeholder="$t('picker.newFolderName')" autofocus>
          <button class="btn btn-sm btn-primary" type="submit">{{ $t('picker.create') }}</button>
        </form>
        <div v-if="error" class="err">{{ error }}</div>
        <div class="list">
          <button v-for="e in entries" :key="e.name" class="ent" :class="{ sel: picked && picked.endsWith(e.name) && !e.dir }" @click="open(e)" @dblclick="!e.dir && emit('pick', join(data.path, e.name))">
            <component :is="iconFor(e)" :size="17" :class="{ dir: e.dir }" />
            <span class="n truncate">{{ e.name }}</span>
            <span v-if="!e.dir && e.size != null" class="s tabular">{{ bytes(e.size) }}</span>
            <Check v-if="picked && picked.endsWith(e.name) && !e.dir" :size="15" class="ck" />
          </button>
          <div v-if="data && !entries.length" class="empty">{{ data.entries.length ? $t('picker.onlyHidden') : $t('picker.empty') }}</div>
        </div>
      </section>
    </div>
    <template #footer>
      <span class="sel-path mono truncate" :title="target">{{ target }}</span>
      <button class="btn" @click="emit('close')">{{ $t('common.cancel') }}</button>
      <button class="btn btn-primary" :disabled="!target" @click="emit('pick', target)">{{ picked ? $t('picker.selectFile') : $t('picker.selectFolder') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { Eye, Folder, File, ArrowUp, FolderPlus, HardDrive, House, Download as DownloadIcon, FileText, Film, Music, Check, RefreshCw } from 'lucide-vue-next'
import { api } from '../api'
import { bytes } from '../utils/format'
import { t, errText } from '../i18n'
import BaseModal from './BaseModal.vue'

const props = defineProps({
  start: String,
  mode: { type: String, default: 'folder' }, // folder | any
  title: { type: String, default: '' }
})
const emit = defineEmits(['pick', 'close'])

const data = ref(null)
const loading = ref(false)
const error = ref('')
const pathInput = ref('')
const picked = ref(null)
const showHidden = ref(false)
const creating = ref(false)
const newName = ref('')

async function load (p) {
  loading.value = true; error.value = ''; picked.value = null
  try {
    data.value = await api.fs(p, props.mode === 'any')
    pathInput.value = data.value.path
  } catch (e) { error.value = errText(e) } finally { loading.value = false }
}
onMounted(() => load(props.start))

const join = (dir, name) => (dir.endsWith(data.value.sep) ? dir + name : dir + data.value.sep + name)
const crumbs = computed(() => {
  if (!data.value) return []
  const sep = data.value.sep
  const parts = data.value.path.split(sep).filter(Boolean)
  const out = []
  let acc = sep === '\\' ? '' : '/'
  parts.forEach((p, i) => {
    acc = i === 0 && sep === '\\' ? p + '\\' : join(acc || sep, p)
    out.push({ name: p, path: acc })
  })
  return out
})
const entries = computed(() => (data.value?.entries || []).filter(e => showHidden.value || !e.name.startsWith('.')))
const target = computed(() => picked.value || data.value?.path)
const iconFor = e => (e.dir ? Folder : /\.(mp4|mkv|avi|mov|webm)$/i.test(e.name) ? Film : /\.(mp3|flac|wav|m4a)$/i.test(e.name) ? Music : /\.(txt|pdf|md|docx?)$/i.test(e.name) ? FileText : File)

function open (e) {
  if (e.dir) load(join(data.value.path, e.name))
  else picked.value = join(data.value.path, e.name)
}
async function mkdir () {
  if (!newName.value.trim()) return
  try {
    const p = join(data.value.path, newName.value.trim())
    await api.mkdir(p)
    creating.value = false; newName.value = ''
    load(p)
  } catch (e) { error.value = errText(e) }
}
const PLACE_KEYS = { Home: 'places.home', Downloads: 'places.downloads', Documents: 'places.documents', Desktop: 'places.desktop', Videos: 'places.videos', Music: 'places.music', 'Surge folder': 'places.surge' }
const placeName = n => (PLACE_KEYS[n] ? t(PLACE_KEYS[n]) : n)
const placeIcon = n => (n === 'Home' ? House : n === 'Downloads' ? DownloadIcon : Folder)
</script>

<style scoped>
.picker { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 16px; height: min(52vh, 440px); }
aside { display: flex; flex-direction: column; gap: 2px; overflow: auto; padding-inline-end: 6px; border-inline-end: 1px solid var(--border); }
aside button { display: flex; align-items: center; gap: 9px; padding: 7px 9px; border: 0; border-radius: var(--r-sm); background: none; color: var(--text-2); font-size: 13px; text-align: start; font-weight: 550; }
aside button:hover { background: var(--surface-3); color: var(--text); }
.lbl { margin: 12px 9px 4px; font-size: 10.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--text-3); font-weight: 700; }
section { display: flex; flex-direction: column; min-width: 0; min-height: 0; gap: 8px; }
.path { display: flex; gap: 6px; }
.crumbs { display: flex; align-items: center; flex-wrap: wrap; font-size: 12px; gap: 2px; }
.crumbs button { border: 0; background: none; color: var(--text-2); padding: 2px 5px; border-radius: 5px; font-weight: 550; }
.crumbs button:hover { background: var(--surface-3); color: var(--accent); }
.sep { color: var(--text-3); }
.mk { display: flex; gap: 6px; }
.err { color: var(--err); font-size: 12.5px; }
.list { flex: 1; min-height: 0; overflow: auto; border: 1px solid var(--border); border-radius: var(--r-md); padding: 4px; background: var(--surface); }
.ent { display: flex; width: 100%; align-items: center; gap: 10px; padding: 7px 10px; border: 0; background: none; border-radius: var(--r-sm); text-align: start; font-size: 13px; }
.ent:hover { background: var(--surface-3); }
.ent.sel { background: color-mix(in srgb, var(--accent) 18%, transparent); }
.ent svg { color: var(--text-3); flex: none; } .ent svg.dir { color: var(--accent); }
.n { flex: 1; min-width: 0; } .s { color: var(--text-3); font-size: 12px; } .ck { color: var(--accent) !important; }
.empty { padding: 30px; text-align: center; color: var(--text-3); font-size: 13px; }
.sel-path { margin-inline-end: auto; direction: ltr; text-align: end; font-size: 12px; color: var(--text-3); max-width: 55%; }
@media (max-width: 640px) { .picker { grid-template-columns: 1fr; height: 60vh; } aside { display: none; } }
</style>
