<template>
  <Teleport to="body">
    <Transition name="ctx">
      <div v-if="ui.ctx && items.length" ref="el" class="menu glass" :style="{ left: pos.x + 'px', top: pos.y + 'px' }" @click.stop @contextmenu.prevent>
        <div class="head">{{ single ? single.name : $t('ctx.multi', { n: items.length }) }}</div>
        <button v-if="single" @click="done(() => ui.openDrawer(single.id, 'overview'))()"><Info />{{ $t('ctx.details') }}</button>
        <button v-if="canResume" @click="done(() => engine.resume(ids))()"><Play />{{ $t('common.resume') }}</button>
        <button v-if="canPause" @click="done(() => engine.pause(ids))()"><Pause />{{ $t('common.pause') }}</button>
        <button @click="done(() => engine.forceStart(ids))()"><Zap />{{ $t('ctx.forceStart') }}</button>
        <hr />
        <button v-if="single" @click="done(() => engine.openFolder(ids))()"><FolderOpen />{{ $t('common.openFolder') }}</button>
        <button @click="done(() => engine.recheck(ids))()"><RefreshCw />{{ $t('ctx.recheck') }}</button>
        <button @click="done(() => engine.reannounce(ids))()"><Radio />{{ $t('ctx.reannounce') }}</button>
        <button v-if="single" @click="done(() => engine.toggleSequential(single))()"><ListOrdered />{{ $t('row.sequential') }}<Check v-if="single.sequential" class="tick" /></button>
        <hr />
        <button @click="done(() => engine.queueMove(ids, 'top'))()"><ArrowUpToLine />{{ $t('ctx.top') }}</button>
        <button @click="done(() => engine.queueMove(ids, 'bottom'))()"><ArrowDownToLine />{{ $t('ctx.bottom') }}</button>
        <div class="has-sub" @mouseenter="sub = true" @mouseleave="sub = false">
          <button><Tag />{{ $t('common.category') }}<span class="chev">›</span></button>
          <div v-if="sub" class="submenu glass">
            <button @click="done(() => engine.setCategory(ids, ''))()">{{ $t('common.none') }}</button>
            <button v-for="c in engine.categories" :key="c.id" @click="done(() => engine.setCategory(ids, c.id))()">
              <i class="sw" :style="{ background: c.color }" />{{ $cat(c) }}
            </button>
          </div>
        </div>
        <template v-if="single">
          <hr />
          <button @click="copyMagnet"><LinkIcon />{{ $t('ctx.copyMagnet') }}</button>
          <a class="as-btn" :href="api.torrentFileUrl(single.id)" download @click="ui.ctx = null"><FileDown />{{ $t('ctx.saveTorrent') }}</a>
        </template>
        <hr />
        <button class="danger" @click="done(() => (ui.removeIds = ids))()"><Trash2 />{{ $t('ctx.remove') }}</button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { Play, Pause, Trash2, FolderOpen, RefreshCw, Radio, ArrowUpToLine, ArrowDownToLine, Tag, Link as LinkIcon, FileDown, Info, Zap, ListOrdered, Check } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { api } from '../api'
import { t } from '../i18n'

const ui = useUi()
const engine = useEngine()
const el = ref(null)
const pos = ref({ x: 0, y: 0 })
const sub = ref(false)

const items = computed(() => (ui.ctx ? ui.ctx.ids.map(id => engine.byId.get(id)).filter(Boolean) : []))
const single = computed(() => (items.value.length === 1 ? items.value[0] : null))
const canResume = computed(() => items.value.some(t => ['paused', 'completed', 'error', 'queued'].includes(t.status)))
const canPause = computed(() => items.value.some(t => !['paused', 'completed'].includes(t.status)))
const ids = computed(() => items.value.map(t => t.id))

watch(() => ui.ctx, async c => {
  sub.value = false
  if (!c) return
  pos.value = { x: c.x, y: c.y }
  await nextTick()
  const r = el.value?.getBoundingClientRect()
  if (!r) return
  pos.value = { x: Math.min(c.x, innerWidth - r.width - 10), y: Math.min(c.y, innerHeight - r.height - 10) }
})

const done = fn => () => { fn(); ui.ctx = null }
const copyMagnet = async () => {
  const t = single.value
  const link = `magnet:?xt=urn:btih:${t.id}&dn=${encodeURIComponent(t.name)}`
  try { await navigator.clipboard.writeText(link); ui.toast('success', t('ctx.copied')) } catch { ui.toast('error', t('ctx.copyFailed'), link) }
  ui.ctx = null
}
</script>

<style scoped>
.menu { position: fixed; z-index: 150; min-width: 232px; max-width: 300px; padding: 6px; border-radius: var(--r-lg); }
.head { padding: 7px 10px 8px; font-size: 11.5px; color: var(--text-3); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
button, .as-btn { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; background: none; border-radius: var(--r-sm); color: var(--text); font-size: 13px; font-weight: 520; text-align: start; text-decoration: none; }
button:hover, .as-btn:hover { background: color-mix(in srgb, var(--accent) 18%, transparent); }
button svg, .as-btn svg { width: 16px; height: 16px; color: var(--text-2); flex: none; }
.danger, .danger svg { color: var(--err); }
.danger:hover { background: color-mix(in srgb, var(--err) 16%, transparent); }
hr { border: 0; height: 1px; background: var(--border); margin: 5px 4px; }
.tick { margin-inline-start: auto; color: var(--accent) !important; }
.has-sub { position: relative; }
.chev { margin-inline-start: auto; color: var(--text-3); font-size: 16px; }
.submenu { position: absolute; inset-inline-start: calc(100% - 4px); top: -6px; min-width: 170px; padding: 6px; border-radius: var(--r-lg); }
.sw { width: 9px; height: 9px; border-radius: 50%; flex: none; }
:root[dir='rtl'] .chev { display: inline-block; transform: scaleX(-1); }
.ctx-enter-active { transition: opacity .12s, transform .16s var(--ease); transform-origin: top left; }
.ctx-leave-active { transition: opacity .08s; }
.ctx-enter-from { opacity: 0; transform: scale(.96); }
.ctx-leave-to { opacity: 0; }
</style>
