<template>
  <div class="files">
    <div v-if="!detail" class="state">{{ $t('files.loading') }}</div>
    <div v-else-if="!files.length" class="state">{{ $t('files.waiting') }}</div>
    <template v-else>
      <div class="top">
        <label class="find"><Search :size="14" /><input v-model="filter" :placeholder="$t('files.filter')" /></label>
        <button class="btn btn-sm" @click="setAll(1)">{{ $t('list.selectAll') }}</button>
        <button class="btn btn-sm" @click="setAll(0)">{{ $t('common.none') }}</button>
      </div>
      <div class="sum">{{ $t('files.summary', { n: summary.n, total: summary.total, size: bytes(summary.size) }) }}</div>

      <div class="tree">
        <div v-for="r in rows" :key="r.key" class="fr" :class="[r.type, { skipped: r.type === 'file' && r.f.priority === 0 }]" :style="{ '--d': r.depth }">
          <template v-if="r.type === 'dir'">
            <button class="chev" :class="{ open: r.open }" @click="toggle(r.node.path)"><ChevronRight :size="15" /></button>
            <button class="cb" :class="{ on: dirState(r.node.agg ? r.node : r.node) !== 0, mixed: dirState(r.node) === 'mixed' }" @click="toggleDir(r.node)" />
            <component :is="r.open ? FolderOpen : Folder" :size="17" class="fi dir-i" />
            <span class="nm" :title="r.node.name" @click="toggle(r.node.path)">{{ r.node.name }}</span>
            <span class="sz tabular">{{ bytes(r.node.agg.length) }}</span>
            <div class="pb"><i :style="{ width: pct(r.node.agg.length ? r.node.agg.downloaded / r.node.agg.length : 1, 1) }" /></div>
            <span class="pc tabular">{{ pct(r.node.agg.length ? r.node.agg.downloaded / r.node.agg.length : 1) }}</span>
            <span class="pr" />
          </template>
          <template v-else>
            <span class="chev ph" />
            <button class="cb" :class="{ on: r.f.priority !== 0 }" @click="toggleFile(r.f)" />
            <component :is="FILE_ICONS[fileKind(r.f.name)]" :size="16" class="fi" />
            <span class="nm" :title="r.f.path">{{ r.f.base }}</span>
            <span class="sz tabular">{{ bytes(r.f.length) }}</span>
            <div class="pb" :class="{ done: r.f.progress >= 1 }"><i :style="{ width: pct(r.f.progress, 1) }" /></div>
            <span class="pc tabular">{{ pct(r.f.progress) }}</span>
            <span class="pr">
              <select class="prio" :class="'p' + r.f.priority" :value="r.f.priority" @change="setPrio([r.f.index], Number($event.target.value))">
                <option :value="0">{{ $t('prio.skip') }}</option><option :value="1">{{ $t('prio.normal') }}</option><option :value="2">{{ $t('prio.high') }}</option>
              </select>
              <button v-if="canStream(r.f)" class="mini" :title="$t('files.play')" @click="play(r.f)"><Play :size="13" fill="currentColor" /></button>
              <a v-if="r.f.progress >= 1" class="mini" :title="$t('files.download')" :href="api.streamUrl(t.id, r.f.index, true)" download><Download :size="13" /></a>
            </span>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { ChevronRight, Folder, FolderOpen, Play, Download, Search } from 'lucide-vue-next'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { api } from '../../api'
import { bytes, pct, fileKind, isPlayable } from '../../utils/format'
import { FILE_ICONS } from '../../utils/icons'

const props = defineProps({ t: Object, detail: Object })
const engine = useEngine()
const ui = useUi()

const collapsed = ref(new Set())
const filter = ref('')
const override = ref({})

const files = computed(() => (props.detail?.files || []).map(f => ({ ...f, priority: override.value[f.index] ?? f.priority })))

function build (list) {
  const root = { name: '', path: '', dirs: new Map(), files: [] }
  for (const f of list) {
    const parts = f.path.split(/[\\/]/)
    let n = root
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts.slice(0, i + 1).join('/')
      if (!n.dirs.has(parts[i])) n.dirs.set(parts[i], { name: parts[i], path: p, dirs: new Map(), files: [] })
      n = n.dirs.get(parts[i])
    }
    n.files.push({ ...f, base: parts[parts.length - 1] })
  }
  return root
}

function aggregate (n) {
  let length = 0; let downloaded = 0; const idx = []; const prios = new Set()
  for (const f of n.files) { length += f.length; downloaded += f.downloaded; idx.push(f.index); prios.add(f.priority) }
  for (const d of n.dirs.values()) {
    const a = aggregate(d)
    length += a.length; downloaded += a.downloaded; idx.push(...a.idx); a.prios.forEach(p => prios.add(p))
  }
  n.agg = { length, downloaded, idx, prios }
  return n.agg
}

const rows = computed(() => {
  const q = filter.value.trim().toLowerCase()
  const list = q ? files.value.filter(f => f.path.toLowerCase().includes(q)) : files.value
  const root = build(list)
  aggregate(root)
  const out = []
  const walk = (n, depth) => {
    const dirs = [...n.dirs.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    for (const d of dirs) {
      const open = q ? true : !collapsed.value.has(d.path)
      out.push({ type: 'dir', key: 'd:' + d.path, depth, node: d, open })
      if (open) walk(d, depth + 1)
    }
    const fs = [...n.files].sort((a, b) => a.base.localeCompare(b.base, undefined, { numeric: true }))
    for (const f of fs) out.push({ type: 'file', key: 'f:' + f.index, depth, f })
  }
  walk(root, 0)
  return out
})

const summary = computed(() => {
  const sel = files.value.filter(f => f.priority > 0)
  return { n: sel.length, total: files.value.length, size: sel.reduce((s, f) => s + f.length, 0) }
})

const toggle = key => {
  const s = new Set(collapsed.value)
  s.has(key) ? s.delete(key) : s.add(key)
  collapsed.value = s
}

async function setPrio (indexes, prio) {
  const map = {}
  for (const i of indexes) map[i] = prio
  override.value = { ...override.value, ...map }
  await engine.setFilePriorities(props.t.id, map)
  setTimeout(() => { override.value = {} }, 1300)
}
const dirState = n => (n.agg.prios.size === 1 ? [...n.agg.prios][0] : 'mixed')
const toggleDir = n => setPrio(n.agg.idx, dirState(n) === 0 ? 1 : 0)
const toggleFile = f => setPrio([f.index], f.priority === 0 ? 1 : 0)
const setAll = p => setPrio(files.value.map(f => f.index), p)

const canStream = f => isPlayable(f.name) && props.t.status !== 'paused' || (isPlayable(f.name) && f.progress >= 1)
const play = f => { ui.media = { id: props.t.id, idx: f.index, name: f.name, length: f.length } }
</script>

<style scoped>
.state { padding: 40px 10px; text-align: center; color: var(--text-3); font-size: 13px; }
.top { display: flex; gap: 8px; margin-bottom: 8px; }
.find { flex: 1; display: flex; align-items: center; gap: 8px; height: 32px; padding: 0 10px; border-radius: var(--r-sm); background: var(--surface-2); border: 1px solid var(--border); color: var(--text-3); }
.find:focus-within { border-color: var(--accent); }
.find input { flex: 1; min-width: 0; border: 0; background: none; outline: 0; font-size: 13px; color: var(--text); }
.sum { font-size: 12px; color: var(--text-3); margin-bottom: 8px; }
.tree { display: grid; }
.fr { display: grid; grid-template-columns: 18px 18px 18px minmax(0, 1fr) 64px 56px 40px 108px; align-items: center; gap: 8px; padding-block: 5px; padding-inline: calc(6px + var(--d) * 18px) 6px; border-radius: var(--r-sm); font-size: 13px; }
.fr:hover { background: var(--surface-2); }
.fr.skipped { opacity: .5; }
.chev { display: grid; place-items: center; width: 18px; height: 18px; padding: 0; border: 0; background: none; color: var(--text-3); transition: transform .15s; }
.chev.open { transform: rotate(90deg); }
:root[dir='rtl'] .chev svg { transform: scaleX(-1); }
:root[dir='rtl'] .chev.open { transform: rotate(-90deg); }
.cb { width: 17px; height: 17px; padding: 0; border-radius: 5px; border: 1.5px solid var(--border-2); background: transparent; position: relative; transition: all .15s; }
.cb.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); border-color: transparent; }
.cb.on::after { content: ''; position: absolute; left: 4.5px; top: 1.5px; width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
.cb.mixed::after { left: 3px; top: 6px; width: 9px; height: 0; border-width: 2px 0 0; transform: none; }
.fi { color: var(--text-3); } .dir-i { color: var(--accent); }
.nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; cursor: default; }
.dir .nm { font-weight: 620; cursor: pointer; }
.sz { color: var(--text-3); font-size: 12px; text-align: end; }
.pb { height: 5px; border-radius: 9px; background: var(--track); overflow: hidden; }
.pb i { display: block; height: 100%; border-radius: 9px; background: var(--down); transition: width .6s var(--ease); }
.pb.done i { background: var(--ok); }
.pc { font-size: 12px; color: var(--text-2); text-align: end; }
.pr { display: flex; align-items: center; gap: 4px; justify-content: flex-end; }
.prio { height: 24px; padding: 0 6px; font-size: 12px; font-weight: 600; border-radius: 7px; border: 1px solid var(--border); background: var(--surface-2); color: var(--text-2); cursor: pointer; width: 78px; }
.prio.p2 { color: var(--warn); border-color: color-mix(in srgb, var(--warn) 40%, transparent); }
.prio.p0 { color: var(--text-3); }
.prio option { background: #14161f; color: #eceef6; }
.mini { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 7px; border: 0; background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); padding: 0; }
.mini:hover { background: var(--accent); color: #fff; }
@media (max-width: 560px) { .fr { grid-template-columns: 18px 18px 18px minmax(0, 1fr) 56px; } .pb, .pc, .pr .prio { display: none; } .pr { grid-column: auto; } }
</style>
