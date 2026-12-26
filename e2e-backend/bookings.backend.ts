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
})
