<template>
  <div class="titlebar">
    <div class="live tabular">
      <span class="d"><ArrowDown :size="13" />{{ speed(engine.global.downSpeed) }}</span>
      <span class="u"><ArrowUp :size="13" />{{ speed(engine.global.upSpeed) }}</span>
      <span v-if="engine.counts.downloading" class="n">{{ $t('titlebar.downloading', { n: engine.counts.downloading }) }}</span>
    </div>
  </div>
</template>

<script setup>
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import { useEngine } from '../stores/engine'
import { speed } from '../utils/format'

const engine = useEngine()
</script>

<style scoped>
.titlebar {
  position: fixed; inset: 0 0 auto 0; height: var(--tb); z-index: 35;
  display: flex; align-items: center; justify-content: center;
  background: var(--bg); border-bottom: 1px solid var(--border);
  -webkit-app-region: drag; user-select: none;
}
.is-darwin .titlebar { padding-left: 76px; }
.live { display: flex; align-items: center; gap: 16px; font-size: 12px; font-weight: 600; color: var(--text-3); }
.live span { display: inline-flex; align-items: center; gap: 4px; }
.d { color: var(--down); } .u { color: var(--up); }
.n { color: var(--text-3); font-weight: 500; }
@media (max-width: 520px) { .n { display: none; } }
</style>
