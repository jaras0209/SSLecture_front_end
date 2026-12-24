import { computed, reactive, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { useToast } from '@/composables/useToast'
import { usesBackend } from '@/utils/backendMode'
import type { CareLoadState } from '@/composables/useCareRoster'

/** What the student page asks the server for, each on its own */
const PARTS = [
  'progress',
  'courses',
  'lecturers',
  'feedback',
  'assignments',
  'shining',
  'bookings'
] as const
export type StudentPart = (typeof PARTS)[number]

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
  const authStore = useAuthStore()
  const coursesStore = useCoursesStore()
  const bookingsStore = useBookingsStore()
  const { toast } = useToast()

  const all = <T>(value: T) =>
    Object.fromEntries(PARTS.map((p) => [p, value])) as Record<StudentPart, T>
  const parts = reactive(all<CareLoadState>(usesBackend() ? 'loading' : 'ready'))
  /** Parts the server has answered at least once, well or not */
  const answered = reactive(all(!usesBackend()))
  /** Goes up when someone else signs in: answers meant for the previous student are ignored */
  let visit = 0

  const request = (part: StudentPart, me: string) =>
    ({
      progress: () => coursesStore.loadProgress(me),
      courses: () => coursesStore.loadCourses(),
      lecturers: () => coursesStore.loadLecturers(),
      feedback: () => coursesStore.loadFeedback(me),
      assignments: () => coursesStore.loadAssignments(),
      shining: () => coursesStore.loadShining(me),
      bookings: () => bookingsStore.loadBookings()
    })[part]()

  async function load(which: readonly StudentPart[]): Promise<void> {
    const me = authStore.currentUser?.username
    if (!usesBackend() || !me || which.length === 0) return
    const mine = visit
    const results = await Promise.all(
      which.map(async (part) => {
        parts[part] = 'loading'
        const result = await request(part, me)
        if (mine === visit) {
          parts[part] = result.success ? 'ready' : 'failed'
          answered[part] = true
        }
        return result
      })
    )
    const failed = results.find((r) => !r.success)
    if (failed && mine === visit) toast(failed.message, 'error')
  }

  /** Ask again for what couldn't be loaded; what is on screen (and typed) stays */
  const reload = () => load(PARTS.filter((p) => parts[p] === 'failed'))

  // Another tab can sign in as another student while this page stays open
  watch(
    () => authStore.currentUser?.username,
    () => {
      if (!usesBackend()) return
      visit++
      Object.assign(parts, all('loading'))
      Object.assign(answered, all(false))
      void load(PARTS)
    }
  )
  void load(PARTS)

  /** The course page: its records, and a first answer for the rest so nothing jumps in later */
  const sermons = computed<CareLoadState>(() => {
    if (parts.progress !== 'ready') return parts.progress
    return COURSE_PAGE_EXTRAS.every((p) => answered[p]) ? 'ready' : 'loading'
  })
  /** What the course page is shown without */
  const missing = computed<CoursePageExtra[]>(() =>
    sermons.value === 'ready' ? COURSE_PAGE_EXTRAS.filter((p) => parts[p] !== 'ready') : []
  )
  const missingState = computed<CareLoadState>(() => {
    if (missing.value.length === 0) return 'ready'
    return missing.value.some((p) => parts[p] === 'failed') ? 'failed' : 'loading'
  })
  /** The Shining Project also shows how many courses are done */
  const shining = computed<CareLoadState>(() =>
    parts.shining !== 'ready' ? parts.shining : parts.progress
  )

  return { parts, sermons, missing, missingState, shining, reload }
}
