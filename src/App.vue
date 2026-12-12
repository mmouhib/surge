<template>
  <TitleBar v-if="desktop" />
  <div class="shell" :class="{ 'drawer-open': drawerOpen, 'nav-open': ui.sidebarOpen }">
    <AppSidebar />
    <div v-if="ui.sidebarOpen" class="scrim" @click="ui.sidebarOpen = false" />
    <div class="main">
      <AppHeader />
      <main class="content">
        <RouterView v-slot="{ Component }">
          <Transition name="page" mode="out-in">
            <component :is="Component" />
          </Transition>
        </RouterView>
      </main>
      <StatusBar />
    </div>

    <TorrentDrawer v-if="route.name === 'torrents'" />
    <ContextMenu />
    <ToastHost />

    <AddTorrentModal v-if="ui.modals.add" />
    <CreateTorrentModal v-if="ui.modals.create" />
    <CommandPalette v-if="ui.modals.palette" />
    <ConfirmRemove v-if="ui.removeIds" />
    <MediaViewer v-if="ui.media" />

    <Transition name="fade">
      <div v-if="ui.dragging" class="drop-overlay">
        <div class="drop-card glass">
          <div class="drop-icon"><UploadCloud :size="34" /></div>
          <h3>Drop to add torrent</h3>
          <p>Release a <b>.torrent</b> file or a magnet link anywhere</p>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import { UploadCloud } from 'lucide-vue-next'
import { useUi } from './stores/ui'
import { useEngine } from './stores/engine'
import { isMagnetLike } from './utils/format'
import AppSidebar from './components/AppSidebar.vue'
import AppHeader from './components/AppHeader.vue'
import StatusBar from './components/StatusBar.vue'
import ToastHost from './components/ToastHost.vue'
import ContextMenu from './components/ContextMenu.vue'
import TorrentDrawer from './components/TorrentDrawer.vue'
import TitleBar from './components/TitleBar.vue'

const AddTorrentModal = defineAsyncComponent(() => import('./components/AddTorrentModal.vue'))
const CreateTorrentModal = defineAsyncComponent(() => import('./components/CreateTorrentModal.vue'))
const CommandPalette = defineAsyncComponent(() => import('./components/CommandPalette.vue'))
const ConfirmRemove = defineAsyncComponent(() => import('./components/ConfirmRemove.vue'))
const MediaViewer = defineAsyncComponent(() => import('./components/MediaViewer.vue'))

const ui = useUi()
const engine = useEngine()
const route = useRoute()

const desktop = !!window.surgeDesktop
const drawerOpen = computed(() => !!ui.drawerId && route.name === 'torrents')

let dragDepth = 0
const hasFiles = e => [...(e.dataTransfer?.types || [])].some(t => t === 'Files' || t === 'text/uri-list' || t === 'text/plain')
const onDragEnter = e => { if (hasFiles(e)) { dragDepth++; ui.dragging = true } }
const onDragLeave = () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) ui.dragging = false }
const onDragOver = e => { if (hasFiles(e)) e.preventDefault() }
const onDrop = e => {
  e.preventDefault()
  dragDepth = 0; ui.dragging = false
  const files = [...(e.dataTransfer?.files || [])].filter(f => /\.torrent$/i.test(f.name))
  const text = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || ''
  if (files.length || isMagnetLike(text.trim().split(/\s+/)[0])) ui.openAdd({ text: files.length ? '' : text, files })
  else ui.toast('error', 'Not a torrent', 'Drop a .torrent file or a magnet link.')
}

const isTyping = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable
const onPaste = e => {
  if (isTyping(e)) return
  const text = e.clipboardData?.getData('text') || ''
  const files = [...(e.clipboardData?.files || [])].filter(f => /\.torrent$/i.test(f.name))
  if (files.length || isMagnetLike(text.trim().split(/\s+/)[0])) { e.preventDefault(); ui.openAdd({ text, files }) }
}
const onKey = e => {
  const mod = e.ctrlKey || e.metaKey
  if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); ui.modals.palette = !ui.modals.palette; return }
  if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); ui.openAdd(); return }
  if (isTyping(e)) return
  if (e.key === '/') { e.preventDefault(); document.getElementById('global-search')?.focus() }
  else if (e.key === 'Escape') { ui.ctx = null; if (!ui.modals.add && !ui.modals.create && !ui.modals.palette && !ui.media && !ui.removeIds) { ui.closeDrawer(); ui.selection = [] } }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && route.name === 'torrents' && !anyModal()) {
    const ids = ui.selection.length ? [...ui.selection] : ui.drawerId ? [ui.drawerId] : []
    if (ids.length) ui.removeIds = ids
  }
}
const anyModal = () => ui.modals.add || ui.modals.create || ui.modals.palette || ui.removeIds || ui.media

onMounted(() => {
  engine.connect()
  window.addEventListener('keydown', onKey)
  window.addEventListener('paste', onPaste)
  window.addEventListener('dragenter', onDragEnter)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('drop', onDrop)
  window.addEventListener('click', () => { ui.ctx = null })
  if ('Notification' in window && Notification.permission === 'default') {
    // ask lazily on first user gesture, not on load
    window.addEventListener('pointerdown', () => Notification.requestPermission().catch(() => {}), { once: true })
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('paste', onPaste)
  window.removeEventListener('dragenter', onDragEnter)
  window.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('dragover', onDragOver)
  window.removeEventListener('drop', onDrop)
})
</script>

<style scoped>
.shell { display: grid; grid-template-columns: var(--sidebar-w) minmax(0, 1fr); height: calc(100vh - var(--tb)); height: calc(100dvh - var(--tb)); }
.main { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; min-width: 0; min-height: 0; }
.content { position: relative; min-height: 0; overflow: auto; padding: 4px 28px 24px; transition: padding-right .35s var(--ease); scroll-behavior: smooth; }
.scrim { display: none; }

@media (min-width: 1360px) { .shell.drawer-open .content { padding-right: 636px; } }

@media (max-width: 980px) {
  .shell { grid-template-columns: minmax(0, 1fr); }
  .content { padding: 4px 14px 18px; }
  .scrim { display: block; position: fixed; inset: 0; background: rgba(3, 4, 10, .6); z-index: 40; backdrop-filter: blur(4px); animation: fade-in .2s; }
}

.page-enter-active, .page-leave-active { transition: opacity .16s, transform .16s var(--ease); }
.page-enter-from { opacity: 0; transform: translateY(8px); }
.page-leave-to { opacity: 0; }
.fade-enter-active, .fade-leave-active { transition: opacity .18s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.drop-overlay { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; background: color-mix(in srgb, var(--bg) 70%, transparent); backdrop-filter: blur(10px); pointer-events: none; }
.drop-card { padding: 44px 64px; border-radius: 28px; text-align: center; border: 2px dashed color-mix(in srgb, var(--accent) 70%, transparent); }
.drop-card h3 { margin: 14px 0 4px; font-size: 22px; letter-spacing: -.02em; }
.drop-card p { margin: 0; color: var(--text-2); }
.drop-icon { width: 72px; height: 72px; border-radius: 22px; margin: 0 auto; display: grid; place-items: center; color: #fff; background: linear-gradient(135deg, var(--accent), var(--accent-2)); box-shadow: 0 14px 40px -10px var(--accent); animation: bob 1.4s ease-in-out infinite; }
@keyframes bob { 50% { transform: translateY(-6px); } }
</style>
