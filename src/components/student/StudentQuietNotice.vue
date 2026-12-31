<template>
  <!-- A student who hasn't been heard of for a while: ask how they are, not "you are late" -->
  <section v-if="days" class="quiet-notice glass-panel" role="status">
    <p class="quiet-title">
      {{
        lastActive
          ? $t('student.quiet.title', { n: days })
          : $t('student.quiet.titleNew', { n: days })
      }}
    </p>
    <p>{{ $t('student.quiet.record') }}</p>
    <p v-if="mentor">{{ $t('student.quiet.talkTo', { name: mentor }) }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { useNow } from '@/composables/useNow'
import { latest, quietDays } from '@/utils/activity'

defineProps<{
  /** The teacher or pastor who looks after the student, by name ('' without one) */
  mentor: string
}>()

const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const bookingsStore = useBookingsStore()
const now = useNow()

const username = computed(() => authStore.currentUser?.username ?? '')
const lastActive = computed(() =>
  latest(
    ...coursesStore.courses.map(
      (c) => coursesStore.getStudentProgress(username.value, c.id).lastUpdated
    ),
    bookingsStore.lastAttended[username.value]
  )
)
const days = computed(() =>
  quietDays(
    {
      lastActive: lastActive.value,
      registeredAt: authStore.currentUser?.createdAt,
      completedCount: coursesStore.getCompletedCourseCount(username.value)
    },
    coursesStore.courses.length,
    now.value
  )
)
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
