<template>
  <div class="status-filters" role="group" :aria-label="label">
    <button
      v-for="f in options"
      :key="f.value"
      type="button"
      :class="['status-filter-btn', { active: model === f.value }]"
      :aria-pressed="model === f.value"
      @click="model = f.value"
    >
      {{ f.label }} <span class="filter-count">{{ f.count }}</span>
    </button>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
/** One choice at a time of what a list shows, each with how many that would be */
defineProps<{ options: { value: T; label: string; count: number }[]; label: string }>()
const model = defineModel<T>({ required: true })
</script>

<style scoped>
.status-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.status-filter-btn {
  padding: 0.35rem 0.85rem;
  font-size: 0.8rem;
  font-weight: 600;
  border: 1.5px solid rgba(99, 102, 241, 0.2);
  border-radius: 20px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}

.status-filter-btn.active {
  background: var(--primary);
  color: white;
  border-color: var(--primary);
}

.filter-count {
  font-size: 0.7rem;
  margin-left: 2px;
}
</style>
