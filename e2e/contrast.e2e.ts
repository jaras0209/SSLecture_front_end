/**
 * Colours that only show with data: badges on tabs, unread replies, booking and invite-code
 * states, the weak-password warning. Text on gradients, which axe skips, is checked too
 * (gradientContrast.ts). The page-level checks in a11y.e2e.ts run on empty pages,
 * so a faint red badge (white on #ef4444, 3.8:1) went unnoticed until a test database happened
 * to hold pending bookings. These fill the pages first, then run axe, wide and on a phone.
 */
import AxeBuilder from '@axe-core/playwright'
import { test, expect, users } from './fixtures'
import { gradientContrastProblems } from './gradientContrast'

const CHURCH = '愛與話語'
const T0 = '2026-01-01T00:00:00.000Z'

/** Let colour transitions finish (tabs fade between colours): axe reads the colours as they are */
const settle = (page: import('@playwright/test').Page) => page.waitForTimeout(500)

async function violations(page: import('@playwright/test').Page) {
  await settle(page)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .analyze()
  const found = violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`
  )
  // axe skips text on gradients (and on see-through layers above one): checked separately
  return [...found, ...(await gradientContrastProblems(page)).map((p) => `gradient-contrast: ${p}`)]
}

/** A booking of `teacher`'s for the demo student, in `status` */
function session(id: string, status: string, at: string, extra: object = {}) {
  return {
    id,
    courseId: 'bible-01',
    courseTitle: '聖經時觀',
    lecturerId: 'l1',
    lecturerName: '王講師',
    lecturerTitle: '牧師',
    teacherUsername: 'teacher',
    proposedAt: at,
    confirmedAt: status === 'pending' ? undefined : at,
    durationMinutes: 90,
    status,
    prep: { scriptures: [], readingNotes: '', materials: '' },
    teacherSessionNotes: '',
    church: CHURCH,
    isGroupSession: false,
    createdAt: T0,
    updatedAt: T0,
    ...extra
  }
}

function attendee(sessionId: string, attendanceStatus: string) {
  return {
    id: `att_${sessionId}_student`,
    sessionId,
    studentUsername: 'student',
    attendanceStatus,
    studentFeedback: '',
    teacherFeedback: '',
    createdAt: T0,
    updatedAt: T0
  }
}

/**
 * Bookings in each state, the student in all of them. Twelve are pending, so the counts on the
 * tabs have two digits: axe leaves a single character alone ("too short to tell if it is text").
 */
const pendingIds = Array.from({ length: 12 }, (_, i) => `pend${i}`)
const sessions = [
  ...pendingIds.map((id, i) =>
    session(id, 'pending', `2099-01-${String(10 + i).padStart(2, '0')}T10:00`)
  ),
  session('conf', 'confirmed', '2099-02-01T10:00'),
  session('due', 'confirmed', '2026-01-04T10:00'), // its time has come: to record
  session('late', 'pending', '2026-01-03T10:00'), // never confirmed
  session('done', 'completed', '2026-01-05T10:00'),
  session('gone', 'cancelled', '2026-01-06T10:00', { cancelReason: '講師臨時有事' })
]
const bookings = {
  superstart_booking_sessions_db: Object.fromEntries(sessions.map((s) => [s.id, s])),
  superstart_booking_attendees_db: Object.fromEntries(
    sessions.map((s) => [
      `att_${s.id}_student`,
      attendee(
        s.id,
        s.status === 'completed' ? 'attended' : s.status === 'cancelled' ? 'absent' : 'invited'
      )
    ])
  )
}

/** The same, with a lecture to come cancelled, a link to prepare from and a reflection to read */
function bookingsWithNews() {
  const all = structuredClone(bookings)
  const soon = session('soon', 'cancelled', '2099-01-05T10:00', { cancelReason: '講師臨時有事' })
  all.superstart_booking_sessions_db.soon = soon
  all.superstart_booking_attendees_db.att_soon_student = attendee('soon', 'invited')
  all.superstart_booking_sessions_db[pendingIds[0]].prep.materials = 'https://example.com/a'
  all.superstart_booking_attendees_db.att_done_student.studentFeedback = '想請老師為我的考試禱告'
  return all
}

/** The student listened to a course (completed) and has a reply on it they haven't seen */
const progressWithReply = {
  superstart_progress_db: {
    student: {
      'bible-01': {
        courseId: 'bible-01',
        completed: true,
        notes: '我的心得',
        lastUpdated: T0,
        sessions: [
          {
            id: 's1',
            lecturer: '張牧師 牧師',
            listenedAt: '2026-01-01T10:00',
            notes: '我的心得',
            createdAt: T0
          }
        ]
      }
    }
  },
  superstart_feedback_db: {
    student: {
      'bible-01': [{ id: 'f1', author: 'teacher', message: '寫得很好！', createdAt: T0 }]
    }
  }
}

/** Invite codes in every state: unused, used, revoked, expired */
const inviteCodes = {
  superstart_invite_codes: Object.fromEntries(
    [
      ['SS-TCH-OPEN0001', {}],
      ['SS-TCH-USED0001', { usedBy: 'teacher', usedAt: T0 }],
      ['SS-PAR-REVK0001', { revoked: true }],
      ['SS-PAS-OLD00001', { expiresAt: '2026-01-02T00:00:00.000Z' }]
    ].map(([code, extra]) => [
      code,
      {
        code,
        role: 'teacher',
        church: CHURCH,
        createdBy: 'admin',
        createdAt: T0,
        expiresAt: '2099-01-01T00:00:00.000Z',
        revoked: false,
        ...(extra as object)
      }
    ])
  )
}

for (const width of [1280, 375]) {
  test.describe(`colours with data at ${width}px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
    })

    test("the student's pages: unread reply, finished course, every booking state", async ({
      page,
      openWith
    }) => {
      await openWith('student', {
        superstart_user: users.student,
        ...progressWithReply,
        ...bookings
      })
      await expect(page.locator('.badge-new-reply').first()).toBeVisible()
      await expect(page.locator('.completed-check').first()).toBeVisible()
      expect(await violations(page)).toEqual([])

      // The course with the reply open: the reply and its "new" mark
      await page.locator('.course-card', { has: page.locator('.badge-new-reply') }).click()
      await expect(page.locator('.course-detail-panel')).toBeVisible()
      expect(await violations(page)).toEqual([])

      await page.click('#tab-my-bookings')
      await expect(page.locator('#tabpanel-bookings')).toBeVisible()
      expect(await violations(page)).toEqual([])

      // The one not written about yet, alone
      await page.locator('.past-filters button', { hasText: '還沒寫心得' }).click()
      await expect(page.locator('#btn-feedback-done')).toBeVisible()
      await expect(page.locator('#tabpanel-bookings .status-cancelled')).toHaveCount(0)
      expect(await violations(page)).toEqual([])
    })

    test('the notice of booked lectures, links to prepare from and reflections', async ({
      page,
      openWith
    }) => {
      await openWith('student', { superstart_user: users.student, ...bookingsWithNews() })
      await expect(page.locator('.lecture-notice .is-cancelled')).toBeVisible()
      await expect(page.locator('.lecture-notice-item')).toHaveCount(2)
      expect(await violations(page)).toEqual([])

      await page.locator('.lecture-notice button', { hasText: '查看預約' }).click()
      await expect(page.locator('.sbc-prep a')).toBeVisible()
      await expect(page.locator('.sbc-cancel-reason').first()).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test("a student's reflection on the teacher's booking card", async ({ page, openWith }) => {
      await openWith('teacher', { superstart_user: users.teacher, ...bookingsWithNews() })
      await page.locator('.main-tab-btn', { hasText: '預約管理' }).click()
      await page.locator('button[aria-pressed]', { hasText: '已完成' }).click()
      await expect(page.locator('.booking-reflections')).toContainText('想請老師為我的考試禱告')
      expect(await violations(page)).toEqual([])
    })

    test("the teacher's pages: a pending booking on the tab, the bookings in each state", async ({
      page,
      openWith
    }) => {
      await openWith('teacher', { superstart_user: users.teacher, ...bookings })
      await expect(page.locator('.tab-badge').first()).toBeVisible()
      expect(await violations(page)).toEqual([])

      await page.locator('.main-tab-btn', { hasText: '預約管理' }).click()
      await page.locator('.show-more button', { hasText: '再顯示 7 筆' }).click() // the later states
      await expect(page.locator('.booking-card .status-cancelled')).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test("the pastor's church overview: every booking state", async ({ page, openWith }) => {
      await openWith('teacher', { superstart_user: users.pastor, ...bookings })
      await page.locator('.main-tab-btn', { hasText: '分區教會總覽' }).click()
      await page.locator('.show-more button', { hasText: '再顯示 7 筆' }).click() // the later states
      await expect(page.locator('.status-badge.status-cancelled').first()).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test("the admin's page: invite codes and bookings in every state", async ({
      page,
      openWith
    }) => {
      await openWith('admin', { superstart_user: users.admin, ...inviteCodes, ...bookings })
      await expect(page.locator('.invite-status-badge').nth(3)).toBeVisible()
      await page.locator('.show-more button', { hasText: '再顯示 7 筆' }).click() // the later states
      await expect(page.locator('.status-badge.status-cancelled')).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test('the login page', async ({ page, openWith }) => {
      await openWith('login')
      await expect(page.locator('#login-username')).toBeVisible()
      expect(await violations(page)).toEqual([])
    })

    test('the register form warns of a weak password legibly', async ({ page, openWith }) => {
      await openWith('login')
      await page.getByRole('button', { name: '註冊新成員' }).click()
      await page.fill('#reg-password', 'abc')
      await expect(page.locator('.pwd-strength-label')).toBeVisible()
      expect(await violations(page)).toEqual([])
    })
  })
}
