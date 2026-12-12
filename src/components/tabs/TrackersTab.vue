<template>
  <div class="tr-wrap">
    <div v-if="!detail" class="state">{{ $t('trk.loading') }}</div>
    <template v-else>
      <h4>{{ $t('trk.discovery') }}</h4>
      <div class="srcs">
        <div v-for="s in src" :key="s.k" class="src" :class="{ off: !s.on }">
          <component :is="s.icon" :size="17" />
          <div><b>{{ s.k }}</b><span>{{ s.d }}</span></div>
          <i class="pill">{{ s.on ? $t('trk.active') : $t('trk.disabled') }}</i>
        </div>
      </div>

      <h4>{{ $t('trk.trackers') }} <em>{{ trackers.length }}</em></h4>
      <div v-if="!trackers.length" class="state">{{ t.hasMetadata ? $t('trk.none') : $t('trk.noneWaiting') }}</div>
      <div v-for="tr in trackers" :key="tr.url" class="trk">
        <i class="dot" :class="tr.status" />
        <div class="u">
          <b class="truncate" :title="tr.url">{{ host(tr.url) }}</b>
          <span class="truncate faint mono" :title="tr.url">{{ tr.url }}</span>
          <span v-if="tr.message" class="msg truncate" :title="tr.message">{{ tr.message }}</span>
        </div>
        <div class="stat">
          <span :class="'s-' + tr.status">{{ label(tr.status) }}</span>
          <span v-if="tr.seeds != null" class="faint tabular">{{ $t('row.seeds', { n: tr.seeds }) }} · {{ $t('row.peers', { n: tr.peers }) }}</span>
          <span v-else-if="tr.at" class="faint">{{ ago(tr.at) }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { Globe2, Radar, Wifi } from 'lucide-vue-next'
import { ago } from '../../utils/format'
import { t as tr } from '../../i18n'

const props = defineProps({ t: Object, detail: Object })
const trackers = computed(() => props.detail?.trackers || [])
const src = computed(() => [
  { k: 'DHT', on: props.detail?.sources.dht, icon: Globe2, d: tr('trk.dhtDesc') },
  { k: 'PEX', on: props.detail?.sources.pex, icon: Radar, d: tr('trk.pexDesc') },
  { k: 'LSD', on: props.detail?.sources.lsd, icon: Wifi, d: tr('trk.lsdDesc') }
])
const label = s => ({ working: tr('trk.working'), error: tr('trk.error'), pending: tr('trk.pending'), idle: tr('trk.idle') }[s] || s)
const host = u => { try { return new URL(u).host } catch { return u } }
</script>

<style scoped>
.state { padding: 26px 10px; text-align: center; color: var(--text-3); font-size: 13px; }
h4 { margin: 4px 0 10px; font-size: 11px; text-transform: uppercase; letter-spacing: .09em; color: var(--text-3); font-weight: 700; }
h4 em { font-style: normal; color: var(--text-2); margin-inline-start: 4px; }
.srcs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 22px; }
.src { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: var(--r-md); background: var(--surface-2); border: 1px solid var(--border); color: var(--ok); position: relative; flex-wrap: wrap; }
.src div { display: grid; line-height: 1.25; }
.src b { color: var(--text); font-size: 13px; }
.src span { font-size: 11px; color: var(--text-3); }
.src.off { color: var(--text-3); opacity: .6; }
.pill { position: absolute; inset-inline-end: 8px; top: 8px; font-style: normal; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; }
.trk { display: grid; grid-template-columns: 12px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 8px; border-bottom: 1px solid var(--border); }
.trk:last-child { border: 0; }
.dot { width: 9px; height: 9px; border-radius: 50%; background: var(--text-3); }
.dot.working { background: var(--ok); box-shadow: 0 0 8px var(--ok); }
.dot.error { background: var(--err); box-shadow: 0 0 8px var(--err); }
.dot.pending { background: var(--warn); animation: pulse-dot 1.2s infinite; }
.u { display: grid; min-width: 0; font-size: 12.5px; }
.u b { font-size: 13.5px; }
.u .mono { font-size: 11px; }
.msg { color: var(--err); font-size: 11.5px; }
.stat { display: grid; text-align: end; font-size: 12px; font-weight: 600; }
.s-working { color: var(--ok); } .s-error { color: var(--err); } .s-pending { color: var(--warn); }
@media (max-width: 560px) { .srcs { grid-template-columns: 1fr; } }
</style>
