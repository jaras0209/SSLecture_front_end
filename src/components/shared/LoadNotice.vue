<template>
  <p v-if="state === 'loading'" class="load-notice" role="status">
    {{ loadingText ?? $t('teacher.roster.loading') }}
  </p>
  <p v-else-if="state === 'failed'" class="load-notice failed" role="alert">
    {{ failedText ?? $t('teacher.roster.loadFailed') }}
    <button type="button" class="btn btn-secondary btn-sm" @click="emit('reload')">
      {{ $t('teacher.roster.reload') }}
    </button>
  </p>
</template>

<script setup lang="ts">
/**
 * With the backend: something is still coming from the server, or couldn't be loaded (with a
 * button to try again). Shows nothing once it has loaded.
 */
import type { LoadState } from '@/composables/useLoadParts'

/** The texts default to the roster's (teacher pages) */
defineProps<{ state: LoadState; loadingText?: string; failedText?: string }>()
const emit = defineEmits<{ reload: [] }>()
</script>

<style scoped>
.load-notice {
  margin: 0;
  color: var(--text-muted, #64748b);
}
.load-notice.failed {
  color: #b91c1c;
  display: flex;
  gap: 0.75rem;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
}
</style>
