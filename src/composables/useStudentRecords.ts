import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { useToast } from '@/composables/useToast'
import { usesBackend } from '@/utils/backendMode'
import type { CareLoadState } from '@/composables/useCareRoster'

/**
 * With the backend: load the signed-in student's listening records, the replies to them, the
 * lecturers to choose from and who cares for them (GET /progress/:me, /progress/:me/feedback,
 * /lecturers, /assignments), and say how it went, so the course cards don't say "not recorded yet" before the server has answered. In the
 * demo the state is 'ready' at once.
 */
export function useStudentRecords() {
  const authStore = useAuthStore()
  const coursesStore = useCoursesStore()
  const bookingsStore = useBookingsStore()
  const { toast } = useToast()
  const state = ref<CareLoadState>(usesBackend() ? 'loading' : 'ready')

  async function reload(): Promise<void> {
    const me = authStore.currentUser?.username
    if (!usesBackend() || !me) return
    state.value = 'loading'
    const results = await Promise.all([
      coursesStore.loadAssignments(),
      coursesStore.loadCourses(),
      coursesStore.loadProgress(me),
      coursesStore.loadFeedback(me),
      coursesStore.loadLecturers(),
      bookingsStore.loadBookings(),
      coursesStore.loadShining(me),
      coursesStore.loadThemes()
    ])
    const failed = results.find((r) => !r.success)
    state.value = failed ? 'failed' : 'ready'
    if (failed) toast(failed.message, 'error')
  }

  return { state, reload }
}
