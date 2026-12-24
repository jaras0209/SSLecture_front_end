/**
 * Shining projects with the backend (docs/backend_api_spec.md section 7), against a
 * fake server.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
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

describe('shining projects with the backend', () => {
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

  const blank = (username: string, extra: object = {}) => ({
    username,
    name: '',
    birthday: '',
    church: '',
    schoolGrade: '',
    faithPhase1: { worship: false, prayer: false },
    faithPhase2: { courses30: false },
    advancedChallenges: { witness: false },
    customChallenge: '',
    characterLectures: {},
    comingOfAgeTopics: {},
    updatedAt: null,
    ...extra
  })

  it('starts without projects, and keeps none in storage', () => {
    localStorage.setItem('superstart_shining_project_db', JSON.stringify({ old: {} }))
    setActivePinia(createPinia())
    const courses = useCoursesStore()
    expect(courses.shiningProjectDb).toEqual({})
    expect(localStorage.getItem('superstart_shining_project_db')).toBeNull()
  })

  it("loads a student's project and saves changes to it on the server", async () => {
    routes['GET /shining/s1'] = () => ok(blank('s1', { name: '王小明' }))
    routes['PATCH /shining/s1'] = (call) =>
      ok(
        blank('s1', {
          name: '王小明',
          ...(call.body as object),
          faithPhase1: {
            worship: !!(call.body!.faithPhase1 as Record<string, boolean> | undefined)?.worship
          }
        })
      )
    const courses = useCoursesStore()
    expect((await courses.loadShining('s1')).success).toBe(true)
    expect(courses.getShiningProject('s1').name).toBe('王小明')

    // a birthday in the future: refused here, nothing sent
    const sent = calls.length
    expect(
      (
        await courses.updateShiningBasicInfoOnServer('s1', {
          name: 'x',
          birthday: '2999-01-01',
          church: '',
          schoolGrade: ''
        })
      ).success
    ).toBe(false)
    expect(calls).toHaveLength(sent)

    expect(
      (await courses.updateShiningChecklistOnServer('s1', 'faithPhase1', 'worship', true)).success
    ).toBe(true)
    expect(calls.at(-1)!.body).toEqual({ faithPhase1: { worship: true } })
    expect(courses.getShiningProject('s1').faithPhase1.worship).toBe(true)

    routes['PATCH /shining/s1'] = () => fail(403, 'FORBIDDEN')
    expect(
      await courses.updateShiningBasicInfoOnServer('s1', {
        name: 'x',
        birthday: '',
        church: '',
        schoolGrade: ''
      })
    ).toEqual({ success: false, message: t('api.codes.FORBIDDEN') })
  })

  it('loads every visible student’s project for the roster', async () => {
    routes['GET /shining'] = () => ok({ s1: blank('s1', { schoolGrade: '國一' }) })
    const courses = useCoursesStore()
    expect((await courses.loadShiningOverview()).success).toBe(true)
    expect(courses.getShiningProject('s1').schoolGrade).toBe('國一')
    routes['GET /shining'] = () => fail(401, 'UNAUTHORIZED')
    expect((await courses.loadShiningOverview()).success).toBe(false)
  })
})
