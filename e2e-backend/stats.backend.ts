/**
 * Page restrictions and teaching stats with the backend (phase 2 of docs/backend_phase1_plan.md):
 * a page an admin closes for someone stays closed on the server, and the year a teacher reports
 * is kept there. Skipped when the backend has no page restrictions API yet.
 */
import { DEMO_PASSWORD, STRONG_PASSWORD, expect, signIn, test } from './fixtures'

test.describe('page restrictions and teaching stats with the backend', () => {
  let adminToken = ''

  test.beforeEach(async ({ api }) => {
    adminToken = await api.token('admin', DEMO_PASSWORD)
    const { status } = await api.call('GET', '/page-restrictions', undefined, adminToken)
    test.skip(status !== 200, 'this backend has no /page-restrictions API yet')
  })

  test('a page an admin closes stays closed until they open it again', async ({ page, api }) => {
    const student = await api.student('limited', 'female', adminToken)
    const toggle = () =>
      api.call(
        'POST',
        `/admin/page-restrictions/${student}/toggle`,
        { page: '/student' },
        adminToken
      )
    await signIn(page, student, STRONG_PASSWORD)
    await page.goto('student')
    await expect(page).toHaveURL(/\/student$/)

    // closed while signed in: the next load leaves the page once the account is fetched again
    expect((await toggle()).status).toBe(200)
    await page.reload()
    await expect(page).toHaveURL(/\/unauthorized$/)
    await page.goto('student')
    await expect(page).toHaveURL(/\/unauthorized$/)
    const stored = await page.evaluate(() => localStorage.getItem('superstart_restrictions_db'))
    expect(stored).toBeNull()

    // opened again: it opens on the visit after the account is fetched again
    expect((await toggle()).status).toBe(200)
    await page.goto('student')
    // Wait until this browser has stored the fetched account, not just until it arrived: the next
    // visit reads the stored one (going on as soon as the response came failed now and then)
    await expect
      .poll(() =>
        page.evaluate(() => {
          const me = JSON.parse(localStorage.getItem('superstart_user') ?? 'null')
          return me?.restrictedPages ?? []
        })
      )
      .not.toContain('/student')
    await page.goto('student')
    await expect(page).toHaveURL(/\/student$/)
  })

  test("a teacher's yearly report is kept by the server", async ({ page, api }) => {
    const year = new Date().getFullYear()
    await signIn(page, 'teacher', DEMO_PASSWORD)
    await page.goto('teacher')
    await page.locator('.main-tab-btn', { hasText: '設定' }).click()
    const count = String(Date.now() % 50)
    await page.fill('#stat-one-on-one-30', count)
    await page.locator('#btn-save-stats').click()
    await expect(page.locator('.stats-last-submit')).toBeVisible()

    const teacherToken = await api.token('teacher', DEMO_PASSWORD)
    const { status, json } = await api.call<{ year: number; oneOnOne30: number }[]>(
      'GET',
      `/teaching-stats?year=${year}`,
      undefined,
      teacherToken
    )
    expect(status).toBe(200)
    expect(json!.data[0].oneOnOne30).toBe(Number(count))

    await page.reload()
    await page.locator('.main-tab-btn', { hasText: '設定' }).click()
    await expect(page.locator('#stat-one-on-one-30')).toHaveValue(count)
  })
})
