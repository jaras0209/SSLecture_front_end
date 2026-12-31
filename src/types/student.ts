/**
 * @file src/types/student.ts
 * @description Shared type definitions for student-related data structures.
 *
 * Centralizing types here prevents circular dependencies between composables
 * and UI components (e.g. useStudentList importing from TeacherStudentList.vue).
 */

import type { ListenSession } from './courses'

/**
 * Aggregated progress summary for a single student.
 * Consumed by TeacherStudentList, TeacherStudentDrawer, TeacherNotesDialog, and useStudentList.
 */
export interface StudentProgressSummary {
  username: string
  realName?: string
  avatarUrl: string
  completedCount: number
  totalProgressPercent: number
  /** Last recorded a lecture or came to a booked one; '' when they haven't started */
  lastActive: string
  /** For how many days they haven't been heard of, once it is time to ask how they are; else 0 */
  quietDays: number
  records: {
    courseTitle: string
    courseId: string
    listenedTime: number
    totalDuration: number
    percent: number
    completed: boolean
    notes: string
    lastUpdated: string
    /** Every listen, in the order they were added */
    sessions: ListenSession[]
  }[]
}
