<template>
  <div class="ov">
    <div class="opts card">
      <label class="opt">
        <div><b>Sequential download</b><span>Fetch pieces in order — handy for streaming while it downloads</span></div>
        <BaseSwitch :model-value="t.sequential" @update:model-value="engine.toggleSequential(t)" />
      </label>
      <label class="opt">
        <div><b>Category</b><span>Organize and filter from the sidebar</span></div>
        <select class="select input-sm" :value="t.category" @change="engine.run(() => api.update(t.id, { category: $event.target.value }))">
          <option value="">None</option>
          <option v-for="c in engine.categories" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
    </div>

    <div v-if="d?.warning" class="warn">{{ d.warning }}</div>

    <section v-for="[title, items] in rows" :key="title">
      <h4>{{ title }}</h4>
      <dl>
        <template v-for="[k, v] in items" :key="k"><dt>{{ k }}</dt><dd class="tabular">{{ v }}</dd></template>
      </dl>
    </section>

    <section>
      <h4>Identity</h4>
      <div class="field">
        <span>Info hash</span>
        <code class="mono">{{ t.id }}</code>
        <button class="btn btn-ghost btn-icon btn-sm" @click="copy(t.id, 'hash')"><component :is="copied === 'hash' ? Check : Copy" /></button>
      </div>
      <div class="field">
        <span>Save path</span>
        <code class="mono">{{ t.path }}</code>
        <button class="btn btn-ghost btn-icon btn-sm" @click="copy(t.path, 'path')"><component :is="copied === 'path' ? Check : Copy" /></button>
      </div>
      <div class="field">
        <span>Magnet</span>
        <code class="mono">{{ d?.magnet || '—' }}</code>
        <button class="btn btn-ghost btn-icon btn-sm" :disabled="!d" @click="copy(d.magnet, 'magnet')"><component :is="copied === 'magnet' ? Check : Copy" /></button>
      </div>
      <div v-if="d?.comment" class="field"><span>Comment</span><code class="plain">{{ d.comment }}</code></div>
    </section>

    <section v-if="detail">
      <h4>Peer sources</h4>
      <div class="chips">
        <span class="chip" :class="{ off: !detail.sources.dht }"><Globe2 :size="13" />DHT</span>
        <span class="chip" :class="{ off: !detail.sources.pex }"><Radar :size="13" />PEX</span>
        <span class="chip" :class="{ off: !detail.sources.lsd }"><Wifi :size="13" />LSD</span>
        <span v-if="t.isPrivate" class="chip priv"><Shield :size="13" />Private torrent</span>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { Copy, Check, Shield, Globe2, Radar, Wifi } from 'lucide-vue-next'
import { ref } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { api } from '../../api'
import { bytes, dateTime, ago, ratioStr } from '../../utils/format'
import BaseSwitch from '../BaseSwitch.vue'

const props = defineProps({ t: Object, detail: Object })
const engine = useEngine()
const ui = useUi()
const d = computed(() => props.detail?.info)
const copied = ref('')

async function copy (text, key) {
  try { await navigator.clipboard.writeText(text); copied.value = key; setTimeout(() => { copied.value = '' }, 1400) } catch { ui.toast('error', 'Copy failed') }
}
const rows = computed(() => {
  const t = props.t; const i = d.value || {}
  return [
    ['Transfer', [
      ['Downloaded', bytes(t.downloaded)], ['Uploaded', bytes(t.uploaded)], ['Share ratio', ratioStr(t.ratio)],
      ['Connected peers', `${t.peers}${t.seeds ? ` (${t.seeds} seeds)` : ''}`],
      ['Swarm (from trackers)', t.swarmSeeds || t.swarmPeers ? `${t.swarmSeeds} seeds · ${t.swarmPeers} peers` : '—']
    ]],
    ['Details', [
      ['Total size', bytes(t.size)], ['Selected', bytes(t.selSize)],
      ['Pieces', i.numPieces ? `${i.numPieces.toLocaleString()} × ${bytes(i.pieceLength, 0)}` : '—'],
      ['Added', `${dateTime(t.addedAt)} (${ago(t.addedAt)})`],
      ['Completed', t.completedAt ? dateTime(t.completedAt) : '—'],
      ['Created', i.created ? `${dateTime(i.created)}${i.createdBy ? ' · ' + i.createdBy : ''}` : (i.createdBy || '—')]
    ]]
  ]
})
</script>

<style scoped>
.ov { display: grid; gap: 20px; }
.opts { padding: 4px 14px; }
.opt { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 11px 0; }
.opt + .opt { border-top: 1px solid var(--border); }
.opt div { display: grid; }
.opt b { font-size: 13.5px; font-weight: 620; }
.opt span { font-size: 12px; color: var(--text-3); }
.opt .select { width: 150px; }
h4 { margin: 0 0 8px; font-size: 11px; text-transform: uppercase; letter-spacing: .09em; color: var(--text-3); font-weight: 700; }
dl { display: grid; grid-template-columns: 170px 1fr; margin: 0; row-gap: 7px; font-size: 13px; }
dt { color: var(--text-3); } dd { margin: 0; font-weight: 560; }
.field { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 6px 0; font-size: 12.5px; }
.field > span { color: var(--text-3); }
code { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 6px 10px; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--r-sm); font-size: 12px; user-select: all; }
code.plain { font-family: var(--font); white-space: normal; user-select: text; }
.chips { display: flex; gap: 8px; flex-wrap: wrap; }
.chip.off { opacity: .4; text-decoration: line-through; }
.chip.priv { color: var(--warn); border-color: color-mix(in srgb, var(--warn) 40%, transparent); }
.warn { padding: 10px 12px; border-radius: var(--r-md); font-size: 12.5px; color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); border: 1px solid color-mix(in srgb, var(--warn) 30%, transparent); }
@media (max-width: 520px) { dl { grid-template-columns: 120px 1fr; } }
</style>
