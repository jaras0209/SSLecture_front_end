/**
 * The Shining Project with the backend (phase 2 of docs/backend_phase1_plan.md): what a student
 * fills in is kept by the server. Skipped when the backend has no Shining API yet.
 */
import { SHINING_ITEMS } from '../src/utils/shiningForm'
import { DEMO_PASSWORD, STRONG_PASSWORD, expect, newUsername, signIn, test } from './fixtures'

test.describe('the Shining Project with the backend', () => {
  let adminToken = ''

  test.beforeEach(async ({ api }) => {
    adminToken = await api.token('admin', DEMO_PASSWORD)
    const { status } = await api.call('GET', '/shining', undefined, adminToken)
    test.skip(status !== 200, 'this backend has no /shining API yet')
  })

  test('the server knows every item on the form, and keeps what is ticked', async ({
    page,
    api
  }) => {
    const student = await api.student('ticks', 'male', adminToken)
    await signIn(page, student, STRONG_PASSWORD)
    await page.locator('#tab-shining').click()
    const david = page.getByRole('checkbox', { name: '大衛' })
    const saved = page.waitForResponse(
      (r) => r.url().endsWith(`/shining/${student}`) && r.request().method() === 'PATCH'
    )
    await page.getByText('大衛', { exact: true }).first().click()
    expect((await saved).status()).toBe(200)
    await page.reload()
    await page.locator('#tab-shining').click()
    await expect(david).toBeChecked()

    // The same list here and in the backend (ShiningService.ITEMS)
    const all = Object.fromEntries(
      Object.entries(SHINING_ITEMS).map(([category, items]) => [
        category,
        Object.fromEntries(items.map((item) => [item, true]))
      ])
    )
    const token = await api.token(student, STRONG_PASSWORD)
    const { status, json } = await api.call('PATCH', `/shining/${student}`, all, token)
    expect(status, JSON.stringify(json)).toBe(200)
    expect(json!.data).toMatchObject(all)
    const names = (o: unknown) => Object.keys(o as object).sort()
    for (const category of Object.keys(all)) {
      const answered = (json!.data as Record<string, unknown>)[category]
      expect(names(answered)).toEqual(names(all[category]))
    }
  })

  test("the pastor's name, not their username, is printed to sign under", async ({ page, api }) => {
    const student = await api.student('signs', 'male', adminToken)
    const pastor = newUsername('signs.pa')
    const created = await api.call(
      'POST',
      '/admin/users',
      {
        username: pastor,
        password: STRONG_PASSWORD,
        role: 'pastor',
        church: '愛與話語',
        displayName: '陳牧師'
      },
      adminToken
    )
    expect(created.status, JSON.stringify(created.json)).toBeLessThan(300)
    api.deleteUserAfterwards(pastor)
    const assigned = await api.call('PUT', `/assignments/${student}`, { pastor }, adminToken)
    expect(assigned.status, JSON.stringify(assigned.json)).toBe(200)

    // A student sees no account but their own: the name comes with the pairing
    await signIn(page, student, STRONG_PASSWORD)
    await expect(page.locator('.assigned-teacher-label').first()).toContainText('陳牧師')
    await page.locator('#tab-shining').click()
    await expect(page.locator('.print-sig-name')).toHaveText(['陳牧師', '陳牧師'])
  })

  test('a student fills it in and it is kept', async ({ page, api }) => {
    const student = await api.student('shining', 'male', adminToken)
    await signIn(page, student, STRONG_PASSWORD)
    await page.locator('#tab-shining').click()
    await page.fill('#shining-name', '王小明')
    await page.fill('#shining-school', '國一')
    await page.locator('.shining-card-basic .btn-secondary').click()
    await expect(page.locator('.save-alert-msg')).toBeVisible()

    await page.reload()
    await page.locator('#tab-shining').click()
    await expect(page.locator('#shining-name')).toHaveValue('王小明')
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }))
    expect(stored).not.toContain('王小明')
  })

  test('the form waits for what the server has, so saving never clears it', async ({
    page,
    api
  }) => {
    const student = await api.student('slowshine', 'male', adminToken)
    const token = await api.token(student, STRONG_PASSWORD)
    const kept = { name: '王小明', birthday: '2012-05-01', schoolGrade: '國一' }
    const filled = await api.call('PATCH', `/shining/${student}`, kept, token)
    expect(filled.status, JSON.stringify(filled.json)).toBe(200)

    // The connection drops, then comes back
    const isShining = (url: URL) => url.pathname.endsWith(`/shining/${student}`)
    await page.route(isShining, (route) => route.abort())
    await signIn(page, student, STRONG_PASSWORD)
    await page.locator('#tab-shining').click()
    await expect(page.locator('#tabpanel-shining')).toContainText('無法載入您的閃耀計畫')
    await expect(page.locator('#shining-name')).toHaveCount(0)

    await page.unroute(isShining)
    await page.locator('#tabpanel-shining').getByRole('button', { name: '重新載入' }).click()
    await expect(page.locator('#shining-name')).toHaveValue('王小明')
    await page.locator('.shining-card-basic .btn-secondary').click()
    await expect(page.locator('.save-alert-msg')).toBeVisible()
    const { json } = await api.call<Record<string, unknown>>(
      'GET',
      `/shining/${student}`,
      undefined,
      token
    )
    expect(json!.data).toMatchObject(kept)
  })
})
