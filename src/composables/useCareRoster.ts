import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { useToast } from '@/composables/useToast'
import { usesBackend } from '@/utils/backendMode'

/** 'ready' also in the demo, where everything is already here */
export type CareLoadState = 'loading' | 'ready' | 'failed'

/**
 * With the backend: load the accounts, caretakers and listening records this person may see
 * (GET /users, GET /assignments, GET /progress) and the lecturers, for the teacher, pastor and
 * parent pages, and say how it went. In the demo the state is 'ready' at once.
 */
export function useCareRoster() {
  const authStore = useAuthStore()
  const coursesStore = useCoursesStore()
  const bookingsStore = useBookingsStore()
  const { toast } = useToast()
  const state = ref<CareLoadState>(usesBackend() ? 'loading' : 'ready')
  /**
   * The teacher's own yearly reports. Their form must wait for these: at zero before the server
   * has answered, saving it would replace what was reported.
   */
  const statsState = ref<CareLoadState>(usesBackend() ? 'loading' : 'ready')

  async function loadStats() {
    // Once shown, the form (and what is typed in it) stays while the rest is loaded again
    if (statsState.value !== 'ready') statsState.value = 'loading'
    const result = await coursesStore.loadTeachingStats()
    if (result.success) statsState.value = 'ready'
    else if (statsState.value !== 'ready') statsState.value = 'failed'
    return result
  }

  async function reload(): Promise<void> {
    if (!usesBackend()) return
    state.value = 'loading'
    const results = await Promise.all([
      authStore.loadVisibleAccounts(),
      coursesStore.loadAssignments(),
      coursesStore.loadCourses(),
      coursesStore.loadProgressOverview(),
      coursesStore.loadFeedbackOverview(),
      coursesStore.loadLecturers(),
      bookingsStore.loadBookings(),
      coursesStore.loadShiningOverview(),
      // a teacher's or pastor's own yearly report (others get an empty list)
      authStore.currentUser?.role === 'teacher' || authStore.currentUser?.role === 'pastor'
        ? loadStats()
        : Promise.resolve({ success: true, message: '' })
    ])
    const failed = results.find((r) => !r.success)
    state.value = failed ? 'failed' : 'ready'
    if (failed) toast(failed.message, 'error')
  }

  return { state, statsState, reload }
}
