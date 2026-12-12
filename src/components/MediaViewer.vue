<template>
  <BaseModal :title="m.name" :subtitle="$t('media.subtitle', { size: bytes(m.length) })" width="980px" @close="ui.media = null">
    <div class="stage">
      <video v-if="kind === 'video'" :src="src" controls autoplay playsinline @error="failed = true" />
      <div v-else-if="kind === 'audio'" class="audio">
        <div class="disc" />
        <audio :src="src" controls autoplay @error="failed = true" />
      </div>
      <img v-else-if="kind === 'image'" :src="src" :alt="m.name" @error="failed = true">
      <div v-else class="nope">{{ $t('media.none') }}</div>
      <div v-if="failed" class="fail">
        <TriangleAlert :size="18" />
        <span>{{ $t('media.fail') }}</span>
      </div>
    </div>
    <template #footer>
      <span class="hint" style="margin-inline-end: auto">{{ $t('media.hint') }}</span>
      <a class="btn" :href="api.streamUrl(m.id, m.idx, true)" download><Download />{{ $t('media.download') }}</a>
      <button class="btn btn-primary" @click="ui.media = null">{{ $t('common.close') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Download, TriangleAlert } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { api } from '../api'
import { fileKind, bytes } from '../utils/format'
import BaseModal from './BaseModal.vue'

const ui = useUi()
const m = computed(() => ui.media)
const kind = computed(() => fileKind(m.value.name))
const src = computed(() => api.streamUrl(m.value.id, m.value.idx))
const failed = ref(false)
</script>

<style scoped>
.stage { display: grid; gap: 12px; }
video, img { width: 100%; max-height: 62vh; background: #000; border-radius: var(--r-lg); object-fit: contain; }
.audio { display: grid; justify-items: center; gap: 20px; padding: 30px 0; }
.disc { width: 150px; height: 150px; border-radius: 50%; background: conic-gradient(from 0deg, var(--accent), var(--accent-3), var(--accent-2), var(--accent)); box-shadow: 0 0 60px -10px var(--accent); animation: spin 6s linear infinite; position: relative; }
.disc::after { content: ''; position: absolute; inset: 40%; border-radius: 50%; background: var(--bg); }
audio { width: 100%; max-width: 520px; }
.nope { padding: 40px; text-align: center; color: var(--text-3); }
.fail { display: flex; gap: 10px; align-items: flex-start; padding: 11px 13px; border-radius: var(--r-md); font-size: 13px; color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); border: 1px solid color-mix(in srgb, var(--warn) 30%, transparent); }
</style>
