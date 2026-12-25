import { computed, type Ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { combined, useLoadParts } from '@/composables/useLoadParts'

/** The roster needs these: without them it would show nobody, or everyone uncared for at 0% */
const ROSTER = ['accounts', 'assignments', 'progress'] as const
/** The page works without these, but has to say so: "no bookings" may not be true */
const EXTRAS = ['courses', 'feedback', 'lecturers', 'bookings', 'shining'] as const
export type CarePart = (typeof ROSTER)[number] | (typeof EXTRAS)[number]

/**
 * With the backend: load the accounts, caretakers and listening records this person may see
 * (GET /users, /assignments, /progress) and everything around them, for the teacher, pastor and
 * parent pages, and say how it went. In the demo everything is 'ready' at once.
 *
 * @param rosterShown whether the tab on screen shows the roster (which then says itself how its
 *   own data is doing)
 */
export function useCareRoster(rosterShown: Ref<boolean>) {
  const authStore = useAuthStore()
  const coursesStore = useCoursesStore()
  const bookingsStore = useBookingsStore()

  const { parts, answered, reload } = useLoadParts({
    accounts: () => authStore.loadVisibleAccounts(),
    assignments: () => coursesStore.loadAssignments(),
    progress: () => coursesStore.loadProgressOverview(),
    courses: () => coursesStore.loadCourses(),
    feedback: (_me, again) => coursesStore.loadFeedbackOverview(again),
    lecturers: () => coursesStore.loadLecturers(),
    bookings: () => bookingsStore.loadBookings(),
    shining: () => coursesStore.loadShiningOverview(),
    // the teacher's own yearly reports; nobody else has the form on this page
    stats: () =>
      authStore.currentUser?.role === 'teacher'
        ? coursesStore.loadTeachingStats()
        : Promise.resolve({ success: true, message: '' })
  })

  const roster = computed(() => combined(ROSTER.map((p) => parts[p])))
  /**
   * The yearly report form must wait for what was reported: at zero before the server has
   * answered, saving it would replace that.
   */
  const stats = computed(() => parts.stats)

  /**
   * What the tab on screen is shown without. Next to the roster the rest is only worth a word once
   * it has failed; on the other tabs also while it first loads, instead of "none yet".
   */
  const missing = computed<CarePart[]>(() =>
    rosterShown.value
      ? EXTRAS.filter((p) => parts[p] !== 'ready' && answered[p])
      : [...ROSTER, ...EXTRAS].filter((p) => parts[p] !== 'ready')
  )
  const missingState = computed(() => combined(missing.value.map((p) => parts[p])))

  return { roster, stats, missing, missingState, reload }
}
