<template>
  <!-- For a student who has not recorded any lecture yet: what this page is for, in three steps -->
  <section v-if="shown" class="getting-started glass-panel" aria-labelledby="getting-started-title">
    <div class="getting-started-head">
      <h2 id="getting-started-title">👋 {{ $t('student.guide.title') }}</h2>
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        data-testid="guide-dismiss"
        @click="dismiss"
      >
        {{ $t('student.guide.dismiss') }}
      </button>
    </div>
    <ol class="getting-started-steps">
      <li>{{ $t('student.guide.step1') }}</li>
      <li>{{ $t('student.guide.step2', { button: $t('student.course.recordSession') }) }}</li>
      <li>
        {{ hasCaretaker ? $t('student.guide.step3') : $t('student.guide.step3NoCaretaker') }}
      </li>
    </ol>
    <p class="getting-started-more">{{ $t('student.guide.more') }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'

defineProps<{
  /** Whether someone (teacher, pastor or parent) looks after this student */
  hasCaretaker: boolean
}>()

const authStore = useAuthStore()
const coursesStore = useCoursesStore()

const username = computed(() => authStore.currentUser?.username ?? '')

/** Remembered on this device only: it is a hint, losing it just shows it again */
const storageKey = (user: string) => `superstart_guide_dismissed:${user}`

function readDismissed(user: string): boolean {
  try {
    return localStorage.getItem(storageKey(user)) === '1'
  } catch {
    return false
  }
}

const dismissedFor = ref(readDismissed(username.value) ? username.value : '')

const hasRecords = computed(() =>
  coursesStore.courses.some(
    (c) => coursesStore.getStudentProgress(username.value, c.id).sessions.length > 0
  )
)

const shown = computed(
  () => !!username.value && !hasRecords.value && dismissedFor.value !== username.value
)

function dismiss() {
  dismissedFor.value = username.value
  try {
    localStorage.setItem(storageKey(username.value), '1')
  } catch {
    /* storage refused: it will just show again next time */
  }
}
</script>

<style scoped>
.getting-started {
  /* Across both columns of the page (the course list and the course detail) */
  grid-column: 1 / -1;
  padding: 1.25rem 1.5rem;
  border-left: 4px solid var(--primary);
}

.getting-started-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.75rem;
}

.getting-started-head h2 {
  font-size: 1.15rem;
  margin: 0;
  color: var(--text-primary);
}

.getting-started-steps {
  margin: 0;
  padding-left: 1.4rem;
  display: grid;
  gap: 0.4rem;
  color: var(--text-primary);
  line-height: 1.6;
}

.getting-started-more {
  margin: 0.75rem 0 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

@media (max-width: 640px) {
  .getting-started {
    padding: 1rem;
  }

  .getting-started-head h2 {
    font-size: 1.05rem;
  }
}
</style>
