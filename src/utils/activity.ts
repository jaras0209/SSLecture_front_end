/**
 * How long ago someone was last heard of, for the reminders to look after people: teachers and
 * pastors see which students haven't recorded a lecture for a while, students see it about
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

/**
 * Days since a student last recorded a lecture, if it is time to ask how they are; else 0. Not for
 * those who haven't started (they have their own filter and guide) or have heard every course.
 */
export function quietDays(
  student: { lastActive: string; completedCount: number },
  totalCourses: number,
  now?: string | Date
): number {
  if (student.completedCount >= totalCourses) return 0
  const days = daysSince(student.lastActive, now)
  return days !== null && days >= QUIET_DAYS ? days : 0
}
