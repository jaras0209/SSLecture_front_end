<template>
  <!-- Course Section -->
  <section class="courses-section">
    <div class="section-title-row">
      <h3 aria-level="2"><AppIcon name="book" /> {{ $t('profile.student.courseTitle') }}</h3>
      <div class="filter-tabs">
        <button
          v-for="tab in filterTabs"
          :key="tab"
          :class="['filter-btn', { active: currentFilter === tab }]"
          :aria-pressed="currentFilter === tab"
          @click="chooseFilter(tab)"
        >
          {{ $t(FILTER_LABELS[tab]) }}
        </button>
      </div>
    </div>

    <div class="courses-grid">
      <div
        v-for="{ course, completed, sessionCount, latestLecturer, unreadReplies } in courseCards"
        :key="course.id"
        class="course-card glass-panel"
        :class="{ 'card-selected': selectedCourseId === course.id }"
        :data-course-id="course.id"
        role="button"
        tabindex="0"
        :aria-pressed="selectedCourseId === course.id"
        @click="emit('select-course', course)"
        @keydown.enter.prevent="emit('select-course', course)"
        @keydown.space.prevent="emit('select-course', course)"
      >
        <div class="card-cover" :style="{ background: course.coverColor }">
          <span class="category-badge">{{
            course.category === 'bible'
              ? $t('profile.course.bibleBadge')
              : $t('profile.course.topicBadge')
          }}</span>
          <span v-if="completed" class="completed-check"
            ><AppIcon name="check" /> {{ $t('student.motivation.done') }}</span
          >
        </div>
        <div class="card-content">
          <h4 aria-level="3" class="course-title">{{ course.title }}</h4>
          <p v-if="course.description" class="course-desc">{{ course.description }}</p>

          <!-- Status info on card -->
          <div class="card-status-info mt-2">
            <!-- Listen count badge -->
            <span class="badge" :class="completed ? 'badge-teacher' : 'badge-student'">
              <template v-if="sessionCount > 0">
                <AppIcon name="headphones" />
                {{ $t('student.course.listenCount', { n: sessionCount }) }}
              </template>
              <template v-else>
                {{ $t('student.course.notRegistered') }}
              </template>
            </span>
            <!-- Replies from caretakers not seen yet -->
            <span v-if="unreadReplies > 0" class="badge badge-new-reply">
              <AppIcon name="reply" /> {{ $t('student.course.newReplies', { n: unreadReplies }) }}
            </span>
            <!-- Show latest session lecturer -->
            <span
              v-if="sessionCount > 0"
              class="lecturer-tag text-xs text-muted mt-1"
              style="display: block"
            >
              <AppIcon name="mic" /> {{ $t('student.course.lecturerLabel') }}：{{
                latestLecturer || $t('student.course.noLecturer')
              }}
            </span>
          </div>
        </div>
      </div>
      <p v-if="courseCards.length === 0" class="all-heard text-muted text-center">
        {{ $t('profile.course.allHeard') }}
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import { ref, computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import type { Course } from '@/stores/courses'

// ── Props & Emits ─────────────────────────────────────────────────────────────

defineProps<{
  selectedCourseId?: string | null
}>()

const emit = defineEmits<{
  'select-course': [course: Course]
}>()

// ── Stores ────────────────────────────────────────────────────────────────────

const authStore = useAuthStore()
const coursesStore = useCoursesStore()

// ── Filter State ──────────────────────────────────────────────────────────────

const filterTabs = ['all', 'bible', 'lecture', 'not-heard'] as const
type CourseFilter = (typeof filterTabs)[number]
const FILTER_LABELS: Record<CourseFilter, string> = {
  all: 'profile.course.all',
  bible: 'profile.course.bible',
  lecture: 'profile.course.topic',
  'not-heard': 'profile.course.notHeard'
}
const currentFilter = ref<CourseFilter>('all')
/** The courses already heard when 「還沒聽」 was pressed: one recorded since stays in the list */
const heardBefore = ref<ReadonlySet<string>>(new Set())

function chooseFilter(filter: CourseFilter) {
  currentFilter.value = filter
  const username = authStore.currentUser?.username || ''
  heardBefore.value = new Set(
    coursesStore.courses
      .filter((c) => coursesStore.getStudentProgress(username, c.id).sessions.length > 0)
      .map((c) => c.id)
  )
}

// ── Course Data ───────────────────────────────────────────────────────────────

const filteredCourses = computed(() => {
  if (currentFilter.value === 'all') return coursesStore.courses
  if (currentFilter.value === 'not-heard')
    return coursesStore.courses.filter((c) => !heardBefore.value.has(c.id))
  return coursesStore.courses.filter((c) => c.category === currentFilter.value)
})

// ── Card Status ───────────────────────────────────────────────────────────────

// Look up each course's progress once per render instead of once per template binding
const courseCards = computed(() => {
  const username = authStore.currentUser?.username || ''
  return filteredCourses.value.map((course) => {
    const { completed, sessions } = coursesStore.getStudentProgress(username, course.id)
    return {
      course,
      completed,
      sessionCount: sessions.length,
      latestLecturer: sessions[sessions.length - 1]?.lecturer ?? '',
      unreadReplies: coursesStore.unreadFeedback(username, course.id).length
    }
  })
})
</script>

<style scoped>
.badge-new-reply {
  margin-left: 0.35rem;
  background: rgba(245, 158, 11, 0.16);
  color: #92400e;
}

.filter-tabs {
  display: flex;
  background: rgba(255, 255, 255, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.6);
  padding: 0.2rem;
  border-radius: var(--radius-full);
}

/* Course Grid and Cards */
.courses-grid {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.course-card:hover {
  transform: translateY(-3px);
}

.card-cover {
  width: 160px;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.category-badge {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  background: rgba(0, 0, 0, 0.35);
  color: white;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.15rem 0.5rem;
  border-radius: var(--radius-full);
  backdrop-filter: blur(4px);
}

.completed-check {
  position: absolute;
  bottom: 0.75rem;
  right: 0.75rem;
  background: var(--secondary);
  color: white;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.15rem 0.5rem;
  border-radius: var(--radius-full);
  box-shadow: var(--shadow-sm);
}

.card-content {
  padding: 1.25rem;
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.all-heard {
  padding: 2rem 1rem;
}

.course-title {
  font-size: 1.15rem;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.course-desc {
  font-size: 0.85rem;
  color: var(--text-secondary);
  margin-bottom: 1rem;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/*
 * Phones: a compact row (a colour strip, then title and status) so several courses fit on a
 * screen; a description is left out, it is shown with the course once it is chosen
 */
@media (max-width: 640px) {
  .courses-grid {
    gap: 0.75rem;
  }

  /*
   * The page pads every .glass-panel on phones (padding: 1rem !important, StudentDashboard.page.css);
   * the colour strip runs to the card's edge as on wide screens
   */
  .course-card {
    padding: 0 !important;
  }

  .card-cover {
    width: 72px;
    min-height: 72px;
  }

  .category-badge {
    top: 0.5rem;
    left: 50%;
    transform: translateX(-50%);
    white-space: nowrap;
  }

  .completed-check {
    right: 50%;
    bottom: 0.5rem;
    transform: translateX(50%);
    white-space: nowrap;
    font-size: 0.65rem;
    padding: 0.1rem 0.4rem;
  }

  .card-content {
    padding: 0.7rem 0.85rem;
    justify-content: center;
  }

  .course-title {
    font-size: 1rem;
  }

  .course-desc {
    display: none;
  }

  .card-status-info {
    margin-top: 0.35rem;
  }

  /* Filter tabs: horizontal scroll */
  .filter-tabs {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    flex-wrap: nowrap;
    max-width: 100%;
  }
}

/* ── Card selected state ── */
.course-card.card-selected {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}
</style>

<style>
/*
 * Intentionally global: used by several components, element selectors / keyframes,
 * or rules whose look depends on cascade order against main.css and other global
 * styles (scoping would raise their specificity and change what wins).
 *
 * Every selector is guarded by :where(body:has(.student-dashboard)) so these rules only apply
 * while that page is on screen; otherwise they would keep applying to other pages
 * after the user switches account in the same tab. :where() adds no specificity.
 */
/* [css-migration] moved from StudentDashboard.vue */
:where(body:has(.student-dashboard)) .section-title-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  flex-wrap: wrap;
  gap: 1rem;
}

:where(body:has(.student-dashboard)) .course-card {
  display: flex;
  overflow: hidden;
  cursor: pointer;
  transition: all var(--transition-normal);
}
</style>
