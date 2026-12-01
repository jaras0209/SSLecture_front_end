import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useCoursesStore } from '@/stores/courses'
import { useAuthStore } from '@/stores/auth'
import { setLocale } from '@/i18n'

type Call = { path: string; method: string; body?: Record<string, unknown>; auth?: string }
const calls: Call[] = []
let routes: Record<string, (call: Call) => Response> = {}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
const fail = (status: number, code: string) =>
  json(status, { success: false, error: { code, message: code } })

describe('teaching stats and page restrictions with the backend', () => {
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

  const stat = (extra: object = {}) => ({
    teacherUsername: 'teacher',
    year: 2026,
    church: '愛與話語',
    oneOnOne30: 3,
    oneToMany30: 1,
    oneOnOneShining: 0,
    oneToManyShining: 2,
    submittedAt: '2026-11-30T02:00:00.000Z',
    ...extra
  })

  it('keeps neither in storage, and loads the stats this person may see', async () => {
    localStorage.setItem('superstart_teaching_stats_db', JSON.stringify({ old_2025: {} }))
    localStorage.setItem('superstart_restrictions_db', JSON.stringify({ old: ['/shining'] }))
    setActivePinia(createPinia())
    const store = useCoursesStore()
    expect(store.getAllTeachingStats()).toEqual([])
    expect(localStorage.getItem('superstart_teaching_stats_db')).toBeNull()
    expect(localStorage.getItem('superstart_restrictions_db')).toBeNull()

    routes['GET /teaching-stats'] = () =>
      ok([stat(), stat({ year: 2025, church: null, submittedAt: null })])
    expect((await store.loadTeachingStats()).success).toBe(true)
    expect(store.getTeachingStats('teacher', 2026)).toMatchObject({
      oneOnOne30: 3,
      church: '愛與話語'
    })
    expect(store.getTeachingStats('teacher', 2025)).toMatchObject({
      church: '',
      submittedAt: undefined
    })
  })

  it('saves a year on the server and keeps what it answers', async () => {
    const store = useCoursesStore()
    routes['PUT /teaching-stats/teacher/2026'] = (call) => ok(stat({ ...call.body }))
    const form = { oneOnOne30: 5, oneToMany30: 1, oneOnOneShining: 0, oneToManyShining: 2 }
    expect((await store.saveTeachingStatsOnServer('teacher', 2026, form)).success).toBe(true)
    expect(calls.at(-1)?.body).toEqual(form)
    expect(store.getTeachingStats('teacher', 2026)?.oneOnOne30).toBe(5)

    routes['PUT /teaching-stats/teacher/2026'] = () => fail(403, 'FORBIDDEN')
    expect(await store.saveTeachingStatsOnServer('teacher', 2026, form)).toEqual({
      success: false,
      message: expect.any(String)
    })
    routes['GET /teaching-stats'] = () => fail(500, 'INTERNAL_ERROR')
    expect((await store.loadTeachingStats()).success).toBe(false)
  })

  it('an unreachable server is a failed result with a message', async () => {
    const store = useCoursesStore()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline')
      })
    )
    expect(await store.loadTeachingStats()).toEqual({ success: false, message: expect.any(String) })
  })

  it("the signed-in person's own closed pages come with their account", async () => {
    const store = useCoursesStore()
    const auth = useAuthStore()
    auth.currentUser = {
      username: 'student',
      role: 'student',
      loginMethod: 'credentials',
      restrictedPages: ['/shining']
    }
    expect(store.isPageRestricted('student', '/shining')).toBe(true)
    expect(store.isPageRestricted('student', '/student')).toBe(false)
    auth.currentUser = { username: 'student', role: 'student', loginMethod: 'credentials' }
    expect(store.isPageRestricted('student', '/shining')).toBe(false)
  })

  it("loads everyone's for the admin, and toggles on the server", async () => {
    const store = useCoursesStore()
    useAuthStore().currentUser = { username: 'admin', role: 'admin', loginMethod: 'credentials' }
    routes['GET /page-restrictions'] = () => ok({ student: ['/shining'] })
    expect((await store.loadRestrictions()).success).toBe(true)
    expect(store.isPageRestricted('student', '/shining')).toBe(true)

    routes['POST /admin/page-restrictions/student/toggle'] = () =>
      ok({ username: 'student', restrictedPages: [] })
    expect((await store.toggleRestrictionOnServer('student', '/shining')).success).toBe(true)
    expect(calls.at(-1)?.body).toEqual({ page: '/shining' })
    expect(store.isPageRestricted('student', '/shining')).toBe(false)

    routes['POST /admin/page-restrictions/student/toggle'] = () => fail(403, 'FORBIDDEN')
    expect((await store.toggleRestrictionOnServer('student', '/shining')).success).toBe(false)
    routes['GET /page-restrictions'] = () => fail(401, 'UNAUTHORIZED')
    expect((await store.loadRestrictions()).success).toBe(false)
  })
})
