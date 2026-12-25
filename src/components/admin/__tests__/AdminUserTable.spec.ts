import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import AdminUserTable from '@/components/admin/AdminUserTable.vue'
import { useAuthStore } from '@/stores/auth'
import { resolveConfirm } from '@/composables/useToast'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { mountWith, toastTexts, t } from '@/__tests__/helpers'
import { passwordChecks } from '@/composables/usePasswordStrength'

function mountAsAdmin() {
  const result = mountWith(AdminUserTable)
  const auth = useAuthStore()
  auth.currentUser = { username: 'admin', role: 'admin', loginMethod: 'credentials' }
  auth.usersDb.s2 = { passwordHash: 'x', role: 'student', church: '愛與話語' }
  auth.bindChild('parent', 's2')
  return { ...result, auth }
}

const row = (wrapper: ReturnType<typeof mountWith>['wrapper'], username: string) =>
  wrapper.findAll('tbody tr').find((tr) => tr.find('.username-cell').text().includes(username))!

describe('AdminUserTable', () => {
  it('finds members by name, church and role, and says how many', async () => {
    const { wrapper, auth } = mountAsAdmin()
    auth.usersDb.s3 = { passwordHash: 'x', role: 'student', church: '主大明', realName: '王小明' }
    await wrapper.vm.$nextTick()
    const total = Object.keys(auth.usersDb).length
    const shown = () => wrapper.findAll('tbody tr .username-cell strong').map((n) => n.text())
    const badge = () => wrapper.find('.user-count-badge').text()
    expect(shown()).toHaveLength(total)
    expect(badge()).toBe(t('admin.userList.count', { n: total }))

    await wrapper.find('#user-search').setValue('小明')
    expect(shown()).toEqual(['王小明'])
    expect(badge()).toBe(t('admin.userList.countShown', { shown: 1, n: total }))

    await wrapper.find('#user-filter-church').setValue('愛與話語')
    expect(shown()).toEqual([])
    expect(wrapper.find('.no-match').text()).toBe(t('admin.userList.noMatch'))

    await wrapper.find('#user-search').setValue('')
    await wrapper.find('#user-filter-role').setValue('student')
    expect(shown()).toEqual(['student', 's2'])
  })

  it("removes a deleted student from their parents' accounts", async () => {
    const { wrapper, auth } = mountAsAdmin()
    await wrapper.vm.$nextTick()
    await row(wrapper, 's2').find('.delete-btn').trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(auth.usersDb.s2).toBeUndefined()
    expect(auth.childrenOf('parent')).toEqual(['student'])
  })

  it('unbinds a student from their parents when they stop being a student', async () => {
    const { wrapper, auth } = mountAsAdmin()
    await wrapper.vm.$nextTick()
    await row(wrapper, 's2').find('select').setValue('teacher')
    expect(auth.usersDb.s2.role).toBe('teacher')
    expect(auth.parentsOf('s2')).toEqual([])
  })

  it('offers a gender setting for teachers and students only', async () => {
    const { wrapper, auth } = mountAsAdmin()
    await wrapper.vm.$nextTick()
    expect(row(wrapper, 'teacher').find('.gender-select').exists()).toBe(true)
    expect(row(wrapper, 'parent').find('.gender-select').exists()).toBe(false)
    expect(row(wrapper, 'pastor').find('.gender-select').exists()).toBe(false)

    await row(wrapper, 's2').find('.gender-select').setValue('male')
    expect(auth.usersDb.s2.gender).toBe('male')
  })

  it('cleans up after a deleted teacher and tells the admin', async () => {
    const { wrapper } = mountAsAdmin()
    const courses = useCoursesStore()
    const bookings = useBookingsStore()
    courses.assignStudentCaretaker('student', 'teacher', 'teacher')
    courses.addLecturer('teacher 本人', '講師', [], '愛與話語', 'teacher')
    const booking = (status: 'pending' | 'completed') => {
      const s = bookings.createSession({
        courseId: 'bible-01',
        courseTitle: '聖經時觀',
        lecturerId: 'l1',
        lecturerName: '張牧師',
        lecturerTitle: '牧師',
        teacherUsername: 'teacher',
        proposedAt: '2099-01-10T10:00',
        durationMinutes: 90,
        prep: { scriptures: [], readingNotes: '', materials: '' },
        studentUsernames: ['student'],
        church: '愛與話語'
      })
      if (status === 'completed') bookings.completeSession(s.id, '')
      return s
    }
    const upcoming = booking('pending')
    const past = booking('completed')
    await wrapper.vm.$nextTick()

    await row(wrapper, 'teacher').find('.delete-btn').trigger('click')
    resolveConfirm(true)
    await flushPromises()

    expect(courses.getStudentCaretaker('student', 'teacher')).toBe('')
    expect(courses.lecturers.find((l) => l.name === 'teacher 本人')?.linkedUsername).toBeUndefined()
    expect(bookings.sessionsDb[upcoming.id]).toMatchObject({
      status: 'cancelled',
      cancelReason: t('admin.cleanup.cancelReasonDeleted')
    })
    expect(bookings.sessionsDb[past.id].status).toBe('completed')
    expect(toastTexts().at(-1)).toBe(
      t('admin.cleanup.summary', { mentors: 1, lecturers: 1, bookings: 1 })
    )
  })

  it('releases a pastor’s assignments when they change role, and does nothing for the same role', async () => {
    const { wrapper } = mountAsAdmin()
    const courses = useCoursesStore()
    courses.assignStudentCaretaker('student', 'pastor', 'pastor')
    await wrapper.vm.$nextTick()

    await row(wrapper, 'pastor').find('select').setValue('pastor') // unchanged
    expect(courses.getStudentCaretaker('student', 'pastor')).toBe('pastor')

    await row(wrapper, 'pastor').find('select').setValue('teacher')
    expect(courses.getStudentCaretaker('student', 'pastor')).toBe('')
  })

  it('keeps a lecturer link between teacher and pastor, and drops it for other roles', async () => {
    const { wrapper } = mountAsAdmin()
    const courses = useCoursesStore()
    courses.addLecturer('王牧師', '牧師', [], '愛與話語', 'pastor')
    const linked = () => courses.lecturers.find((l) => l.name === '王牧師')?.linkedUsername
    await wrapper.vm.$nextTick()

    await row(wrapper, 'pastor').find('select:not(.gender-select)').setValue('teacher')
    expect(linked()).toBe('pastor')
    await row(wrapper, 'pastor').find('select:not(.gender-select)').setValue('student')
    expect(linked()).toBeUndefined()
  })

  it('marks accounts that sign in with Google or LINE', async () => {
    const { wrapper } = mountAsAdmin()
    const auth = useAuthStore()
    auth.usersDb.amy = {
      passwordHash: '',
      role: 'student',
      church: '愛與話語',
      loginMethod: 'line'
    }
    await wrapper.vm.$nextTick()
    expect(row(wrapper, 'amy').text()).toContain(
      t('admin.userList.signsInWith', { method: 'LINE' })
    )
    expect(row(wrapper, 'student').find('.social-login-tag').exists()).toBe(false)
  })

  it('resets a password to the default only after confirming, and asks for a new one at sign-in', async () => {
    const { wrapper, auth } = mountAsAdmin()
    auth.usersDb.teacher.passwordHash = 'Mine#2026' // not the default, so a reset shows
    await wrapper.vm.$nextTick()
    const reset = row(wrapper, 'teacher').find('.reset-pwd-btn')
    expect(reset.attributes('aria-label')).toBe(t('a11y.resetPasswordFor', { username: 'teacher' }))

    await reset.trigger('click')
    resolveConfirm(false)
    await flushPromises()
    expect(auth.usersDb.teacher.passwordHash).toBe('Mine#2026')
    expect(auth.usersDb.teacher.mustChangePassword).toBeUndefined()

    await reset.trigger('click')
    resolveConfirm(true)
    await flushPromises()
    // A new random temporary password, shown to the admin until they close the dialog
    const temp = auth.usersDb.teacher.passwordHash
    expect(temp).toMatch(/^[A-HJ-NP-Za-km-np-z2-9]{10}$/)
    expect(passwordChecks(temp!).filter((c) => !c.required && c.ok).length).toBeGreaterThan(1)
    expect(auth.usersDb.teacher.mustChangePassword).toBe(true)
    const dialog = wrapper.find('[role="dialog"]')
    expect(dialog.find('h3').text()).toBe(
      t('admin.userList.resetDialog.title', { username: 'teacher' })
    )
    expect(dialog.find('.temp-password').text()).toBe(temp)
    await dialog.findAll('button').at(-1)!.trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)

    // Each reset gives a different password: there is no shared default to guess
    await reset.trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(auth.usersDb.teacher.passwordHash).not.toBe(temp)
    expect(auth.login('teacher', '123456').success).toBe(false)
  })

  it('copies the temporary password, or leaves it on screen to copy by hand', async () => {
    const { wrapper, auth } = mountAsAdmin()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    try {
      await row(wrapper, 'teacher').find('.reset-pwd-btn').trigger('click')
      resolveConfirm(true)
      await flushPromises()
      const copy = wrapper.find('[role="dialog"]').findAll('button').at(0)!
      await copy.trigger('click')
      await flushPromises()
      expect(writeText).toHaveBeenCalledWith(auth.usersDb.teacher.passwordHash)
      expect(toastTexts().at(-1)).toBe(t('admin.userList.resetDialog.copied'))

      writeText.mockRejectedValue(new Error('denied'))
      await copy.trigger('click')
      await flushPromises()
      expect(toastTexts().at(-1)).toBe(t('admin.userList.resetDialog.copyFallback'))
      expect(wrapper.find('.temp-password').text()).toBe(auth.usersDb.teacher.passwordHash)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('gives a Google / LINE account no password: it has none to reset', async () => {
    const { wrapper, auth } = mountAsAdmin()
    auth.usersDb.amy = {
      passwordHash: '',
      role: 'student',
      church: '愛與話語',
      loginMethod: 'google'
    }
    await wrapper.vm.$nextTick()
    const reset = row(wrapper, 'amy').find('.reset-pwd-btn')
    expect(reset.attributes('disabled')).toBeDefined()
    expect(reset.attributes('title')).toBe(
      t('admin.userList.noPasswordToReset', { method: 'Google' })
    )
    // and the store refuses too: a password set by an admin would let them sign in as the owner
    expect(auth.adminResetPassword('amy').success).toBe(false)
    expect(auth.usersDb.amy.passwordHash).toBe('')
    expect(auth.login('amy', '123456').success).toBe(false)
  })

  it('keeps an account when deleting is cancelled, and clears its page limits when deleted', async () => {
    const { wrapper, auth } = mountAsAdmin()
    useCoursesStore().toggleRestriction('s2', '/student')
    await wrapper.vm.$nextTick()
    const del = row(wrapper, 's2').find('.delete-btn')
    expect(del.attributes('aria-label')).toBe(t('a11y.deleteUser', { username: 's2' }))

    await del.trigger('click')
    resolveConfirm(false)
    await flushPromises()
    expect(auth.usersDb.s2).toBeDefined()

    await del.trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(useCoursesStore().restrictionsDb.s2).toBeUndefined()
    // its name stays taken: what was kept under it must not go to someone new
    expect(auth.isUsernameTaken('s2')).toBe(true)
    expect(toastTexts()).toContain(t('admin.userList.deletedToast', { username: 's2' }))
  })

  it('limits which pages someone may open', async () => {
    const { wrapper } = mountAsAdmin()
    await wrapper.vm.$nextTick()
    const [student, teacher] = row(wrapper, 'teacher').findAll<HTMLInputElement>(
      'input[type="checkbox"]'
    )
    await teacher.setValue(true)
    const courses = useCoursesStore()
    expect(courses.isPageRestricted('teacher', '/teacher')).toBe(true)
    expect(courses.isPageRestricted('teacher', '/student')).toBe(false)
    await student.setValue(true)
    await teacher.setValue(false)
    expect(courses.isPageRestricted('teacher', '/student')).toBe(true)
    expect(courses.isPageRestricted('teacher', '/teacher')).toBe(false)
  })

  it('with the backend, limits pages on the server and says when it could not', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'false')
    vi.stubEnv('VITE_API_BASE_URL', 'http://api.test')
    try {
      const { wrapper, auth } = mountAsAdmin()
      // the accounts the admin sees come from the server
      auth.usersDb.teacher = { passwordHash: '', role: 'teacher', church: '愛與話語' }
      await wrapper.vm.$nextTick()
      const courses = useCoursesStore()
      const toggle = vi
        .spyOn(courses, 'toggleRestrictionOnServer')
        .mockResolvedValueOnce({ success: true, message: '' })
        .mockResolvedValueOnce({ success: false, message: 'nope' })
      const local = vi.spyOn(courses, 'toggleRestriction')
      const [, teacher] = row(wrapper, 'teacher').findAll<HTMLInputElement>(
        'input[type="checkbox"]'
      )
      await teacher.setValue(true)
      await flushPromises()
      expect(toggle).toHaveBeenCalledWith('teacher', '/teacher')
      expect(toastTexts()).not.toContain('nope')
      await teacher.setValue(false)
      await flushPromises()
      expect(toastTexts()).toContain('nope')
      expect(local).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it("doesn't let the admin change, limit, reset or delete their own account", async () => {
    const { wrapper } = mountAsAdmin()
    await wrapper.vm.$nextTick()
    const me = row(wrapper, 'admin')
    expect(me.text()).toContain(t('admin.userList.me'))
    const controls = me.findAll('select, input, button')
    expect(controls.length).toBeGreaterThanOrEqual(5)
    for (const c of controls) expect(c.attributes('disabled'), c.html()).toBeDefined()
  })

  it('shows many members in steps, but counts them all', async () => {
    const { wrapper, auth } = mountAsAdmin()
    for (let i = 1; i <= 40; i++) auth.usersDb[`k${i}`] = { passwordHash: 'x', role: 'student' }
    await wrapper.vm.$nextTick()
    const total = Object.keys(auth.usersDb).length
    const rows = () => wrapper.findAll('tbody tr .username-cell').length
    expect(rows()).toBe(30)
    expect(wrapper.find('.user-count-badge').text()).toBe(t('admin.userList.count', { n: total }))
    await wrapper.find('.show-more button').trigger('click')
    expect(rows()).toBe(total)
    await wrapper.find('#user-search').setValue('k4')
    expect(wrapper.find('.user-count-badge').text()).toBe(
      t('admin.userList.countShown', { shown: 2, n: total })
    )
  })
})
