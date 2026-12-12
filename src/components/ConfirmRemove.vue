<template>
  <BaseModal :title="items.length === 1 ? 'Remove torrent?' : `Remove ${items.length} torrents?`" width="480px" @close="ui.removeIds = null">
    <ul class="names">
      <li v-for="t in items.slice(0, 4)" :key="t.id"><span class="truncate">{{ t.name }}</span><em>{{ bytes(t.size) }}</em></li>
      <li v-if="items.length > 4" class="more">and {{ items.length - 4 }} more…</li>
    </ul>
    <label class="opt" :class="{ danger: deleteFiles }">
      <div>
        <b>Also delete downloaded files</b>
        <span>{{ deleteFiles ? 'The data on disk will be permanently deleted. This cannot be undone.' : 'Files stay on disk — only the torrent is removed from Surge.' }}</span>
      </div>
      <BaseSwitch v-model="deleteFiles" />
    </label>
    <template #footer>
      <button class="btn" @click="ui.removeIds = null">Cancel</button>
      <button class="btn" :class="deleteFiles ? 'btn-danger-solid' : 'btn-danger'" :disabled="busy" @click="confirm"><Trash2 />{{ deleteFiles ? 'Delete torrent & files' : 'Remove torrent' }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Trash2 } from 'lucide-vue-next'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import BaseModal from './BaseModal.vue'
import BaseSwitch from './BaseSwitch.vue'
import { bytes } from '../utils/format'

const ui = useUi()
const engine = useEngine()
const deleteFiles = ref(false)
const busy = ref(false)
const items = computed(() => ui.removeIds.map(id => engine.byId.get(id)).filter(Boolean))

async function confirm () {
  busy.value = true
  await engine.remove(ui.removeIds, deleteFiles.value)
  ui.selection = ui.selection.filter(id => !ui.removeIds.includes(id))
  if (ui.removeIds.includes(ui.drawerId)) ui.closeDrawer()
  ui.removeIds = null
}
</script>

<style scoped>
.names { list-style: none; margin: 0 0 14px; padding: 0; display: grid; gap: 6px; }
.names li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 12px; border-radius: var(--r-sm); background: var(--surface-2); font-size: 13px; font-weight: 550; }
.names em { font-style: normal; color: var(--text-3); flex: none; }
.names .more { color: var(--text-3); background: none; }
.opt { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 14px; border-radius: var(--r-md); border: 1px solid var(--border); transition: all .2s; }
.opt div { display: grid; gap: 2px; }
.opt b { font-size: 13.5px; }
.opt span { font-size: 12px; color: var(--text-3); }
.opt.danger { border-color: color-mix(in srgb, var(--err) 45%, transparent); background: color-mix(in srgb, var(--err) 8%, transparent); }
.opt.danger span { color: var(--err); }
</style>
