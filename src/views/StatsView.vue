<template>
  <div class="stats">
    <section class="card chart">
      <div class="head">
        <div class="legend">
          <span><i style="background: var(--down)" />{{ $t('band.download') }} <b class="tabular">{{ speed(g.downSpeed) }}</b></span>
          <span><i style="background: var(--up)" />{{ $t('band.upload') }} <b class="tabular">{{ speed(g.upSpeed) }}</b></span>
        </div>
        <div class="seg">
          <button v-for="r in ranges" :key="r.s" :class="{ on: range === r.s }" @click="range = r.s">{{ r.l }}</button>
        </div>
      </div>
      <SpeedChart :down="engine.history.down" :up="engine.history.up" :range="range" :height="280" />
      <div class="foot">
        <div><small>{{ $t('stats.avgDown') }}</small><b class="tabular">{{ speed(avg(win.d)) }}</b></div>
        <div><small>{{ $t('stats.peakDown') }}</small><b class="tabular">{{ speed(Math.max(0, ...win.d)) }}</b></div>
        <div><small>{{ $t('stats.avgUp') }}</small><b class="tabular">{{ speed(avg(win.u)) }}</b></div>
        <div><small>{{ $t('stats.peakUp') }}</small><b class="tabular">{{ speed(Math.max(0, ...win.u)) }}</b></div>
      </div>
    </section>

    <section class="cards">
      <div v-for="c in cards" :key="c.l" class="card sc" :style="{ '--c': c.c }">
        <span class="ic"><component :is="c.i" :size="17" /></span>
        <div><small>{{ c.l }}</small><b class="tabular">{{ c.v }}</b></div>
      </div>
    </section>

    <div class="two">
      <section class="card box">
        <h3>{{ $t('stats.status') }}</h3>
        <div v-if="!engine.torrents.length" class="empty">{{ $t('stats.noTorrents') }}</div>
        <div v-else class="donut">
          <svg viewBox="0 0 140 140" width="150" height="150">
            <circle cx="70" cy="70" r="52" fill="none" stroke="var(--track)" stroke-width="14" />
            <circle v-for="d in donut" :key="d.s" cx="70" cy="70" r="52" fill="none" :stroke="d.color" stroke-width="14" stroke-linecap="round" :stroke-dasharray="d.dash" :stroke-dashoffset="d.off" transform="rotate(-90 70 70)" />
            <text x="70" y="68" text-anchor="middle" class="big">{{ engine.torrents.length }}</text>
            <text x="70" y="86" text-anchor="middle" class="sm">{{ $t('band.torrents').toLowerCase() }}</text>
          </svg>
          <ul>
            <li v-for="d in donut" :key="d.s"><i :style="{ background: d.color }" />{{ d.label }}<b class="tabular">{{ d.n }}</b></li>
          </ul>
        </div>
      </section>

      <section class="card box">
        <h3>{{ $t('stats.mostUploaded') }}</h3>
        <div v-if="!top.length" class="empty">{{ $t('stats.nothingUploaded') }}</div>
        <div v-for="t in top" :key="t.id" class="bar">
          <div class="bl"><span class="truncate">{{ t.name }}</span><b class="tabular">{{ bytes(t.uploaded) }}</b></div>
          <div class="trk"><i :style="{ width: (t.uploaded / maxUp) * 100 + '%' }" /></div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { ArrowDown, ArrowUp, Gauge, Clock, Users, Network, HardDrive, Repeat2, Database } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { speed, bytes, duration, ratioStr } from '../utils/format'
import { STATUS, statusLabel } from '../utils/icons'
import { t } from '../i18n'
import SpeedChart from '../components/SpeedChart.vue'

const ui = useUi()
const engine = useEngine()
const ranges = computed(() => [{ s: 60, l: t('stats.min', { n: 1 }) }, { s: 300, l: t('stats.min', { n: 5 }) }, { s: 900, l: t('stats.min', { n: 15 }) }])
const range = computed({ get: () => (ranges.value.some(r => r.s === ui.chartRange) ? ui.chartRange : 300), set: v => { ui.chartRange = v } })

const win = computed(() => ({ d: engine.history.down.slice(-range.value), u: engine.history.up.slice(-range.value) }))
const avg = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0)
const g = computed(() => engine.global)
const ratio = computed(() => (g.value.totals.downloaded ? g.value.totals.uploaded / g.value.totals.downloaded : 0))

const cards = computed(() => [
  { i: ArrowDown, l: t('stats.dlSession'), v: bytes(g.value.session.downloaded), c: 'var(--down)' },
  { i: ArrowUp, l: t('stats.ulSession'), v: bytes(g.value.session.uploaded), c: 'var(--up)' },
  { i: Database, l: t('stats.dlAll'), v: bytes(g.value.totals.downloaded), c: 'var(--down)' },
  { i: Database, l: t('stats.ulAll'), v: bytes(g.value.totals.uploaded), c: 'var(--up)' },
  { i: Repeat2, l: t('stats.lifeRatio'), v: ratioStr(ratio.value), c: 'var(--ok)' },
  { i: Clock, l: t('stats.uptime'), v: duration(g.value.uptime), c: 'var(--warn)' },
  { i: Users, l: t('ov.connected'), v: g.value.peers, c: 'var(--accent)' },
  { i: Network, l: t('bar.dhtNodes'), v: g.value.dht === false ? t('stats.off') : g.value.dhtNodes, c: 'var(--accent)' },
  { i: HardDrive, l: t('stats.disk'), v: g.value.freeSpace != null ? bytes(g.value.freeSpace) : '—', c: 'var(--info)' }
])

const donut = computed(() => {
  const map = {}
  for (const t of engine.torrents) map[t.status] = (map[t.status] || 0) + 1
  const total = engine.torrents.length || 1
  let acc = 0
  const R = 52; const C = 2 * Math.PI * R
  return Object.entries(map).map(([s, n]) => {
    const len = (n / total) * C
    const seg = { s, n, color: STATUS[s]?.color || 'var(--text-3)', label: statusLabel(s), dash: `${Math.max(0, len - 3)} ${C}`, off: -acc }
    acc += len
    return seg
  })
})

const top = computed(() => [...engine.torrents].filter(t => t.uploaded > 0).sort((a, b) => b.uploaded - a.uploaded).slice(0, 6))
const maxUp = computed(() => Math.max(1, ...top.value.map(t => t.uploaded)))
</script>

<style scoped>
.stats { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; padding-top: 6px; }
.stats > * { min-width: 0; }
.chart { padding: 16px 18px 12px; }
.head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 12px; flex-wrap: wrap; }
.legend { display: flex; gap: 22px; font-size: 13px; color: var(--text-2); }
.legend span { display: flex; align-items: center; gap: 8px; }
.legend i { width: 10px; height: 10px; border-radius: 50%; }
.legend b { color: var(--text); font-size: 15px; }
.seg { display: inline-flex; padding: 3px; border-radius: var(--r-md); background: var(--surface-2); border: 1px solid var(--border); }
.seg button { border: 0; background: transparent; color: var(--text-3); height: 28px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; font-weight: 650; }
.seg button.on { background: var(--surface-3); color: var(--text); box-shadow: var(--shadow-sm); }
.foot { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border); }
.foot div { display: grid; } .foot small { color: var(--text-3); font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; } .foot b { font-size: 16px; letter-spacing: -.02em; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.sc { display: flex; align-items: center; gap: 13px; padding: 14px 16px; }
.ic { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); flex: none; }
.sc div { display: grid; } .sc small { font-size: 12px; color: var(--text-3); font-weight: 560; } .sc b { font-size: 19px; letter-spacing: -.025em; }
.two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: 16px; }
.box { padding: 16px 18px; }
h3 { margin: 0 0 14px; font-size: 14px; font-weight: 650; }
.empty { color: var(--text-3); font-size: 13px; padding: 20px 0; text-align: center; }
.donut { display: flex; align-items: center; gap: 24px; }
.donut circle { transition: stroke-dasharray .6s var(--ease), stroke-dashoffset .6s var(--ease); }
.big { font-size: 26px; font-weight: 750; fill: var(--text); } .sm { font-size: 10px; fill: var(--text-3); text-transform: uppercase; letter-spacing: .08em; }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 7px; flex: 1; font-size: 13px; color: var(--text-2); }
li { display: flex; align-items: center; gap: 9px; } li i { width: 9px; height: 9px; border-radius: 50%; } li b { margin-inline-start: auto; color: var(--text); }
.bar { margin-bottom: 12px; } .bl { display: flex; justify-content: space-between; gap: 12px; font-size: 12.5px; margin-bottom: 5px; } .bl b { color: var(--up); flex: none; }
.trk { height: 6px; border-radius: 9px; background: var(--track); overflow: hidden; } .trk i { display: block; height: 100%; border-radius: 9px; background: linear-gradient(90deg, var(--accent-2), var(--up)); transition: width .6s var(--ease); }
@media (max-width: 900px) { .two { grid-template-columns: 1fr; } .foot { grid-template-columns: repeat(2, 1fr); } }
</style>
