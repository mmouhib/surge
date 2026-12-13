<template>
  <div class="ov">
    <div class="opts card">
      <label class="opt">
        <div><b>{{ $t('row.sequential') }}</b><span>{{ $t('ov.sequentialHint') }}</span></div>
        <BaseSwitch :model-value="t.sequential" @update:model-value="engine.toggleSequential(t)" />
      </label>
      <label class="opt">
        <div><b>{{ $t('common.category') }}</b><span>{{ $t('ov.categoryHint') }}</span></div>
        <select class="select input-sm" :value="t.category" @change="engine.run(() => api.update(t.id, { category: $event.target.value }))">
          <option value="">{{ $t('common.none') }}</option>
          <option v-for="c in engine.categories" :key="c.id" :value="c.id">{{ $cat(c) }}</option>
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
      <h4>{{ $t('ov.identity') }}</h4>
      <div class="field">
        <span>{{ $t('ov.hash') }}</span>
        <code class="mono">{{ t.id }}</code>
        <button class="btn btn-ghost btn-icon btn-sm" @click="copy(t.id, 'hash')"><component :is="copied === 'hash' ? Check : Copy" /></button>
      </div>
      <div class="field">
        <span>{{ $t('ov.savePath') }}</span>
        <code class="mono">{{ t.path }}</code>
        <button class="btn btn-ghost btn-icon btn-sm" @click="copy(t.path, 'path')"><component :is="copied === 'path' ? Check : Copy" /></button>
      </div>
      <div class="field">
        <span>{{ $t('ov.magnet') }}</span>
        <code class="mono">{{ d?.magnet || '—' }}</code>
        <button class="btn btn-ghost btn-icon btn-sm" :disabled="!d" @click="copy(d.magnet, 'magnet')"><component :is="copied === 'magnet' ? Check : Copy" /></button>
      </div>
      <div v-if="d?.comment" class="field"><span>{{ $t('ov.comment') }}</span><code class="plain">{{ d.comment }}</code></div>
    </section>

    <section v-if="detail">
      <h4>{{ $t('ov.sources') }}</h4>
      <div class="chips">
        <span class="chip" :class="{ off: !detail.sources.dht }"><Globe2 :size="13" />DHT</span>
        <span class="chip" :class="{ off: !detail.sources.pex }"><Radar :size="13" />PEX</span>
        <span class="chip" :class="{ off: !detail.sources.lsd }"><Wifi :size="13" />LSD</span>
        <span v-if="t.isPrivate" class="chip priv"><Shield :size="13" />{{ $t('ov.private') }}</span>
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
import { t as tr } from '../../i18n'
import { bytes, dateTime, ago, ratioStr } from '../../utils/format'
import BaseSwitch from '../BaseSwitch.vue'

const props = defineProps({ t: Object, detail: Object })
const engine = useEngine()
const ui = useUi()
const d = computed(() => props.detail?.info)
const copied = ref('')

async function copy (text, key) {
  try { await navigator.clipboard.writeText(text); copied.value = key; setTimeout(() => { copied.value = '' }, 1400) } catch { ui.toast('error', tr('ov.copyFailed')) }
}
const rows = computed(() => {
  const t = props.t; const i = d.value || {}
  return [
    [tr('ov.transfer'), [
      [tr('band.downloaded'), bytes(t.downloaded)], [tr('band.uploaded'), bytes(t.uploaded)], [tr('ov.shareRatio'), ratioStr(t.ratio)],
      [tr('ov.connected'), `${t.peers}${t.seeds ? ` (${tr('row.seeds', { n: t.seeds })})` : ''}`],
      [tr('ov.swarm'), t.swarmSeeds || t.swarmPeers ? `${tr('row.seeds', { n: t.swarmSeeds })} · ${tr('row.peers', { n: t.swarmPeers })}` : '—']
    ]],
    [tr('ov.details'), [
      [tr('ov.totalSize'), bytes(t.size)], [tr('ov.selected'), bytes(t.selSize)],
      [tr('ov.pieces'), i.numPieces ? `${i.numPieces.toLocaleString()} × ${bytes(i.pieceLength, 0)}` : '—'],
      [tr('set.pieceStrategy'), i.strategy ? tr(i.strategy === 'sequential' ? 'set.strategySequential' : 'set.strategyRarest') + (i.strategyAuto && i.numPieces ? ` · ${tr('ov.strategyAutoNote', { n: i.numPieces })}` : '') : '—'],
      [tr('ov.added'), `${dateTime(t.addedAt)} (${ago(t.addedAt)})`],
      [tr('ov.completed'), t.completedAt ? dateTime(t.completedAt) : '—'],
      [tr('ov.created'), i.created ? `${dateTime(i.created)}${i.createdBy ? ' · ' + i.createdBy : ''}` : (i.createdBy || '—')]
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
