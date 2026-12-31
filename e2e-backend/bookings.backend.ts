/**
 * Bookings with the backend (phase 2 of docs/backend_phase1_plan.md): a teacher books a lecture
 * for a student on the page, the server keeps it, and the student sees it. Skipped when the
 * backend has no bookings API yet.
 */
import { DEMO_PASSWORD, STRONG_PASSWORD, expect, newUsername, signIn, test } from './fixtures'

test.describe('bookings with the backend', () => {
  let adminToken = ''

  test.beforeEach(async ({ api }) => {
    adminToken = await api.token('admin', DEMO_PASSWORD)
    const { status } = await api.call('GET', '/bookings/sessions', undefined, adminToken)
    test.skip(status !== 200, 'this backend has no /bookings API yet')
  })

  test('a teacher books a lecture for a student, who then sees it', async ({ page, api }) => {
    const lecturer = newUsername('講師')
    const teacherToken = await api.token('teacher', DEMO_PASSWORD)
    const added = await api.call(
      'POST',
      '/lecturers',
      { name: lecturer, title: 'pastor', church: '愛與話語', courseIds: ['bible-01'] },
      teacherToken
    )
    expect(added.status, JSON.stringify(added.json)).toBe(200)
    // shown to everyone at the church: removed again after the test
    const lecturerId = (added.json!.data as { id: string }).id
    api.afterwards(`lecturer ${lecturer}`, 'DELETE', `/lecturers/${lecturerId}`, teacherToken)
    const student = await api.student('booked', 'male', adminToken)

    await signIn(page, 'teacher', DEMO_PASSWORD)
    await page.getByRole('button', { name: /預約/ }).first().click()
    await page.locator('#btn-create-booking').click()
    await page.selectOption('#booking-course-select', 'bible-01')
    const option = page.locator('#booking-lecturer-select option', { hasText: lecturer })
    await page.selectOption('#booking-lecturer-select', (await option.getAttribute('value'))!)
    await page.fill('#booking-time', '2099-02-01T09:30')
    await page.fill('#booking-student-search', student)
    await page.locator('.attendee-check-item', { hasText: student }).locator('input').check()
    await page.locator('#btn-submit-booking').click()
    await expect(page.locator('.booking-card', { hasText: lecturer })).toBeVisible()

    // Kept by the server, not by this browser
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }))
    expect(stored).not.toContain(lecturer)
    const token = await api.token(student, STRONG_PASSWORD)
    const { json } = await api.call<{ id: string; lecturerName: string; status: string }[]>(
      'GET',
      '/bookings/sessions',
      undefined,
      token
    )
    expect(json!.data).toEqual([
      expect.objectContaining({ lecturerName: lecturer, status: 'pending' })
    ])
    // a pending booking of the demo teacher's: it would add to the count on their tab every run
    api.afterwards('the booking', 'DELETE', `/bookings/sessions/${json!.data[0].id}`)

    // The student sees it on their bookings tab
    const context = await page.context().browser()!.newContext({ baseURL: page.url() })
    const other = await context.newPage()
    await signIn(other, student, STRONG_PASSWORD)
    await other.locator('#tab-my-bookings').click()
    await expect(other.getByText(lecturer).first()).toBeVisible()
    await context.close()
  })

  test('a lecture held before its time was confirmed can still be recorded', async ({
    page,
    api
  }) => {
    const teacherToken = await api.token('teacher', DEMO_PASSWORD)
    const student = await api.student('held', 'male', adminToken)
    const lecturer = newUsername('講師')
    const { status, json } = await api.call<{ id: string }>(
      'POST',
      '/bookings/sessions',
      {
        courseId: 'bible-01',
        courseTitle: '聖經時觀',
        lecturerName: lecturer,
        lecturerTitle: 'pastor',
        proposedAt: '2099-02-01T09:30',
        durationMinutes: 90,
        prep: { scriptures: [], readingNotes: '', materials: '' },
        studentUsernames: [student]
      },
      teacherToken
    )
    expect(status, JSON.stringify(json)).toBe(200)
    const path = `/bookings/sessions/${json!.data.id}`
    api.afterwards('the booking', 'DELETE', path)

    await signIn(page, 'teacher', DEMO_PASSWORD)
    await page.getByRole('button', { name: /預約/ }).first().click()
    const card = page.locator('.booking-card', { hasText: lecturer })
    await card.getByRole('button', { name: '確認時間' }).click()

    // A day before it was booked: refused. The minute it was booked in has begun already, which is
    // as far back as a booking just made can go: from then on the lecture counts as held.
    const time = page.locator('#confirm-time-input')
    const booked = (await time.getAttribute('min'))!
    const dayBefore = new Date(new Date(`${booked}:00Z`).getTime() - 86_400_000)
    await time.fill(dayBefore.toISOString().slice(0, 16))
    await page.locator('#btn-submit-confirm').click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('不能早於')
    await time.fill(booked)
    await expect(page.locator('#confirm-time-hint')).toContainText('標記完成')
    await page.locator('#btn-submit-confirm').click()

    await expect(card.locator('.due-tag')).toHaveText('待記錄')
    await card.getByRole('button', { name: '標記完成' }).click()
    await page.locator('#btn-submit-complete').click()
    await expect(page.locator('#btn-submit-complete')).toHaveCount(0)
    const token = await api.token(student, STRONG_PASSWORD)
    const seen = await api.call('GET', '/bookings/sessions?includeAttendees=true', undefined, token)
    expect(seen.json!.data).toEqual([
      expect.objectContaining({
        status: 'completed',
        confirmedAt: booked,
        attendees: [expect.objectContaining({ attendanceStatus: 'attended' })]
      })
    ])

    // The student puts it among their listening records without typing it again
    const context = await page.context().browser()!.newContext({ baseURL: page.url() })
    const other = await context.newPage()
    await signIn(other, student, STRONG_PASSWORD)
    await other.locator('#tab-my-bookings').click()
    const past = other.locator('.student-booking-card', { hasText: lecturer })
    await past.getByRole('button', { name: '登記到聽道記錄' }).click()
    await other.getByRole('button', { name: '確認', exact: true }).click()
    await expect(past.locator('.sbc-recorded')).toBeVisible()
    await context.close()
    const records = await api.call(
      'GET',
      `/progress/${student}?includeSessions=true`,
      undefined,
      token
    )
    expect(JSON.stringify(records.json!.data)).toContain(lecturer)
  })
})
