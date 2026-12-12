<template>
  <div>
    <div v-if="!pieces || !pieces.total" class="state">{{ $t('pieces.empty') }}</div>
    <template v-else>
      <div class="stats">
        <div><b class="tabular">{{ pieces.total.toLocaleString() }}</b><span>{{ $t('pieces.pieces') }}</span></div>
        <div><b class="tabular">{{ bytes(info.pieceLength, 0) }}</b><span>{{ $t('pieces.size') }}</span></div>
        <div><b class="tabular">{{ have.toLocaleString() }}</b><span>{{ $t('pieces.verified') }}</span></div>
        <div><b class="tabular">{{ info.wired }}</b><span>{{ $t('pieces.connections') }}</span></div>
      </div>
      <div ref="wrap" class="map card"><canvas ref="canvas" /></div>
      <div class="legend">
        <span><i class="a" />{{ $t('pieces.have') }}</span><span><i class="b" />{{ $t('pieces.partial') }}</span><span><i class="c" />{{ $t('pieces.missing') }}</span>
        <em v-if="pieces.total > pieces.buckets.length">{{ $t('pieces.group', { n: Math.ceil(pieces.total / pieces.buckets.length) }) }}</em>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount, computed, nextTick } from 'vue'
import { bytes } from '../../utils/format'

const props = defineProps({ t: Object, detail: Object })
const wrap = ref(null)
const canvas = ref(null)
let ro

const pieces = computed(() => props.detail?.pieces)
const info = computed(() => props.detail?.info)
const have = computed(() => {
  const p = pieces.value
  if (!p?.total) return 0
  return Math.round(p.buckets.reduce((s, v) => s + v, 0) / p.buckets.length * p.total)
})

function draw () {
  const c = canvas.value; const p = pieces.value
  if (!c || !wrap.value || !p?.buckets.length) return
  const cs = getComputedStyle(document.documentElement)
  const done = cs.getPropertyValue('--accent').trim() || '#8b5cf6'
  const empty = cs.getPropertyValue('--track').trim() || 'rgba(255,255,255,.07)'
  const w = wrap.value.clientWidth
  const n = p.buckets.length
  const gap = 2
  const cell = n > 400 ? 8 : n > 150 ? 12 : 16
  const cols = Math.max(1, Math.floor((w + gap) / (cell + gap)))
  const rows = Math.ceil(n / cols)
  const h = rows * (cell + gap)
  const dpr = Math.min(2, devicePixelRatio || 1)
  c.width = w * dpr; c.height = h * dpr
  c.style.width = w + 'px'; c.style.height = h + 'px'
  const ctx = c.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const r = Math.min(4, cell / 3)
  for (let i = 0; i < n; i++) {
    const x = (i % cols) * (cell + gap); const y = Math.floor(i / cols) * (cell + gap)
    const v = p.buckets[i]
    ctx.beginPath(); ctx.roundRect(x, y, cell, cell, r)
    ctx.fillStyle = empty; ctx.fill()
    if (v > 0) { ctx.globalAlpha = 0.25 + v * 0.75; ctx.fillStyle = done; ctx.fill(); ctx.globalAlpha = 1 }
  }
}

onMounted(() => { nextTick(draw); ro = new ResizeObserver(draw); ro.observe(wrap.value) })
onBeforeUnmount(() => ro?.disconnect())
watch(pieces, () => nextTick(draw), { deep: false })
</script>

<style scoped>
.state { padding: 44px 10px; text-align: center; color: var(--text-3); font-size: 13px; }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
.stats div { display: grid; padding: 10px 12px; border-radius: var(--r-md); background: var(--surface-2); border: 1px solid var(--border); }
.stats b { font-size: 17px; letter-spacing: -.02em; }
.stats span { font-size: 11px; color: var(--text-3); text-transform: uppercase; letter-spacing: .06em; font-weight: 600; }
.map { padding: 12px; }
canvas { display: block; }
.legend { display: flex; gap: 16px; align-items: center; margin-top: 12px; font-size: 12px; color: var(--text-3); flex-wrap: wrap; }
.legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-inline-end: 6px; vertical-align: -1px; }
.a { background: var(--accent); } .b { background: color-mix(in srgb, var(--accent) 40%, transparent); } .c { background: var(--track); }
.legend em { margin-inline-start: auto; font-style: normal; }
</style>
