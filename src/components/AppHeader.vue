<template>
  <header class="bar">
    <button class="btn btn-ghost btn-icon burger" :aria-label="$t('header.menu')" @click="ui.sidebarOpen = true"><Menu /></button>
    <div class="heading">
      <h1>{{ title }}</h1>
      <p>{{ subtitle }}</p>
    </div>

    <div class="spacer" />

    <label v-if="route.name === 'torrents'" class="search">
      <Search :size="16" />
      <input id="global-search" v-model="ui.search" :placeholder="$t('search.placeholder')" autocomplete="off" spellcheck="false" />
      <button v-if="ui.search" class="clear" :aria-label="$t('common.clear')" @click.prevent="ui.search = ''"><X :size="14" /></button>
      <span v-else class="kbd">/</span>
    </label>

    <button class="btn btn-ghost palette" :title="$t('header.palette')" @click="ui.modals.palette = true">
      <Command :size="15" /><span class="kbd">{{ isMac ? '⌘' : 'Ctrl' }}</span><span class="kbd">K</span>
    </button>
    <button class="btn btn-ghost btn-icon" :title="$t('header.theme', { theme: $t('theme.' + ui.theme) })" @click="ui.cycleTheme()"><component :is="themeIcon" /></button>
    <button class="btn btn-icon" :title="$t('header.create')" @click="ui.modals.create = true"><FilePlus2 /></button>
    <button class="btn btn-primary" @click="ui.openAdd()"><Plus :stroke-width="2.6" /><span class="lbl">{{ $t('header.add') }}</span></button>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Search, Plus, Menu, Sun, Moon, Monitor, Command, FilePlus2, X } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine, FILTERS } from '../stores/engine'
import { t, catLabel } from '../i18n'

const ui = useUi()
const engine = useEngine()
const route = useRoute()

const title = computed(() => {
  if (route.name === 'stats') return t('nav.statistics')
  if (route.name === 'settings') return t('nav.settings')
  if (ui.category !== null) return catLabel(engine.categoryOf(ui.category)) || t('sidebar.uncategorized')
  const f = FILTERS.find(f => f.id === ui.filter)
  return f ? t(f.labelKey) : t('filter.all')
})
const subtitle = computed(() => {
  if (route.name === 'stats') return t('header.statsSubtitle')
  if (route.name === 'settings') return t('header.settingsSubtitle')
  const n = engine.torrents.length
  const sel = ui.selection.length
  return sel ? t('header.selectedOf', { sel, n }) : t('header.count', { n })
})
const themeIcon = computed(() => ({ dark: Moon, light: Sun, system: Monitor }[ui.theme]))
const isMac = /Mac/i.test(navigator.platform)
</script>

<style scoped>
.bar { display: flex; align-items: center; gap: 10px; padding: 18px 28px 14px; min-width: 0; }
.heading { min-width: 0; }
h1 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -.025em; line-height: 1.15; white-space: nowrap; }
p { margin: 1px 0 0; font-size: 12.5px; color: var(--text-3); white-space: nowrap; }
.spacer { flex: 1; }
.burger { display: none; }
.search {
  display: flex; align-items: center; gap: 9px; height: 38px; width: min(320px, 34vw); padding: 0 11px;
  border: 1px solid var(--border); background: var(--surface-2); border-radius: var(--r-md); color: var(--text-3);
  transition: border-color .15s, box-shadow .15s, width .25s var(--ease);
}
.search:focus-within { border-color: var(--accent); color: var(--accent); width: min(420px, 44vw); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 20%, transparent); }
.search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--text); font-size: 13.5px; }
.clear { display: grid; place-items: center; width: 20px; height: 20px; border: 0; border-radius: 50%; background: var(--surface-3); color: var(--text-2); padding: 0; }
.palette { padding: 0 8px; gap: 4px; direction: ltr; }
.palette svg { margin-inline-end: 2px; }
@media (max-width: 980px) {
  .burger { display: inline-flex; }
  .bar { padding: 12px 14px 8px; }
  .palette { display: none; }
}
@media (max-width: 640px) {
  .lbl { display: none; }
  .btn-primary { width: 36px; padding: 0; }
  .search { width: 100%; }
  .heading p { display: none; }
  .bar { flex-wrap: wrap; }
  .search { order: 5; flex: 1 0 100%; width: 100% !important; }
}
</style>
