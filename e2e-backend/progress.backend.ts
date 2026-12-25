/**
 * Listening records and lecturers with the backend (step 4 of docs/backend_phase1_plan.md), and
 * the admin's backup page, which then only says the server keeps everything. Skipped when the backend has
 * no courses API yet.
 */
import { DEMO_PASSWORD, STRONG_PASSWORD, expect, newUsername, signIn, test } from './fixtures'

test.describe('listening records with the backend', () => {
  let adminToken = ''

  test.beforeEach(async ({ api }) => {
    adminToken = await api.token('admin', DEMO_PASSWORD)
    test.skip(!(await api.hasProgressApi(adminToken)), 'this backend has no /courses API yet')
  })

  test('a student records a listen that the server keeps and their teacher sees', async ({
    page,
    api
  }) => {
    // A lecturer of the first course, added by the church's teacher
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
    const student = await api.student('listener', 'male', adminToken)

    await signIn(page, student, STRONG_PASSWORD)
    const card = page.locator('.course-card').first()
    await expect(card).toContainText('尚未登記')
    await card.click()
    const option = page.locator('#lecturer-select option', { hasText: lecturer })
    await page.selectOption('#lecturer-select', (await option.getAttribute('value'))!)
    await page.fill('#notes-input', '很有收穫')
    await page.getByRole('button', { name: /記錄/ }).first().click()
    await expect(card).toContainText('已聽 1 次')

    // Kept by the server, not by this browser
    await page.reload()
    await expect(page.locator('.course-card').first()).toContainText('已聽 1 次')
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }))
    expect(stored).not.toContain('很有收穫')
    const token = await api.token(student, STRONG_PASSWORD)
    const { json } = await api.call<{ records: { sessions: { notes: string }[] }[] }>(
      'GET',
      `/progress/${student}?includeSessions=true`,
      undefined,
      token
    )
    expect(json!.data.records[0].sessions[0].notes).toBe('很有收穫')

    // The teacher (same church and gender) sees it in the roster
    // Another listen, at an earlier time and without notes: the teacher sees both, latest first
    const again = await api.call(
      'POST',
      `/progress/${student}/bible-01/sessions`,
      { lecturer: '李傳道', listenedAt: '2026-01-02T10:00', notes: '' },
      token
    )
    expect(again.status, JSON.stringify(again.json)).toBe(200)

    const context = await page.context().browser()!.newContext({ baseURL: page.url() })
    const other = await context.newPage()
    await signIn(other, 'teacher', DEMO_PASSWORD)
    await other.locator('.students-list-panel .tab-btn').last().click() // all students
    await other.locator('.search-input').fill(student)
    const row = other.locator('.students-table tr', { hasText: student })
    await expect(row).toContainText('1 篇待回覆')
    await row.locator('.btn-secondary').click()
    await other.locator('.drawer-tab-btn').first().click()
    const listens = other.locator('.notes-text-box')
    await expect(listens).toHaveCount(2)
    await expect(listens.nth(0)).toContainText(lecturer)
    await expect(listens.nth(0)).toContainText('很有收穫')
    await expect(listens.nth(1)).toContainText('李傳道')
    await context.close()
  })

  test('an impatient double tap on a slow connection records one listen', async ({ page, api }) => {
    const student = await api.student('doubletap', 'male', adminToken)
    const lecturer = newUsername('講師')
    const teacherToken = await api.token('teacher', DEMO_PASSWORD)
    const added = await api.call(
      'POST',
      '/lecturers',
      { name: lecturer, title: 'pastor', church: '愛與話語', courseIds: ['bible-03'] },
      teacherToken
    )
    expect(added.status, JSON.stringify(added.json)).toBe(200)
    const lecturerId = (added.json!.data as { id: string }).id
    api.afterwards(`lecturer ${lecturer}`, 'DELETE', `/lecturers/${lecturerId}`, teacherToken)

    await signIn(page, student, STRONG_PASSWORD)
    let sent = 0
    let letGo = () => {}
    const held = new Promise<void>((resolve) => (letGo = resolve))
    await page.route(
      (url) => url.pathname.endsWith('/bible-03/sessions'),
      async (route) => {
        if (route.request().method() === 'POST') sent++
        await held
        await route.continue()
      }
    )
    const card = page.locator('[data-course-id="bible-03"]')
    await card.click()
    const option = page.locator('#lecturer-select option', { hasText: lecturer })
    await page.selectOption('#lecturer-select', (await option.getAttribute('value'))!)
    const save = page.locator('.save-row button')
    await save.dblclick()
    await expect(save).toHaveText('儲存中…')
    await expect(save).toBeFocused()
    await page.keyboard.press('Enter')
    letGo()
    await expect(card).toContainText('已聽 1 次')
    expect(sent).toBe(1)
  })

  test('a student can still record a lecture course when the course list fails to load', async ({
    page,
    api
  }) => {
    // The page then shows the built-in list, which must have the server's ids
    const lecturer = newUsername('講師')
    const teacherToken = await api.token('teacher', DEMO_PASSWORD)
    const added = await api.call(
      'POST',
      '/lecturers',
      { name: lecturer, title: 'pastor', church: '愛與話語', courseIds: ['lecture-02'] },
      teacherToken
    )
    expect(added.status, JSON.stringify(added.json)).toBe(200)
    const lecturerId = (added.json!.data as { id: string }).id
    api.afterwards(`lecturer ${lecturer}`, 'DELETE', `/lecturers/${lecturerId}`, teacherToken)
    const student = await api.student('offlist', 'male', adminToken)
    const listen = await api.call(
      'POST',
      `/progress/${student}/lecture-01/sessions`,
      { lecturer: '張牧師', listenedAt: '2026-01-02T10:00', notes: '' },
      await api.token(student, STRONG_PASSWORD)
    )
    expect(listen.status, JSON.stringify(listen.json)).toBe(200)

    const isCourses = (url: URL) => url.pathname.endsWith('/courses')
    await page.route(isCourses, (route) => route.abort())
    await signIn(page, student, STRONG_PASSWORD)
    const notice = page.locator('.records-notice')
    await expect(notice).toContainText('沒有載入：最新的課程清單')
    const heard = page.locator('.course-card', { hasText: '三位一體' })
    await expect(heard).toContainText('已聽 1 次')
    const card = page.locator('.course-card', { hasText: '聖子論' })
    await card.click()
    const option = page.locator('#lecturer-select option', { hasText: lecturer })
    await page.selectOption('#lecturer-select', (await option.getAttribute('value'))!)
    await page.getByRole('button', { name: /記錄/ }).first().click()
    await expect(card).toContainText('已聽 1 次')

    await page.unroute(isCourses)
    await notice.getByRole('button').click()
    await expect(notice).toHaveCount(0)
    await expect(card).toContainText('已聽 1 次')
  })

  test("a teacher's lecturer form keeps the right courses when the course list fails to load", async ({
    page,
    api
  }) => {
    // The page then uses the built-in list, which must have the server's ids
    const lecturer = newUsername('講師')
    const teacherToken = await api.token('teacher', DEMO_PASSWORD)
    const added = await api.call(
      'POST',
      '/lecturers',
      { name: lecturer, title: 'pastor', church: '愛與話語', courseIds: ['lecture-01'] },
      teacherToken
    )
    expect(added.status, JSON.stringify(added.json)).toBe(200)
    const lecturerId = (added.json!.data as { id: string }).id
    api.afterwards(`lecturer ${lecturer}`, 'DELETE', `/lecturers/${lecturerId}`, teacherToken)

    const refused = page.waitForEvent('requestfailed', (r) =>
      new URL(r.url()).pathname.endsWith('/courses')
    )
    await page.route(
      (url) => url.pathname.endsWith('/courses'),
      (route) => route.abort()
    )
    await signIn(page, 'teacher', DEMO_PASSWORD)
    await refused
    await page.getByRole('button', { name: /講師管理/ }).click()
    const card = page.locator('.lecturer-card', { hasText: lecturer })
    await expect(card.locator('.badge-student')).toHaveText('三位一體')

    // Saved with one more lecture course, the server knows both
    await card.locator('.btn-outline').click()
    const form = page.locator('[role="dialog"]')
    await expect(form.getByLabel('三位一體')).toBeChecked()
    await form.getByLabel('一載二載半載').check()
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().endsWith(`/lecturers/${lecturerId}`)
    )
    await form.locator('#btn-save-lecturer').click()
    const response = await saved
    expect(response.status(), await response.text()).toBe(200)
    expect((await response.json()).data.courseIds.sort()).toEqual(['lecture-01', 'lecture-15'])
    await expect(card.locator('.badge-student')).toHaveText(['三位一體', '一載二載半載'])
  })

  test("a teacher's reply shows as new until the student opens the course", async ({
    page,
    api
  }) => {
    const student = await api.student('replied', 'male', adminToken)
    const token = await api.token(student, STRONG_PASSWORD)
    const listen = await api.call(
      'POST',
      `/progress/${student}/bible-01/sessions`,
      { lecturer: '張牧師', listenedAt: '2026-01-02T10:00', notes: '想再聽一次' },
      token
    )
    expect(listen.status, JSON.stringify(listen.json)).toBe(200)
    const teacherToken = await api.token('teacher', DEMO_PASSWORD)
    const reply = await api.call(
      'POST',
      `/progress/${student}/bible-01/feedback`,
      { message: '寫得很好，下次分享給小組' },
      teacherToken
    )
    expect(reply.status, JSON.stringify(reply.json)).toBe(200)

    await signIn(page, student, STRONG_PASSWORD)
    const card = page.locator('.course-card').first()
    await expect(card.locator('.badge-new-reply')).toBeVisible()
    await card.click()
    await expect(page.getByText('寫得很好，下次分享給小組')).toBeVisible()
    await expect(card.locator('.badge-new-reply')).toHaveCount(0)

    // The server keeps that it was seen
    await expect
      .poll(
        async () =>
          (await api.call('GET', `/progress/${student}/feedback/unread`, undefined, token)).json
            ?.data
      )
      .toEqual({})
    await page.reload()
    await expect(page.locator('.course-card').first()).toContainText('已聽 1 次')
    await expect(page.locator('.course-card').first().locator('.badge-new-reply')).toHaveCount(0)
  })

  test('a student deletes a listen recorded by mistake, on the server too', async ({
    page,
    api
  }) => {
    const student = await api.student('mistaken', 'male', adminToken)
    const token = await api.token(student, STRONG_PASSWORD)
    const added = await api.call(
      'POST',
      `/progress/${student}/bible-01/sessions`,
      { lecturer: '李傳道', listenedAt: '2026-01-02T10:00', notes: '記錯課' },
      token
    )
    expect(added.status, JSON.stringify(added.json)).toBe(200)

    await signIn(page, student, STRONG_PASSWORD)
    const card = page.locator('.course-card').first()
    await expect(card).toContainText('已聽 1 次')
    await card.click()
    await page.getByRole('button', { name: '刪除此筆紀錄' }).click()
    const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog'))
    await dialog.locator('.btn').last().click()
    await expect(card).toContainText('尚未登記')

    const { json } = await api.call<{ completedCount: number }>(
      'GET',
      `/progress/${student}`,
      undefined,
      token
    )
    expect(json!.data.completedCount).toBe(0)
  })

  test('the course catalog comes from the server', async ({ page, api }) => {
    const student = await api.student('catalog', 'female', adminToken)
    const { json } = await api.call<{ items: { title: string }[] }>(
      'GET',
      '/courses',
      undefined,
      await api.token(student, STRONG_PASSWORD)
    )
    const [loaded] = await Promise.all([
      page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/courses') && r.ok()),
      signIn(page, student, STRONG_PASSWORD)
    ])
    expect(loaded.request().method()).toBe('GET')
    const cards = page.locator('.course-card')
    await expect(cards).toHaveCount(json!.data.items.length)
    await expect(cards.first()).toContainText(json!.data.items[0].title)
  })

  test("the admin's backup page says everything is on the server", async ({ page }) => {
    await signIn(page, 'admin', DEMO_PASSWORD)
    await expect(page.locator('.admin-section', { hasText: '資料備份' })).toContainText(
      '所有資料都存在伺服器上'
    )
    await expect(page.locator('#btn-export-backup')).toHaveCount(0)
    await expect(page.locator('#backup-file')).toHaveCount(0)
    // nothing left in this browser for a backup either
    expect(
      await page.evaluate(() =>
        Object.keys(localStorage).filter((k) => k.startsWith('superstart_') && k.endsWith('_db'))
      )
    ).toEqual([])
  })
})
