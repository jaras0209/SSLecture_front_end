/**
 * How long ago someone was last heard of, for the reminders to look after people: teachers and
 * pastors see which students haven't been heard of for a while, students see it about
 * themselves, and pastors see which teachers haven't used the site.
 */

/** From this many days on it is worth asking how they are (about two missed Sundays) */
export const QUIET_DAYS = 14

/** Calendar days (local time) between a moment and today; null when there is no such moment */
export function daysSince(at: string | undefined, now: string | Date = new Date()): number | null {
  const then = new Date(at || NaN)
  if (Number.isNaN(then.getTime())) return null
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000
  return Math.max(0, day(new Date(now)) - day(then))
}

/** The latest of these moments; '' when there is none */
export function latest(...moments: (string | undefined)[]): string {
  return moments.reduce<string>(
    (last, at) => (at && !(Date.parse(at) <= Date.parse(last)) ? at : last),
    ''
  )
}

/**
 * Days since a student was last heard of (recorded a lecture, or came to a booked one), if it is
 * time to ask how they are; else 0. Who hasn't started counts from when they registered. Not for
 * those who have heard every course.
 */
export function quietDays(
  student: { lastActive: string; registeredAt?: string; completedCount: number },
  totalCourses: number,
  now?: string | Date
): number {
  if (student.completedCount >= totalCourses) return 0
  const days = daysSince(student.lastActive || student.registeredAt, now)
  return days !== null && days >= QUIET_DAYS ? days : 0
}
