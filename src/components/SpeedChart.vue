<template>
  <div ref="wrap" class="chart" dir="ltr" :style="{ height: height + 'px' }" @mousemove="onMove" @mouseleave="hover = null">
    <canvas ref="canvas" />
    <div v-if="tip()" class="tip glass" :style="{ left: Math.min(tip().x + 14, (wrap?.clientWidth || 0) - 170) + 'px' }">
      <div class="when">{{ tip().ago === 0 ? t('chart.now') : t('chart.ago', { n: tip().ago }) }}</div>
      <div class="row"><i style="background: var(--down)" />{{ speed(tip().down) }}</div>
      <div class="row"><i style="background: var(--up)" />{{ speed(tip().up) }}</div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { speed, niceMax } from '../utils/format'
import { t } from '../i18n'

const props = defineProps({
  down: { type: Array, default: () => [] },
  up: { type: Array, default: () => [] },
  range: { type: Number, default: 120 }, // seconds shown
  height: { type: Number, default: 180 },
  showAxis: { type: Boolean, default: true }
})

const wrap = ref(null)
const canvas = ref(null)
const hover = ref(null) // { x, i }
let raf = 0
let lastLen = -1
let lastTick = performance.now()
let shownMax = 1024
let colors = null
let frame = 0
let dpr = 1
let w = 0
let h = 0
let ro

function readColors () {
  const cs = getComputedStyle(document.documentElement)
  const g = n => cs.getPropertyValue(n).trim()
  colors = { down: g('--down'), up: g('--up'), grid: g('--border'), text: g('--text-3') }
}

function resize () {
  const el = wrap.value
  if (!el || !canvas.value) return
  dpr = Math.min(2, window.devicePixelRatio || 1)
  w = el.clientWidth
  h = props.height
  canvas.value.width = Math.round(w * dpr)
  canvas.value.height = Math.round(h * dpr)
  canvas.value.style.width = w + 'px'
  canvas.value.style.height = h + 'px'
}

function series (arr, n) {
  const out = arr.slice(-n)
  while (out.length < n) out.unshift(0)
  return out
}

// Draw a smooth curve through points using midpoint quadratic smoothing
function curve (ctx, pts) {
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2
    const my = (pts[i][1] + pts[i + 1][1]) / 2
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my)
  }
  const last = pts[pts.length - 1]
  ctx.lineTo(last[0], last[1])
}

function draw (now) {
  raf = requestAnimationFrame(draw)
  if (document.hidden || !canvas.value || !w) return
  if (frame++ % 45 === 0 || !colors) readColors()
  if (props.down.length !== lastLen) { lastLen = props.down.length; lastTick = now }

  const ctx = canvas.value.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  const n = Math.max(10, props.range)
  const d = series(props.down, n)
  const u = series(props.up, n)
  const padL = props.showAxis ? 46 : 0
  const padT = 10
  const padB = 4
  const plotW = w - padL - 4
  const plotH = h - padT - padB
  const step = plotW / (n - 2)
  const t = Math.min(1, (now - lastTick) / 1000)
  const shift = t * step

  const target = niceMax(Math.max(...d, ...u, 1))
  shownMax += (target - shownMax) * 0.08
  const max = shownMax

  // grid + labels
  ctx.font = '500 10.5px Inter Variable, system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 1
  for (let i = 0; i <= 4; i++) {
    const y = padT + (plotH * i) / 4
    ctx.strokeStyle = colors.grid
    ctx.setLineDash(i === 4 ? [] : [3, 5])
    ctx.beginPath(); ctx.moveTo(padL, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke()
    if (props.showAxis) {
      ctx.fillStyle = colors.text
      ctx.textAlign = 'right'
      ctx.fillText(i === 4 ? '0' : speed(max * (1 - i / 4)).replace('/s', ''), padL - 8, y + (i === 4 ? -6 : 0))
    }
  }
  ctx.setLineDash([])

  const toPts = arr => arr.map((v, i) => [padL + i * step - shift, padT + plotH - (v / max) * plotH])

  const paint = (arr, color, alpha) => {
    const pts = toPts(arr)
    ctx.save()
    ctx.beginPath(); ctx.rect(padL, 0, plotW + 8, h); ctx.clip()
    // fill
    ctx.beginPath()
    curve(ctx, pts)
    ctx.lineTo(pts[pts.length - 1][0], padT + plotH)
    ctx.lineTo(pts[0][0], padT + plotH)
    ctx.closePath()
    const g = ctx.createLinearGradient(0, padT, 0, padT + plotH)
    g.addColorStop(0, color + alpha)
    g.addColorStop(1, color + '00')
    ctx.fillStyle = g
    ctx.fill()
    // stroke with glow
    ctx.beginPath()
    curve(ctx, pts)
    ctx.shadowColor = color
    ctx.shadowBlur = 8
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.restore()
  }

  const hex = c => (c.startsWith('#') ? c : '#38bdf8')
  paint(u, hex(colors.up), '40')
  paint(d, hex(colors.down), '55')

  // hover crosshair
  if (hover.value) {
    const i = hover.value.i
    const x = padL + i * step - shift
    ctx.strokeStyle = colors.text
    ctx.globalAlpha = 0.5
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke()
    ctx.globalAlpha = 1
    for (const [arr, col] of [[d, colors.down], [u, colors.up]]) {
      const y = padT + plotH - (arr[i] / max) * plotH
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2)
      ctx.fillStyle = col; ctx.fill()
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke()
    }
  }
}

function onMove (e) {
  const rect = canvas.value.getBoundingClientRect()
  const padL = props.showAxis ? 46 : 0
  const n = Math.max(10, props.range)
  const step = (w - padL - 4) / (n - 2)
  const x = e.clientX - rect.left
  const i = Math.round((x - padL) / step)
  hover.value = i >= 0 && i < n ? { x, i } : null
}

function tip () {
  if (!hover.value) return null
  const n = Math.max(10, props.range)
  const d = series(props.down, n)
  const u = series(props.up, n)
  const i = hover.value.i
  return { down: d[i], up: u[i], ago: n - 1 - i, x: hover.value.x }
}

onMounted(() => {
  resize()
  ro = new ResizeObserver(resize)
  ro.observe(wrap.value)
  raf = requestAnimationFrame(draw)
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); ro?.disconnect() })
watch(() => props.height, resize)
</script>

<style scoped>
.chart { position: relative; width: 100%; min-width: 0; cursor: crosshair; overflow: hidden; }
canvas { position: absolute; inset: 0; display: block; }
.tip {
  position: absolute; top: 6px; pointer-events: none; padding: 8px 11px; border-radius: var(--r-md);
  font-size: 12px; font-weight: 600; min-width: 130px; box-shadow: var(--shadow-sm);
}
.when { color: var(--text-3); font-weight: 500; font-size: 11px; margin-bottom: 3px; }
.row { display: flex; align-items: center; gap: 7px; font-variant-numeric: tabular-nums; }
.row i { width: 8px; height: 8px; border-radius: 50%; }
</style>
