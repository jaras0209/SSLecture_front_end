<template>
  <div v-if="total > step" class="show-more">
    <p ref="status" class="show-more-status" tabindex="-1" role="status">
      {{ $t('common.shownOf', { shown, total }) }}
    </p>
    <button v-if="shown < total" type="button" class="btn btn-outline btn-sm" @click="more">
      {{ $t('common.showMore', { n: Math.min(step, total - shown) }) }}
    </button>
  </div>
</template>

<script setup lang="ts">
/** Below a list shown in steps (useShowMore): how much of it is on screen, and the next step */
import { nextTick, ref } from 'vue'
import { ROWS_PER_STEP } from '@/composables/useShowMore'

const props = withDefaults(defineProps<{ shown: number; total: number; step?: number }>(), {
  step: ROWS_PER_STEP
})
const emit = defineEmits<{ more: [] }>()
const status = ref<HTMLElement | null>(null)

async function more() {
  emit('more')
  await nextTick()
  // The button is gone after the last step: don't drop a keyboard user back to the page's top
  if (props.shown >= props.total) status.value?.focus({ preventScroll: true })
}
</script>

<style scoped>
.show-more {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem 1rem;
  padding: 1rem;
}

.show-more-status {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-secondary);
}
</style>
