<template>
  <!-- A student who hasn't recorded a lecture for a while: ask how they are, not "you are late" -->
  <section v-if="days" class="quiet-notice glass-panel" role="status">
    <p class="quiet-title">{{ $t('student.quiet.title', { n: days }) }}</p>
    <p>{{ $t('student.quiet.record') }}</p>
    <p v-if="mentor">{{ $t('student.quiet.talkTo', { name: mentor }) }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useNow } from '@/composables/useNow'
import { quietDays } from '@/utils/activity'

defineProps<{
  /** The teacher or pastor who looks after the student, by name ('' without one) */
  mentor: string
}>()

const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const now = useNow()

const days = computed(() => {
  const me = authStore.currentUser?.username
  if (!me) return 0
  const lastActive = coursesStore.courses
    .map((c) => coursesStore.getStudentProgress(me, c.id).lastUpdated)
    .reduce((latest, at) => (at > latest ? at : latest), '')
  return quietDays(
    { lastActive, completedCount: coursesStore.getCompletedCourseCount(me) },
    coursesStore.courses.length,
    now.value
  )
})
</script>

<style scoped>
.quiet-notice {
  /* Across both columns of the page (the course list and the course detail) */
  grid-column: 1 / -1;
  padding: 1rem 1.5rem;
  border-left: 4px solid var(--primary);
  line-height: 1.6;
  color: var(--text-secondary);
}

.quiet-notice p {
  margin: 0;
}

.quiet-title {
  font-weight: 700;
  color: var(--text-primary);
}
</style>
