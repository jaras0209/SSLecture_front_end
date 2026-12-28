/**
 * Step 4 with the backend (docs/backend_api_spec.md sections 4 and 5): listening records and
 * lecturers, against a fake server.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { setActivePinia, createPinia } from 'pinia'
import { useCoursesStore } from '@/stores/courses'
import { setLocale, translate as t } from '@/i18n'

type Call = { path: string; method: string; body?: Record<string, unknown>; auth?: string }
const calls: Call[] = []
let routes: Record<string, (call: Call) => Response> = {}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
const fail = (status: number, code: string) =>
  json(status, { success: false, error: { code, message: code } })

describe('listening records and lecturers with the backend', () => {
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

  const session = (id: string, at: string, lecturer = '張牧師', notes = '') => ({
    id,
    lecturer,
    listenedAt: at,
    notes,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: null
  })
  const progress = (username: string, records: object[]) => ({
    username,
    completedCount: records.length,
    totalCourses: 30,
    records
  })

  it('starts without the demo lecturers or records, and keeps neither in storage', () => {
    localStorage.setItem('superstart_progress_db', JSON.stringify({ old: {} }))
    setActivePinia(createPinia())
    const courses = useCoursesStore()
    expect(courses.lecturers).toEqual([])
    expect(courses.progressDb).toEqual({})
    expect(localStorage.getItem('superstart_progress_db')).toBeNull()
  })

  it("loads a student's records with every listen, oldest first", async () => {
    routes['GET /progress/s1?includeSessions=true'] = () =>
      ok(
        progress('s1', [
          {
            courseId: 'bible-01',
            completed: true,
            sessionCount: 2,
            lastUpdated: '2026-11-02T00:00:00Z',
            latestLecturer: '陳傳道',
            sessions: [
              session('b', '2026-11-02T10:00', '陳傳道', '第二次'),
              session('a', '2026-11-01T10:00')
            ]
          }
        ])
      )
    const courses = useCoursesStore()
    expect((await courses.loadProgress('s1')).success).toBe(true)
    const record = courses.getStudentProgress('s1', 'bible-01')
    expect(record.completed).toBe(true)
    expect(record.sessions.map((s) => s.id)).toEqual(['a', 'b'])
    expect(record.notes).toBe('第二次')
    expect(courses.getStudentProgress('s1', 'bible-02').completed).toBe(false)
  })

  it('loads every visible student for the roster, replacing what was here', async () => {
    routes['GET /progress?includeSessions=true'] = () =>
      ok([
        progress('s1', [
          {
            courseId: 'bible-01',
            completed: true,
            sessionCount: 1,
            sessions: [session('a', '2026-11-01T10:00')]
          }
        ]),
        progress('s2', [])
      ])
    const courses = useCoursesStore()
    courses.progressDb = { gone: {} }
    expect((await courses.loadProgressOverview()).success).toBe(true)
    expect(Object.keys(courses.progressDb)).toEqual(['s1', 's2'])
    routes['GET /progress?includeSessions=true'] = () => fail(401, 'UNAUTHORIZED')
    expect((await courses.loadProgressOverview()).success).toBe(false)
  })

  it('records a listen on the server, checking the same rules first', async () => {
    routes['POST /progress/s1/bible-01/sessions'] = (call) =>
      ok({ ...session('new', call.body!.listenedAt as string, call.body!.lecturer as string, 'n') })
    const courses = useCoursesStore()
    // Refused here: nothing is sent
    const missing = await courses.addListenSessionOnServer('s1', 'bible-01', {
      lecturer: ' ',
      listenedAt: '2026-11-01T10:00',
      notes: ''
    })
    expect(missing.success).toBe(false)
    expect(calls).toHaveLength(0)

    const result = await courses.addListenSessionOnServer('s1', 'bible-01', {
      lecturer: ' 張牧師 ',
      listenedAt: '2026-11-01T10:00',
      notes: 'n'
    })
    expect(result.success).toBe(true)
    expect(calls[0].body).toEqual({
      lecturer: '張牧師',
      listenedAt: '2026-11-01T10:00',
      notes: 'n'
    })
    const record = courses.getStudentProgress('s1', 'bible-01')
    expect(record).toMatchObject({ completed: true, notes: 'n' })
    expect(record.sessions.map((s) => s.id)).toEqual(['new'])

    routes['POST /progress/s1/bible-02/sessions'] = () => fail(403, 'FORBIDDEN')
    const refused = await courses.addListenSessionOnServer('s1', 'bible-02', {
      lecturer: '張',
      listenedAt: '2026-11-01T10:00',
      notes: ''
    })
    expect(refused).toEqual({ success: false, message: t('api.codes.FORBIDDEN') })
  })

  it('changes a listen on the server', async () => {
    routes['PATCH /progress/s1/bible-01/sessions/a'] = (call) =>
      ok({ ...session('a', '2026-11-01T10:00'), ...call.body, updatedAt: '2026-11-03T00:00:00Z' })
    const courses = useCoursesStore()
    courses.progressDb = {
      s1: {
        'bible-01': {
          courseId: 'bible-01',
          completed: true,
          notes: '',
          lastUpdated: '',
          sessions: [session('a', '2026-11-01T10:00')]
        }
      }
    }
    expect(
      (await courses.updateListenSessionOnServer('s1', 'bible-01', 'a', { notes: '改過' })).success
    ).toBe(true)
    expect(courses.getStudentProgress('s1', 'bible-01').sessions[0].notes).toBe('改過')
    expect(
      (await courses.updateListenSessionOnServer('s1', 'bible-01', 'nope', { notes: 'x' })).success
    ).toBe(false)
  })

  it('deletes a listen on the server, and keeps it here when refused', async () => {
    const courses = useCoursesStore()
    courses.progressDb = {
      s1: {
        'bible-01': {
          courseId: 'bible-01',
          completed: true,
          notes: '',
          lastUpdated: '',
          sessions: [session('a', '2026-11-01T10:00')]
        }
      }
    }
    routes['DELETE /progress/s1/bible-01/sessions/a'] = () => fail(403, 'FORBIDDEN')
    expect(await courses.deleteListenSessionOnServer('s1', 'bible-01', 'a')).toEqual({
      success: false,
      message: t('api.codes.FORBIDDEN')
    })
    expect(courses.getStudentProgress('s1', 'bible-01').sessions).toHaveLength(1)

    routes['DELETE /progress/s1/bible-01/sessions/a'] = () => ok(null)
    expect((await courses.deleteListenSessionOnServer('s1', 'bible-01', 'a')).success).toBe(true)
    expect(courses.getStudentProgress('s1', 'bible-01').completed).toBe(false)
  })

  it("keeps the server's course ids on lecturers: lecture-01 is a course there", async () => {
    const courseIds = ['lecture-01', 'lecture-15']
    const saved = { id: 'l-1', name: '陳傳道', title: 'preacher', church: '愛與話語', courseIds }
    routes['GET /lecturers'] = () => ok({ items: [{ ...saved, linkedUsername: null }] })
    const courses = useCoursesStore()
    expect((await courses.loadLecturers()).success).toBe(true)
    expect(courses.lecturers[0].courseIds).toEqual(courseIds)
  })

  it('loads, adds, changes and deletes lecturers on the server', async () => {
    const lec = (id: string, name: string, extra: object = {}) => ({
      id,
      name,
      title: 'pastor',
      church: '愛與話語',
      courseIds: ['bible-01'],
      linkedUsername: null,
      ...extra
    })
    routes['GET /lecturers'] = () => ok({ items: [lec('l-1', '張牧師')] })
    routes['POST /lecturers'] = (call) => ok(lec('l-2', call.body!.name as string))
    routes['PUT /lecturers/l-2'] = (call) =>
      ok(lec('l-2', call.body!.name as string, { linkedUsername: 'teacher' }))
    routes['DELETE /lecturers/l-1'] = () => ok(null)
    const courses = useCoursesStore()
    expect((await courses.loadLecturers()).success).toBe(true)
    expect(courses.lecturers.map((l) => l.id)).toEqual(['l-1'])

    // The same name and title in the church: refused here, nothing sent
    expect(
      (await courses.addLecturerOnServer('張牧師', '牧師', ['bible-01'], '愛與話語')).success
    ).toBe(false)
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)

    expect(
      (await courses.addLecturerOnServer(' 林長老 ', '長老', ['bible-02'], '愛與話語')).success
    ).toBe(true)
    expect(calls.at(-1)!.body).toMatchObject({ name: '林長老', title: 'elder' })
    expect(
      (
        await courses.updateLecturerOnServer(
          'l-2',
          '林長老',
          'elder',
          ['bible-02'],
          '愛與話語',
          'teacher'
        )
      ).success
    ).toBe(true)
    expect(courses.lecturers.find((l) => l.id === 'l-2')?.linkedUsername).toBe('teacher')
    // No account chosen: '' unlinks it on the server
    await courses.updateLecturerOnServer('l-2', '林長老', 'elder', [], '愛與話語', undefined)
    expect(calls.at(-1)!.body).toMatchObject({ linkedUsername: '' })

    expect((await courses.deleteLecturerOnServer('l-1')).success).toBe(true)
    expect(courses.lecturers.map((l) => l.id)).toEqual(['l-2'])
    routes['DELETE /lecturers/l-2'] = () => fail(403, 'FORBIDDEN')
    expect((await courses.deleteLecturerOnServer('l-2')).success).toBe(false)
    expect(courses.lecturers.map((l) => l.id)).toEqual(['l-2'])
  })

  it('loads replies and read marks, counts new ones, and marks them seen on the server', async () => {
    routes['GET /progress/s1/feedback'] = () =>
      ok({
        username: 's1',
        courses: {
          'bible-01': [
            {
              id: 'f1',
              author: 't',
              authorName: '王老師',
              message: '一',
              createdAt: '2026-11-01T00:00:00Z'
            },
            {
              id: 'f2',
              author: 't',
              authorName: '王老師',
              message: '二',
              createdAt: '2026-11-02T00:00:00.500Z'
            }
          ]
        },
        // the same instant as f1, written another way: still counts as seen
        seenUpTo: { 'bible-01': '2026-11-01T00:00:00.000Z' }
      })
    routes['POST /progress/s1/bible-01/feedback/seen'] = () =>
      ok({ courseId: 'bible-01', seenUpTo: '2026-11-02T00:00:00.500Z' })
    const courses = useCoursesStore()
    expect((await courses.loadFeedback('s1')).success).toBe(true)
    expect(courses.getFeedback('s1', 'bible-01')[0]).toMatchObject({
      authorName: '王老師',
      createdAt: '2026-11-01T00:00:00.000Z'
    })
    expect(courses.unreadFeedback('s1', 'bible-01').map((f) => f.id)).toEqual(['f2'])
    expect(courses.coursesWithUnreadFeedback('s1')).toEqual(['bible-01'])

    await courses.markFeedbackSeenOnServer('s1', 'bible-01')
    expect(courses.coursesWithUnreadFeedback('s1')).toEqual([])
    expect(calls.at(-1)).toMatchObject({
      method: 'POST',
      path: '/progress/s1/bible-01/feedback/seen'
    })
    // nothing new: nothing sent
    const sent = calls.length
    await courses.markFeedbackSeenOnServer('s1', 'bible-01')
    expect(calls).toHaveLength(sent)
  })

  it('keeps the mark here when the server cannot be told', async () => {
    const courses = useCoursesStore()
    courses.feedbackDb = {
      s1: {
        'bible-01': [
          { id: 'f1', author: 't', message: '一', createdAt: '2026-11-01T00:00:00.000Z' }
        ]
      }
    }
    routes['POST /progress/s1/bible-01/feedback/seen'] = () => fail(503, 'INTERNAL_ERROR')
    await courses.markFeedbackSeenOnServer('s1', 'bible-01')
    expect(courses.coursesWithUnreadFeedback('s1')).toEqual([])
  })

  it('loads every visible student’s replies, and replies on the server', async () => {
    routes['GET /feedback'] = () =>
      ok({
        s1: {
          'bible-01': [{ id: 'f1', author: 't', message: '一', createdAt: '2026-11-01T00:00:00Z' }]
        }
      })
    routes['POST /progress/s1/bible-01/feedback'] = (call) =>
      ok({
        id: 'f2',
        author: 't',
        authorName: '王老師',
        message: call.body!.message,
        createdAt: '2026-11-03T00:00:00Z'
      })
    const courses = useCoursesStore()
    expect(courses.feedbackOverviewReady).toBe(false)
    expect((await courses.loadFeedbackOverview()).success).toBe(true)
    expect(courses.feedbackOverviewReady).toBe(true)
    expect(Object.keys(courses.feedbackDb)).toEqual(['s1'])

    // blank: nothing sent, nothing to say; too long: said why
    expect(await courses.addFeedbackOnServer('s1', 'bible-01', '  ')).toEqual({
      success: false,
      message: ''
    })
    expect(
      (await courses.addFeedbackOnServer('s1', 'bible-01', 'x'.repeat(1001))).message
    ).not.toBe('')
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)

    expect((await courses.addFeedbackOnServer('s1', 'bible-01', ' 好 ')).success).toBe(true)
    expect(calls.at(-1)!.body).toEqual({ message: '好' })
    expect(courses.getFeedback('s1', 'bible-01').map((f) => f.id)).toEqual(['f1', 'f2'])

    routes['POST /progress/s1/bible-01/feedback'] = () => fail(403, 'FORBIDDEN')
    expect(await courses.addFeedbackOnServer('s1', 'bible-01', '好')).toEqual({
      success: false,
      message: t('api.codes.FORBIDDEN')
    })
    routes['GET /feedback'] = () => fail(401, 'UNAUTHORIZED')
    expect((await courses.loadFeedbackOverview()).success).toBe(false)
    expect(courses.feedbackOverviewReady).toBe(false)
    routes['GET /progress/s1/feedback'] = () => fail(403, 'STUDENT_NOT_VISIBLE')
    expect((await courses.loadFeedback('s1')).success).toBe(false)
  })

  it('takes the course catalog from the server, keeping the card look it has none of', async () => {
    const courses = useCoursesStore()
    const builtIn = courses.courses.map((c) => c.id)
    expect(builtIn).toHaveLength(30)
    routes['GET /courses'] = () =>
      ok({
        items: [
          { id: 'bible-01', title: '聖經時觀', category: 'bible', duration: 180 },
          {
            id: 'lecture-31',
            title: '新的課',
            category: 'lecture',
            description: '後端寫的介紹',
            coverColor: '#123456',
            duration: 600
          }
        ],
        total: 2
      })
    expect((await courses.loadCourses()).success).toBe(true)
    // a course added on the server shows; one no longer listed goes
    expect(courses.courses.map((c) => c.id)).toEqual(['bible-01', 'lecture-31'])
    const [first, added] = courses.courses
    expect(first.description).toBe('') // none of its own
    expect(first.coverColor).toContain('linear-gradient')
    expect(added).toMatchObject({
      title: '新的課',
      category: 'lecture',
      description: '後端寫的介紹',
      coverColor: '#123456',
      duration: 600
    })

    // when it can't be loaded, what was there stays
    routes['GET /courses'] = () => fail(500, 'INTERNAL_ERROR')
    expect((await courses.loadCourses()).success).toBe(false)
    expect(courses.courses.map((c) => c.id)).toEqual(['bible-01', 'lecture-31'])
  })

  it("shows the built-in courses under the database's ids until the list loads, or if it can't", async () => {
    // section 7.1's rows: ('bible-01', '聖經時觀', 'bible', 180, 1)
    const seed = [
      ...readFileSync('docs/database_schema.md', 'utf8').matchAll(
        /^ {2}\('((?:bible|lecture)-\d+)',\s*'([^']+)',\s*'(\w+)',\s*(\d+),/gm
      )
    ].map(([, id, title, category, duration]) => ({
      id,
      title,
      category,
      duration: Number(duration)
    }))
    expect(seed).toHaveLength(30)
    const courses = useCoursesStore()
    expect(courses.courses).toMatchObject(seed)

    routes['GET /courses'] = () => fail(500, 'INTERNAL_ERROR')
    routes['GET /progress/s1?includeSessions=true'] = () =>
      ok(
        progress('s1', [
          {
            courseId: 'lecture-01',
            completed: true,
            lastUpdated: '2026-11-01T00:00:00Z',
            sessions: [session('a', '2026-10-31T19:30')]
          }
        ])
      )
    expect((await courses.loadCourses()).success).toBe(false)
    await courses.loadProgress('s1')
    // what the server has recorded still shows on its course
    const lecture = courses.courses.find((c) => c.title === '三位一體')!
    expect(courses.getStudentProgress('s1', lecture.id).completed).toBe(true)
  })
})
