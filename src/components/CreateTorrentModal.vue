<template>
  <BaseModal :title="$t('hero.create')" :subtitle="$t('create.subtitle')" width="620px" @close="!busy && (ui.modals.create = false)" :closable="!busy">
    <div class="form">
      <label class="field">
        {{ $t('create.content') }}
        <div class="row">
          <input v-model="source" class="input mono" placeholder="C:\path\to\file-or-folder" spellcheck="false">
          <button class="btn" type="button" @click="picking = true"><FolderOpen />{{ $t('common.browse') }}</button>
        </div>
      </label>
      <div class="two">
        <label class="field">{{ $t('create.name') }} <span class="hint">{{ $t('create.optional') }}</span><input v-model="name" class="input" :placeholder="$t('create.namePlaceholder')"></label>
        <label class="field">{{ $t('create.pieceSize') }}
          <select v-model="pieceLength" class="select"><option v-for="p in pieces" :key="p.v" :value="p.v">{{ p.l }}</option></select>
        </label>
      </div>
      <label class="field">{{ $t('ov.comment') }} <span class="hint">{{ $t('create.optional') }}</span><input v-model="comment" class="input" :placeholder="$t('create.commentPlaceholder')"></label>
      <label class="field">{{ $t('tab.trackers') }} <span class="hint">{{ $t('create.onePerLine') }}</span>
        <textarea v-model="trackers" class="textarea mono" rows="4" spellcheck="false" style="font-size: 12px" />
      </label>
      <label class="priv">
        <BaseSwitch v-model="isPrivate" />
        <div><b>{{ $t('ov.private') }}</b><span>{{ $t('create.privateHint') }}</span></div>
      </label>
      <div class="note"><Info :size="15" />{{ $t('create.note') }}</div>
    </div>
    <template #footer>
      <button class="btn" :disabled="busy" @click="ui.modals.create = false">{{ $t('common.cancel') }}</button>
      <button class="btn btn-primary" :disabled="!valid || busy" @click="submit">
        <Loader v-if="busy" class="spin" /><Hammer v-else />{{ busy ? $t('create.hashing') : $t('create.submit') }}
      </button>
    </template>
    <FolderPicker v-if="picking" mode="any" :title="$t('create.pickTitle')" @close="picking = false" @pick="p => { source = p; picking = false }" />
  </BaseModal>
</template>

<script setup>
import { ref, computed } from 'vue'
import { FolderOpen, Hammer, Loader, Info } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { api } from '../api'
import { t, errText } from '../i18n'
import BaseModal from './BaseModal.vue'
import BaseSwitch from './BaseSwitch.vue'
import FolderPicker from './FolderPicker.vue'

const ui = useUi()
const engine = useEngine()

const source = ref('')
const name = ref('')
const comment = ref('')
const trackers = ref((engine.publicTrackers || []).join('\n'))
const isPrivate = ref(false)
const pieceLength = ref('')
const category = ref('')
const busy = ref(false)
const picking = ref(false)

const pieces = computed(() => [{ v: '', l: t('create.auto') }, ...[16, 64, 256, 512, 1024, 2048, 4096, 8192, 16384].map(k => ({ v: k * 1024, l: k >= 1024 ? `${k / 1024} MiB` : `${k} KiB` }))])
const valid = computed(() => source.value.trim().length > 0)

async function submit () {
  busy.value = true
  try {
    await api.create({
      path: source.value.trim(), name: name.value.trim() || undefined, comment: comment.value.trim() || undefined,
      trackers: isPrivate.value ? trackers.value.split(/\s+/).filter(Boolean) : trackers.value.split(/\s+/).filter(Boolean),
      private: isPrivate.value, pieceLength: pieceLength.value || undefined, category: category.value
    })
    ui.modals.create = false
  } catch (e) { ui.toast('error', t('create.failed'), errText(e)) } finally { busy.value = false }
}
</script>

<style scoped>
.form { display: grid; gap: 14px; }
.row { display: flex; gap: 8px; }
.two { display: grid; grid-template-columns: 1.4fr 1fr; gap: 12px; }
.field .hint { display: inline; margin-inline-start: 6px; }
.priv { display: flex; align-items: center; gap: 14px; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--r-md); cursor: pointer; }
.priv div { display: grid; } .priv b { font-size: 13.5px; } .priv span { font-size: 12px; color: var(--text-3); }
.note { display: flex; gap: 9px; align-items: flex-start; font-size: 12.5px; color: var(--text-2); padding: 10px 12px; border-radius: var(--r-md); background: color-mix(in srgb, var(--accent) 9%, transparent); border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent); }
.note svg { flex: none; color: var(--accent); margin-top: 1px; }
@media (max-width: 560px) { .two { grid-template-columns: 1fr; } }
</style>
