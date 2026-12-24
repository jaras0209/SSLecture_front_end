import { computed } from 'vue'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { combined, useLoadParts, type LoadState } from '@/composables/useLoadParts'

/** The course page works without these (the built-in course list, no replies shown, ...) */
const COURSE_PAGE_EXTRAS = ['courses', 'lecturers', 'feedback', 'assignments'] as const
export type CoursePageExtra = (typeof COURSE_PAGE_EXTRAS)[number]

/**
 * With the backend: load the signed-in student's listening records and everything around them
 * (GET /progress/:me, /courses, /lecturers, /progress/:me/feedback, /assignments, /shining/:me,
 * /bookings/sessions), and say per tab how it went. A tab waits for the data it can't do without:
 * the course cards must not say "not recorded yet", nor the Shining form be blank and saved over
 * what is there, before the server has answered. One request failing leaves the other tabs alone.
 * In the demo everything is 'ready' at once.
 */
export function useStudentRecords() {
  const coursesStore = useCoursesStore()
  const bookingsStore = useBookingsStore()

  const { parts, answered, reload } = useLoadParts({
    progress: (me) => coursesStore.loadProgress(me),
    courses: () => coursesStore.loadCourses(),
    lecturers: () => coursesStore.loadLecturers(),
    feedback: (me) => coursesStore.loadFeedback(me),
    assignments: () => coursesStore.loadAssignments(),
    shining: (me) => coursesStore.loadShining(me),
    bookings: () => bookingsStore.loadBookings()
  })

  /** The course page: its records, and a first answer for the rest so nothing jumps in later */
  const sermons = computed<LoadState>(() => {
    if (parts.progress !== 'ready') return parts.progress
    return COURSE_PAGE_EXTRAS.every((p) => answered[p]) ? 'ready' : 'loading'
  })
  /** What the course page is shown without */
  const missing = computed<CoursePageExtra[]>(() =>
    sermons.value === 'ready' ? COURSE_PAGE_EXTRAS.filter((p) => parts[p] !== 'ready') : []
  )
  const missingState = computed(() => combined(missing.value.map((p) => parts[p])))
  /** The Shining Project also shows how many courses are done */
  const shining = computed<LoadState>(() =>
    parts.shining !== 'ready' ? parts.shining : parts.progress
  )

  return { parts, sermons, missing, missingState, shining, reload }
}
