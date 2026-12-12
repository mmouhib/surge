<template>
  <div class="ring" :style="{ width: size + 'px', height: size + 'px', '--c': meta.color }">
    <svg :width="size" :height="size" class="dial" :class="{ spin: spinning }">
      <circle :cx="size / 2" :cy="size / 2" :r="r" fill="none" class="track" :stroke-width="stroke" />
      <circle
        :cx="size / 2" :cy="size / 2" :r="r" fill="none" class="bar" :stroke-width="stroke" stroke-linecap="round"
        :stroke-dasharray="spinning ? `${c * 0.25} ${c}` : c"
        :stroke-dashoffset="spinning ? 0 : c * (1 - Math.min(1, progress))"
        :transform="`rotate(-90 ${size / 2} ${size / 2})`"
      />
    </svg>
    <component :is="meta.icon" class="glyph" :size="size * 0.38" :stroke-width="2.4" />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { STATUS } from '../utils/icons'

const props = defineProps({
  progress: { type: Number, default: 0 },
  status: { type: String, default: 'paused' },
  size: { type: Number, default: 46 },
  stroke: { type: Number, default: 4 }
})
const meta = computed(() => STATUS[props.status] || STATUS.paused)
const r = computed(() => (props.size - props.stroke) / 2)
const c = computed(() => 2 * Math.PI * r.value)
const spinning = computed(() => ['metadata', 'checking'].includes(props.status))
</script>

<style scoped>
.ring { position: relative; flex: none; display: grid; place-items: center; }
.dial { position: absolute; inset: 0; overflow: visible; }
.dial.spin { animation: spin 1.1s linear infinite; }
.track { stroke: var(--track); }
.bar { stroke: var(--c); transition: stroke-dashoffset .8s var(--ease), stroke .3s; filter: drop-shadow(0 0 6px color-mix(in srgb, var(--c) 55%, transparent)); }
.glyph { color: var(--c); }
</style>
