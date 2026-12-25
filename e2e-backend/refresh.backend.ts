/**
 * A page left open: what others did meanwhile shows when the user comes back to it, or by itself
 * while it stays on screen, without reloading, and what they were typing stays.
 */
import type { Page } from '@playwright/test'
import { DEMO_PASSWORD, STRONG_PASSWORD, expect, signIn, test, type Api } from './fixtures'

/** Come back to the page three minutes later */
async function comeBackLater(page: Page) {
  await page.clock.fastForward('03:00')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
}

async function listen(api: Api, student: string, token: string, course: string, notes: string) {
  const { status, json } = await api.call(
    'POST',
    `/progress/${student}/${course}/sessions`,
    { lecturer: '張牧師', listenedAt: '2026-01-02T10:00', notes },
    token
  )
  expect(status, JSON.stringify(json)).toBe(200)
}

test.describe('a page that was left open', () => {
  let adminToken = ''

  test.beforeEach(async ({ api, page }) => {
    adminToken = await api.token('admin', DEMO_PASSWORD)
    test.skip(!(await api.hasProgressApi(adminToken)), 'this backend has no /courses API yet')
    await page.clock.install()
  })

  test('a teacher sees the new notes, with the reply they were writing', async ({ page, api }) => {
    const student = await api.student('open', 'male', adminToken)
    const token = await api.token(student, STRONG_PASSWORD)
    await listen(api, student, token, 'bible-01', '第一篇心得')

    await signIn(page, 'teacher', DEMO_PASSWORD)
    await page.goto('teacher')
    await page.getByRole('button', { name: '全體學員名冊' }).click()
    await page.locator('.search-input').fill(student)
    await page.getByRole('button', { name: '檢視進度' }).click()
    await page.locator('.drawer-tab-btn').first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('第一篇心得')
    const reply = dialog.locator('.feedback-input-row').first().locator('textarea, input')
    await reply.fill('寫到一半的回覆')

    await listen(api, student, token, 'bible-02', '第二篇心得')
    await comeBackLater(page)
    await expect(dialog).toContainText('第二篇心得')
    await expect(reply).toHaveValue('寫到一半的回覆')
  })

  test("a student sees the teacher's reply, with the notes they were writing", async ({
    page,
    api
  }) => {
    const student = await api.student('open', 'male', adminToken)
    const token = await api.token(student, STRONG_PASSWORD)
    await listen(api, student, token, 'bible-01', '想再聽一次')

    await signIn(page, student, STRONG_PASSWORD)
    await page.locator('.course-card').nth(1).click()
    await page.fill('#notes-input', '寫到一半的心得')

    const replied = await api.call(
      'POST',
      `/progress/${student}/bible-01/feedback`,
      { message: '寫得很好' },
      await api.token('teacher', DEMO_PASSWORD)
    )
    expect(replied.status, JSON.stringify(replied.json)).toBe(200)
    // Without touching the page (not runFor: it would run out the requests' time limit as well)
    await page.clock.fastForward('06:00')
    await expect(page.locator('.course-card').first().locator('.badge-new-reply')).toBeVisible()
    await expect(page.locator('#notes-input')).toHaveValue('寫到一半的心得')
  })
})
