/**
 * Listening records and lecturers with the backend (step 4 of docs/backend_phase1_plan.md), and
 * the admin's backup, which then leaves out what the server keeps. Skipped when the backend has
 * no courses API yet.
 */
import { readFile } from 'node:fs/promises'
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
    const context = await page.context().browser()!.newContext({ baseURL: page.url() })
    const other = await context.newPage()
    await signIn(other, 'teacher', DEMO_PASSWORD)
    await other.locator('.students-list-panel .tab-btn').last().click() // all students
    await expect(other.locator('.students-table tr', { hasText: student })).toContainText('1')
    await context.close()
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

  test("the admin's backup leaves out what the server keeps", async ({ page }, testInfo) => {
    await signIn(page, 'admin', DEMO_PASSWORD)
    await expect(page.locator('#btn-export-backup')).toBeVisible()
    await expect(page.locator('.admin-section', { hasText: '資料備份' })).toContainText(
      '存在伺服器上'
    )
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#btn-export-backup')
    ])
    const file = testInfo.outputPath('backup.json')
    await download.saveAs(file)
    const backup = JSON.parse(await readFile(file, 'utf8'))
    expect(backup.withoutServerData).toBe(true)
    for (const key of [
      'superstart_feedback_db',
      'superstart_feedback_seen_db',
      'superstart_users_db',
      'superstart_invite_codes',
      'superstart_student_teacher_db',
      'superstart_progress_db',
      'superstart_lecturers_db'
    ]) {
      expect(backup.data, key).not.toHaveProperty(key)
    }
  })
})
