<template>
  <div>
    <div v-if="!detail" class="state">{{ $t('peers.loading') }}</div>
    <div v-else-if="!peers.length" class="state">
      <b>{{ $t('peers.none') }}</b>
      <span>{{ t.status === 'paused' || t.status === 'completed' ? $t('peers.stopped') : $t('peers.looking') }}</span>
    </div>
    <div v-else class="tbl">
      <div class="th"><span>{{ $t('peers.colPeer') }}</span><span>{{ $t('peers.colClient') }}</span><span>{{ $t('peers.colProgress') }}</span><span class="r">{{ $t('peers.colSpeed') }}</span><span class="r">{{ $t('peers.colData') }}</span></div>
      <div v-for="(p, i) in peers" :key="p.addr + i" class="tr">
        <span class="addr">
          <code class="mono">{{ p.addr }}</code>
          <span class="chip tag">{{ kind(p.type) }}<template v-if="dir(p.type)"> · {{ dir(p.type) }}</template></span>
        </span>
        <span class="cl truncate">{{ clientLabel(p.client) }}</span>
        <span class="pg"><i><u :style="{ width: pct(p.progress, 0) }" /></i><em class="tabular">{{ pct(p.progress, 0) }}</em></span>
        <span class="r sp tabular">
          <span :class="{ on: p.downSpeed > 0 }"><ArrowDown :size="11" />{{ speed(p.downSpeed) }}</span>
          <span :class="{ on: p.upSpeed > 0 }" class="u"><ArrowUp :size="11" />{{ speed(p.upSpeed) }}</span>
        </span>
        <span class="r tabular xf"><span>{{ bytes(p.downloaded) }}</span><span class="faint">{{ bytes(p.uploaded) }}</span></span>
      </div>
      <div class="legend faint">{{ $t('peers.legend', { n: peers.length }) }}</div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import { bytes, speed, pct } from '../../utils/format'
import { t as tr } from '../../i18n'

const props = defineProps({ t: Object, detail: Object })

const peers = computed(() => [...(props.detail?.peers || [])].sort((a, b) => (b.downSpeed + b.upSpeed) - (a.downSpeed + a.upSpeed) || b.progress - a.progress))
const kind = t => (/webrtc/i.test(t) ? 'WebRTC' : /web ?seed/i.test(t) ? 'Web seed' : /utp/i.test(t) ? 'µTP' : 'TCP')
const dir = t => (/incoming/i.test(t) ? tr('peers.in') : /outgoing/i.test(t) ? tr('peers.out') : '')
const clientLabel = c => (c === 'Web seed' ? tr('peers.webSeed') : c === 'Unknown' ? tr('peers.unknown') : c)
</script>

<style scoped>
.state { display: grid; gap: 4px; padding: 44px 10px; text-align: center; color: var(--text-3); font-size: 13px; }
.state b { color: var(--text); font-size: 14px; }
.tbl { display: grid; }
.th, .tr { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) 96px 104px 72px; gap: 12px; align-items: center; padding: 8px 8px; }
.th { font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: var(--text-3); font-weight: 700; border-bottom: 1px solid var(--border); }
.tr { font-size: 12.5px; border-radius: var(--r-sm); }
.tr:hover { background: var(--surface-2); }
.r { text-align: end; justify-self: end; }
.addr { display: flex; align-items: center; gap: 7px; min-width: 0; }
.addr code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tag { height: 18px; font-size: 10px; padding: 0 6px; flex: none; text-transform: uppercase; letter-spacing: .04em; }
.cl { color: var(--text-2); }
.pg { display: flex; align-items: center; gap: 7px; }
.pg i { flex: 1; height: 5px; border-radius: 9px; background: var(--track); overflow: hidden; }
.pg u { display: block; height: 100%; background: var(--accent); border-radius: 9px; }
.pg em { font-style: normal; font-size: 11.5px; color: var(--text-2); width: 32px; text-align: end; }
.sp { display: grid; gap: 1px; color: var(--text-3); }
.sp span { display: inline-flex; align-items: center; gap: 3px; justify-content: flex-end; }
.sp .on { color: var(--down); font-weight: 650; } .sp .u.on { color: var(--up); }
.xf { display: grid; font-size: 12px; }
.legend { margin-top: 12px; font-size: 11.5px; line-height: 1.6; }
.legend b { color: var(--text-2); }
@media (max-width: 640px) { .th, .tr { grid-template-columns: minmax(0, 1fr) 90px 80px; } .th span:nth-child(2), .tr .cl, .th span:nth-child(3), .tr .pg { display: none; } .th span:nth-child(5), .tr .xf { display: none; } }
</style>
