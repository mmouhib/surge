<template>
  <article
    class="row" :class="[t.status, { selected, active, compact }]"
    :style="{ '--c': meta.color }" tabindex="0"
    @click="$emit('select', $event)" @contextmenu.prevent="$emit('menu', $event)" @keydown.enter="$emit('select', $event)"
  >
    <div class="lead">
      <ProgressRing :progress="t.progress" :status="t.status" :size="compact ? 34 : 46" :stroke="compact ? 3 : 4" />
      <button class="check" :class="{ on: selected }" :aria-label="selected ? $t('row.deselect') : $t('row.select')" @click.stop="$emit('toggle', $event)"><Check :size="15" :stroke-width="3" /></button>
    </div>

    <div class="main">
      <div class="l1">
        <h3 class="name" :title="t.name">{{ t.name }}</h3>
        <span v-if="category" class="chip cat" :style="{ '--k': category.color }"><i class="dot" />{{ $cat(category) }}</span>
        <span v-if="t.forced" class="flag" :title="$t('row.forced')"><Zap :size="12" /></span>
        <span v-if="t.sequential" class="flag" :title="$t('row.sequential')"><ListOrdered :size="12" /></span>
      </div>
      <div v-if="!compact" class="l2">
        <span class="status">{{ statusLabel(t.status) }}<template v-if="t.status === 'queued'"> · {{ $t('row.queuePos', { n: t.queuePos + 1 }) }}</template></span>
        <template v-if="t.hasMetadata">
          <span class="dotsep" />
          <span class="tabular">{{ t.progress >= 1 ? bytes(total) : $t('row.of', { done: bytes(t.done), total: bytes(total) }) }}</span>
        </template>
        <template v-if="showEta"><span class="dotsep" /><span class="tabular eta"><Clock :size="12" />{{ eta(t.eta) }}</span></template>
        <template v-if="running && t.hasMetadata">
          <span class="dotsep" />
          <span class="tabular" :title="$t('row.peersTitle')"><Users :size="12" />{{ $t('row.peers', { n: t.peers }) }}<template v-if="t.seeds"> · {{ $t('row.seeds', { n: t.seeds }) }}</template></span>
        </template>
        <template v-if="t.uploaded > 0 || t.status === 'seeding'"><span class="dotsep" /><span class="tabular" :title="$t('row.ratioTitle')"><Repeat2 :size="12" />{{ ratioStr(t.ratio) }}</span></template>
        <span v-if="t.error" class="err">{{ t.error }}</span>
      </div>
      <div class="bar" :class="{ live: t.status === 'downloading' }"><i :style="{ width: pct(t.progress, 2) }" /></div>
    </div>

    <div class="pct tabular">{{ pct(t.progress) }}</div>

    <div class="speeds tabular">
      <span class="d" :class="{ idle: !t.downSpeed }"><ArrowDown :size="13" />{{ speed(t.downSpeed) }}</span>
      <span class="u" :class="{ idle: !t.upSpeed }"><ArrowUp :size="13" />{{ speed(t.upSpeed) }}</span>
    </div>

    <div class="actions" @click.stop>
      <button v-if="running" class="btn btn-ghost btn-icon btn-sm" :title="$t('common.pause')" @click="$emit('pause')"><Pause /></button>
      <button v-else class="btn btn-ghost btn-icon btn-sm" :title="$t('common.resume')" @click="$emit('resume')"><Play /></button>
      <button class="btn btn-ghost btn-icon btn-sm hide-m" :title="$t('common.openFolder')" @click="$emit('folder')"><FolderOpen /></button>
      <button class="btn btn-ghost btn-icon btn-sm" :title="$t('common.more')" @click="$emit('menu', $event)"><Ellipsis /></button>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { Check, Pause, Play, FolderOpen, Ellipsis, ArrowDown, ArrowUp, Users, Repeat2, Zap, ListOrdered, Clock } from 'lucide-vue-next'
import { STATUS, statusLabel } from '../utils/icons'
import { bytes, speed, eta, pct, ratioStr } from '../utils/format'
import ProgressRing from './ProgressRing.vue'

const props = defineProps({ t: Object, selected: Boolean, active: Boolean, category: Object, compact: Boolean })
defineEmits(['select', 'toggle', 'menu', 'pause', 'resume', 'folder'])

const meta = computed(() => STATUS[props.t.status] || STATUS.paused)
const running = computed(() => !['paused', 'completed', 'error', 'queued'].includes(props.t.status))
const total = computed(() => props.t.selSize || props.t.size)
const showEta = computed(() => props.t.status === 'downloading' && props.t.eta != null)
</script>

<style scoped>
.row {
  position: relative; display: grid; align-items: center; gap: 16px;
  grid-template-columns: 46px minmax(0, 1fr) 54px 118px 112px;
  padding: 14px; padding-inline-start: 16px;
  border: 1px solid var(--border); border-radius: var(--r-lg);
  background: var(--surface); backdrop-filter: blur(10px);
  cursor: pointer; outline: none;
  transition: background .15s, border-color .2s, transform .2s var(--ease), box-shadow .2s;
  animation: pop-in .35s var(--ease) both;
}
.row:hover { background: var(--surface-2); border-color: var(--border-2); }
.row.selected { background: color-mix(in srgb, var(--accent) 10%, var(--surface)); border-color: color-mix(in srgb, var(--accent) 45%, transparent); }
.row.active { box-shadow: 0 0 0 1px var(--accent), 0 14px 34px -16px var(--accent); border-color: var(--accent); }
.row:focus-visible { border-color: var(--accent); }
.compact { padding: 8px 12px; gap: 12px; grid-template-columns: 34px minmax(0, 1fr) 54px 118px 112px; border-radius: var(--r-md); }

.lead { position: relative; width: 100%; display: grid; place-items: center; }
.check {
  position: absolute; inset: 0; margin: auto; width: 24px; height: 24px; border-radius: 8px;
  display: grid; place-items: center; padding: 0; color: transparent;
  border: 1.5px solid var(--border-2); background: var(--bg-2);
  opacity: 0; transform: scale(.7); transition: all .18s var(--ease-spring);
}
.row:hover .check, .row.selected .check { opacity: 1; transform: none; }
.row:hover .lead :deep(.ring), .row.selected .lead :deep(.ring) { opacity: 0; }
.lead :deep(.ring) { transition: opacity .15s; }
.check.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); border-color: transparent; color: #fff; }

.main { min-width: 0; display: grid; gap: 5px; }
.l1 { display: flex; align-items: center; gap: 9px; min-width: 0; }
.name { margin: 0; font-size: 14.5px; font-weight: 620; letter-spacing: -.012em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.compact .name { font-size: 13.5px; }
.cat { height: 20px; font-size: 11px; padding: 0 8px; color: var(--k); background: color-mix(in srgb, var(--k) 14%, transparent); border-color: color-mix(in srgb, var(--k) 30%, transparent); flex: none; }
.flag { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; color: var(--warn); background: color-mix(in srgb, var(--warn) 14%, transparent); flex: none; }
.l2 { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12.5px; color: var(--text-3); min-width: 0; }
.l2 span { display: inline-flex; align-items: center; gap: 4px; }
.status { color: var(--c); font-weight: 650; }
.dotsep { width: 3px; height: 3px; border-radius: 50%; background: var(--text-3); opacity: .6; }
.err { color: var(--err); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.bar { position: relative; height: 6px; border-radius: 99px; background: var(--track); overflow: hidden; }
.compact .bar { height: 4px; }
.bar i { position: absolute; inset-block: 0; inset-inline-start: 0; border-radius: 99px; background: linear-gradient(90deg, color-mix(in srgb, var(--c) 70%, #000), var(--c)); transition: width .8s var(--ease); min-width: 0; }
.bar.live i::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(115deg, transparent 0 8px, rgba(255, 255, 255, .22) 8px 16px); background-size: 40px 100%; animation: shimmer 1s linear infinite; }
:root[dir='rtl'] .bar i { transform: scaleX(-1); } /* keep the bright end on the leading edge */
.seeding .bar i, .completed .bar i { background: linear-gradient(90deg, color-mix(in srgb, var(--ok) 60%, #000), var(--ok)); }

.pct { font-size: 14px; font-weight: 700; text-align: end; letter-spacing: -.02em; }
.speeds { display: grid; gap: 3px; font-size: 12.5px; font-weight: 600; }
.speeds span { display: flex; align-items: center; gap: 5px; }
.d { color: var(--down); } .u { color: var(--up); }
.idle { color: var(--text-3); font-weight: 500; }
.actions { display: flex; justify-content: flex-end; gap: 2px; opacity: .55; transition: opacity .15s; }
.row:hover .actions, .row.selected .actions, .row:focus-within .actions { opacity: 1; }

@container (max-width: 820px) {
  .row { grid-template-columns: 46px minmax(0, 1fr) 108px 96px; }
  .compact { grid-template-columns: 34px minmax(0, 1fr) 108px 96px; }
  .pct { display: none; }
}
@container (max-width: 640px) {
  .row, .compact { gap: 12px; }
  .row { grid-template-columns: 46px minmax(0, 1fr) 104px; }
  .compact { grid-template-columns: 34px minmax(0, 1fr) 104px; }
  .actions { position: absolute; top: 8px; inset-inline-end: 8px; opacity: 0; padding: 2px; border-radius: var(--r-md); background: var(--glass); border: 1px solid var(--border-2); backdrop-filter: blur(10px); }
  .row:hover .actions, .row:focus-within .actions { opacity: 1; }
}
@container (max-width: 440px) {
  .row, .compact { grid-template-columns: 40px minmax(0, 1fr); }
  .speeds { display: none; }
  .hide-m { display: none; }
}
</style>
