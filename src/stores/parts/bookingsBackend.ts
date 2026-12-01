/**
 * @file src/stores/parts/bookingsBackend.ts
 * @description 聽課預約：呼叫後端的版本（usesBackend() 時，見 utils/backendMode.ts；第二階段）。
 *
 * 端點見 docs/backend_api_spec.md 第 10 節。前端把回應放進原本的資料（`sessionsDb`、`attendeesDb`），
 * 所以畫面照常運作；誰看得到哪些預約與學員由後端決定，看不到的學員只給人數（`hiddenAttendeeCount`）。
 */
import type { BookingAttendee, BookingPrep, BookingSession } from '@/types/bookings'
import { apiGet, apiPatch, apiPost } from '@/utils/api'

interface AttendeeView {
  sessionId: string
  studentUsername: string
  attendanceStatus: BookingAttendee['attendanceStatus']
  studentFeedback?: string | null
  teacherFeedback?: string | null
  feedbackAt?: string | null
  linkedListenSessionId?: string | null
  createdAt: string
  updatedAt: string
}

export interface SessionView {
  id: string
  courseId?: string | null
  courseTitle: string
  lecturerId?: string | null
  lecturerName: string
  lecturerTitle: string
  teacherUsername: string
  proposedAt: string
  confirmedAt?: string | null
  durationMinutes?: number | null
  status: BookingSession['status']
  cancelReason?: string | null
  prep: BookingPrep
  teacherSessionNotes?: string | null
  church?: string | null
  isGroupSession: boolean
  createdAt: string
  updatedAt: string
  attendees?: AttendeeView[] | null
  hiddenAttendeeCount?: number | null
}

/** The id the app keeps attendees under */
export const attendeeKey = (sessionId: string, username: string) => `att_${sessionId}_${username}`

export function sessionRecord(v: SessionView): BookingSession {
  return {
    id: v.id,
    courseId: v.courseId ?? '',
    courseTitle: v.courseTitle,
    lecturerId: v.lecturerId ?? '',
    lecturerName: v.lecturerName,
    lecturerTitle: v.lecturerTitle,
    teacherUsername: v.teacherUsername,
    proposedAt: v.proposedAt,
    confirmedAt: v.confirmedAt ?? undefined,
    durationMinutes: v.durationMinutes ?? 0,
    status: v.status,
    cancelReason: v.cancelReason ?? undefined,
    prep: {
      scriptures: v.prep?.scriptures ?? [],
      readingNotes: v.prep?.readingNotes ?? '',
      materials: v.prep?.materials ?? ''
    },
    teacherSessionNotes: v.teacherSessionNotes ?? '',
    church: v.church ?? '',
    isGroupSession: v.isGroupSession,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
    hiddenAttendeeCount: v.hiddenAttendeeCount ?? 0
  }
}

export function attendeeRecord(a: AttendeeView): BookingAttendee {
  return {
    id: attendeeKey(a.sessionId, a.studentUsername),
    sessionId: a.sessionId,
    studentUsername: a.studentUsername,
    attendanceStatus: a.attendanceStatus,
    studentFeedback: a.studentFeedback ?? '',
    teacherFeedback: a.teacherFeedback ?? '',
    feedbackAt: a.feedbackAt ?? undefined,
    linkedListenSessionId: a.linkedListenSessionId ?? undefined,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt
  }
}

/** Every booking this person may see, with the students they may see in each */
export function fetchBookings(): Promise<SessionView[]> {
  return apiGet<SessionView[]>('/bookings/sessions?includeAttendees=true')
}

const sessionPath = (id: string) => `/bookings/sessions/${encodeURIComponent(id)}`

export function createBookingOnServer(body: {
  courseId: string
  courseTitle: string
  lecturerId: string
  lecturerName: string
  lecturerTitle: string
  proposedAt: string
  durationMinutes: number
  prep: BookingPrep
  studentUsernames: string[]
  church: string
}): Promise<SessionView> {
  return apiPost<SessionView>('/bookings/sessions', body)
}

export function updateStatusOnServer(
  id: string,
  body: { status: 'confirmed' | 'cancelled'; confirmedAt?: string; cancelReason?: string }
): Promise<SessionView> {
  return apiPatch<SessionView>(`${sessionPath(id)}/status`, body)
}

export function completeOnServer(
  id: string,
  teacherSessionNotes: string,
  attendees: Record<
    string,
    Partial<Pick<BookingAttendee, 'attendanceStatus' | 'studentFeedback' | 'teacherFeedback'>>
  >
): Promise<SessionView> {
  return apiPost<SessionView>(`${sessionPath(id)}/complete`, { teacherSessionNotes, attendees })
}

export async function updateAttendeeOnServer(
  id: string,
  username: string,
  body: Partial<Pick<BookingAttendee, 'attendanceStatus' | 'studentFeedback' | 'teacherFeedback'>>
): Promise<BookingAttendee> {
  return attendeeRecord(
    await apiPatch<AttendeeView>(
      `${sessionPath(id)}/attendees/${encodeURIComponent(username)}`,
      body
    )
  )
}
