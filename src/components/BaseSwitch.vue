<template>
  <button type="button" role="switch" class="sw" :class="{ on: modelValue }" :aria-checked="modelValue" :disabled="disabled" @click="$emit('update:modelValue', !modelValue)">
    <span class="knob" />
  </button>
</template>

<script setup>
defineProps({ modelValue: Boolean, disabled: Boolean })
defineEmits(['update:modelValue'])
</script>

<style scoped>
.sw { position: relative; flex: none; width: 40px; height: 23px; border-radius: 999px; border: 1px solid var(--border-2); background: var(--surface-3); padding: 0; transition: background .2s, border-color .2s; }
.sw:disabled { opacity: .4; pointer-events: none; }
.knob { position: absolute; top: 2px; inset-inline-start: 2px; width: 17px; height: 17px; border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.35); transition: transform .25s var(--ease-spring); }
.sw.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); border-color: transparent; }
.sw.on .knob { transform: translateX(calc(17px * var(--dir))); }
</style>
