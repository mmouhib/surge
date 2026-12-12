<template>
  <aside class="side" :class="{ open: ui.sidebarOpen }">
    <div class="brand" @click="pickFilter('all')">
      <div class="logo"><Zap :size="19" :stroke-width="2.6" fill="currentColor" /></div>
      <div>
        <div class="name">Surge</div>
        <div class="tag">{{ $t('sidebar.tagline') }}</div>
      </div>
    </div>

    <nav class="scroll">
      <div class="label">{{ $t('sidebar.library') }}</div>
      <button
        v-for="f in FILTERS" :key="f.id" class="item"
        :class="{ active: onTorrents && ui.filter === f.id && ui.category === null }"
        @click="pickFilter(f.id)"
      >
        <component :is="icons[f.icon]" :size="17" />
        <span class="t">{{ $t(f.labelKey) }}</span>
        <span class="count" :class="{ alert: f.id === 'errored' && engine.counts[f.id] }">{{ engine.counts[f.id] }}</span>
      </button>

      <div class="label">
        {{ $t('sidebar.categories') }}
        <button class="mini" :title="$t('sidebar.manageCategories')" @click="go('/settings#categories')">{{ $t('sidebar.edit') }}</button>
      </div>
      <button
        v-for="c in engine.categories" :key="c.id" class="item"
        :class="{ active: onTorrents && ui.category === c.id }"
        @click="pickCategory(c.id)"
      >
        <span class="swatch" :style="{ background: c.color }" />
        <span class="t">{{ $cat(c) }}</span>
        <span class="count">{{ engine.categoryCounts[c.id] || 0 }}</span>
      </button>
      <button v-if="engine.categoryCounts['']" class="item" :class="{ active: onTorrents && ui.category === '' }" @click="pickCategory('')">
        <span class="swatch" style="background: var(--text-3)" />
        <span class="t">{{ $t('sidebar.uncategorized') }}</span>
        <span class="count">{{ engine.categoryCounts[''] }}</span>
      </button>
    </nav>

    <div class="manage">
      <button class="item" :class="{ active: route.name === 'stats' }" @click="go('/stats')">
        <ChartNoAxesCombined :size="17" /><span class="t">{{ $t('nav.statistics') }}</span>
      </button>
      <button class="item" :class="{ active: route.name === 'settings' }" @click="go('/settings')">
        <Settings :size="17" /><span class="t">{{ $t('nav.settings') }}</span>
      </button>
    </div>

    <div class="live card">
      <div class="speeds">
        <div class="sp"><ArrowDown :size="14" style="color: var(--down)" /><b class="tabular">{{ speed(engine.global.downSpeed) }}</b></div>
        <div class="sp"><ArrowUp :size="14" style="color: var(--up)" /><b class="tabular">{{ speed(engine.global.upSpeed) }}</b></div>
      </div>
      <div class="graph">
        <Sparkline :values="engine.history.down" color="var(--down)" :height="34" />
        <Sparkline :values="engine.history.up" color="var(--up)" :height="34" class="overlay" />
      </div>
      <button
        class="turtle" :class="{ on: engine.settings?.altSpeedActive }"
        :title="engine.settings?.altSpeedActive ? $t('turtle.titleOn') : $t('turtle.titleOff')"
        @click="engine.toggleAltSpeed()"
      >
        <component :is="engine.settings?.altSpeedActive ? Turtle : Rabbit" :size="16" />
        <span>{{ engine.settings?.altSpeedActive ? $t('turtle.on') : $t('turtle.off') }}</span>
        <i class="pip" />
      </button>
    </div>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Zap, ChartNoAxesCombined, Settings, Turtle, Rabbit, ArrowDown, ArrowUp } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine, FILTERS } from '../stores/engine'
import { icons } from '../utils/icons'
import { speed } from '../utils/format'
import Sparkline from './Sparkline.vue'

const ui = useUi()
const engine = useEngine()
const route = useRoute()
const router = useRouter()

const onTorrents = computed(() => route.name === 'torrents')

function pickFilter (id) {
  ui.filter = id
  ui.category = null
  ui.sidebarOpen = false
  router.push('/')
}
function pickCategory (id) {
  ui.category = ui.category === id ? null : id
  ui.filter = 'all'
  ui.sidebarOpen = false
  router.push('/')
}
const go = p => { ui.sidebarOpen = false; router.push(p) }
</script>

<style scoped>
.side {
  display: flex; flex-direction: column; min-height: 0;
  padding: 18px 14px 14px; gap: 6px;
  border-inline-end: 1px solid var(--border);
  background: linear-gradient(180deg, color-mix(in srgb, var(--bg-2) 70%, transparent), transparent);
  backdrop-filter: blur(14px);
}
.brand { display: flex; align-items: center; gap: 12px; padding: 4px 10px 16px; cursor: pointer; }
.logo {
  width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; color: #fff;
  background: linear-gradient(135deg, var(--accent), var(--accent-3));
  box-shadow: 0 8px 22px -6px var(--accent), inset 0 1px 0 rgba(255, 255, 255, .35);
}
.name { font-weight: 750; font-size: 19px; letter-spacing: -.03em; line-height: 1.1; }
.tag { font-size: 11.5px; color: var(--text-3); font-weight: 500; }
nav { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 2px; margin: 0 -6px; padding: 0 6px; }
.label { display: flex; justify-content: space-between; align-items: center; margin: 14px 10px 5px; font-size: 11px; font-weight: 650; letter-spacing: .09em; text-transform: uppercase; color: var(--text-3); }
.mini { background: none; border: 0; padding: 0; font-size: 11px; color: var(--text-3); text-transform: none; letter-spacing: 0; font-weight: 600; }
.mini:hover { color: var(--accent); }
.item {
  position: relative; display: flex; align-items: center; gap: 11px; width: 100%;
  padding: 8px 10px; border: 0; border-radius: var(--r-md);
  background: transparent; color: var(--text-2); text-align: start; font-weight: 550; font-size: 13.5px;
  transition: background .15s, color .15s;
}
.item:hover { background: var(--surface-2); color: var(--text); }
.item.active { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--text); }
.item.active::before { content: ''; position: absolute; inset-inline-start: -6px; top: 9px; bottom: 9px; width: 3px; border-radius: 3px; background: linear-gradient(var(--accent), var(--accent-3)); }
.item.active svg { color: var(--accent); }
.t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.count { font-size: 11.5px; font-weight: 650; color: var(--text-3); font-variant-numeric: tabular-nums; min-width: 18px; text-align: end; }
.count.alert { color: #fff; background: var(--err); border-radius: 999px; padding: 0 6px; }
.swatch { width: 9px; height: 9px; border-radius: 50%; margin: 0 4px; flex: none; box-shadow: 0 0 10px -1px currentColor; }

.manage { display: grid; gap: 2px; padding-top: 8px; margin-top: 4px; border-top: 1px solid var(--border); }
@media (max-height: 760px) { .live .graph { display: none; } }
@media (max-height: 640px) { .live { display: none; } }
.live { padding: 12px; display: grid; gap: 10px; margin-top: 8px; }
.speeds { display: flex; justify-content: space-between; font-size: 13px; }
.sp { display: flex; align-items: center; gap: 5px; }
.graph { position: relative; height: 34px; }
.graph .overlay { position: absolute; inset: 0; }
.turtle {
  position: relative; display: flex; align-items: center; gap: 9px; width: 100%; height: 34px; padding: 0 11px;
  border-radius: var(--r-md); border: 1px solid var(--border); background: var(--surface-2); color: var(--text-2);
  font-size: 12.5px; font-weight: 600; transition: all .2s;
}
.turtle:hover { border-color: var(--border-2); color: var(--text); }
.turtle.on { background: color-mix(in srgb, var(--warn) 16%, transparent); border-color: color-mix(in srgb, var(--warn) 50%, transparent); color: var(--warn); }
.pip { margin-inline-start: auto; width: 7px; height: 7px; border-radius: 50%; background: var(--ok); box-shadow: 0 0 8px var(--ok); }
.turtle.on .pip { background: var(--warn); box-shadow: 0 0 8px var(--warn); animation: pulse-dot 1.6s infinite; }

@media (max-width: 980px) {
  .side { position: fixed; inset-block: var(--tb) 0; inset-inline-start: 0; width: min(300px, 86vw); z-index: 50; background: var(--glass); transform: translateX(calc(-102% * var(--dir))); transition: transform .3s var(--ease); box-shadow: var(--shadow); }
  .side.open { transform: none; }
}
</style>
