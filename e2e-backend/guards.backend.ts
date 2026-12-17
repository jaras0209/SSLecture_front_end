/**
 * What the page refuses to send, the server refuses too: the API can be called without the page.
 * Each case sends one request the page would have stopped (a rule broken, a limit passed, a date
 * in the future, someone else's data) and expects the server's refusal. Skipped when the backend
 * has no bookings API yet (the last of the APIs these cases use).
 */
import { DEMO_PASSWORD, STRONG_PASSWORD, expect, newUsername, test, type Cleanup } from './fixtures'

const CHURCH = '愛與話語'
/** Another church of the list (CHURCHES in src/types/auth.ts) */
const OTHER_CHURCH = '主大明'

/** A date `days` from today in Taiwan, YYYY-MM-DD (the server judges "today" there) */
function taipeiDate(days: number): string {
  return new Date(Date.now() + days * 86_400_000 + 8 * 3_600_000).toISOString().slice(0, 10)
}

/** Who and what the cases act on, set up once for the file */
interface Setup {
  admin: string
  teacher: string
  parent: string
  boy: { name: string; token: string }
  girl: string
  far: string
  lecturerId: string
  lecturerName: string
  parentInvite: string
}

interface Case {
  what: string
  request: (s: Setup) => {
    method: string
    path: string
    body?: unknown
    token?: string
  }
  /** The status, and the error code the server answers with */
  refused: [number, string]
}

const long = (n: number) => 'x'.repeat(n)
const future = taipeiDate(3)

const cases: Case[] = [
  // Registering
  ...[
    ['without a church or an invite code', { church: undefined }, [400, 'CHURCH_REQUIRED']],
    ['with a blank church', { church: '' }, [400, 'CHURCH_REQUIRED']],
    ['with a church that does not exist', { church: '不存在的教會' }, [400, 'VALIDATION_ERROR']],
    ['with a weak password', { password: 'abcdef' }, [400, 'WEAK_PASSWORD']],
    ['with a space in the username', { username: 'amy lin' }, [400, 'VALIDATION_ERROR']]
  ].map(([what, change, refused]): Case => ({
    what: `registering ${what as string}`,
    request: () => ({
      method: 'POST',
      path: '/auth/register',
      body: {
        username: newUsername('guard'),
        password: STRONG_PASSWORD,
        church: CHURCH,
        ...(change as object)
      }
    }),
    refused: refused as [number, string]
  })),
  {
    what: 'registering with a parent invite code but no child',
    request: (s) => ({
      method: 'POST',
      path: '/auth/register',
      body: {
        username: newUsername('guard.mom'),
        password: STRONG_PASSWORD,
        inviteCode: s.parentInvite
      }
    }),
    refused: [400, 'VALIDATION_ERROR']
  },
  {
    what: 'a display name over 20 characters',
    request: (s) => ({
      method: 'PATCH',
      path: '/auth/me',
      body: { displayName: long(21) },
      token: s.boy.token
    }),
    refused: [400, 'VALIDATION_ERROR']
  },

  // A student's listening records and Shining Project
  {
    what: 'notes over 2000 characters on a listen',
    request: (s) => ({
      method: 'POST',
      path: `/progress/${s.boy.name}/bible-01/sessions`,
      body: { lecturer: '張牧師', listenedAt: '2026-01-02T10:00', notes: long(2001) },
      token: s.boy.token
    }),
    refused: [400, 'VALIDATION_ERROR']
  },
  {
    what: 'a listen in the future',
    request: (s) => ({
      method: 'POST',
      path: `/progress/${s.boy.name}/bible-01/sessions`,
      body: { lecturer: '張牧師', listenedAt: `${future}T10:00`, notes: '' },
      token: s.boy.token
    }),
    refused: [400, 'VALIDATION_ERROR']
  },
  {
    what: "a student recording another student's listen",
    request: (s) => ({
      method: 'POST',
      path: `/progress/${s.girl}/bible-01/sessions`,
      body: { lecturer: '張牧師', listenedAt: '2026-01-02T10:00', notes: '' },
      token: s.boy.token
    }),
    refused: [403, 'FORBIDDEN']
  },
  ...(
    [
      ['a birthday in the future', { birthday: future }],
      ['a name over 50 characters', { name: long(51) }],
      ['a custom challenge over 200 characters', { customChallenge: long(201) }]
    ] as const
  ).map(([what, body]): Case => ({
    what: `Shining Project: ${what}`,
    request: (s) => ({ method: 'PATCH', path: `/shining/${s.boy.name}`, body, token: s.boy.token }),
    refused: [400, 'VALIDATION_ERROR']
  })),
  {
    what: "Shining Project: a student changing another student's",
    request: (s) => ({
      method: 'PATCH',
      path: `/shining/${s.girl}`,
      body: { name: 'x' },
      token: s.boy.token
    }),
    refused: [403, 'FORBIDDEN']
  },
  {
    what: 'Shining Project: a lecture dated in the future',
    request: (s) => ({
      method: 'PATCH',
      path: `/shining/${s.boy.name}`,
      body: { characterLectures: { '品格力 - 自律': { speaker: '張牧師', date: future } } },
      token: s.teacher
    }),
    refused: [400, 'VALIDATION_ERROR']
  },

  // Who looks after whom
  {
    what: 'a (male) teacher taking a girl into their care',
    request: (s) => ({
      method: 'PUT',
      path: `/assignments/${s.girl}`,
      body: { teacher: 'teacher' },
      token: s.teacher
    }),
    refused: [403, 'STUDENT_NOT_VISIBLE']
  },
  {
    what: 'a teacher taking a student of another church into their care',
    request: (s) => ({
      method: 'PUT',
      path: `/assignments/${s.far}`,
      body: { teacher: 'teacher' },
      token: s.teacher
    }),
    refused: [403, 'STUDENT_NOT_VISIBLE']
  },
  {
    what: 'a teacher making someone else the mentor',
    request: (s) => ({
      method: 'PUT',
      path: `/assignments/${s.boy.name}`,
      body: { teacher: 'pastor' },
      token: s.teacher
    }),
    refused: [403, 'FORBIDDEN']
  },

  // Replies
  {
    what: 'a reply over 1000 characters',
    request: (s) => ({
      method: 'POST',
      path: `/progress/${s.boy.name}/bible-01/feedback`,
      body: { message: long(1001) },
      token: s.teacher
    }),
    refused: [400, 'VALIDATION_ERROR']
  },
  {
    what: 'a student replying to their own notes',
    request: (s) => ({
      method: 'POST',
      path: `/progress/${s.boy.name}/bible-01/feedback`,
      body: { message: 'hi' },
      token: s.boy.token
    }),
    refused: [403, 'FORBIDDEN']
  },

  // Parents
  {
    what: "a parent looking at a student who isn't their child",
    request: (s) => ({ method: 'GET', path: `/shining/${s.girl}`, token: s.parent }),
    refused: [403, 'STUDENT_NOT_VISIBLE']
  },
  {
    what: "a parent changing their child's Shining Project",
    request: (s) => ({
      method: 'PATCH',
      path: '/shining/student',
      body: { name: 'x' },
      token: s.parent
    }),
    refused: [403, 'FORBIDDEN']
  },

  // Lecturers, invite codes, bookings
  {
    what: 'a lecturer name over 50 characters',
    request: (s) => ({
      method: 'POST',
      path: '/lecturers',
      body: { name: long(51), title: 'pastor', church: CHURCH, courseIds: ['bible-01'] },
      token: s.teacher
    }),
    refused: [400, 'VALIDATION_ERROR']
  },
  {
    what: 'an invite code for a role that does not exist',
    request: (s) => ({
      method: 'POST',
      path: '/admin/invite-codes',
      body: { role: 'superuser', church: CHURCH },
      token: s.admin
    }),
    refused: [400, 'VALIDATION_ERROR']
  },
  ...(
    [
      ['in the past', { proposedAt: '2020-01-01T10:00' }, 'teacher', [400, 'VALIDATION_ERROR']],
      ['of no minutes', { durationMinutes: 0 }, 'teacher', [400, 'VALIDATION_ERROR']],
      [
        'with reading notes over 2000 characters',
        { prep: { scriptures: [], readingNotes: long(2001), materials: '' } },
        'teacher',
        [400, 'VALIDATION_ERROR']
      ],
      [
        "for a student the teacher can't see",
        { studentUsernames: 'girl' },
        'teacher',
        [403, 'STUDENT_NOT_VISIBLE']
      ],
      ['made by a student', {}, 'boy', [403, 'FORBIDDEN']]
    ] as const
  ).map(([what, change, who, refused]): Case => ({
    what: `a booking ${what}`,
    request: (s) => ({
      method: 'POST',
      path: '/bookings/sessions',
      body: {
        courseId: 'bible-01',
        courseTitle: '聖經時觀',
        lecturerId: s.lecturerId,
        lecturerName: s.lecturerName,
        lecturerTitle: 'pastor',
        proposedAt: '2099-07-15T14:00',
        durationMinutes: 90,
        prep: { scriptures: [], readingNotes: '', materials: '' },
        studentUsernames: [s.boy.name],
        church: CHURCH,
        ...change,
        ...('studentUsernames' in change ? { studentUsernames: [s.girl] } : {})
      },
      token: who === 'teacher' ? s.teacher : s.boy.token
    }),
    refused: refused as unknown as [number, string]
  }))
]

test.describe('the server refuses what the page would not send', () => {
  let s: Setup
  /** What beforeAll set up, undone after the last case */
  let setUp: Cleanup[] = []

  test.beforeAll(async ({ api }) => {
    const admin = await api.token('admin', DEMO_PASSWORD)
    const { status } = await api.call('GET', '/bookings/sessions', undefined, admin)
    test.skip(status !== 200, 'this backend has no /bookings API yet')

    const teacher = await api.token('teacher', DEMO_PASSWORD)
    const boy = await api.student('guard.boy', 'male', admin)
    const girl = await api.student('guard.girl', 'female', admin)
    // A (male) student of another church
    const far = newUsername('guard.far')
    const registered = await api.call('POST', '/auth/register', {
      username: far,
      password: STRONG_PASSWORD,
      church: OTHER_CHURCH
    })
    expect(registered.status, JSON.stringify(registered.json)).toBe(200)
    api.deleteUserAfterwards(far)
    await api.call('PUT', `/users/${far}/gender`, { gender: 'male' }, admin)

    const lecturerName = newUsername('guard講師')
    const lecturer = await api.call<{ id: string }>(
      'POST',
      '/lecturers',
      { name: lecturerName, title: 'pastor', church: CHURCH, courseIds: ['bible-01'] },
      teacher
    )
    expect(lecturer.status, JSON.stringify(lecturer.json)).toBe(200)
    api.afterwards('the lecturer', 'DELETE', `/lecturers/${lecturer.json!.data.id}`, teacher)

    const invite = await api.call<{ code: string }>(
      'POST',
      '/admin/invite-codes',
      { role: 'parent', church: CHURCH },
      admin
    )
    expect(invite.status, JSON.stringify(invite.json)).toBe(200)
    api.afterwards('the invite code', 'DELETE', `/admin/invite-codes/${invite.json!.data.code}`)

    s = {
      admin,
      teacher,
      parent: await api.token('parent', DEMO_PASSWORD),
      boy: { name: boy, token: await api.token(boy, STRONG_PASSWORD) },
      girl,
      far,
      lecturerId: lecturer.json!.data.id,
      lecturerName,
      parentInvite: invite.json!.data.code
    }
    setUp = api.takeCleanups()
  })

  test.afterAll(async ({ api }) => {
    await api.runCleanups(setUp)
  })

  for (const { what, request, refused } of cases) {
    test(what, async ({ api }) => {
      const { method, path, body, token } = request(s)
      const { status, json } = await api.call<{ id?: string }>(method, path, body, token)
      // Should it have gone through after all, don't leave it behind
      if (status === 200 && path === '/auth/register') {
        api.deleteUserAfterwards((body as { username: string }).username.toLowerCase())
      }
      if (status === 200 && path === '/bookings/sessions' && json?.data?.id) {
        api.afterwards('the booking', 'DELETE', `/bookings/sessions/${json.data.id}`)
      }
      expect([status, json?.error?.code], JSON.stringify(json)).toEqual(refused)
    })
  }
})
