<template>
  <p v-if="state === 'loading'" class="care-load-notice" role="status">
    {{ loadingText ?? $t('teacher.roster.loading') }}
  </p>
  <p v-else-if="state === 'failed'" class="care-load-notice failed" role="alert">
    {{ failedText ?? $t('teacher.roster.loadFailed') }}
    <button type="button" class="btn btn-secondary btn-sm" @click="emit('reload')">
      {{ $t('teacher.roster.reload') }}
    </button>
  </p>
</template>

<script setup lang="ts">
/**
 * With the backend: the roster is still coming from the server, or couldn't be loaded (with a
 * button to try again). Shows nothing once it has loaded.
 */
import type { CareLoadState } from '@/composables/useCareRoster'

/** The texts default to the roster's (teacher pages); the student page says "your records" */
defineProps<{ state: CareLoadState; loadingText?: string; failedText?: string }>()
const emit = defineEmits<{ reload: [] }>()
</script>

<style scoped>
.care-load-notice {
  margin: 0;
  color: var(--text-muted, #64748b);
}
.care-load-notice.failed {
  color: #b91c1c;
  display: flex;
  gap: 0.75rem;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
}
</style>
