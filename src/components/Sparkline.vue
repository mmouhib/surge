<template>
  <svg :viewBox="`0 0 ${W} ${height}`" preserveAspectRatio="none" class="spark" :style="{ height: height + 'px' }">
    <defs>
      <linearGradient :id="id" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" :stop-color="color" stop-opacity=".35" />
        <stop offset="1" :stop-color="color" stop-opacity="0" />
      </linearGradient>
    </defs>
    <path v-if="fill" :d="geometry.area" :fill="`url(#${id})`" />
    <path :d="geometry.line" fill="none" :stroke="color" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'
import { smoothPath } from '../utils/format'

const props = defineProps({
  values: { type: Array, default: () => [] },
  color: { type: String, default: 'var(--down)' },
  points: { type: Number, default: 60 },
  height: { type: Number, default: 36 },
  fill: { type: Boolean, default: true }
})
const W = 120
const id = `sp${Math.random().toString(36).slice(2, 8)}`

const geometry = computed(() => {
  let v = props.values.slice(-props.points)
  while (v.length < props.points) v.unshift(0)
  const max = Math.max(...v, 1)
  const H = props.height
  const pts = v.map((y, i) => [(i / (v.length - 1)) * W, H - 2 - (y / max) * (H - 6)])
  const line = smoothPath(pts)
  return { line, area: `${line}L${W},${H}L0,${H}Z` }
})
</script>

<style scoped>
.spark { width: 100%; display: block; overflow: visible; }
</style>
