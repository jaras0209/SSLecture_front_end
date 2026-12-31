/**
 * Who sees whom with the backend (step 3 of docs/backend_phase1_plan.md): the server decides
 * which students a teacher or parent sees, and keeps mentors and parent bindings.
 * Skipped when the backend has no care API yet.
 */
import { DEMO_PASSWORD, STRONG_PASSWORD, expect, newUsername, signIn, test } from './fixtures'

test.describe('care with the backend', () => {
  let adminToken = ''

  test.beforeEach(async ({ api }) => {
    adminToken = await api.token('admin', DEMO_PASSWORD)
    test.skip(!(await api.hasCareApi(adminToken)), 'this backend has no /users API yet')
  })

  test('a teacher sees only students of the same gender', async ({ page, api }) => {
    const boy = await api.student('boy', 'male', adminToken)
    const girl = await api.student('girl', 'female', adminToken)
    // The demo teacher is male
    await signIn(page, 'teacher', DEMO_PASSWORD)
    await page.locator('.students-list-panel .tab-btn').last().click() // all students
    const table = page.locator('.students-table')
    // By searching: a long roster shows its first rows only
    const search = page.locator('.search-input')
    await search.fill(boy)
    await expect(table).toContainText(boy)
    await search.fill(girl)
    await expect(table).toContainText('沒有符合條件的學員')
  })

  test('a pastor assigns a mentor, which the server keeps', async ({ page, api }) => {
    const student = await api.student('mentee', 'male', adminToken)
    await api.token('teacher', DEMO_PASSWORD)
    await signIn(page, 'pastor', DEMO_PASSWORD)
    // Right in the roster, where students without a mentor are found
    await page.getByRole('button', { name: /^未指派輔導/ }).click()
    await page.fill('.search-input', student)
    const row = page.locator('.students-table tbody tr', { hasText: student })
    await row.locator('.mentor-select').selectOption('teacher')
    await expect(page.getByText(`「${student}」的輔導教師已設為`)).toBeVisible()
    await expect(row.locator('.mentor-select')).toHaveValue('teacher') // stays to be changed
    // Other people's accounts stay in memory only, not in this browser's storage
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }))
    expect(stored).not.toContain(student)

    const pastorToken = await api.token('pastor', DEMO_PASSWORD)
    await expect
      .poll(async () => {
        const { json } = await api.call<{ teacher: string | null }>(
          'GET',
          `/assignments/${student}`,
          undefined,
          pastorToken
        )
        return json?.data?.teacher
      })
      .toBe('teacher')

    // The church overview's pairing board shows the same, and can take it back
    await page.getByRole('button', { name: /分區教會總覽/ }).click()
    // The teacher has just been here
    await expect(
      page.locator('.pastor-teacher-panel tbody tr', { hasText: '輔導教師' }).first()
    ).toContainText('最近使用：今天')
    await page.fill('#match-search', student)
    const mentor = page.locator('.match-table tbody tr', { hasText: student })
    await expect(mentor.locator('.mentor-select')).toHaveValue('teacher')
    await mentor.locator('.mentor-select').selectOption('')
    await expect(page.getByText(`「${student}」目前沒有輔導教師`)).toBeVisible()
  })

  test('a parent registers with an invite code, chooses a child and sees only them', async ({
    page,
    api
  }) => {
    const mine = await api.student('kid', 'male', adminToken)
    const other = await api.student('kid', 'female', adminToken)
    const { json } = await api.call<{ code: string }>(
      'POST',
      '/admin/invite-codes',
      { role: 'parent', church: '愛與話語' },
      adminToken
    )
    const code = json!.data.code

    const parent = newUsername('mom')
    api.deleteUserAfterwards(parent)
    await page.goto('login')
    await page.locator('.tab-btn').nth(1).click()
    await page.fill('#reg-invite-code', code)
    // The church's students are not listed: the parent types their child's username
    await expect(page.locator('#reg-child-0')).toBeVisible()
    await expect(page.getByText(other)).toHaveCount(0)
    await page.fill('#reg-username', parent)
    await page.fill('#reg-password', STRONG_PASSWORD)
    // a username that isn't a student of the church is refused, without saying why
    await page.fill('#reg-child-0', 'no.such.child')
    await page.locator('form.auth-form button[type=submit]').click()
    await expect(page.getByText('找不到這個孩子的帳號')).toBeVisible()
    await page.fill('#reg-child-0', mine.toUpperCase())
    await page.locator('form.auth-form button[type=submit]').click()
    await page.waitForURL((url) => !url.pathname.endsWith('/login'))

    const table = page.locator('.students-table')
    await expect(table).toContainText(mine)
    await expect(table).not.toContainText(other)
    const token = await api.token(parent, STRONG_PASSWORD)
    const me = await api.call<{ role: string; childUsernames: string[] }>(
      'GET',
      '/auth/me',
      undefined,
      token
    )
    expect(me.json!.data).toMatchObject({ role: 'parent', childUsernames: [mine] })

    // The church's pastor is reminded of the new binding, to check it is the real parent
    await page.evaluate(() => localStorage.clear())
    await signIn(page, 'pastor', DEMO_PASSWORD)
    await page.goto('teacher')
    const reminder = page.locator('.recent-bindings')
    await expect(reminder).toContainText('最近新綁定的家長')
    await expect(reminder.locator('li', { hasText: parent })).toContainText(mine)
    // above the roster, not beside it (which squeezed the roster into half the page)
    const above = (await reminder.boundingBox())!
    const roster = (await page.locator('.students-list-panel').boundingBox())!
    expect(roster.y).toBeGreaterThanOrEqual(above.y + above.height)
    expect(roster.x).toBeCloseTo(above.x, 0)
  })
})
