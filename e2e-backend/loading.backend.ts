/**
 * One request failing on the staff pages: the rest stays, the page says what is missing, and asks
 * for only that again. (The student page: progress.backend.ts and shining.backend.ts.)
 */
import { DEMO_PASSWORD, expect, signIn, test } from './fixtures'

test.describe('a staff page that could not load everything', () => {
  test('a teacher keeps the roster without the bookings, but not without the records', async ({
    page
  }) => {
    const down = new Set(['/bookings/sessions'])
    await page.route(
      (url) => url.port === '8080' && down.has(url.pathname),
      (route) => route.abort()
    )
    await signIn(page, 'pastor', DEMO_PASSWORD)
    const notice = page.locator('.missing-notice')
    await expect(notice).toContainText('這些資料沒有載入：預約')
    await expect(page.locator('.students-table .student-name').first()).toBeVisible()

    down.clear()
    await notice.getByRole('button', { name: '重新載入' }).click()
    await expect(notice).toHaveCount(0)

    down.add('/progress')
    await page.reload()
    const table = page.locator('.students-table')
    await expect(table).toContainText('無法載入名冊')
    await expect(table.locator('.student-name')).toHaveCount(0)
    down.clear()
    await table.getByRole('button', { name: '重新載入' }).click()
    await expect(table.locator('.student-name').first()).toBeVisible()
  })

  test('an admin sees which section is missing, not unticked restrictions', async ({ page }) => {
    let down = true
    await page.route(
      (url) => url.port === '8080' && url.pathname === '/page-restrictions',
      (route) => (down ? route.abort() : route.continue())
    )
    await signIn(page, 'admin', DEMO_PASSWORD)
    const notice = page.locator('.section-notice[role=alert]')
    await expect(notice).toHaveCount(1)
    await expect(notice).toContainText('無法載入「成員清單與權限設定矩陣」')
    await expect(page.locator('.admin-main')).toHaveCount(0)
    await expect(page.locator('#btn-generate-invite')).toBeVisible()

    down = false
    await notice.getByRole('button', { name: '重新載入' }).click()
    await expect(page.locator('.admin-main')).toBeVisible()
    await expect(notice).toHaveCount(0)
  })
})
