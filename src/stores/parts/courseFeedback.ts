/**
 * @file src/stores/parts/courseFeedback.ts
 * @description The courses store's replies to students' notes (心得回覆) and what each
 * student has seen of them.
 */
import { ref, type Ref } from 'vue'
import type { CourseFeedback, CourseFeedbackDb } from '@/types/courses'
import { createId } from '@/utils/id'
import { nowIso } from '@/utils/datetime'
import { MAX_LENGTH } from '@/utils/limits'
import { translate as t } from '@/i18n'
import { ApiError } from '@/utils/api'
import { usesBackend } from '@/utils/backendMode'
import {
  fetchFeedbackOverview,
  fetchStudentFeedback,
  markSeenOnServer,
  replyOnServer
} from '@/stores/parts/progressBackend'

type Result = { success: boolean; message: string }

/** A failed call as a result for the page; anything unexpected is rethrown */
function failed(err: unknown): { success: false; message: string } {
  if (err instanceof ApiError) return { success: false, message: err.message }
  throw err
}

export function createCourseFeedback({
  feedbackDb,
  feedbackSeenDb
}: {
  feedbackDb: Ref<CourseFeedbackDb>
  feedbackSeenDb: Ref<Record<string, Record<string, string>>>
}) {
  /**
   * Whether every student's replies are here. Until then a note without a reply may well have
   * one, so nothing should be called unanswered. Always true in the demo.
   */
  const feedbackOverviewReady = ref(!usesBackend())

  /** Replies to `student`'s notes on `courseId`, oldest first */
  function getFeedback(student: string, courseId: string): CourseFeedback[] {
    return feedbackDb.value[student]?.[courseId] ?? []
  }

  /** When `student` last looked at the replies on `courseId` ('' if never) */
  function feedbackSeenAt(student: string, courseId: string): string {
    return feedbackSeenDb.value[student]?.[courseId] ?? ''
  }

  /** Replies on `courseId` that `student` hasn't seen yet */
  function unreadFeedback(student: string, courseId: string): CourseFeedback[] {
    const seen = feedbackSeenAt(student, courseId)
    return getFeedback(student, courseId).filter((f) => f.createdAt > seen)
  }

  /** Courses with replies `student` hasn't seen yet */
  function coursesWithUnreadFeedback(student: string): string[] {
    return Object.keys(feedbackDb.value[student] ?? {}).filter(
      (courseId) => unreadFeedback(student, courseId).length > 0
    )
  }

  /** `student` has now seen every reply on `courseId` */
  function markFeedbackSeen(student: string, courseId: string): void {
    const unread = unreadFeedback(student, courseId)
    if (unread.length === 0) return
    const byCourse = (feedbackSeenDb.value[student] ??= {})
    // The newest reply's own time, so the mark doesn't depend on clocks agreeing
    byCourse[courseId] = unread.reduce((t, f) => (f.createdAt > t ? f.createdAt : t), '')
  }

  /**
   * Reply to a student's notes on a course. Blank replies, and ones longer than the limit
   * (MAX_LENGTH.feedbackReply, as the API), are not saved: returns undefined.
   */
  function addFeedback(
    student: string,
    courseId: string,
    author: string,
    message: string
  ): CourseFeedback | undefined {
    const text = message.trim()
    if (!text || text.length > MAX_LENGTH.feedbackReply) return undefined
    const entry: CourseFeedback = { id: createId('fb'), author, message: text, createdAt: nowIso() }
    const byCourse = (feedbackDb.value[student] ??= {})
    byCourse[courseId] = [...(byCourse[courseId] ?? []), entry]
    return entry
  }

  // ── With the backend (step 5; utils/backendMode.ts) ──────────────────────
  // The server's replies and read marks are put where the in-browser version keeps them, so the
  // pages (and what counts as new) work the same way.

  /** One student's replies and read marks (their own page) */
  async function loadFeedback(student: string): Promise<Result> {
    try {
      const { courses, seenUpTo } = await fetchStudentFeedback(student)
      feedbackDb.value = { ...feedbackDb.value, [student]: courses }
      feedbackSeenDb.value = { ...feedbackSeenDb.value, [student]: seenUpTo }
      return { success: true, message: '' }
    } catch (err) {
      return failed(err)
    }
  }

  /** The replies of every student this person may see (teacher, pastor and parent pages) */
  async function loadFeedbackOverview(again = false): Promise<Result> {
    // While refreshing, the replies already here still tell which notes wait for one
    if (!again) feedbackOverviewReady.value = false
    try {
      feedbackDb.value = await fetchFeedbackOverview()
      feedbackOverviewReady.value = true
      return { success: true, message: '' }
    } catch (err) {
      return failed(err)
    }
  }

  /** Reply on the server; the same rules as addFeedback() are checked first */
  async function addFeedbackOnServer(
    student: string,
    courseId: string,
    message: string
  ): Promise<Result> {
    const text = message.trim()
    if (!text) return { success: false, message: '' }
    if (text.length > MAX_LENGTH.feedbackReply) {
      return {
        success: false,
        message: t('stores.courses.replyTooLong', { max: MAX_LENGTH.feedbackReply })
      }
    }
    try {
      const entry = await replyOnServer(student, courseId, text)
      const byCourse = (feedbackDb.value[student] ??= {})
      byCourse[courseId] = [...(byCourse[courseId] ?? []), entry]
      return { success: true, message: '' }
    } catch (err) {
      return failed(err)
    }
  }

  /**
   * The student has seen every reply on the course: marked here at once, then on the server
   * (if that fails, the mark comes back as new on the next visit, nothing is lost)
   */
  async function markFeedbackSeenOnServer(student: string, courseId: string): Promise<void> {
    if (unreadFeedback(student, courseId).length === 0) return
    markFeedbackSeen(student, courseId)
    try {
      await markSeenOnServer(student, courseId)
    } catch (err) {
      if (!(err instanceof ApiError)) throw err
    }
  }

  return {
    feedbackOverviewReady,
    loadFeedback,
    loadFeedbackOverview,
    addFeedbackOnServer,
    markFeedbackSeenOnServer,
    getFeedback,
    addFeedback,
    feedbackSeenAt,
    unreadFeedback,
    coursesWithUnreadFeedback,
    markFeedbackSeen
  }
}
