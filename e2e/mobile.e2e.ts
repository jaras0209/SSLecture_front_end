/**
 * On a phone the pages are one column: what a tap chooses (a course, a student) appears below
 * long lists. These check that choosing one brings it into view, that there is a way back, that
 * the course list is compact enough to scan, and that a new student is told where to start.
 */
import AxeBuilder from '@axe-core/playwright'
import { test, expect, users } from './fixtures'

const phone = { width: 390, height: 664 }

/** Whether the element's top is on screen */
async function onScreen(locator: import('@playwright/test').Locator) {
  return locator.evaluate((el) => {
    const { top, bottom } = el.getBoundingClientRect()
    return top >= 0 && top < window.innerHeight && bottom > 0
  })
}

test.describe('on a phone', () => {
  test.use({ viewport: phone, hasTouch: true, isMobile: true })

  test('tapping a course shows where to record a listen, and leads back to the list', async ({
    page,
    openWith
  }) => {
    await openWith('student', { superstart_user: users.student })
    const card = page.locator('.course-card').nth(2)
    await card.scrollIntoViewIfNeeded()
    await card.tap()
    const panel = page.locator('.course-detail-panel')
    await expect.poll(() => onScreen(panel)).toBe(true)
    await expect(panel).toBeFocused()
    // It flows with the page: not a box of its own to scroll inside the page
    expect(await panel.evaluate((el) => getComputedStyle(el).overflowY)).toBe('visible')
    // Its top shows below the sticky navbar, not behind it
    await expect
      .poll(() =>
        page.evaluate(() => {
          const nav = document.querySelector('.navbar')!.getBoundingClientRect().bottom
          return document.querySelector('.course-detail-panel')!.getBoundingClientRect().top >= nav
        })
      )
      .toBe(true)
    await expect(panel.getByRole('heading', { level: 4 })).toHaveText(
      await card.locator('h4').innerText()
    )

    await page.locator('#btn-back-to-courses').tap()
    await expect.poll(() => onScreen(card)).toBe(true)
    await expect(card).toBeFocused()
  })

  test('lists courses as compact rows, several to a screen', async ({ page, openWith }) => {
    await openWith('student', { superstart_user: users.student })
    const cards = page.locator('.course-card')
    await expect(cards.first()).toBeVisible()
    const heights = await cards.evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect().height)
    )
    expect(Math.max(...heights)).toBeLessThan(phone.height / 5)
    // The description is shown with the chosen course, not on every row
    await expect(cards.first().locator('.course-desc')).toBeHidden()
  })

  test('shows a new student where to start until they close it', async ({ page, openWith }) => {
    await openWith('student', { superstart_user: users.student })
    const guide = page.getByRole('region', { name: /三個步驟開始/ })
    await expect(guide).toBeVisible()
    await expect(guide.getByRole('listitem')).toHaveCount(3)

    await guide.getByRole('button', { name: '知道了' }).tap()
    await expect(guide).toBeHidden()
    await page.reload()
    await expect(page.locator('.course-card').first()).toBeVisible()
    await expect(guide).toBeHidden()
  })

  test('shows "signed in" across the top, not over the page being tapped', async ({
    page,
    openWith
  }) => {
    await openWith('login')
    await page.fill('#login-username', 'student')
    await page.fill('#login-password', '123456')
    await page.locator('form.auth-form button[type=submit]').first().tap()
    const toast = page.locator('.toast-item').first()
    await expect(toast).toBeVisible()
    const box = (await toast.boundingBox())!
    expect(box.y + box.height).toBeLessThan(phone.height / 5)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(phone.width)
  })

  /** Sign in through the form as a demo account */
  async function signIn(page: import('@playwright/test').Page, username: string) {
    await page.fill('#login-username', username)
    await page.fill('#login-password', '123456')
    await page.locator('form.auth-form button[type=submit]').first().tap()
    await page.waitForURL((url) => !url.pathname.endsWith('/login'))
  }

  /** Whether the element lies within the screen's width (nothing cut off at the sides) */
  const withinWidth = (locator: import('@playwright/test').Locator) =>
    locator.evaluate((el) => {
      const { left, right } = el.getBoundingClientRect()
      return left >= 0 && right <= window.innerWidth
    })

  test("shows every tab of a teacher's page without scrolling sideways", async ({
    page,
    openWith
  }) => {
    await page.setViewportSize({ width: 360, height: 664 })
    await openWith('login')
    await signIn(page, 'teacher')
    const tabs = page.locator('.main-tab-btn')
    await expect(tabs.first()).toBeVisible()
    for (const tab of await tabs.all()) expect(await withinWidth(tab)).toBe(true)
  })

  test("keeps a parent's button to open a child's progress on screen", async ({
    page,
    openWith
  }) => {
    await page.setViewportSize({ width: 360, height: 664 })
    await openWith('login')
    await signIn(page, 'parent')
    const open = page.locator('.students-table tbody tr').first().getByRole('button')
    await expect(open).toBeVisible()
    expect(await withinWidth(open)).toBe(true)
  })

  test("lays out a pastor's roster and church overview as cards, every control on screen", async ({
    page,
    openWith
  }) => {
    // Colours halfway through a change (the tab just left) would be checked for contrast
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 360, height: 664 })
    await openWith('login')
    await signIn(page, 'pastor')
    // The roster first: a select for each student's mentor
    const mentors = page.locator('.students-table .mentor-select')
    await expect(mentors.first()).toBeVisible()
    for (const select of await mentors.all()) expect(await withinWidth(select)).toBe(true)
    await page.locator('.main-tab-btn', { hasText: '分區教會總覽' }).tap()
    const selects = page.locator('.match-table select')
    await expect(selects.first()).toBeVisible()
    for (const select of await selects.all()) expect(await withinWidth(select)).toBe(true)
    // Nothing on the page needs scrolling sideways
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
  })

  test("fits an admin's members on short cards, every control on screen and named", async ({
    page,
    openWith
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 360, height: 664 })
    await openWith('admin', { superstart_user: users.admin })
    // A student or teacher: the longest card, with a gender
    const card = page
      .locator('.member-table tbody tr', { has: page.locator('.gender-select') })
      .first()
    await expect(card).toBeVisible()
    expect((await card.boundingBox())!.height).toBeLessThan(664 / 2.4)
    for (const control of await card.locator('select, button, .checkmark').all())
      expect(await withinWidth(control)).toBe(true)
    await expect(card.locator('.gender-label')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  })

  test("tapping a student's progress shows their details", async ({ page, openWith }) => {
    await openWith('teacher', { superstart_user: users.pastor })
    const view = page.locator('.students-table tbody tr button').first()
    await view.scrollIntoViewIfNeeded()
    await view.tap()
    const drawer = page.locator('.student-details-drawer:not(.empty-drawer)')
    await expect.poll(() => onScreen(drawer)).toBe(true)
  })
})

test('on a wide screen the course detail is beside the list and nothing scrolls', async ({
  page,
  openWith
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await openWith('student', { superstart_user: users.student })
  await page.locator('.course-card').first().click()
  const before = await page.evaluate(() => window.scrollY)
  await expect(page.getByRole('button', { name: /記錄這次聽課/ })).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(before)
  await expect(page.locator('#btn-back-to-courses')).toBeHidden()
})

test.describe('the roster between a phone and a wide screen', () => {
  const roster = {
    superstart_user: users.pastor,
    superstart_users_db: Object.fromEntries(
      ['kid1', 'listener.mxfh2na616'].map((name) => [
        name,
        { passwordHash: '', role: 'student', church: '愛與話語', gender: 'male' }
      ])
    )
  }

  test('a short one still leads to the details below it', async ({ page, openWith }) => {
    await page.setViewportSize({ width: 768, height: 900 })
    await openWith('teacher', roster)
    await expect(page.locator('.students-table .student-name').first()).toBeVisible()
    const top = async () =>
      (await page.locator('.student-details-drawer').boundingBox({ timeout: 5000 }))!.y
    // A screen on which only their edge shows at the bottom
    const height = Math.round((await top()) / 0.9)
    await page.setViewportSize({ width: 768, height })
    // Not click(): it may scroll the page itself first
    await page
      .getByRole('button', { name: '檢視進度' })
      .first()
      .evaluate((button: HTMLElement) => button.click())
    await expect.poll(top).toBeLessThan(height / 2)
  })

  test('its columns fit without scrolling sideways', async ({ page, openWith }) => {
    await openWith('teacher', roster)
    await expect(page.locator('.students-table .student-name').first()).toBeVisible()
    for (const width of [960, 1024, 1100, 1180, 1240, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const over = () =>
        page
          .locator('.students-list-panel .table-container')
          .evaluate((el) => el.scrollWidth - el.clientWidth)
      await expect.poll(over, `at ${width}px`).toBeLessThanOrEqual(0)
      // and beside a student's details
      await page.getByRole('button', { name: '檢視進度' }).first().click()
      await expect(page.locator('.care-body.details-open')).toBeVisible()
      await expect.poll(over, `at ${width}px, details open`).toBeLessThanOrEqual(0)
      await page.locator('.student-details-drawer .close-btn').click()
    }
  })

  test('a wide one is full width, and makes room for the details without jumping', async ({
    page,
    openWith
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    const kid = { passwordHash: '', role: 'student', church: '愛與話語', gender: 'male' }
    await openWith('teacher', {
      superstart_user: users.teacher,
      superstart_users_db: Object.fromEntries(
        Array.from({ length: 20 }, (_, i) => [`kid${10 + i}`, kid])
      )
    })
    await page.getByRole('button', { name: '全體學員名冊' }).first().click()
    const panel = page.locator('.students-list-panel')
    const width = async () => (await panel.boundingBox())!.width
    const full = await width()
    expect(full).toBeGreaterThan(1000)
    const bar = page.locator('.students-table .table-bar').first()
    expect((await bar.boundingBox())!.width).toBeGreaterThan(50)

    // Its rows get taller beside the details; the student chosen stays under the pointer
    const row = page.locator('.students-table tr[data-student="kid22"]')
    await row.scrollIntoViewIfNeeded()
    const y = async () => (await row.boundingBox())!.y
    const before = await y()
    await row.getByRole('button', { name: '檢視進度' }).click()
    await expect.poll(width).toBeLessThan(full * 0.7)
    expect(Math.abs((await y()) - before)).toBeLessThan(3)
    await page.locator('.student-details-drawer .close-btn').click()
    await expect.poll(width).toBe(full)
    expect(Math.abs((await y()) - before)).toBeLessThan(3)
  })
})
