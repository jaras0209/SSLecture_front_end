import { test, expect, stored, users } from './fixtures'

test.describe('sign-in and routing', () => {
  for (const [username, home] of [
    ['student', '/student'],
    ['teacher', '/teacher'],
    ['pastor', '/teacher'],
    ['parent', '/teacher'],
    ['admin', '/admin']
  ] as const) {
    test(`${username} signs in to ${home} and can sign out`, async ({ page, openWith }) => {
      await openWith('login')
      await page.fill('#login-username', username)
      await page.fill('#login-password', '123456')
      await page.click('form.auth-form button[type=submit]')
      await expect(page).toHaveURL(new RegExp(`${home}$`))

      await page.getByRole('button', { name: /登出/ }).click()
      await expect(page).toHaveURL(/\/login$/)
    })
  }

  test("a page's styles don't carry over to the next account's page", async ({
    page,
    openWith
  }) => {
    const headerDisplay = () =>
      page.locator('.dashboard-header').evaluate((el) => getComputedStyle(el).display)
    const signIn = async (username: string) => {
      await page.fill('#login-username', username)
      await page.fill('#login-password', '123456')
      await page.click('form.auth-form button[type=submit]')
    }

    await openWith('login')
    await signIn('admin')
    await expect(page).toHaveURL(/\/admin$/)
    const fresh = await headerDisplay()
    await page.getByRole('button', { name: /登出/ }).click()

    // The teacher page's global styles (e.g. its flex .dashboard-header) load in this tab...
    await signIn('teacher')
    await expect(page).toHaveURL(/\/teacher$/)
    await page.getByRole('button', { name: /登出/ }).click()

    // ...and must not apply to the admin page afterwards
    await signIn('admin')
    await expect(page).toHaveURL(/\/admin$/)
    expect(await headerDisplay()).toBe(fresh)
  })

  test('signs in with an email address, in any case', async ({ page, openWith }) => {
    await openWith('login', {
      superstart_users_db: {
        amy: {
          passwordHash: 'Abcdef1!',
          role: 'student',
          church: '愛與話語',
          email: 'amy@mail.com'
        }
      }
    })
    await page.fill('#login-username', ' Amy@Mail.com ')
    await page.fill('#login-password', 'Abcdef1!')
    await page.click('form.auth-form button[type=submit]')
    await expect(page).toHaveURL(/\/student$/)
  })

  test('an admin-set password must be replaced before anything else', async ({
    page,
    openWith
  }) => {
    await openWith('login', {
      superstart_users_db: {
        newkid: {
          passwordHash: 'first',
          role: 'student',
          church: '愛與話語',
          mustChangePassword: true
        }
      }
    })
    await page.fill('#login-username', 'newkid')
    await page.fill('#login-password', 'first')
    await page.click('form.auth-form button[type=submit]')
    await expect(page).toHaveURL(/\/change-password$/)

    await page.goto('student') // can't get around it
    await expect(page).toHaveURL(/\/change-password$/)

    await page.fill('#cp-old', 'first')
    await page.fill('#cp-new', 'Better#2026')
    await page.fill('#cp-confirm', 'Better#2026')
    await page.getByRole('button', { name: '設定新密碼並繼續' }).click()
    await expect(page).toHaveURL(/\/student$/)
    const usersDb = await stored<Record<string, { mustChangePassword?: boolean }>>(
      page,
      'superstart_users_db'
    )
    expect(usersDb.newkid.mustChangePassword).toBeUndefined()
  })

  test('rejects a wrong password', async ({ page, openWith }) => {
    await openWith('login')
    await page.fill('#login-username', 'student')
    await page.fill('#login-password', 'wrong')
    await page.click('form.auth-form button[type=submit]')
    await page.waitForTimeout(800)
    await expect(page).toHaveURL(/\/login$/)
  })

  test('sends signed-out visitors to login, and back to that page once signed in', async ({
    page,
    openWith
  }) => {
    await openWith('admin')
    await expect(page).toHaveURL(/\/login\?redirect=(%2F|\/)admin$/)
    await page.fill('#login-username', 'admin')
    await page.fill('#login-password', '123456')
    await page.click('form.auth-form button[type=submit]')
    await expect(page).toHaveURL(/\/admin$/)
  })

  test('Google / LINE sign-in stays closed until the backend has it', async ({
    page,
    openWith
  }) => {
    await openWith('login/callback?code=made-up')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.locator('#login-username')).toBeVisible()
    await expect(page.locator('.social-btn')).toHaveCount(0)
    expect(await stored(page, 'superstart_user')).toBeNull()
  })

  test('blocks pages outside the signed-in role', async ({ page, openWith }) => {
    await openWith('teacher', { superstart_user: users.student })
    await expect(page).toHaveURL(/\/unauthorized$/)
  })
})

test.describe('login page', () => {
  test('demo-account chips work from the keyboard', async ({ page, openWith }) => {
    await openWith('login')
    const chip = page.locator('.demo-chip').first()
    for (let i = 0; i < 40 && !(await chip.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press('Tab')
    }
    await expect(chip).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('#login-username')).toHaveValue('student')
    await expect(page.locator('#login-password')).toHaveValue('123456')
  })

  test('keeps what was typed when switching between the login and register tabs', async ({
    page,
    openWith
  }) => {
    await openWith('login')
    await page.fill('#login-username', 'someone')
    await page.getByRole('button', { name: '註冊新成員' }).click()
    await page.fill('#reg-username', 'newbie')
    await page.getByRole('button', { name: '登入帳號' }).click()
    await expect(page.locator('#login-username')).toHaveValue('someone')
    await page.getByRole('button', { name: '註冊新成員' }).click()
    await expect(page.locator('#reg-username')).toHaveValue('newbie')
  })

  test('registers a parent with an invite code, binding a child and using up the code', async ({
    page,
    openWith
  }) => {
    await openWith('login', {
      superstart_invite_codes: {
        'SS-PAR-AB12': {
          code: 'SS-PAR-AB12',
          role: 'parent',
          church: '愛與話語',
          createdBy: 'admin',
          createdAt: '2026-01-01T00:00:00.000Z',
          expiresAt: '2099-01-01T00:00:00.000Z',
          revoked: false
        }
      }
    })
    await page.getByRole('button', { name: '註冊新成員' }).click()
    await page.fill('#reg-invite-code', 'SS-PAR-AB12')
    await page.fill('#reg-username', 'mom1')
    await page.fill('#reg-password', 'Abcdef1!')
    await page.fill('#reg-child-0', 'student')
    await page.click('form.auth-form button[type=submit]')
    await expect(page).toHaveURL(/\/teacher$/)

    const usersDb = await stored<Record<string, { role: string; childUsernames?: string[] }>>(
      page,
      'superstart_users_db'
    )
    expect(usersDb.mom1).toMatchObject({ role: 'parent', childUsernames: ['student'] })
    const invites = await stored<Record<string, { usedBy?: string }>>(
      page,
      'superstart_invite_codes'
    )
    expect(invites['SS-PAR-AB12'].usedBy).toBe('mom1')
  })

  test('language choice applies and survives a reload', async ({ page, openWith }) => {
    await openWith('login')
    await page.getByRole('button', { name: 'EN', exact: true }).click()
    await expect(page.locator('.auth-tabs .tab-btn').first()).toHaveText('Sign In')
    await page.reload()
    await expect(page.locator('.auth-tabs .tab-btn').first()).toHaveText('Sign In')
  })
})

test.describe('student', () => {
  test('records a listen session that survives a reload', async ({ page, openWith }) => {
    await openWith('student', { superstart_user: users.student })
    const firstCard = page.locator('.course-card').first()
    await expect(firstCard).toContainText('尚未登記')

    await firstCard.click()
    await page.selectOption('#lecturer-select', { index: 1 })
    await page.fill('#notes-input', '很有收穫')
    await page.getByRole('button', { name: /記錄/ }).first().click()
    await expect(firstCard).toContainText('已聽 1 次')

    await page.reload()
    await expect(page.locator('.course-card').first()).toContainText('已聽 1 次')
  })

  test('keeps notes not sent yet across courses and a reload, until signing out', async ({
    page,
    openWith
  }) => {
    await openWith('student', { superstart_user: users.student })
    const cards = page.locator('.course-card')
    await cards.nth(0).click()
    await page.fill('#notes-input', '寫到一半的心得')
    await cards.nth(1).click()
    await expect(page.locator('#notes-input')).toHaveValue('')

    await page.locator('#tab-shining').click()
    await page.reload()
    await cards.nth(0).click()
    await expect(page.locator('#notes-input')).toHaveValue('寫到一半的心得')
    await expect(page.locator('.draft-note')).toContainText('還沒有送出')

    await page.getByRole('button', { name: '登出' }).click()
    await expect(page).toHaveURL(/login$/)
    expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain('心得')
  })

  test('deletes a listen recorded on the wrong course', async ({ page, openWith }) => {
    await openWith('student', { superstart_user: users.student })
    const card = page.locator('.course-card').first()
    await card.click()
    await page.selectOption('#lecturer-select', { index: 1 })
    await page.getByRole('button', { name: /記錄這次聽課/ }).click()
    await expect(card).toContainText('已聽 1 次')

    await page.getByRole('button', { name: '刪除此筆紀錄' }).click()
    const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog'))
    await expect(dialog).toContainText('尚未登記')
    await dialog.locator('.btn').last().click()
    await expect(card).toContainText('尚未登記')
    await page.reload()
    await expect(page.locator('.course-card').first()).toContainText('尚未登記')
  })

  test("won't record a lecture that hasn't happened yet", async ({ page, openWith }) => {
    await openWith('student', { superstart_user: users.student })
    await page.locator('.course-card').first().click()
    await page.selectOption('#lecturer-select', { index: 1 })
    await page.fill('#listened-time-input', '2099-01-01T10:00')
    await page.fill('#notes-input', '預先登記')
    await page.getByRole('button', { name: /記錄這次聽課/ }).click()

    await expect(page.getByRole('alert')).toContainText('聽課時間不能是未來的時間')
    await expect(page.locator('.timeline-item')).toHaveCount(0)
    await expect(page.locator('#notes-input')).toHaveValue('預先登記') // nothing lost
    const progress = await stored<Record<string, unknown> | null>(page, 'superstart_progress_db')
    expect(progress?.student).toBeUndefined() // nothing saved
  })

  test('Shining Project keeps unsaved input while ticking items, and saved info persists', async ({
    page,
    openWith
  }) => {
    await openWith('student', { superstart_user: users.student })
    await page.click('#tab-shining')

    const name = page.locator('input.form-input-clean').first()
    await name.fill('小明')
    await page.locator('.checklist-card label.check-item-row').first().click()
    await expect(name).toHaveValue('小明')

    await page.getByRole('button', { name: /儲存/ }).first().click()
    await page.reload()
    await page.click('#tab-shining')
    await expect(page.locator('input.form-input-clean').first()).toHaveValue('小明')
  })
})

test.describe('teacher', () => {
  test('adds a lecturer through the modal', async ({ page, openWith }) => {
    await openWith('teacher', { superstart_user: users.teacher })
    await page.getByRole('button', { name: '講師管理 / 系統設定' }).click()
    await page.getByRole('button', { name: '新增講師' }).click()

    await page.click('#btn-save-lecturer') // empty name is rejected
    await expect(page.locator('.lecturer-modal-card')).toBeVisible()

    await page.fill('#input-lecturer-name', '測試講師')
    await page.locator('.courses-checkboxes-grid input').first().check()
    await page.click('#btn-save-lecturer')
    await expect(page.locator('.lecturer-modal-card')).toBeHidden()
    await expect(page.getByText('測試講師')).toBeVisible()

    const lecturers = await stored<{ name: string; courseIds: string[] }[]>(
      page,
      'superstart_lecturers_db'
    )
    expect(lecturers.find((l) => l.name === '測試講師')?.courseIds).toHaveLength(1)
  })

  test("replies to a student's notes, which the student then sees on the course", async ({
    page,
    openWith
  }) => {
    const church = '愛與話語'
    await openWith('teacher', {
      superstart_user: users.teacher,
      superstart_users_db: {
        teacher: {
          passwordHash: '123456',
          role: 'teacher',
          church,
          gender: 'male',
          realName: '王老師'
        },
        student: { passwordHash: '123456', role: 'student', church, gender: 'male' }
      },
      superstart_progress_db: {
        student: {
          'bible-01': {
            courseId: 'bible-01',
            completed: true,
            notes: '我的心得',
            lastUpdated: '2026-01-01T00:00:00.000Z',
            sessions: [
              {
                id: 's1',
                lecturer: '張牧師 牧師',
                listenedAt: '2026-01-01T10:00',
                notes: '我的心得',
                createdAt: '2026-01-01T00:00:00.000Z'
              },
              {
                id: 's2',
                lecturer: '李傳道',
                listenedAt: '2026-01-08T10:00',
                notes: '再聽一次的心得',
                createdAt: '2026-01-08T00:00:00.000Z'
              }
            ]
          }
        }
      }
    })
    const row = page.locator('.students-table tbody tr', { hasText: 'student' })
    const openNotes = async () => {
      await page.getByRole('button', { name: /全體學員名冊/ }).click()
      await expect(row).toContainText('2 篇待回覆')
      await row.locator('.btn-secondary').click()
      await page.locator('.drawer-tab-btn').first().click()
    }
    await openNotes()
    // every listen, newest first, not only the latest
    const listens = page.locator('.notes-text-box')
    await expect(listens).toHaveCount(2)
    await expect(listens.nth(0)).toContainText('李傳道')
    await expect(listens.nth(0)).toContainText('再聽一次的心得')
    await expect(listens.nth(1)).toContainText('張牧師')
    await expect(listens.nth(1)).toContainText('我的心得')
    // Enter starts a new line; only the button sends
    const reply = page.locator('.notes-feedback-area textarea').first()
    await reply.fill('寫得很好，')
    await reply.press('Enter')
    await reply.pressSequentially('繼續加油')
    await expect(page.locator('.feedback-item')).toHaveCount(0)

    // Not lost when the page is loaded again before it is sent
    await page.reload()
    await openNotes()
    await expect(page.locator('.draft-note')).toContainText('還沒有送出')
    await expect(reply).toHaveValue('寫得很好，\n繼續加油')
    await page.locator('.notes-feedback-area .btn-primary').first().click()
    await expect(page.locator('.draft-note')).toHaveCount(0)
    await expect(page.locator('.feedback-item').first()).toContainText('繼續加油')

    await page.keyboard.press('Escape')
    await expect(row).not.toContainText('待回覆')
    await page.getByRole('button', { name: /登出/ }).click()
    await page.fill('#login-username', 'student')
    await page.fill('#login-password', '123456')
    await page.click('form.auth-form button[type=submit]')
    await expect(page).toHaveURL(/\/student$/)
    // the student is told there is a new reply, and on which course
    await expect(page.locator('#tab-sermons .booking-badge')).toHaveText('1')
    await expect(page.locator('.course-card').first().locator('.badge-new-reply')).toBeVisible()
    await page.locator('.course-card').first().click()
    const item = page.locator('.course-feedback-item')
    await expect(item).toContainText('王老師')
    const text = item.locator('.course-feedback-text')
    expect(await text.innerText()).toBe('寫得很好，\n繼續加油') // on two lines, as written
    await expect(item.locator('.course-feedback-new')).toBeVisible()
    // opening the course counts as reading it
    await expect(page.locator('#tab-sermons .booking-badge')).toHaveCount(0)
    await expect(page.locator('.badge-new-reply')).toHaveCount(0)
  })

  test("lets a parent see their child's bookings", async ({ page, openWith }) => {
    await openWith('teacher', {
      superstart_user: {
        username: 'parent',
        role: 'parent',
        loginMethod: 'credentials',
        church: '愛與話語'
      },
      superstart_booking_sessions_db: {
        s1: {
          id: 's1',
          courseId: 'bible-01',
          courseTitle: '聖經時觀',
          lecturerId: 'l1',
          lecturerName: '王講師',
          lecturerTitle: '牧師',
          teacherUsername: 'teacher',
          proposedAt: '2099-01-10T10:00',
          confirmedAt: '2099-01-10T10:00',
          durationMinutes: 90,
          status: 'confirmed',
          prep: { scriptures: [], readingNotes: '', materials: '' },
          teacherSessionNotes: '',
          church: '愛與話語',
          isGroupSession: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }
      },
      superstart_booking_attendees_db: {
        att_s1_student: {
          id: 'att_s1_student',
          sessionId: 's1',
          studentUsername: 'student',
          attendanceStatus: 'invited',
          studentFeedback: '',
          teacherFeedback: '',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }
      }
    })
    await page
      .locator('.students-table tbody tr', { hasText: 'student' })
      .locator('.btn-secondary')
      .click()
    await page.locator('#drawer-tab-bookings').click()
    const booking = page.locator('.bookings-summary .summary-item')
    await expect(booking).toHaveCount(1)
    await expect(booking).toContainText('聖經時觀')
    await expect(booking).toContainText('王講師')
  })
})

test.describe('gender separation', () => {
  test('a teacher sees only students of their gender, and none until their own is set', async ({
    page,
    openWith
  }) => {
    const church = '愛與話語'
    const accounts = (teacherGender?: string) => ({
      teacher: { passwordHash: '123456', role: 'teacher', church, gender: teacherGender },
      student: { passwordHash: '123456', role: 'student', church, gender: 'male' },
      girl: { passwordHash: '123456', role: 'student', church, gender: 'female' }
    })
    const rows = page.locator('.students-table tbody tr')

    await openWith('teacher', {
      superstart_user: users.teacher,
      superstart_users_db: accounts('male')
    })
    await page.getByRole('button', { name: /全體學員名冊/ }).click()
    await expect(rows.filter({ hasText: 'student' })).toHaveCount(1)
    await expect(rows.filter({ hasText: 'girl' })).toHaveCount(0)
    await expect(page.locator('.gender-unset-banner')).toHaveCount(0)

    await openWith('teacher', { superstart_user: users.teacher, superstart_users_db: accounts() })
    await expect(page.locator('.gender-unset-banner')).toBeVisible()
    await page.getByRole('button', { name: /全體學員名冊/ }).click()
    await expect(rows.filter({ hasText: 'student' })).toHaveCount(0)
  })
})

test.describe('lecturer', () => {
  const church = '愛與話語'
  const account = (role: string, gender: string | undefined, realName: string) => ({
    passwordHash: '123456',
    role,
    church,
    gender,
    realName
  })
  const session = (id: string, teacherUsername: string, time = '2099-01-10T10:00') => ({
    id,
    courseId: 'c1',
    courseTitle: '測試課程',
    lecturerId: 'L1',
    lecturerName: '王講師',
    lecturerTitle: '牧師',
    teacherUsername,
    proposedAt: time,
    confirmedAt: time,
    durationMinutes: 90,
    status: 'confirmed',
    prep: { scriptures: [], readingNotes: '', materials: '' },
    teacherSessionNotes: '',
    church,
    isGroupSession: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  })
  const attendee = (sessionId: string, studentUsername: string) => ({
    id: `att_${sessionId}_${studentUsername}`,
    sessionId,
    studentUsername,
    attendanceStatus: 'invited',
    studentFeedback: '',
    teacherFeedback: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  })
  /** A male and a female teacher each booked their student for one lecture by `lecturer` */
  const seed = (lecturer: string, time?: string) => ({
    superstart_users_db: {
      teacher: account('teacher', 'male', '張老師'),
      pastor: account('pastor', undefined, '王牧師'),
      tf: account('teacher', 'female', '林老師'),
      boy: account('student', 'male', '張弟兄'),
      girl: account('student', 'female', '陳姊妹')
    },
    superstart_lecturers_db: [
      { id: 'L1', name: '王講師', title: '牧師', courseIds: [], church, linkedUsername: lecturer }
    ],
    superstart_booking_sessions_db: {
      s1: session('s1', 'teacher', time),
      s2: session('s2', 'tf', time)
    },
    superstart_booking_attendees_db: {
      att_s1_boy: attendee('s1', 'boy'),
      att_s2_girl: attendee('s2', 'girl')
    }
  })

  test('sees every student of their lecture and records attendance once it has taken place', async ({
    page,
    openWith
  }) => {
    await openWith('teacher', {
      superstart_user: users.teacher,
      ...seed('teacher', '2020-05-01T10:00')
    })

    await page.locator('#tab-lectures').click()
    const card = page.locator('.lecture-card')
    await expect(card).toHaveCount(1)
    await expect(card).toContainText('張弟兄')
    await expect(card).toContainText('陳姊妹')

    await card
      .locator('.lecture-attendee', { hasText: '陳姊妹' })
      .getByRole('button', { name: /已出席/ })
      .click()
    const attendees = await stored<Record<string, { attendanceStatus: string }>>(
      page,
      'superstart_booking_attendees_db'
    )
    expect(attendees.att_s2_girl.attendanceStatus).toBe('attended')
  })

  test("can't record attendance before the lecture has started", async ({ page, openWith }) => {
    await openWith('teacher', { superstart_user: users.teacher, ...seed('teacher') }) // 2099
    await page.locator('#tab-lectures').click()
    const card = page.locator('.lecture-card')
    await expect(card).toContainText('陳姊妹')
    await expect(card.getByRole('button', { name: /已出席/ })).toHaveCount(0)
    await expect(card.locator('.attendee-status').first()).toHaveAttribute(
      'title',
      '課程開始後即可記錄出席'
    )
  })

  test('the tab shows how many finished lectures need attendance', async ({ page, openWith }) => {
    const data = seed('teacher')
    const past = { ...session('s1', 'teacher'), proposedAt: '2020-05-01T10:00' }
    past.confirmedAt = past.proposedAt
    data.superstart_booking_sessions_db = { ...data.superstart_booking_sessions_db, s1: past }
    await openWith('teacher', { superstart_user: users.teacher, ...data })

    const tab = page.locator('#tab-lectures')
    await expect(tab.locator('.tab-badge')).toHaveText('1')
    await tab.click()
    // On a phone the badge (and its screen-reader text) must not widen the page
    await page.setViewportSize({ width: 375, height: 800 })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
    await page
      .locator('.lecture-card.lecture-due .lecture-attendee', { hasText: '張弟兄' })
      .getByRole('button', { name: /缺席/ })
      .click()
    await expect(tab.locator('.tab-badge')).toHaveCount(0)
  })

  test('a pastor can lecture too, and sees all the church bookings in the overview', async ({
    page,
    openWith
  }) => {
    await openWith('teacher', { superstart_user: users.pastor, ...seed('pastor') })

    await page.locator('#tab-lectures').click()
    await expect(page.locator('.lecture-card .lecture-attendee')).toHaveCount(2)

    await page.getByRole('button', { name: /分區教會總覽/ }).click()
    const rows = page.locator('.church-bookings-table tbody tr[data-session]')
    await expect(rows).toHaveCount(2)
    await expect(rows.filter({ hasText: '林老師' })).toContainText('陳姊妹')
    await expect(rows.filter({ hasText: '張老師' })).toContainText('張弟兄')
  })
})

test.describe('social sign-in', () => {
  test('a user who finishes onboarding gets an account staff can see', async ({
    page,
    openWith
  }) => {
    await openWith('onboarding', {
      superstart_user: {
        username: 'oauth_1',
        role: 'student',
        loginMethod: 'google',
        displayName: 'Google 使用者'
      }
    })
    await page.selectOption('#ob-church', '愛與話語')
    await page.fill('#ob-username', 'amy')
    await page.click('form.auth-form button[type=submit]')
    await expect(page).toHaveURL(/\/student$/)

    const usersDb = await stored<Record<string, Record<string, unknown>>>(
      page,
      'superstart_users_db'
    )
    expect(usersDb.amy).toMatchObject({
      role: 'student',
      church: '愛與話語',
      loginMethod: 'google',
      passwordHash: ''
    })
  })

  test('a parent with an invite code binds their child while onboarding', async ({
    page,
    openWith
  }) => {
    await openWith('onboarding', {
      superstart_user: { username: 'oauth_2', role: 'student', loginMethod: 'line' },
      superstart_invite_codes: {
        'SS-PAR-CD34': {
          code: 'SS-PAR-CD34',
          role: 'parent',
          church: '愛與話語',
          createdBy: 'admin',
          createdAt: '2026-01-01T00:00:00.000Z',
          expiresAt: '2099-01-01T00:00:00.000Z',
          revoked: false
        }
      }
    })
    await page.fill('#ob-invite-code', 'SS-PAR-CD34')
    await page.fill('#reg-child-0', 'student')
    await page.click('form.auth-form button[type=submit]')
    await expect(page).toHaveURL(/\/teacher$/)

    const usersDb = await stored<Record<string, { role: string; childUsernames?: string[] }>>(
      page,
      'superstart_users_db'
    )
    expect(usersDb.oauth_2).toMatchObject({ role: 'parent', childUsernames: ['student'] })
  })
})

test.describe('admin', () => {
  test('sees every column of the member table, on a tablet too and in English', async ({
    page,
    openWith
  }) => {
    await openWith('admin', { superstart_user: users.admin, superstart_lang: 'en' })
    const table = page.locator('.admin-main .table-container')
    await expect(table.locator('tbody tr').first()).toBeVisible()
    for (const width of [768, 1100, 1200, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      await expect
        .poll(() => table.evaluate((e) => e.scrollWidth - e.clientWidth), `at ${width}px`)
        .toBe(0)
    }
  })

  test('sees the bookings of every church and can narrow to one', async ({ page, openWith }) => {
    const session = (id: string, church: string) => ({
      id,
      courseId: 'c1',
      courseTitle: '測試課程',
      lecturerId: 'L1',
      lecturerName: '王講師',
      lecturerTitle: '牧師',
      teacherUsername: 'teacher',
      proposedAt: '2099-01-10T10:00',
      durationMinutes: 90,
      status: 'pending',
      prep: { scriptures: [], readingNotes: '', materials: '' },
      teacherSessionNotes: '',
      church,
      isGroupSession: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    })
    await openWith('admin', {
      superstart_user: users.admin,
      superstart_booking_sessions_db: { a: session('a', '愛與話語'), b: session('b', '主大明') }
    })
    const rows = page.locator('.church-bookings-table tbody tr[data-session]')
    await expect(rows).toHaveCount(2)
    await page.selectOption('#church-bookings-church', '主大明')
    await expect(rows).toHaveCount(1)
    await expect(rows).toHaveAttribute('data-session', 'b')
  })

  test('creates a user and generates an invite code', async ({ page, openWith }) => {
    await openWith('admin', { superstart_user: users.admin })

    await page.fill('#new-username', 'e2e-user')
    await page.fill('#new-password', 'secret')
    await page.click('.create-form button[type=submit]')
    await expect(page.locator('.admin-table').first()).toContainText('e2e-user')

    await page.click('#btn-generate-invite')
    const code = (await page.locator('.generated-code-text').innerText()).trim()
    expect(code).toMatch(/^SS-TCH-[A-HJ-NP-Z2-9]{8}$/)
    await expect(page.locator('.invite-table')).toContainText(code)
  })
  test('resets a password to a temporary one that the owner must replace', async ({
    page,
    openWith
  }) => {
    await openWith('admin', { superstart_user: users.admin })
    await page.getByRole('button', { name: '重設 teacher 的密碼', exact: true }).click()
    await page.getByRole('button', { name: '確認', exact: true }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('teacher')
    const temp = (await dialog.locator('.temp-password').innerText()).trim()
    expect(temp).toMatch(/^[A-HJ-NP-Za-km-np-z2-9]{10}$/)
    await expect(dialog.getByRole('button', { name: '完成' })).toBeFocused()
    await dialog.getByRole('button', { name: '完成' }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: /登出/ }).click()
    await page.fill('#login-username', 'teacher')
    await page.fill('#login-password', '123456') // the old shared default no longer works
    await page.click('form.auth-form button[type=submit]')
    await expect(page.getByText('帳號或密碼錯誤')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
    await page.fill('#login-password', temp)
    await page.click('form.auth-form button[type=submit]')
    await expect(page).toHaveURL(/\/change-password$/)
  })
})

test.describe('assets', () => {
  test('avatars and sign-in icons are rendered locally', async ({
    page,
    openWith,
    externalHosts
  }) => {
    await openWith('login')
    for (const icon of await page.locator('.social-icon').all()) {
      expect(await icon.getAttribute('src')).toMatch(/^data:image\/svg\+xml/)
      expect(await icon.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    }

    await openWith('student', { superstart_user: users.student })
    const avatar = page.locator('img.avatar-lg')
    await expect
      .poll(() => avatar.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(1) // not the 1x1 placeholder
    expect(await avatar.getAttribute('src')).toMatch(/^data:image\/svg\+xml/)

    const imageHosts = [...externalHosts].filter((h) => /dicebear|flaticon/.test(h))
    expect(imageHosts).toEqual([])
  })

  test("the site's own icons load: browser tab and phone home screen", async ({
    page,
    openWith
  }) => {
    await openWith('login')
    for (const [rel, type] of [
      ['icon', 'image/svg+xml'],
      ['apple-touch-icon', 'image/png']
    ]) {
      const href = await page.locator(`link[rel="${rel}"]`).getAttribute('href')
      expect(href).not.toContain('vite')
      const res = await page.request.get(new URL(href!, page.url()).href)
      expect(res.status(), rel).toBe(200)
      expect(res.headers()['content-type']).toContain(type)
    }
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#2563eb')
  })

  test('fonts are self-hosted', async ({ page, openWith, externalHosts }) => {
    await openWith('login')
    // Ask for the weight outright: document.fonts.ready can resolve before the page has
    // requested it, and check() is only true once it has loaded
    const loaded = await page.evaluate(async () => {
      const faces = await document.fonts.load('600 16px "Quicksand Variable"')
      return faces.length > 0 && document.fonts.check('600 16px "Quicksand Variable"')
    })
    expect(loaded).toBe(true)
    expect([...externalHosts].filter((h) => /fonts\.(googleapis|gstatic)/.test(h))).toEqual([])
  })
})
