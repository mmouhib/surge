<template>
  <Transition name="drawer">
    <aside v-if="t" class="drawer glass" :style="{ '--c': meta.color }">
      <header>
        <ProgressRing :progress="t.progress" :status="t.status" :size="52" :stroke="4.5" />
        <div class="title">
          <h2 :title="t.name">{{ t.name }}</h2>
          <div class="sub">
            <span class="st"><i />{{ statusLabel(t.status) }}</span>
            <span class="faint">·</span>
            <span class="tabular">{{ bytes(t.selSize || t.size) }}</span>
            <span class="faint">·</span>
            <span class="tabular">{{ pct(t.progress) }}</span>
          </div>
        </div>
        <button class="btn btn-ghost btn-icon btn-sm" :aria-label="$t('common.close')" @click="ui.closeDrawer()"><X /></button>
      </header>

      <div class="strip">
        <div><ArrowDown :size="14" style="color: var(--down)" /><span>{{ $t('drawer.down') }}</span><b class="tabular">{{ speed(t.downSpeed) }}</b></div>
        <div><ArrowUp :size="14" style="color: var(--up)" /><span>{{ $t('drawer.up') }}</span><b class="tabular">{{ speed(t.upSpeed) }}</b></div>
        <div><Clock :size="14" /><span>{{ $t('drawer.eta') }}</span><b class="tabular">{{ t.progress >= 1 ? $t('drawer.done') : eta(t.eta) }}</b></div>
        <div><Repeat2 :size="14" /><span>{{ $t('drawer.ratio') }}</span><b class="tabular">{{ ratioStr(t.ratio) }}</b></div>
      </div>

      <div class="actions">
        <button v-if="running" class="btn btn-sm" @click="engine.pause(t.id)"><Pause />{{ $t('common.pause') }}</button>
        <button v-else class="btn btn-sm btn-primary" @click="engine.resume(t.id)"><Play />{{ $t('common.resume') }}</button>
        <button class="btn btn-sm" @click="engine.openFolder(t.id)"><FolderOpen />{{ $t('common.openFolder') }}</button>
        <button class="btn btn-sm" @click="engine.recheck(t.id)"><RefreshCw />{{ $t('drawer.recheck') }}</button>
        <div class="grow" />
        <button class="btn btn-sm btn-danger" @click="ui.removeIds = [t.id]"><Trash2 />{{ $t('common.remove') }}</button>
      </div>

      <nav class="tabs" role="tablist">
        <button v-for="tb in tabs" :key="tb.id" role="tab" :class="{ on: ui.drawerTab === tb.id }" :aria-selected="ui.drawerTab === tb.id" @click="ui.drawerTab = tb.id">
          <component :is="tb.icon" :size="15" />{{ $t('tab.' + tb.id) }}
        </button>
      </nav>

      <div class="pane">
        <KeepAlive>
          <component :is="current" :key="ui.drawerTab" :t="t" :detail="engine.detail" />
        </KeepAlive>
      </div>
    </aside>
  </Transition>
</template>

<script setup>
import { computed, watch, defineAsyncComponent } from 'vue'
import { X, Pause, Play, FolderOpen, RefreshCw, Trash2, ArrowDown, ArrowUp, Clock, Repeat2, Info, Files, Users, Radio, Grid3x3 } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { STATUS, statusLabel } from '../utils/icons'
import { t as tr } from '../i18n'
import { speed, eta, pct, bytes, ratioStr } from '../utils/format'
import ProgressRing from './ProgressRing.vue'
import OverviewTab from './tabs/OverviewTab.vue'
import FilesTab from './tabs/FilesTab.vue'
import PeersTab from './tabs/PeersTab.vue'
import TrackersTab from './tabs/TrackersTab.vue'

const PiecesTab = defineAsyncComponent(() => import('./tabs/PiecesTab.vue'))

const ui = useUi()
const engine = useEngine()

const t = computed(() => (ui.drawerId ? engine.byId.get(ui.drawerId) : null))
const meta = computed(() => STATUS[t.value?.status] || STATUS.paused)
const running = computed(() => t.value && !['paused', 'completed', 'error', 'queued'].includes(t.value.status))

watch(() => ui.drawerId, id => engine.subscribe(id), { immediate: true })
watch([() => engine.loaded, t], () => { if (ui.drawerId && engine.loaded && !t.value) ui.closeDrawer() })

const tabs = [
  { id: 'overview', icon: Info },
  { id: 'files', icon: Files },
  { id: 'peers', icon: Users },
  { id: 'trackers', icon: Radio },
  { id: 'pieces', icon: Grid3x3 }
]
const current = computed(() => ({ overview: OverviewTab, files: FilesTab, peers: PeersTab, trackers: TrackersTab, pieces: PiecesTab }[ui.drawerTab] || OverviewTab))
</script>

<style scoped>
.drawer {
  position: fixed; z-index: 60; top: calc(12px + var(--tb)); inset-inline-end: 12px; bottom: 48px; width: min(600px, calc(100vw - 24px)); background: color-mix(in srgb, var(--bg-2) 94%, transparent);
  display: flex; flex-direction: column; border-radius: var(--r-xl); overflow: hidden;
}
header { display: flex; align-items: center; gap: 14px; padding-block: 18px 12px; padding-inline: 20px 16px; }
.title { flex: 1; min-width: 0; }
h2 { margin: 0; font-size: 17px; font-weight: 680; letter-spacing: -.02em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sub { display: flex; align-items: center; gap: 7px; margin-top: 2px; font-size: 12.5px; color: var(--text-2); }
.st { display: inline-flex; align-items: center; gap: 6px; color: var(--c); font-weight: 650; }
.st i { width: 7px; height: 7px; border-radius: 50%; background: var(--c); box-shadow: 0 0 8px var(--c); }
.strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; padding: 0 20px 12px; }
.strip div { display: grid; grid-template-columns: auto 1fr; align-items: center; column-gap: 7px; padding: 9px 11px; border-radius: var(--r-md); background: var(--surface-2); border: 1px solid var(--border); font-size: 11.5px; color: var(--text-3); font-weight: 600; text-transform: uppercase; letter-spacing: .05em; }
.strip b { grid-column: 1 / -1; font-size: 15px; color: var(--text); text-transform: none; letter-spacing: -.01em; font-weight: 680; margin-top: 2px; }
.actions { display: flex; gap: 8px; padding: 0 20px 12px; flex-wrap: wrap; }
.grow { flex: 1; }
.tabs { display: flex; gap: 2px; padding: 0 14px; border-bottom: 1px solid var(--border); overflow-x: auto; }
.tabs button { position: relative; display: flex; align-items: center; gap: 7px; padding: 11px 12px; border: 0; background: none; color: var(--text-3); font-weight: 600; font-size: 13px; white-space: nowrap; transition: color .15s; }
.tabs button:hover { color: var(--text); }
.tabs button.on { color: var(--text); }
.tabs button.on::after { content: ''; position: absolute; left: 10px; right: 10px; bottom: -1px; height: 2px; border-radius: 2px; background: linear-gradient(90deg, var(--accent), var(--accent-3)); }
.pane { flex: 1; min-height: 0; overflow: auto; padding: 16px 20px 22px; }

.drawer-enter-active { transition: transform .4s var(--ease), opacity .3s; }
.drawer-leave-active { transition: transform .25s var(--ease), opacity .2s; }
.drawer-enter-from, .drawer-leave-to { transform: translateX(calc(40px * var(--dir))); opacity: 0; }
@media (max-width: 640px) { .strip { grid-template-columns: repeat(2, 1fr); } .drawer { inset: 8px 8px 44px 8px; width: auto; } }
</style>
