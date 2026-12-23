/**
 * Step 3 with the backend (docs/backend_api_spec.md section 6): the accounts and caretakers a person
 * may see, mentors, parent bindings, gender and the invite preview, against a fake server.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { setLocale, translate as t } from '@/i18n'
import { flushPersistence } from '@/utils/persist'

type Call = { path: string; method: string; body?: Record<string, unknown>; auth?: string }
const calls: Call[] = []
let routes: Record<string, (call: Call) => Response> = {}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ok = (data: unknown) => json(200, { success: true, data })
const fail = (status: number, code: string) =>
  json(status, { success: false, error: { code, message: code } })

const member = (username: string, role: string, extra: object = {}) => ({
  username,
  role,
  church: '愛與話語',
  displayName: null,
  realName: null,
  gender: null,
  avatarUrl: null,
  loginMethod: 'credentials',
  childUsernames: role === 'parent' ? [] : null,
  lastLoginAt: null,
  ...extra
})

describe('care with the backend', () => {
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
          path: decodeURIComponent(u.pathname),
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

  it("keeps other people's data out of this browser's storage, and forgets it on sign-out", async () => {
    // Left by an earlier version, or by the demo on the same site
    localStorage.setItem('superstart_users_db', JSON.stringify({ old: { role: 'student' } }))
    localStorage.setItem('superstart_student_teacher_db', JSON.stringify({ old: { teacher: 't' } }))
    localStorage.setItem('superstart_invite_codes', JSON.stringify({ X: { code: 'X' } }))
    setActivePinia(createPinia())
    routes['GET /users'] = () => ok([member('s.m', 'student', { realName: '王小明' })])
    routes['GET /assignments'] = () =>
      ok([{ studentUsername: 's.m', teacher: 't.m', pastor: null }])
    routes['POST /auth/logout'] = () => ok(null)
    const auth = useAuthStore()
    const courses = useCoursesStore()
    // No demo accounts, nothing from storage
    expect(auth.usersDb).toEqual({})
    expect(courses.studentTeacherDb).toEqual({})
    expect(auth.inviteCodesDb).toEqual({})
    for (const key of [
      'superstart_users_db',
      'superstart_student_teacher_db',
      'superstart_invite_codes'
    ]) {
      expect(localStorage.getItem(key), key).toBeNull()
    }

    auth.currentUser = { username: 'pa', role: 'pastor', loginMethod: 'credentials' }
    await auth.loadVisibleAccounts()
    await courses.loadAssignments()
    flushPersistence()
    expect(JSON.stringify({ ...localStorage })).not.toContain('王小明')
    expect(localStorage.getItem('superstart_users_db')).toBeNull()

    await auth.signOut()
    await Promise.resolve()
    expect(auth.usersDb).toEqual({})
    expect(auth.inviteCodesDb).toEqual({})
    await vi.waitFor(() => expect(courses.studentTeacherDb).toEqual({}))
  })

  it('keeps only the accounts the server lets this person see', async () => {
    routes['GET /users'] = () =>
      ok([
        member('t.m', 'teacher', { gender: 'male' }),
        member('s.m', 'student', { gender: 'male', realName: '王小明' })
      ])
    const auth = useAuthStore()
    expect((await auth.loadVisibleAccounts()).success).toBe(true)
    expect(Object.keys(auth.usersDb)).toEqual(['t.m', 's.m'])
    expect(auth.usersDb['s.m']).toMatchObject({
      role: 'student',
      gender: 'male',
      realName: '王小明'
    })
  })

  it('reports a refused list', async () => {
    routes['GET /users'] = () => fail(401, 'UNAUTHORIZED')
    expect((await useAuthStore().loadVisibleAccounts()).success).toBe(false)
  })

  it('loads the caretakers of the students this person may see', async () => {
    routes['GET /assignments'] = () =>
      ok([
        { studentUsername: 's.m', teacher: 't.m', pastor: null },
        { studentUsername: 's.f', teacher: null, pastor: 'pa' }
      ])
    const courses = useCoursesStore()
    expect((await courses.loadAssignments()).success).toBe(true)
    expect(courses.studentTeacherDb).toEqual({
      's.m': { teacher: 't.m', pastor: undefined },
      's.f': { teacher: undefined, pastor: 'pa' }
    })
  })

  it("shows the caretakers' names to people who can't see those accounts", async () => {
    routes['GET /assignments'] = () =>
      ok([
        {
          studentUsername: 's.m',
          teacher: 't.m',
          teacherName: '王老師',
          pastor: 'pa',
          pastorName: '陳牧師'
        }
      ])
    routes['PUT /assignments/s.m'] = () =>
      ok({ studentUsername: 's.m', teacher: 't.2', teacherName: '林老師', pastor: 'pa' })
    const courses = useCoursesStore()
    await courses.loadAssignments()
    expect(courses.getStudentCaretakerName('s.m', 'teacher')).toBe('王老師')
    expect(courses.getStudentCaretakerName('s.m', 'pastor')).toBe('陳牧師')
    expect(courses.getStudentCaretakerName('s.f', 'pastor')).toBe('')
    await courses.setCaretakerOnServer('s.m', 'teacher', 't.2')
    expect(courses.getStudentCaretakerName('s.m', 'teacher')).toBe('林老師')
    // an account they can see: its own name, which may be newer
    useAuthStore().usersDb['pa'] = { passwordHash: '', role: 'pastor', realName: '陳大牧師' }
    expect(courses.getStudentCaretakerName('s.m', 'pastor')).toBe('陳大牧師')
  })

  it('assigns and removes a mentor on the server', async () => {
    routes['PUT /assignments/s.m'] = () =>
      ok({ studentUsername: 's.m', teacher: 't.m', pastor: null })
    routes['DELETE /assignments/s.m/teacher'] = () => ok(null)
    const courses = useCoursesStore()
    expect((await courses.setCaretakerOnServer('s.m', 'teacher', 't.m')).success).toBe(true)
    expect(calls[0].body).toEqual({ teacher: 't.m' })
    expect(courses.getStudentCaretaker('s.m', 'teacher')).toBe('t.m')
    expect((await courses.setCaretakerOnServer('s.m', 'teacher', '')).success).toBe(true)
    expect(courses.getStudentCaretaker('s.m', 'teacher')).toBe('')
  })

  it("shows the server's refusal to assign a mentor who can't see the student", async () => {
    routes['PUT /assignments/s.f'] = () => fail(403, 'STUDENT_NOT_VISIBLE')
    const result = await useCoursesStore().setCaretakerOnServer('s.f', 'teacher', 't.m')
    expect(result).toEqual({ success: false, message: t('api.codes.STUDENT_NOT_VISIBLE') })
  })

  it('binds and unbinds a child on the server, keeping the parent’s list as the server says', async () => {
    routes['PUT /parents/par/children/s.f'] = () =>
      ok({ parentUsername: 'par', children: ['s.f', 's.m'] })
    routes['DELETE /parents/par/children/s.f'] = () =>
      ok({ parentUsername: 'par', children: ['s.m'] })
    const auth = useAuthStore()
    auth.usersDb['par'] = { passwordHash: '', role: 'parent', childUsernames: ['s.m'] }
    expect((await auth.setChildBinding('par', 's.f', true)).success).toBe(true)
    expect(auth.childrenOf('par')).toEqual(['s.f', 's.m'])
    expect((await auth.setChildBinding('par', 's.f', false)).success).toBe(true)
    expect(auth.childrenOf('par')).toEqual(['s.m'])
    routes['PUT /parents/par/children/sb'] = () => fail(400, 'VALIDATION_ERROR')
    expect((await auth.setChildBinding('par', 'sb', true)).success).toBe(false)
  })

  it('sets a gender on the server and passes on a mentor mismatch', async () => {
    routes['PUT /users/s.m/gender'] = (call) =>
      ok({ username: 's.m', gender: call.body!.gender, mentorMismatch: true })
    const auth = useAuthStore()
    auth.usersDb['s.m'] = { passwordHash: '', role: 'student', gender: 'male' }
    const result = await auth.setGenderOnServer('s.m', 'female')
    expect(result).toMatchObject({ success: true, mentorMismatch: true })
    expect(auth.usersDb['s.m'].gender).toBe('female')
    await auth.setGenderOnServer('s.m', undefined)
    expect(calls.at(-1)!.body).toEqual({ gender: null })
    expect(auth.usersDb['s.m'].gender).toBeUndefined()
    routes['PUT /users/s.m/gender'] = () => fail(403, 'FORBIDDEN')
    expect((await auth.setGenderOnServer('s.m', 'male')).success).toBe(false)
  })

  it('previews an invite code without signing in', async () => {
    routes['POST /auth/invite-codes/preview'] = () =>
      ok({
        role: 'parent',
        church: '愛與話語',
        expiresAt: '2026-12-07T00:00:00Z'
      })
    const result = await useAuthStore().previewInviteCode('SS-PAR-ABCD2345')
    expect(result.invite).toEqual({
      role: 'parent',
      church: '愛與話語',
      expiresAt: '2026-12-07T00:00:00Z'
    })
    expect(calls[0]).toMatchObject({ body: { code: 'SS-PAR-ABCD2345' }, auth: undefined })
    routes['POST /auth/invite-codes/preview'] = () => fail(400, 'INVALID_INVITE_CODE')
    expect(await useAuthStore().previewInviteCode('NOPE')).toEqual({
      success: false,
      message: t('api.codes.INVALID_INVITE_CODE')
    })
  })

  it('registers a parent with the chosen children', async () => {
    routes['POST /auth/register'] = () => ok({ user: { username: 'mom' } })
    routes['POST /auth/login'] = () => ok({ accessToken: 'a', refreshToken: 'r', expiresIn: 3600 })
    routes['GET /auth/me'] = () =>
      ok({ ...member('mom', 'parent', { childUsernames: ['s.m'] }), mustChangePassword: false })
    await useAuthStore().signUp({
      username: 'mom',
      password: 'Abc123!x',
      inviteCode: 'SS-PAR-ABCD2345',
      childUsernames: ['s.m']
    })
    expect(calls[0].body).toMatchObject({ childUsernames: ['s.m'] })
  })
})
