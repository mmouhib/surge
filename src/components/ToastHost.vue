<template>
  <div class="toasts" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in ui.toasts" :key="t.id" class="toast glass" :class="t.kind">
        <component :is="icon[t.kind] || Info" class="ic" :size="19" />
        <div class="txt">
          <b>{{ t.title }}</b>
          <span v-if="t.message">{{ t.message }}</span>
          <a v-if="t.action" :href="t.action.href" download class="act">{{ t.action.label }}</a>
        </div>
        <button class="x" :aria-label="$t('common.dismiss')" @click="ui.dismissToast(t.id)"><X :size="14" /></button>
      </div>
    </TransitionGroup>
  </div>
</template>

<script setup>
import { CircleCheckBig, Info, TriangleAlert, X } from 'lucide-vue-next'
import { useUi } from '../stores/ui'

const ui = useUi()
const icon = { success: CircleCheckBig, info: Info, error: TriangleAlert }
</script>

<style scoped>
.toasts { position: fixed; inset-inline-end: 18px; bottom: 50px; z-index: 300; display: flex; flex-direction: column; gap: 10px; width: min(380px, calc(100vw - 28px)); pointer-events: none; }
.toast { pointer-events: auto; display: flex; gap: 12px; align-items: flex-start; padding-block: 12px; padding-inline: 14px 12px; border-radius: var(--r-lg); position: relative; overflow: hidden; }
.toast::before { content: ''; position: absolute; inset-inline-start: 0; top: 0; bottom: 0; width: 3px; background: var(--c); }
.toast.success { --c: var(--ok); } .toast.info { --c: var(--accent); } .toast.error { --c: var(--err); }
.ic { color: var(--c); flex: none; margin-top: 1px; }
.txt { flex: 1; min-width: 0; display: grid; gap: 1px; font-size: 13px; }
.txt b { font-weight: 650; }
.txt span { color: var(--text-2); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; word-break: break-word; }
.act { margin-top: 5px; font-weight: 650; font-size: 12.5px; }
.x { border: 0; background: none; color: var(--text-3); padding: 4px; border-radius: 6px; display: grid; }
.x:hover { color: var(--text); background: var(--surface-2); }
.toast-enter-active { transition: all .35s var(--ease-spring); }
.toast-leave-active { transition: all .25s var(--ease); position: absolute; width: 100%; }
.toast-enter-from { opacity: 0; transform: translateX(calc(40px * var(--dir))) scale(.96); }
.toast-leave-to { opacity: 0; transform: translateX(calc(40px * var(--dir))); }
.toast-move { transition: transform .3s var(--ease); }
@media (max-width: 640px) { .toasts { inset-inline-end: 14px; bottom: 46px; } }
</style>
