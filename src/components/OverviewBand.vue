<template>
  <section class="band">
    <div class="card chartcard">
      <div class="top">
        <div class="big down">
          <span class="ico"><ArrowDown :size="16" /></span>
          <div><small>{{ $t('band.download') }}</small><b class="tabular">{{ speed(engine.global.downSpeed) }}</b></div>
        </div>
        <div class="big up">
          <span class="ico"><ArrowUp :size="16" /></span>
          <div><small>{{ $t('band.upload') }}</small><b class="tabular">{{ speed(engine.global.upSpeed) }}</b></div>
        </div>
        <div class="grow" />
        <div class="seg" role="tablist" :aria-label="$t('band.range')">
          <button v-for="r in ranges" :key="r.s" :class="{ on: ui.chartRange === r.s }" @click="ui.chartRange = r.s">{{ r.l }}</button>
        </div>
        <button class="btn btn-ghost btn-icon btn-sm" :title="$t('band.hide')" @click="ui.showOverview = false"><ChevronUp /></button>
      </div>
      <SpeedChart :down="engine.history.down" :up="engine.history.up" :range="ui.chartRange" :height="150" />
    </div>

    <div class="side">
      <div class="card mini">
        <div class="mh"><Activity :size="15" />{{ $t('band.torrents') }} <b class="tabular">{{ engine.torrents.length }}</b></div>
        <div class="stack">
          <i v-for="b in breakdown" :key="b.k" :style="{ width: b.w + '%', background: b.color }" />
        </div>
        <ul>
          <li v-for="b in breakdown.slice(0, 3)" :key="b.k"><i :style="{ background: b.color }" />{{ $t(b.k) }}<b class="tabular">{{ b.n }}</b></li>
        </ul>
      </div>
      <div class="card mini">
        <div class="mh"><Gauge :size="15" />{{ $t('band.lifetime') }} <b class="tabular grad-text">{{ lifetimeRatio.toFixed(2) }}×</b></div>
        <div class="life">
          <div><ArrowDown :size="13" style="color: var(--down)" /><span>{{ $t('band.downloaded') }}</span><b class="tabular">{{ bytes(engine.global.totals.downloaded) }}</b></div>
          <div><ArrowUp :size="13" style="color: var(--up)" /><span>{{ $t('band.uploaded') }}</span><b class="tabular">{{ bytes(engine.global.totals.uploaded) }}</b></div>
          <div><Gauge :size="13" style="color: var(--warn)" /><span>{{ $t('band.peak', { range: ranges.find(r => r.s === ui.chartRange)?.l }) }}</span><b class="tabular">{{ speed(peak) }}</b></div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { ArrowDown, ArrowUp, ChevronUp, Activity, Gauge } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { speed, bytes } from '../utils/format'
import SpeedChart from './SpeedChart.vue'
import { t } from '../i18n'

const ui = useUi()
const engine = useEngine()
const ranges = computed(() => [60, 120, 300, 900].map(s => ({ s, l: t('band.minShort', { n: s / 60 }) })))

const breakdown = computed(() => {
  const c = engine.counts
  const total = Math.max(1, engine.torrents.length)
  const other = Math.max(0, engine.torrents.length - c.downloading - c.seeding - c.paused)
  return [
    { k: 'status.downloading', n: c.downloading, color: 'var(--down)' },
    { k: 'status.seeding', n: c.seeding, color: 'var(--ok)' },
    { k: 'status.paused', n: c.paused, color: 'var(--text-3)' },
    { k: 'band.other', n: other, color: 'var(--warn)' }
  ].map(x => ({ ...x, w: (x.n / total) * 100 }))
})
const peak = computed(() => Math.max(0, ...engine.history.down.slice(-ui.chartRange)))
const lifetimeRatio = computed(() => {
  const t = engine.global.totals
  return t.downloaded ? t.uploaded / t.downloaded : t.uploaded ? 99 : 0
})
</script>

<style scoped>
.band { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 14px; margin-bottom: 18px; }
.chartcard { padding: 14px 16px 8px; overflow: hidden; }
.top { display: flex; align-items: center; gap: 22px; margin-bottom: 8px; }
.big { display: flex; align-items: center; gap: 11px; }
.ico { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--c); background: color-mix(in srgb, var(--c) 15%, transparent); }
.down { --c: var(--down); } .up { --c: var(--up); }
.big small { display: block; font-size: 11.5px; color: var(--text-3); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; line-height: 1.1; }
.big b { font-size: 22px; font-weight: 700; letter-spacing: -.025em; line-height: 1.15; }
.grow { flex: 1; }
.seg { display: inline-flex; padding: 3px; border-radius: var(--r-md); background: var(--surface-2); border: 1px solid var(--border); }
.seg button { border: 0; background: transparent; color: var(--text-3); height: 26px; padding: 0 10px; border-radius: 8px; font-size: 12px; font-weight: 650; transition: all .15s; }
.seg button:hover { color: var(--text); }
.seg button.on { background: var(--surface-3); color: var(--text); box-shadow: var(--shadow-sm); }
.side { display: grid; grid-template-rows: 1fr 1fr; gap: 14px; }
.mini { padding: 13px 15px; display: grid; gap: 10px; align-content: start; }
.mh { display: flex; align-items: center; gap: 7px; font-size: 12.5px; font-weight: 600; color: var(--text-2); }
.mh b { margin-inline-start: auto; font-size: 15px; color: var(--text); }
.stack { display: flex; height: 7px; border-radius: 99px; overflow: hidden; background: var(--track); gap: 2px; }
.stack i { height: 100%; transition: width .6s var(--ease); border-radius: 99px; }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 12.5px; color: var(--text-2); }
li { display: flex; align-items: center; gap: 8px; }
li i { width: 7px; height: 7px; border-radius: 50%; }
li b { margin-inline-start: auto; color: var(--text); }
.life { display: grid; gap: 7px; font-size: 12.5px; color: var(--text-2); }
.life div { display: flex; align-items: center; gap: 8px; }
.life b { margin-inline-start: auto; color: var(--text); }
@container view (max-width: 900px) { .band { grid-template-columns: minmax(0, 1fr); } .side { grid-template-columns: 1fr 1fr; grid-template-rows: auto; } }
@container view (max-width: 560px) { .top { gap: 12px; flex-wrap: wrap; } .side { display: none; } .big b { font-size: 18px; } }
</style>
