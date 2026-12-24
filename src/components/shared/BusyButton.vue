<template>
  <!-- aria-disabled, not disabled: the keyboard focus stays here. The page ignores the clicks
       (useBusy) -->
  <button :type="type" :aria-disabled="busy" :aria-busy="busy">
    <template v-if="busy">{{ busyText ?? $t('common.saving') }}</template>
    <slot v-else />
  </button>
</template>

<script setup lang="ts">
/** A button that says so while what it sent is being saved (see useBusy) */
withDefaults(defineProps<{ busy: boolean; busyText?: string; type?: 'button' | 'submit' }>(), {
  busyText: undefined,
  type: 'button'
})
</script>

<style scoped>
button[aria-disabled='true'] {
  opacity: 0.65;
  cursor: progress;
}
</style>
