<template>
  <BaseModal title="Create torrent" subtitle="Share a file or folder from this computer — Surge starts seeding it right away" width="620px" @close="!busy && (ui.modals.create = false)" :closable="!busy">
    <div class="form">
      <label class="field">
        Content to share
        <div class="row">
          <input v-model="source" class="input mono" placeholder="C:\path\to\file-or-folder" spellcheck="false">
          <button class="btn" type="button" @click="picking = true"><FolderOpen />Browse</button>
        </div>
      </label>
      <div class="two">
        <label class="field">Name <span class="hint">optional</span><input v-model="name" class="input" placeholder="Defaults to the file or folder name"></label>
        <label class="field">Piece size
          <select v-model="pieceLength" class="select"><option v-for="p in pieces" :key="p.v" :value="p.v">{{ p.l }}</option></select>
        </label>
      </div>
      <label class="field">Comment <span class="hint">optional</span><input v-model="comment" class="input" placeholder="Shown to people who download it"></label>
      <label class="field">Trackers <span class="hint">one per line</span>
        <textarea v-model="trackers" class="textarea mono" rows="4" spellcheck="false" style="font-size: 12px" />
      </label>
      <label class="priv">
        <BaseSwitch v-model="isPrivate" />
        <div><b>Private torrent</b><span>Disables DHT and peer exchange so only your trackers distribute it</span></div>
      </label>
      <div class="note"><Info :size="15" />The data is shared from its current location — nothing is copied. Keep Surge running to seed.</div>
    </div>
    <template #footer>
      <button class="btn" :disabled="busy" @click="ui.modals.create = false">Cancel</button>
      <button class="btn btn-primary" :disabled="!valid || busy" @click="submit">
        <Loader v-if="busy" class="spin" /><Hammer v-else />{{ busy ? 'Hashing…' : 'Create & seed' }}
      </button>
    </template>
    <FolderPicker v-if="picking" mode="any" title="Choose a file or folder to share" @close="picking = false" @pick="p => { source = p; picking = false }" />
  </BaseModal>
</template>

<script setup>
import { ref, computed } from 'vue'
import { FolderOpen, Hammer, Loader, Info } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { api } from '../api'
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

const pieces = [{ v: '', l: 'Auto (recommended)' }, ...[16, 64, 256, 512, 1024, 2048, 4096, 8192, 16384].map(k => ({ v: k * 1024, l: k >= 1024 ? `${k / 1024} MiB` : `${k} KiB` }))]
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
  } catch (e) { ui.toast('error', 'Could not create torrent', e.message) } finally { busy.value = false }
}
</script>

<style scoped>
.form { display: grid; gap: 14px; }
.row { display: flex; gap: 8px; }
.two { display: grid; grid-template-columns: 1.4fr 1fr; gap: 12px; }
.field .hint { display: inline; margin-left: 6px; }
.priv { display: flex; align-items: center; gap: 14px; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--r-md); cursor: pointer; }
.priv div { display: grid; } .priv b { font-size: 13.5px; } .priv span { font-size: 12px; color: var(--text-3); }
.note { display: flex; gap: 9px; align-items: flex-start; font-size: 12.5px; color: var(--text-2); padding: 10px 12px; border-radius: var(--r-md); background: color-mix(in srgb, var(--accent) 9%, transparent); border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent); }
.note svg { flex: none; color: var(--accent); margin-top: 1px; }
@media (max-width: 560px) { .two { grid-template-columns: 1fr; } }
</style>
