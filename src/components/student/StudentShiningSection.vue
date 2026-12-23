<template>
  <!-- 閃耀計畫的一個勾選區塊（項目見 utils/shiningForm.ts） -->
  <div class="glass-panel checklist-card">
    <h4 aria-level="4" class="shining-card-title">
      <AppIcon :name="ICONS[section.id]" /> {{ $t(`shiningForm.sections.${section.id}`) }}
    </h4>
    <template v-for="group in section.groups" :key="group.title ?? ''">
      <h5 v-if="group.title" aria-level="5" class="shining-group-title">
        <AppIcon name="star" /> {{ $t(`shiningForm.groups.${group.title}`) }}
      </h5>
      <div class="checklist-items" :class="{ 'two-columns': hasShortItems(section) }">
        <label
          v-for="item in group.items"
          :key="item"
          class="check-item-row"
          :class="{ 'special-progress-row': item === 'courses30' }"
        >
          <span class="check-box-wrapper">
            <input
              type="checkbox"
              :checked="isChecked(section.category, item)"
              :disabled="item === 'courses30' && allCoursesDone"
              @change="emit('toggle', section.category, item)"
            />
            <span class="styled-checkbox"></span>
          </span>
          <span v-if="item === 'courses30'" class="check-label-text-progress">
            <span>{{ itemLabel(section.category, item) }}</span>
            <span class="progress-sub">{{
              $t('student.shining.phase2ProgressSub', { count: completedCount })
            }}</span>
          </span>
          <span v-else class="check-label-text">{{ itemLabel(section.category, item) }}</span>
        </label>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppIcon, { type IconName } from '@/components/shared/AppIcon.vue'
import { useCoursesStore } from '@/stores/courses'
import { useShiningProject } from '@/composables/useShiningProject'
import {
  hasShortItems,
  type ShiningCategory,
  type ShiningItem,
  type ShiningSection,
  type ShiningSectionId
} from '@/utils/shiningForm'

defineProps<{ section: ShiningSection }>()
const emit = defineEmits<{ toggle: [category: ShiningCategory, item: ShiningItem] }>()

const ICONS: Record<ShiningSectionId, IconName> = {
  indicators: 'flame',
  reading: 'book',
  people: 'users',
  basics: 'church',
  evangelism: 'user-add',
  education: 'graduation',
  advancedEducation: 'mic',
  advanced: 'trophy'
}

const { username, completedCount, isChecked, itemLabel } = useShiningProject()

/** Every course is done, so "listened to all 30" is ticked by the progress and can't be unticked */
const allCoursesDone = computed(() => useCoursesStore().hasCompletedAllCourses(username.value))
</script>

<style scoped>
.shining-group-title {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 1rem;
  font-size: 1rem;
  font-weight: 700;
  color: var(--primary);
}

.checklist-items {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  margin-top: 1rem;
}

.shining-group-title + .checklist-items {
  margin-top: 0.6rem;
}

/* Short names go two to a row on phones, or the page gets very long */
@media (max-width: 768px) {
  .checklist-items.two-columns {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.85rem 0.5rem;
  }
}

.check-box-wrapper {
  position: relative;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
}

.styled-checkbox {
  position: absolute;
  top: 0;
  left: 0;
  height: 20px;
  width: 20px;
  background-color: #f1f5f9;
  border: 2px solid #cbd5e1;
  border-radius: 50%; /* Circles matching images */
  transition: all var(--transition-fast);
}

.check-box-wrapper input:checked + .styled-checkbox {
  background-color: var(--warning);
  border-color: var(--warning);
}

.check-box-wrapper input:checked + .styled-checkbox:after {
  content: '✓';
  position: absolute;
  color: white;
  font-weight: 700;
  font-size: 0.75rem;
  left: 4px;
  top: -1px;
}

/* Ticked by the progress itself: nothing to click */
.check-item-row:has(input:disabled) {
  cursor: default;
}

.check-label-text {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.check-label-text-progress {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.check-label-text-progress .progress-sub {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--primary);
}
</style>
