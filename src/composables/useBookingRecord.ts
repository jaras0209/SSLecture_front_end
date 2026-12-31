import { useCoursesStore } from '@/stores/courses'
import { bookingStart } from '@/utils/bookingRules'
import { usesBackend } from '@/utils/backendMode'
import type { BookingAttendee, BookingSession } from '@/stores/bookings'

type Booked = {
  session: Pick<BookingSession, 'courseId' | 'proposedAt' | 'confirmedAt'>
  attendee: Pick<BookingAttendee, 'studentUsername'>
}

/** A lecture the student was booked for, among their own listening records */
export function useBookingRecord() {
  const coursesStore = useCoursesStore()

  const listenedAt = ({ session }: Pick<Booked, 'session'>) => bookingStart(session).slice(0, 16)

  /** That course on that day, recorded from the booking or by hand */
  const recordsOf = (item: Booked) =>
    coursesStore
      .getStudentProgress(item.attendee.studentUsername, item.session.courseId)
      .sessions.filter((s) => s.listenedAt.slice(0, 10) === listenedAt(item).slice(0, 10))

  /**
   * The reflection on the booking changed: change it in the listening record too, where the
   * mentors reply to it. Only while the record still says what the booking said before: what the
   * student wrote there by hand stays, and clearing the one doesn't clear the other.
   * 'none': there was nothing to change.
   */
  async function carryOver(
    item: Booked,
    before: string,
    after: string
  ): Promise<'none' | 'changed' | 'failed'> {
    if (!after.trim() || after === before) return 'none'
    const record = recordsOf(item).find((s) => s.notes.trim() === before.trim())
    if (!record) return 'none'
    const { studentUsername } = item.attendee
    const { courseId } = item.session
    const result = usesBackend()
      ? await coursesStore.updateListenSessionOnServer(studentUsername, courseId, record.id, {
          notes: after
        })
      : coursesStore.updateListenSession(studentUsername, courseId, record.id, { notes: after })
    return result.success ? 'changed' : 'failed'
  }

  return { listenedAt, recordsOf, carryOver }
}
