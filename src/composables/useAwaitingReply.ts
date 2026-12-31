import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import type { StudentProgressSummary } from '@/types/student'
import { unansweredNotes } from '@/utils/listenNotes'

/**
 * How many of a student's notes still wait for a reply, for the teacher, pastor and admin pages.
 * Always 0 for parents: they read the notes but can't reply. Also 0 until the replies have come
 * from the server, so that answered notes are never shown as waiting.
 */
export function useAwaitingReply() {
  const authStore = useAuthStore()
  const coursesStore = useCoursesStore()

  /** On one course */
  function awaitingOn(username: string, record: StudentProgressSummary['records'][number]): number {
    if (authStore.currentUser?.role === 'parent' || !coursesStore.feedbackOverviewReady) return 0
    return unansweredNotes(record, coursesStore.getFeedback(username, record.courseId))
  }

  /** On all of the student's courses */
  function awaitingOf(student: StudentProgressSummary): number {
    return student.records.reduce((sum, r) => sum + awaitingOn(student.username, r), 0)
  }

  /** On all the courses of a student known only by username (no summary of them at hand) */
  function awaitingFor(username: string): number {
    if (!coursesStore.feedbackOverviewReady) return 0
    return Object.entries(coursesStore.progressDb[username] ?? {}).reduce(
      (sum, [courseId, record]) =>
        sum + unansweredNotes(record, coursesStore.getFeedback(username, courseId)),
      0
    )
  }

  return { awaitingOn, awaitingOf, awaitingFor }
}
