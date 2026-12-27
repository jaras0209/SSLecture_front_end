/**
 * Bookings with the backend (docs/backend_api_spec.md section 10), against a fake server.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useBookingsStore } from '@/stores/bookings'
import { useVisibleAttendees } from '@/composables/useVisibleAttendees'
import { setLocale, translate as t } from '@/i18n'

type Call = { path: string; method: string; body?: Record<string, unknown>; auth?: string }
const calls: Call[] = []
let routes: Record<string, (call: Call) => Response> = {}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
const fail = (status: number, code: string) =>
  json(status, { success: false, error: { code, message: code } })

describe('bookings with the backend', () => {
  beforeEach(() => {
    localStorage.clear()
    calls.length = 0
    routes = {}
    vi.stubEnv('VITE_DEMO_MODE', 'false')
    vi.stubEnv('VITE_API_BASE_URL', 'http://api.test')
    setLocale('zh-TW')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        const u = new URL(url, 'http://api.test')
        const headers = (init.headers ?? {}) as Record<string, string>
        const call: Call = {
          path: decodeURIComponent(u.pathname) + u.search,
          method: init.method ?? 'GET',
          body: init.body ? JSON.parse(init.body as string) : undefined,
          auth: headers['Authorization']
        }
        calls.push(call)
        const handler = routes[`${call.method} ${call.path}`]
        return handler ? handler(call) : fail(404, 'NOT_FOUND')
      })
    )
    setActivePinia(createPinia())
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  const future = '2099-01-01T10:00'
  const view = (id: string, extra: object = {}) => ({
    id,
    courseId: 'bible-01',
    courseTitle: '聖經時觀',
    lecturerId: 'l-1',
    lecturerName: '張牧師',
    lecturerTitle: 'pastor',
    teacherUsername: 'teacher',
    proposedAt: future,
    confirmedAt: null,
    durationMinutes: 90,
    status: 'pending',
    cancelReason: null,
    prep: { scriptures: ['約翰福音 1:1'], readingNotes: '', materials: '' },
    teacherSessionNotes: '',
    church: '愛與話語',
    isGroupSession: false,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
    attendees: [
      {
        sessionId: id,
        studentUsername: 's1',
        attendanceStatus: 'invited',
        studentFeedback: '',
        teacherFeedback: '',
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z'
      }
    ],
    hiddenAttendeeCount: 0,
    ...extra
  })
  const booking = {
    courseId: 'bible-01',
    courseTitle: '聖經時觀',
    lecturerId: 'l-1',
    lecturerName: '張牧師',
    lecturerTitle: 'pastor',
    teacherUsername: 'teacher',
    proposedAt: future,
    durationMinutes: 90,
    prep: { scriptures: [], readingNotes: '', materials: '' },
    studentUsernames: ['s1'],
    church: '愛與話語'
  }

  it('starts empty, keeps nothing in storage, and loads what the server shows', async () => {
    localStorage.setItem('superstart_booking_sessions_db', JSON.stringify({ old: {} }))
    setActivePinia(createPinia())
    const bookings = useBookingsStore()
    expect(bookings.sessionsDb).toEqual({})
    expect(localStorage.getItem('superstart_booking_sessions_db')).toBeNull()

    routes['GET /bookings/sessions?includeAttendees=true'] = () =>
      ok([view('b-1', { hiddenAttendeeCount: 2, isGroupSession: true })])
    expect((await bookings.loadBookings()).success).toBe(true)
    expect(bookings.getSessionsByTeacher('teacher').map((s) => s.id)).toEqual(['b-1'])
    expect(bookings.getAttendeesForSession('b-1').map((a) => a.id)).toEqual(['att_b-1_s1'])
    // The students the server left out count as hidden
    // (with the stores just used: withSetup would start a fresh Pinia)
    const { attendeesOf } = useVisibleAttendees()
    expect(attendeesOf('b-1').hidden).toBeGreaterThanOrEqual(2)

    routes['GET /bookings/sessions?includeAttendees=true'] = () => fail(401, 'UNAUTHORIZED')
    expect((await bookings.loadBookings()).success).toBe(false)
  })

  it('proposes, confirms and cancels on the server, checking the time rules first', async () => {
    routes['POST /bookings/sessions'] = () => ok(view('b-1'))
    routes['PATCH /bookings/sessions/b-1/status'] = (call) =>
      ok(
        view('b-1', {
          status: call.body!.status,
          confirmedAt: call.body!.confirmedAt ?? null,
          cancelReason: call.body!.cancelReason ?? null
        })
      )
    const bookings = useBookingsStore()
    // a time already past: refused here, nothing sent
    expect(
      (await bookings.proposeSessionOnServer({ ...booking, proposedAt: '2020-01-01T10:00' }))
        .success
    ).toBe(false)
    expect(calls).toHaveLength(0)

    const made = await bookings.proposeSessionOnServer(booking)
    expect(made.success).toBe(true)
    expect(made.session?.id).toBe('b-1')
    expect(calls[0].body).toMatchObject({ studentUsernames: ['s1'], proposedAt: future })
    expect(calls[0].body).not.toHaveProperty('teacherUsername')

    // before the booking was made: refused here too
    const sent = calls.length
    expect((await bookings.confirmSessionOnServer('b-1', '2020-01-01T10:00')).success).toBe(false)
    expect(calls).toHaveLength(sent)
    expect((await bookings.confirmSessionOnServer('b-1', future)).success).toBe(true)
    expect(bookings.sessionsDb['b-1']).toMatchObject({ status: 'confirmed', confirmedAt: future })
    // only a pending booking is confirmed
    expect((await bookings.confirmSessionOnServer('b-1', future)).success).toBe(false)
    expect((await bookings.confirmSessionOnServer('nope', future)).success).toBe(false)

    expect((await bookings.cancelSessionOnServer('b-1', '講師有事')).success).toBe(true)
    expect(bookings.sessionsDb['b-1']).toMatchObject({
      status: 'cancelled',
      cancelReason: '講師有事'
    })
    routes['PATCH /bookings/sessions/b-1/status'] = () => fail(400, 'INVALID_STATUS_TRANSITION')
    expect((await bookings.cancelSessionOnServer('b-1', '')).success).toBe(false)
  })

  it('completes with attendance, records attendance and saves a student’s feedback on the server', async () => {
    const started = '2020-01-01T10:00'
    const bookings = useBookingsStore()
    routes['GET /bookings/sessions?includeAttendees=true'] = () =>
      ok([
        view('b-1', { status: 'confirmed', proposedAt: started, confirmedAt: started }),
        view('b-2', { status: 'confirmed', proposedAt: future, confirmedAt: future })
      ])
    await bookings.loadBookings()
    routes['POST /bookings/sessions/b-1/complete'] = (call) =>
      ok(
        view('b-1', {
          status: 'completed',
          confirmedAt: started,
          teacherSessionNotes: call.body!.teacherSessionNotes,
          attendees: [
            {
              sessionId: 'b-1',
              studentUsername: 's1',
              attendanceStatus: 'attended',
              teacherFeedback: '專心',
              createdAt: '2026-11-01T00:00:00Z',
              updatedAt: '2026-11-02T00:00:00Z'
            }
          ]
        })
      )
    routes['PATCH /bookings/sessions/b-1/attendees/s1'] = (call) =>
      ok({
        sessionId: 'b-1',
        studentUsername: 's1',
        attendanceStatus: call.body!.attendanceStatus ?? 'attended',
        studentFeedback: call.body!.studentFeedback ?? '',
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-03T00:00:00Z'
      })

    // not started yet: refused here
    expect((await bookings.finishSessionOnServer('b-2', '', {})).success).toBe(false)
    expect((await bookings.recordAttendanceOnServer('b-2', 's1', 'attended')).success).toBe(false)

    const attendees = { s1: { attendanceStatus: 'attended' as const, teacherFeedback: '專心' } }
    expect((await bookings.finishSessionOnServer('b-1', '很好', attendees)).success).toBe(true)
    expect(calls.at(-1)!.body).toEqual({ teacherSessionNotes: '很好', attendees })
    expect(bookings.sessionsDb['b-1'].status).toBe('completed')
    expect(bookings.attendeesDb['att_b-1_s1'].teacherFeedback).toBe('專心')

    expect((await bookings.recordAttendanceOnServer('b-1', 's1', 'absent')).success).toBe(true)
    expect(bookings.attendeesDb['att_b-1_s1'].attendanceStatus).toBe('absent')
    expect((await bookings.saveStudentFeedbackOnServer('b-1', 's1', '收穫很多')).success).toBe(true)
    expect(calls.at(-1)!.body).toEqual({ studentFeedback: '收穫很多' })
    expect(bookings.attendeesDb['att_b-1_s1'].studentFeedback).toBe('收穫很多')

    routes['PATCH /bookings/sessions/b-1/attendees/s1'] = () => fail(403, 'FORBIDDEN')
    expect(await bookings.saveStudentFeedbackOnServer('b-1', 's1', 'x')).toEqual({
      success: false,
      message: t('api.codes.FORBIDDEN')
    })
  })
})
