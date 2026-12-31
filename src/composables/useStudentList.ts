import { computed } from 'vue'
import { useBookingsStore } from '@/stores/bookings'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import type { StudentProgressSummary } from '@/types/student'
import { defaultAvatarUrl } from '@/utils/avatar'
import { visibleStudents, viewerOf } from '@/utils/scope'
import { latest, quietDays } from '@/utils/activity'
import { useNow } from '@/composables/useNow'

/**
 * useStudentList — shared composable for teacher/pastor/parent views.
 *
 * Builds a reactive list of StudentProgressSummary objects based on the
 * current user's role and church. Eliminates duplicate logic that previously
 * existed in both TeacherDashboard.vue and TeacherStudentList.vue.
 *
 * Usage:
 *   const { studentsList } = useStudentList()
 */
export function useStudentList() {
  const authStore = useAuthStore()
  const coursesStore = useCoursesStore()
  const bookingsStore = useBookingsStore()
  // The day only: the list needn't be made again every minute
  const now = useNow()
  const today = computed(() => `${now.value.slice(0, 10)}T00:00`)

  const studentsList = computed<StudentProgressSummary[]>(() => {
    const students: StudentProgressSummary[] = []
    const me = authStore.currentUser

    // 1. Which students this user may see (rules in utils/scope.ts); usernames that only
    //    have progress records (legacy, no account) are candidates too
    // Read from the account (not the session copy), so a pastor's change to children or
    // gender applies without signing in again
    const viewer = (me && viewerOf(me.username, authStore.usersDb)) ?? {
      username: me?.username ?? '',
      role: me?.role ?? 'student',
      church: me?.church
    }
    const usernames = visibleStudents(
      viewer,
      authStore.usersDb,
      Object.keys(coursesStore.progressDb)
    )

    // 2. For each username, calculate completion metrics
    usernames.forEach((username) => {
      const records: StudentProgressSummary['records'] = []
      let totalCompleted = 0
      let lastActiveTime = ''
      let totalProgressSum = 0

      coursesStore.courses.forEach((course) => {
        const record = coursesStore.getStudentProgress(username, course.id)
        const percent = record.completed ? 100 : 0

        if (record.completed) totalCompleted++
        if (record.lastUpdated && (!lastActiveTime || record.lastUpdated > lastActiveTime)) {
          lastActiveTime = record.lastUpdated
        }

        totalProgressSum += percent
        records.push({
          courseTitle: course.title,
          courseId: course.id,
          listenedTime: record.durationListened ?? 0,
          totalDuration: course.duration,
          percent,
          completed: record.completed,
          notes: record.notes,
          lastUpdated: record.lastUpdated,
          sessions: record.sessions
        })
      })

      const totalProgressPercent =
        coursesStore.courses.length > 0
          ? Math.round(totalProgressSum / coursesStore.courses.length)
          : 0

      const account = authStore.usersDb[username]
      // A teacher sees only the bookings they made: with the backend the account says it too
      const lastActive = latest(
        lastActiveTime,
        bookingsStore.lastAttended[username],
        account?.lastAttendedAt
      )
      students.push({
        username,
        realName: account?.realName,
        avatarUrl: account?.avatarUrl || defaultAvatarUrl(username),
        completedCount: totalCompleted,
        totalProgressPercent,
        lastActive,
        quietDays: quietDays(
          { lastActive, registeredAt: account?.createdAt, completedCount: totalCompleted },
          coursesStore.courses.length,
          today.value
        ),
        records
      })
    })

    return students
  })

  return { studentsList }
}
