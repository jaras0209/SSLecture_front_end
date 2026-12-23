/**
 * @file src/stores/parts/progressBackend.ts
 * @description 聽課紀錄與講師：呼叫後端的版本（usesBackend() 時，見 utils/backendMode.ts；後端第一階段步驟 4）。
 *
 * 端點見 docs/backend_api_spec.md 第 4、5 節。前端把回應放進原本的資料（`progressDb`、`lecturers`），
 * 所以畫面照常運作；誰看得到誰的紀錄由後端決定。
 */
import type { CourseFeedback, Lecturer, ListenSession, ProgressRecord } from '@/types/courses'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '@/utils/api'

interface SessionView {
  id: string
  lecturer: string
  listenedAt: string
  notes: string
  createdAt: string
  updatedAt?: string | null
}

interface RecordView {
  courseId: string
  completed: boolean
  sessionCount: number
  lastUpdated?: string | null
  latestLecturer?: string | null
  sessions?: SessionView[] | null
}

export interface ProgressView {
  username: string
  completedCount: number
  totalCourses: number
  records: RecordView[]
}

interface LecturerView {
  id: string
  name: string
  title: string
  church?: string | null
  courseIds: string[]
  linkedUsername?: string | null
}

/** One listen as the app keeps it */
function session(s: SessionView): ListenSession {
  return {
    id: s.id,
    lecturer: s.lecturer,
    listenedAt: s.listenedAt,
    notes: s.notes ?? '',
    createdAt: s.createdAt
  }
}

/**
 * A student's records as the app keeps them. Without the listens (the overview), a record still
 * says the course is done; the listens come when that student is opened (loadProgress).
 */
export function progressRecords(view: ProgressView): Record<string, ProgressRecord> {
  const records: Record<string, ProgressRecord> = {}
  for (const r of view.records) {
    // The server lists them newest first; the app keeps them in the order they were added
    const sessions = (r.sessions ?? []).map(session).reverse()
    records[r.courseId] = {
      courseId: r.courseId,
      completed: r.completed,
      notes: sessions.at(-1)?.notes ?? '',
      lastUpdated: r.lastUpdated ?? '',
      sessions,
      lecturer: r.latestLecturer ?? undefined
    }
  }
  return records
}

export function lecturerRecord(l: LecturerView): Lecturer {
  return {
    id: l.id,
    name: l.name,
    title: l.title,
    courseIds: l.courseIds,
    church: l.church ?? undefined,
    linkedUsername: l.linkedUsername ?? undefined
  }
}

/** One student's progress, with every listen (the student's own page, a teacher opening a student) */
export function fetchProgress(username: string): Promise<ProgressView> {
  return apiGet<ProgressView>(`/progress/${encodeURIComponent(username)}?includeSessions=true`)
}

/** The progress of every student this person may see, with every listen (the roster) */
export function fetchProgressOverview(): Promise<ProgressView[]> {
  return apiGet<ProgressView[]>('/progress?includeSessions=true')
}

const sessionsPath = (username: string, courseId: string) =>
  `/progress/${encodeURIComponent(username)}/${encodeURIComponent(courseId)}/sessions`

export async function addSessionOnServer(
  username: string,
  courseId: string,
  body: { lecturer: string; listenedAt: string; notes: string }
): Promise<ListenSession> {
  return session(await apiPost<SessionView>(sessionsPath(username, courseId), body))
}

export async function updateSessionOnServer(
  username: string,
  courseId: string,
  sessionId: string,
  patch: { lecturer?: string; listenedAt?: string; notes?: string }
): Promise<ListenSession> {
  return session(
    await apiPatch<SessionView>(
      `${sessionsPath(username, courseId)}/${encodeURIComponent(sessionId)}`,
      patch
    )
  )
}

export function deleteSessionOnServer(
  username: string,
  courseId: string,
  sessionId: string
): Promise<void> {
  return apiDelete<void>(`${sessionsPath(username, courseId)}/${encodeURIComponent(sessionId)}`)
}

export async function fetchLecturers(): Promise<Lecturer[]> {
  const list = await apiGet<{ items: LecturerView[] }>('/lecturers')
  return list.items.map(lecturerRecord)
}

/** `linkedUsername`: '' unlinks; undefined keeps the link (when changing) */
interface LecturerBody {
  name: string
  title: string
  courseIds: string[]
  church?: string
  linkedUsername?: string
}

export async function createLecturerOnServer(body: LecturerBody): Promise<Lecturer> {
  return lecturerRecord(await apiPost<LecturerView>('/lecturers', body))
}

export async function updateLecturerOnServer(id: string, body: LecturerBody): Promise<Lecturer> {
  return lecturerRecord(await apiPut<LecturerView>(`/lecturers/${encodeURIComponent(id)}`, body))
}

export function deleteLecturerOnServer(id: string): Promise<void> {
  return apiDelete<void>(`/lecturers/${encodeURIComponent(id)}`)
}

// ── Replies to students' notes (step 5) ─────────────────────────────────────

interface FeedbackView {
  id: string
  author: string
  authorName?: string | null
  message: string
  createdAt: string
}

/** The same instant always written the same way, so "newer than what was seen" compares right */
export function isoTime(value: string): string {
  const time = new Date(value)
  return Number.isNaN(time.getTime()) ? value : time.toISOString()
}

function reply(f: FeedbackView): CourseFeedback {
  return {
    id: f.id,
    author: f.author,
    authorName: f.authorName ?? undefined,
    message: f.message,
    createdAt: isoTime(f.createdAt)
  }
}

function repliesByCourse(courses: Record<string, FeedbackView[]>) {
  return Object.fromEntries(
    Object.entries(courses).map(([courseId, list]) => [courseId, list.map(reply)])
  )
}

/** One student's replies (oldest first) and how far they have read, by course */
export async function fetchStudentFeedback(username: string): Promise<{
  courses: Record<string, CourseFeedback[]>
  seenUpTo: Record<string, string>
}> {
  const data = await apiGet<{
    courses: Record<string, FeedbackView[]>
    seenUpTo: Record<string, string>
  }>(`/progress/${encodeURIComponent(username)}/feedback`)
  return {
    courses: repliesByCourse(data.courses ?? {}),
    seenUpTo: Object.fromEntries(
      Object.entries(data.seenUpTo ?? {}).map(([courseId, at]) => [courseId, isoTime(at)])
    )
  }
}

/** The replies of every student this person may see (teacher and pastor pages) */
export async function fetchFeedbackOverview(): Promise<
  Record<string, Record<string, CourseFeedback[]>>
> {
  const data = await apiGet<Record<string, Record<string, FeedbackView[]>>>('/feedback')
  return Object.fromEntries(
    Object.entries(data).map(([username, courses]) => [username, repliesByCourse(courses)])
  )
}

export async function replyOnServer(
  username: string,
  courseId: string,
  message: string
): Promise<CourseFeedback> {
  return reply(
    await apiPost<FeedbackView>(
      `/progress/${encodeURIComponent(username)}/${encodeURIComponent(courseId)}/feedback`,
      { message }
    )
  )
}

export function markSeenOnServer(username: string, courseId: string): Promise<unknown> {
  return apiPost(
    `/progress/${encodeURIComponent(username)}/${encodeURIComponent(courseId)}/feedback/seen`
  )
}
