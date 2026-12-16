/**
 * Accessibility of the pages with the backend: what only shows there (the admin's activity log,
 * the reminder of newly linked parents, the loading notices, the backup note) is checked with axe
 * like the demo's pages (e2e/a11y.e2e.ts), for every role, at desktop and phone widths.
 */
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import {
  DEMO_PASSWORD,
  STRONG_PASSWORD,
  expect,
  newUsername,
  signIn,
  test,
  type Cleanup
} from './fixtures'

/** Run axe (WCAG 2.1 A/AA plus best practices) and list any violations readably */
async function violations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .analyze()
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

test.describe('accessibility with the backend', () => {
  let adminToken = ''
  /** What beforeAll set up, undone after the last test (not when the hook ends) */
  let setUp: Cleanup[] = []

  // A parent newly linked to a student the demo teacher mentors: the teacher's and the pastor's
  // pages show the reminder, and the admin's activity log has entries
  test.beforeAll(async ({ api }) => {
    adminToken = await api.token('admin', DEMO_PASSWORD)
    const student = await api.student('a11y', 'male', adminToken)
    const pastorToken = await api.token('pastor', DEMO_PASSWORD)
    const assigned = await api.call(
      'PUT',
      `/assignments/${student}`,
      { teacher: 'teacher' },
      pastorToken
    )
    expect(assigned.status, JSON.stringify(assigned.json)).toBe(200)
    const invite = await api.call<{ code: string }>(
      'POST',
      '/admin/invite-codes',
      { role: 'parent', church: '愛與話語' },
      adminToken
    )
    const mom = newUsername('a11y.mom')
    const registered = await api.call('POST', '/auth/register', {
      username: mom,
      password: STRONG_PASSWORD,
      inviteCode: invite.json!.data.code,
      childUsernames: [student]
    })
    expect(registered.status, JSON.stringify(registered.json)).toBe(200)
    api.deleteUserAfterwards(mom)
    setUp = api.takeCleanups()
  })

  test.afterAll(async ({ api }) => {
    await api.runCleanups(setUp)
  })

  for (const [who, path, ready] of [
    ['student', 'student', '.course-card'],
    ['teacher', 'teacher', '.recent-bindings'],
    ['pastor', 'teacher', '.recent-bindings'],
    ['parent', 'teacher', '.students-table'],
    ['admin', 'admin', '#audit-log-title']
  ] as const) {
    for (const width of [1280, 375]) {
      test(`the ${who} page has no axe violations at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await signIn(page, who, DEMO_PASSWORD)
        await page.goto(path)
        await page.locator(ready).first().waitFor()
        // the server's data is in, and nothing is still loading
        await expect(page.locator('.care-load-notice')).toHaveCount(0)
        if (who === 'admin') await expect(page.locator('tbody tr').last()).toBeVisible()
        await page.waitForTimeout(500) // let entrance transitions settle
        expect(await violations(page)).toEqual([])
      })
    }
  }
})
