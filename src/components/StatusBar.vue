<template>
  <footer class="status">
    <div class="grp">
      <span class="conn" :class="{ ok: engine.connected }"><i />{{ engine.connected ? $t('bar.online') : $t('bar.reconnecting') }}</span>
      <span class="sep" />
      <span class="hide-sm" :title="$t('bar.dhtNodes')"><Network :size="13" />{{ engine.global.dht === false ? $t('bar.dhtOff') : $t('bar.dht', { n: engine.global.dhtNodes }) }}</span>
      <span :title="$t('bar.peersTitle')"><Users :size="13" />{{ $t('bar.peers', { n: engine.global.peers }) }}</span>
      <span class="hide-sm" :title="$t('bar.port')"><Plug :size="13" />{{ engine.global.port ?? '—' }}</span>
      <span class="hide-sm" :title="$t('bar.disk')"><HardDrive :size="13" />{{ engine.global.freeSpace != null ? $t('bar.free', { size: bytes(engine.global.freeSpace) }) : '—' }}</span>
    </div>
    <div class="grp">
      <span class="s down"><ArrowDown :size="13" />{{ speed(engine.global.downSpeed) }}<em v-if="engine.global.downLimit">/ {{ bytes(engine.global.downLimit * 1024) }}/s</em></span>
      <span class="s up"><ArrowUp :size="13" />{{ speed(engine.global.upSpeed) }}<em v-if="engine.global.upLimit">/ {{ bytes(engine.global.upLimit * 1024) }}/s</em></span>
    </div>
  </footer>
</template>

<script setup>
import { ArrowDown, ArrowUp, HardDrive, Network, Users, Plug } from 'lucide-vue-next'
import { useEngine } from '../stores/engine'
import { speed, bytes } from '../utils/format'

const engine = useEngine()
</script>

<style scoped>
.status { display: flex; justify-content: space-between; align-items: center; gap: 16px; height: 36px; padding: 0 28px; border-top: 1px solid var(--border); font-size: 12px; color: var(--text-3); font-weight: 500; background: color-mix(in srgb, var(--bg) 55%, transparent); backdrop-filter: blur(10px); white-space: nowrap; overflow: hidden; }
.grp { display: flex; align-items: center; gap: 14px; }
.grp span { display: inline-flex; align-items: center; gap: 5px; }
.sep { width: 1px; height: 14px; background: var(--border-2); }
.conn i { width: 7px; height: 7px; border-radius: 50%; background: var(--err); animation: pulse-dot 1s infinite; }
.conn.ok i { background: var(--ok); box-shadow: 0 0 8px var(--ok); animation: none; }
.conn.ok { color: var(--text-2); }
.s { font-variant-numeric: tabular-nums; font-weight: 650; }
.s em { font-style: normal; font-weight: 500; color: var(--text-3); }
.down { color: var(--down); } .up { color: var(--up); }
@media (max-width: 980px) { .status { padding: 0 14px; } }
@media (max-width: 640px) { .hide-sm { display: none !important; } }
</style>
