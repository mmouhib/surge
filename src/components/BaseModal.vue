<template>
  <Teleport to="body">
    <div class="backdrop" @mousedown.self="closable && emit('close')">
      <div class="modal glass" :style="{ maxWidth: width }" role="dialog" aria-modal="true">
        <header v-if="title || $slots.header">
          <slot name="header">
            <div class="titles">
              <h2>{{ title }}</h2>
              <p v-if="subtitle">{{ subtitle }}</p>
            </div>
          </slot>
          <button v-if="closable" class="btn btn-ghost btn-icon btn-sm" :aria-label="$t('common.close')" @click="emit('close')"><X /></button>
        </header>
        <div class="body"><slot /></div>
        <footer v-if="$slots.footer"><slot name="footer" /></footer>
      </div>
    </div>
  </Teleport>
</template>

<script>
const stack = []
</script>

<script setup>
import { onMounted, onBeforeUnmount } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps({
  title: String, subtitle: String, width: { type: String, default: '640px' }, closable: { type: Boolean, default: true }
})
const emit = defineEmits(['close'])
const me = Symbol('modal')
const onKey = e => {
  if (e.key !== 'Escape' || stack[stack.length - 1] !== me) return
  e.stopPropagation()
  if (props.closable) emit('close')
}
onMounted(() => { stack.push(me); window.addEventListener('keydown', onKey, true) })
onBeforeUnmount(() => { stack.splice(stack.indexOf(me), 1); window.removeEventListener('keydown', onKey, true) })
</script>

<style scoped>
.backdrop {
  position: fixed; inset: 0; z-index: 100;
  display: grid; place-items: center; padding: 24px;
  background: rgba(3, 4, 10, 0.55);
  backdrop-filter: blur(6px);
  animation: fade-in .18s;
}
.modal {
  width: 100%; max-height: min(88vh, 860px);
  display: flex; flex-direction: column;
  border-radius: var(--r-xl);
  animation: pop-in .26s var(--ease);
  overflow: hidden;
}
header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 20px 22px 14px; }
h2 { margin: 0; font-size: 18px; font-weight: 650; letter-spacing: -0.01em; }
p { margin: 3px 0 0; color: var(--text-2); font-size: 13px; }
.body { padding: 4px 22px 20px; overflow: auto; min-height: 0; }
footer { padding: 14px 22px; border-top: 1px solid var(--border); display: flex; gap: 10px; align-items: center; justify-content: flex-end; background: color-mix(in srgb, var(--bg) 30%, transparent); }
@media (max-width: 640px) { .backdrop { padding: 10px; align-items: end; } .modal { max-height: 94vh; } }
</style>
