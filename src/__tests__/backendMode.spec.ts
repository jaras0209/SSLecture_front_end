/**
 * The pages with the backend (VITE_DEMO_MODE=false and VITE_API_BASE_URL set): they call the
 * store's backend actions and show what those answer. The actions themselves are tested against
 * a fake server in stores/__tests__/authBackend.spec.ts and adminBackend.spec.ts.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { loadServerAccounts, mountPrepared, mountWith, toastTexts, t } from '@/__tests__/helpers'
import { useAuthStore } from '@/stores/auth'
import { resolveConfirm, useToastProvider } from '@/composables/useToast'
import LoginForm from '@/components/auth/LoginForm.vue'
import RegisterForm from '@/components/auth/RegisterForm.vue'
import PasswordChangeForm from '@/components/shared/PasswordChangeForm.vue'
import ProfileDialog from '@/components/shared/ProfileDialog.vue'
import GenderSelect from '@/components/shared/GenderSelect.vue'
import AdminUserTable from '@/components/admin/AdminUserTable.vue'
import AdminCreateUserPanel from '@/components/admin/AdminCreateUserPanel.vue'
import AdminInviteCodes from '@/components/admin/AdminInviteCodes.vue'
import AdminDashboard from '@/views/AdminDashboard.vue'
import TeacherDashboard from '@/views/TeacherDashboard.vue'
import TeacherPastorOverview from '@/components/teacher/TeacherPastorOverview.vue'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import StudentDashboard from '@/views/StudentDashboard.vue'
import StudentCourseDetail from '@/components/student/StudentCourseDetail.vue'
import TeacherLecturerModal from '@/components/teacher/TeacherLecturerModal.vue'
import TeacherSettingsPanel from '@/components/teacher/TeacherSettingsPanel.vue'
import TeacherNotesDialog from '@/components/teacher/TeacherNotesDialog.vue'
import TeacherBookingPanel from '@/components/teacher/TeacherBookingPanel.vue'
import StudentShiningDashboard from '@/components/student/StudentShiningDashboard.vue'
import { DOMWrapper } from '@vue/test-utils'
import App from '@/App.vue'
import router from '@/router'
import i18n from '@/i18n'

const ADMIN = { username: 'admin', role: 'admin', loginMethod: 'credentials' } as const
const STUDENT = { username: 'student', role: 'student', loginMethod: 'credentials' } as const
const done = (message = 'ok') => Promise.resolve({ success: true, message })
const refused = (message: string) => Promise.resolve({ success: false, message })

beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test')
  // No test here reaches a real server: a request a test didn't stub is refused (and named)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      console.warn(`unstubbed request in "${expect.getState().currentTestName}": ${url}`)
      throw new TypeError('Failed to fetch')
    })
  )
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('signing in and registering with the backend', () => {
  it('the login form asks the server, then goes home', async () => {
    const { wrapper, router } = mountWith(LoginForm, {
      props: { username: 'student', password: '123456' }
    })
    const auth = useAuthStore()
    const signIn = vi.spyOn(auth, 'signIn').mockImplementation(async () => {
      auth.currentUser = { ...STUDENT }
      return { success: true, message: '登入成功！' }
    })
    vi.useFakeTimers()
    const push = vi.spyOn(router, 'push')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(signIn).toHaveBeenCalledWith('student', '123456', false)
    expect(toastTexts()).toContain('登入成功！')
    await vi.advanceTimersByTimeAsync(500)
    expect(push).toHaveBeenCalled()
  })

  it("the login form shows the server's refusal", async () => {
    const { wrapper } = mountWith(LoginForm, { props: { username: 'student', password: 'x' } })
    vi.spyOn(useAuthStore(), 'signIn').mockReturnValue(refused('帳號或密碼錯誤'))
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(toastTexts()).toContain('帳號或密碼錯誤')
  })

  it('registering sends the invite code for the server to check', async () => {
    const { wrapper } = mountWith(RegisterForm)
    const auth = useAuthStore()
    const signUp = vi.spyOn(auth, 'signUp').mockImplementation(async () => {
      auth.currentUser = { username: 'new.teacher', role: 'teacher', loginMethod: 'credentials' }
      return { success: true, message: '註冊成功！' }
    })
    // The preview can't answer now (no connection): the server checks the code on register
    const preview = vi.spyOn(auth, 'previewInviteCode').mockReturnValue(refused('無法連線'))
    await wrapper.find('#reg-invite-code').setValue('ss-tch-abcd2345')
    await wrapper.find('#reg-invite-code').trigger('input')
    await flushPromises()
    expect(preview).toHaveBeenCalledWith('SS-TCH-ABCD2345')
    expect(toastTexts()).toContain('無法連線')
    expect(wrapper.text()).toContain(t('auth.register.inviteCheckedOnSubmit'))
    expect(wrapper.text()).toContain(t('auth.register.roleFromInvite'))
    await wrapper.find('#reg-username').setValue('new.teacher')
    await wrapper.find('#reg-password').setValue('Abc123!x')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(signUp).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'new.teacher', inviteCode: 'SS-TCH-ABCD2345' })
    )
    expect(toastTexts()).toContain('註冊成功！')
  })

  it('checks a code again on submit when it could not be checked as it was typed', async () => {
    const { wrapper } = mountWith(RegisterForm)
    const auth = useAuthStore()
    const signUp = vi.spyOn(auth, 'signUp').mockReturnValue(done())
    // too many tries while the code is typed; fine again by the time it is sent
    let limited = true
    vi.spyOn(auth, 'previewInviteCode').mockImplementation(async () =>
      limited
        ? { success: false, message: t('api.codes.TOO_MANY_REQUESTS') }
        : {
            success: true,
            message: '',
            invite: { role: 'parent', church: '主大明', expiresAt: '2026-12-07T00:00:00Z' }
          }
    )
    await wrapper.find('#reg-invite-code').setValue('ss-par-abcd2345')
    await wrapper.find('#reg-invite-code').trigger('input')
    await flushPromises()
    expect(wrapper.find('#reg-child-0').exists()).toBe(false)
    await wrapper.find('#reg-username').setValue('mom')
    await wrapper.find('#reg-password').setValue('Abc123!x')
    limited = false
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    // now known as a parent code: asks for the children before sending anything
    expect(signUp).not.toHaveBeenCalled()
    expect(toastTexts()).toContain(t('auth.validation.parentBindStudent'))
    expect(wrapper.find('#reg-child-0').exists()).toBe(true)
  })

  it("a parent code shows the role from the server and asks for the children's usernames", async () => {
    const { wrapper } = mountWith(RegisterForm)
    const auth = useAuthStore()
    const signUp = vi.spyOn(auth, 'signUp').mockReturnValue(done())
    vi.spyOn(auth, 'previewInviteCode').mockImplementation(async (code) =>
      code === 'SS-PAR-ABCD2345'
        ? {
            success: true,
            message: '',
            invite: {
              role: 'parent',
              church: '主大明',
              expiresAt: '2026-12-07T00:00:00Z'
            }
          }
        : { success: false, message: t('api.codes.INVALID_INVITE_CODE') }
    )
    const enter = async (code: string) => {
      await wrapper.find('#reg-invite-code').setValue(code)
      await wrapper.find('#reg-invite-code').trigger('input')
      await flushPromises()
    }
    await enter('ss-par-wrong999')
    expect(wrapper.text()).toContain(t('auth.register.inviteInvalidHint'))
    expect(wrapper.text()).not.toContain(t('auth.register.roleFromInvite'))

    await enter('ss-par-abcd2345')
    expect(wrapper.text()).not.toContain(t('auth.register.inviteCheckedOnSubmit'))
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
    await wrapper.find('#reg-username').setValue('mom')
    await wrapper.find('#reg-password').setValue('Abc123!x')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(signUp).not.toHaveBeenCalled()
    expect(toastTexts()).toContain(t('auth.validation.parentBindStudent'))

    await wrapper.find('#reg-child-0').setValue(' Kid.One ')
    await wrapper.find('#btn-add-child').trigger('click')
    await wrapper.find('#reg-child-1').setValue('kid.one')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    // checked by the server: sent as typed, without blanks or repeats
    expect(signUp).toHaveBeenCalledWith(
      expect.objectContaining({ inviteCode: 'SS-PAR-ABCD2345', childUsernames: ['kid.one'] })
    )
  })

  it("registering shows the server's refusal", async () => {
    const { wrapper } = mountWith(RegisterForm)
    vi.spyOn(useAuthStore(), 'signUp').mockReturnValue(refused('邀請碼無效'))
    await wrapper.find('#reg-username').setValue('someone')
    await wrapper.find('#reg-password').setValue('Abc123!x')
    await wrapper.find('#reg-church').setValue('愛與話語')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(toastTexts()).toContain('邀請碼無效')
  })
})

describe('own account with the backend', () => {
  it('the password form changes the password on the server', async () => {
    const { wrapper } = mountPrepared(PasswordChangeForm, () => {
      useAuthStore().currentUser = { ...STUDENT }
    })
    const change = vi
      .spyOn(useAuthStore(), 'changeOwnPassword')
      .mockReturnValue(done(t('stores.auth.passwordChanged')))
    const inputs = wrapper.findAll('input.form-input')
    await inputs[0].setValue('123456')
    await inputs[1].setValue('Abc123!x')
    await inputs[2].setValue('Abc123!x')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(change).toHaveBeenCalledWith('123456', 'Abc123!x')
    expect(wrapper.text()).toContain(t('stores.auth.passwordChanged'))
  })

  it('the profile dialog saves on the server', async () => {
    const result = mountWith(ProfileDialog, {
      props: { modelValue: false },
      attachTo: document.body
    })
    const auth = useAuthStore()
    auth.currentUser = { ...STUDENT, displayName: '小明' }
    await result.wrapper.setProps({ modelValue: true })
    const save = vi.spyOn(auth, 'saveProfile').mockReturnValue(refused('信箱已被其他帳號使用'))
    const button = [...document.body.querySelectorAll('button')].find((b) =>
      b.textContent?.includes(t('common.save'))
    )!
    button.click()
    await flushPromises()
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ displayName: '小明' }))
    expect(document.body.textContent).toContain('信箱已被其他帳號使用')
    result.wrapper.unmount()
  })
})

describe('admin pages with the backend', () => {
  function signInAdmin() {
    loadServerAccounts()
    useAuthStore().currentUser = { ...ADMIN }
  }

  const row = (wrapper: ReturnType<typeof mountWith>['wrapper'], username: string) =>
    wrapper.findAll('tbody tr').find((tr) => tr.find('.username-cell').text().includes(username))!

  it('the dashboard loads accounts and invite codes from the server', async () => {
    let loaded = 0
    const { wrapper } = mountPrepared(AdminDashboard, () => {
      signInAdmin()
      const store = useAuthStore()
      vi.spyOn(store, 'loadAccounts').mockImplementation(() => {
        loaded++
        return done('')
      })
      vi.spyOn(store, 'loadInviteCodes').mockReturnValue(refused('沒有權限'))
      vi.spyOn(useBookingsStore(), 'loadBookings').mockReturnValue(done())
      vi.spyOn(useCoursesStore(), 'loadRestrictions').mockReturnValue(done())
      vi.spyOn(useCoursesStore(), 'loadTeachingStats').mockReturnValue(done())
    })
    await flushPromises()
    expect(loaded).toBe(1)
    expect(toastTexts()).toContain('沒有權限')
    wrapper.unmount()
  })

  it('each section of the admin page waits for its own data, and can ask for it again', async () => {
    let up = false
    let accounts: ReturnType<typeof vi.fn> | undefined
    const { wrapper } = mountPrepared(AdminDashboard, () => {
      signInAdmin()
      const auth = useAuthStore()
      const flaky = () => (up ? done('') : refused('連線失敗'))
      accounts = vi.spyOn(auth, 'loadAccounts').mockImplementation(() => done('')) as never
      vi.spyOn(auth, 'loadInviteCodes').mockImplementation(flaky)
      vi.spyOn(useCoursesStore(), 'loadRestrictions').mockImplementation(flaky)
      vi.spyOn(useCoursesStore(), 'loadTeachingStats').mockReturnValue(done())
      vi.spyOn(useBookingsStore(), 'loadBookings').mockReturnValue(done())
    })
    const loading = (part: string) => t('admin.load.loading', { part: t(part) })
    const failed = (part: string) => t('admin.load.failed', { part: t(part) })
    expect(wrapper.text()).toContain(loading('admin.statsOverview.title'))
    await flushPromises()
    // Not a table whose "may open" boxes are all unticked: a click would flip the real setting
    expect(wrapper.findComponent({ name: 'AdminUserTable' }).exists()).toBe(false)
    expect(wrapper.text()).toContain(failed('admin.userList.title'))
    expect(wrapper.text()).toContain(failed('admin.inviteCode.title'))
    expect(wrapper.findAll('.section-notice')).toHaveLength(2)
    expect(wrapper.findComponent({ name: 'AdminTeachingStats' }).exists()).toBe(true)
    expect(toastTexts()).toEqual(['連線失敗'])

    up = true
    await wrapper.find('.section-notice button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.section-notice').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'AdminUserTable' }).exists()).toBe(true)
    expect(accounts).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('changing a role goes to the server, which says what it cleaned up', async () => {
    const { wrapper } = mountPrepared(AdminUserTable, signInAdmin)
    const auth = useAuthStore()
    const update = vi.spyOn(auth, 'adminUpdateAccount').mockResolvedValue({
      success: true,
      message: '',
      cleanup: { mentorAssignments: 2, lecturerLinks: 0, cancelledBookings: 1 }
    })
    await row(wrapper, 'teacher').find('select').setValue('pastor')
    await flushPromises()
    expect(update).toHaveBeenCalledWith('teacher', { role: 'pastor' })
    expect(toastTexts()).toContain(
      t('admin.cleanup.summary', { mentors: 2, lecturers: 0, bookings: 1 })
    )
  })

  it('a refused role change shows why and reloads the accounts', async () => {
    const { wrapper } = mountPrepared(AdminUserTable, signInAdmin)
    const auth = useAuthStore()
    vi.spyOn(auth, 'adminUpdateAccount').mockReturnValue(refused('找不到此使用者'))
    const reload = vi.spyOn(auth, 'loadAccounts').mockReturnValue(done(''))
    await row(wrapper, 'teacher').find('select').setValue('pastor')
    await flushPromises()
    expect(toastTexts()).toContain('找不到此使用者')
    expect(reload).toHaveBeenCalled()
  })

  it('deleting goes to the server', async () => {
    const { wrapper } = mountPrepared(AdminUserTable, signInAdmin)
    const auth = useAuthStore()
    const remove = vi.spyOn(auth, 'adminDeleteAccount').mockResolvedValue({
      success: true,
      message: '',
      cleanup: { mentorAssignments: 0, lecturerLinks: 1, cancelledBookings: 0 }
    })
    await row(wrapper, 'pastor').find('.delete-btn').trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(remove).toHaveBeenCalledWith('pastor')
    expect(toastTexts()).toContain(t('admin.userList.deletedToast', { username: 'pastor' }))

    vi.spyOn(auth, 'adminDeleteAccount').mockReturnValue(refused('不能刪除'))
    await row(wrapper, 'parent').find('.delete-btn').trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(toastTexts()).toContain('不能刪除')
  })

  it('resetting a password shows the temporary one from the server', async () => {
    const { wrapper } = mountPrepared(AdminUserTable, signInAdmin)
    vi.spyOn(useAuthStore(), 'adminResetPasswordOnServer').mockResolvedValue({
      success: true,
      message: '',
      password: 'Temp7Pass9'
    })
    const resetButton = row(wrapper, 'student')
      .findAll('button')
      .find((b) => b.classes('reset-pwd-btn'))!
    await resetButton.trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(wrapper.find('.temp-password').text()).toBe('Temp7Pass9')
  })

  it('creating an account goes to the server', async () => {
    const { wrapper } = mountPrepared(AdminCreateUserPanel, signInAdmin)
    const create = vi
      .spyOn(useAuthStore(), 'adminCreateAccount')
      .mockResolvedValue({ success: true, message: '', username: 'new.one' })
    await wrapper.find('#new-username').setValue('new.one')
    await wrapper.find('#new-password').setValue('Temp-123')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ username: 'new.one' }))
    expect(wrapper.text()).toContain(t('admin.createUser.successMsg', { username: 'new.one' }))
  })

  it('invite codes are made and revoked on the server', async () => {
    const { wrapper } = mountPrepared(AdminInviteCodes, signInAdmin)
    const auth = useAuthStore()
    const generate = vi
      .spyOn(auth, 'adminGenerateInviteCode')
      .mockResolvedValue({ success: true, message: '', code: 'SS-TCH-ABCD2345' })
    await wrapper.find('#btn-generate-invite').trigger('click')
    await flushPromises()
    expect(generate).toHaveBeenCalledWith('teacher', '愛與話語', 7)
    expect(toastTexts()).toContain(t('admin.inviteCode.generated', { code: 'SS-TCH-ABCD2345' }))

    vi.spyOn(auth, 'adminGenerateInviteCode').mockReturnValue(refused('請選擇所屬教會'))
    await wrapper.find('#btn-generate-invite').trigger('click')
    await flushPromises()
    expect(toastTexts()).toContain('請選擇所屬教會')

    auth.inviteCodesDb['SS-STU-WXYZ6789'] = {
      code: 'SS-STU-WXYZ6789',
      role: 'student',
      church: '愛與話語',
      createdBy: 'admin',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      revoked: false
    }
    await flushPromises()
    const revoke = vi.spyOn(auth, 'adminRevokeInviteCode').mockReturnValue(done('已作廢'))
    const revokeButton = wrapper
      .findAll('button')
      .find(
        (b) => b.attributes('aria-label')?.includes('SS-STU-WXYZ6789') || b.text().includes('作廢')
      )!
    await revokeButton.trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(revoke).toHaveBeenCalledWith('SS-STU-WXYZ6789')
  })

  it('an admin sets a gender on the server; others still set it here', async () => {
    const { wrapper } = mountPrepared(GenderSelect, signInAdmin, { props: { username: 'student' } })
    const auth = useAuthStore()
    const update = vi
      .spyOn(auth, 'adminUpdateAccount')
      .mockReturnValue(refused('只有學員與教師需要設定性別'))
    await wrapper.find('select').setValue('female')
    await flushPromises()
    expect(update).toHaveBeenCalledWith('student', { gender: 'female' })
    expect(toastTexts()).toContain('只有學員與教師需要設定性別')

    // Anyone else: PUT /users/:username/gender, which says when a mentor no longer fits
    auth.currentUser = { username: 'pastor', role: 'pastor', loginMethod: 'credentials' }
    const setGender = vi
      .spyOn(auth, 'setGenderOnServer')
      .mockResolvedValueOnce({ success: true, message: '', mentorMismatch: true })
      .mockResolvedValueOnce({ success: false, message: '權限不足' })
    await wrapper.find('select').setValue('male')
    await flushPromises()
    expect(setGender).toHaveBeenCalledWith('student', 'male')
    expect(toastTexts()).toContain(t('care.mentorMismatchAfterGender'))
    await wrapper.find('select').setValue('')
    await flushPromises()
    expect(setGender).toHaveBeenLastCalledWith('student', undefined)
    expect(toastTexts()).toContain('權限不足')
  })
})

describe('care pages with the backend', () => {
  const PASTOR = { username: 'pastor', role: 'pastor', loginMethod: 'credentials' } as const

  it('the teacher dashboard loads who this person may see, says while it loads and when it cannot', async () => {
    let finishLoading: (r: { success: boolean; message: string }) => void = () => {}
    let accounts: ReturnType<typeof vi.fn> | undefined
    const { wrapper } = mountPrepared(
      TeacherDashboard,
      () => {
        const auth = useAuthStore()
        auth.currentUser = { username: 'teacher', role: 'teacher', loginMethod: 'credentials' }
        accounts = vi
          .spyOn(auth, 'loadVisibleAccounts')
          .mockReturnValueOnce(new Promise((resolve) => (finishLoading = resolve)))
          .mockReturnValue(done()) as unknown as ReturnType<typeof vi.fn>
        vi.spyOn(useCoursesStore(), 'loadAssignments').mockReturnValue(done())
        vi.spyOn(useCoursesStore(), 'loadCourses').mockReturnValue(done())
        vi.spyOn(useCoursesStore(), 'loadProgressOverview').mockReturnValue(done())
        vi.spyOn(useCoursesStore(), 'loadLecturers').mockReturnValue(done())
        vi.spyOn(useCoursesStore(), 'loadFeedbackOverview').mockReturnValue(done())
        vi.spyOn(useBookingsStore(), 'loadBookings').mockReturnValue(done())
        vi.spyOn(useCoursesStore(), 'loadShiningOverview').mockReturnValue(done())
        vi.spyOn(useCoursesStore(), 'loadTeachingStats').mockReturnValue(done())
      },
      { attachTo: document.body }
    )
    const list = () => wrapper.find('.students-table')
    await vi.waitFor(() => expect(list().exists()).toBe(true))
    // Not "no students" while the server hasn't answered
    expect(list().text()).toContain(t('teacher.roster.loading'))
    expect(list().text()).not.toContain(t('teacher.studentList.emptyList'))

    finishLoading({ success: false, message: '連線失敗' })
    await flushPromises()
    expect(toastTexts()).toContain('連線失敗')
    expect(list().text()).toContain(t('teacher.roster.loadFailed'))

    await list().find('button').trigger('click')
    await flushPromises()
    expect(accounts).toHaveBeenCalledTimes(2)
    expect(list().text()).toContain(t('teacher.studentList.emptyList'))
    wrapper.unmount()
  })

  describe('each request of the teacher page on its own', () => {
    type Answer = { success: boolean; message: string }
    const COURSE_LOADS = [
      'loadAssignments',
      'loadCourses',
      'loadProgressOverview',
      'loadFeedbackOverview',
      'loadLecturers',
      'loadShiningOverview',
      'loadTeachingStats'
    ] as const

    /** The page of someone who sees the demo student; `answers` by request, else success */
    function mountTeacherPage(answers: Record<string, () => Promise<Answer>>, role = PASTOR) {
      const loads: Record<string, ReturnType<typeof vi.fn>> = {}
      const answer = (name: string) => () => (answers[name] ?? done)()
      const result = mountPrepared(TeacherDashboard, () => {
        loadServerAccounts()
        const auth = useAuthStore()
        auth.currentUser = { ...role, church: auth.usersDb.pastor.church }
        loads.loadVisibleAccounts = vi
          .spyOn(auth, 'loadVisibleAccounts')
          .mockImplementation(answer('loadVisibleAccounts')) as never
        for (const name of COURSE_LOADS) {
          loads[name] = vi.spyOn(useCoursesStore(), name).mockImplementation(answer(name)) as never
        }
        loads.loadBookings = vi
          .spyOn(useBookingsStore(), 'loadBookings')
          .mockImplementation(answer('loadBookings')) as never
      })
      return { ...result, loads }
    }
    const part = (name: string) => t(`teacher.roster.parts.${name}`)

    it('shows the roster and says what else is missing; a retry asks only for that', async () => {
      let up = false
      const { wrapper, loads } = mountTeacherPage({
        loadBookings: () => (up ? done() : refused('連線失敗')),
        loadLecturers: () => (up ? done() : refused('連線失敗'))
      })
      await vi.waitFor(() =>
        expect(wrapper.find('.students-table .student-name').exists()).toBe(true)
      )
      expect(toastTexts()).toEqual(['連線失敗'])
      const notice = () => wrapper.find('.missing-notice')
      expect(notice().text()).toContain(
        t('teacher.roster.missing', { parts: `${part('lecturers')}、${part('bookings')}` })
      )

      up = true
      await notice().find('button').trigger('click')
      // the roster stays on screen meanwhile
      expect(wrapper.find('.students-table .student-name').exists()).toBe(true)
      await flushPromises()
      expect(notice().exists()).toBe(false)
      expect(loads.loadBookings).toHaveBeenCalledTimes(2)
      expect(loads.loadVisibleAccounts).toHaveBeenCalledTimes(1)
    })

    it.each(['loadProgressOverview', 'loadAssignments'])(
      'does not show everyone uncared for at 0%% when %s fails',
      async (failing) => {
        const { wrapper } = mountTeacherPage({ [failing]: () => refused('連線失敗') })
        await vi.waitFor(() => expect(wrapper.find('.students-table').exists()).toBe(true))
        await flushPromises()
        expect(wrapper.find('.students-table').text()).toContain(t('teacher.roster.loadFailed'))
        expect(wrapper.find('.students-table .student-name').exists()).toBe(false)
        expect(wrapper.findAll('.stat-val').map((v) => v.text())).toEqual(['–', '–', '–'])
        // said once: by the roster here, by the page on the tabs without it
        expect(wrapper.find('.missing-notice').exists()).toBe(false)
        const tab = (name: string) =>
          wrapper.findAll('.main-tab-btn').find((b) => b.text().includes(t(name)))!
        await tab('teacher.tabs.pastorOverview').trigger('click')
        await vi.waitFor(() => expect(wrapper.find('.roster-notice').exists()).toBe(true))
        expect(wrapper.find('.pastor-overview-grid').exists()).toBe(false)
        await tab('teacher.tabs.settings').trigger('click')
        expect(wrapper.find('.missing-notice').exists()).toBe(true)
      }
    )
  })

  it("a teacher's yearly report waits for what was reported before", async () => {
    let answer: (r: { success: boolean; message: string }) => void = () => {}
    const { wrapper } = mountPrepared(TeacherDashboard, () => {
      const auth = useAuthStore()
      auth.currentUser = { username: 'teacher', role: 'teacher', loginMethod: 'credentials' }
      vi.spyOn(auth, 'loadVisibleAccounts').mockReturnValue(done())
      const courses = useCoursesStore()
      for (const name of [
        'loadAssignments',
        'loadCourses',
        'loadProgressOverview',
        'loadFeedbackOverview',
        'loadLecturers',
        'loadShiningOverview'
      ] as const) {
        vi.spyOn(courses, name).mockReturnValue(done())
      }
      vi.spyOn(useBookingsStore(), 'loadBookings').mockReturnValue(done())
      vi.spyOn(courses, 'loadTeachingStats').mockImplementation(
        () => new Promise((resolve) => (answer = resolve))
      )
    })
    await wrapper
      .findAll('.main-tab-btn')
      .find((b) => b.text().includes(t('teacher.tabs.settings')))!
      .trigger('click')
    // Not a form full of zeros, which would replace the report when saved
    expect(wrapper.text()).toContain(t('teacher.stats.loading'))
    expect(wrapper.find('#stat-one-on-one-30').exists()).toBe(false)
    answer({ success: false, message: '連線失敗' })
    await flushPromises()
    const failed = wrapper
      .findAll('[role="alert"]')
      .find((n) => n.text().includes(t('teacher.stats.loadFailed')))!

    await failed.find('button').trigger('click')
    const year = new Date().getFullYear()
    const courses = useCoursesStore()
    courses.teachingStatsDb = {
      [`teacher_${year}`]: { ...courses.getTeachingStats('teacher', year), oneOnOne30: 7 }
    }
    answer({ success: true, message: '' })
    const field = () => wrapper.find<HTMLInputElement>('#stat-one-on-one-30')
    await vi.waitFor(() => expect(field().exists()).toBe(true))
    expect(field().element.value).toBe('7')
  })

  it('a teacher takes a student into and out of care on the server', async () => {
    const { wrapper } = mountPrepared(TeacherDashboard, () => {
      const auth = useAuthStore()
      auth.currentUser = { username: 'teacher', role: 'teacher', loginMethod: 'credentials' }
      vi.spyOn(auth, 'loadVisibleAccounts').mockReturnValue(done())
      vi.spyOn(useCoursesStore(), 'loadAssignments').mockReturnValue(done())
      vi.spyOn(useCoursesStore(), 'loadProgressOverview').mockReturnValue(done())
      vi.spyOn(useCoursesStore(), 'loadLecturers').mockReturnValue(done())
      vi.spyOn(useCoursesStore(), 'loadFeedbackOverview').mockReturnValue(done())
      vi.spyOn(useBookingsStore(), 'loadBookings').mockReturnValue(done())
    })
    const set = vi
      .spyOn(useCoursesStore(), 'setCaretakerOnServer')
      .mockReturnValueOnce(done())
      .mockReturnValueOnce(refused('無法查看這位學員'))
    await vi.waitFor(() =>
      expect(wrapper.findComponent({ name: 'TeacherStudentList' }).exists()).toBe(true)
    )
    const list = wrapper.findComponent({ name: 'TeacherStudentList' })
    list.vm.$emit('manage-student', 'student')
    await flushPromises()
    expect(set).toHaveBeenCalledWith('student', 'teacher', 'teacher')
    list.vm.$emit('unmanage-student', 'student')
    await flushPromises()
    resolveConfirm(true)
    await flushPromises()
    expect(set).toHaveBeenLastCalledWith('student', 'teacher', '')
    expect(toastTexts()).toContain('無法查看這位學員')
    wrapper.unmount()
  })

  it('a pastor assigns mentors and binds parents on the server', async () => {
    const { wrapper } = mountPrepared(TeacherPastorOverview, () => {
      loadServerAccounts()
      const auth = useAuthStore()
      auth.currentUser = { ...PASTOR, church: auth.usersDb.pastor.church }
      auth.usersDb.p2 = { passwordHash: '', role: 'parent', church: auth.usersDb.pastor.church }
    })
    const auth = useAuthStore()
    const setCaretaker = vi
      .spyOn(useCoursesStore(), 'setCaretakerOnServer')
      .mockReturnValue(refused('無法查看這位學員'))
    const bind = vi
      .spyOn(auth, 'setChildBinding')
      .mockReturnValueOnce(done())
      .mockReturnValue(refused('不同教會'))
    await flushPromises()
    const row = wrapper
      .findAll('.match-table tbody tr')
      .find((tr) => tr.text().includes('student'))!
    const mentor = row.find<HTMLSelectElement>('.mentor-select')
    useCoursesStore().studentTeacherDb.student = { teacher: 'teacher' }
    await flushPromises()
    expect(mentor.element.value).toBe('teacher')
    await mentor.setValue('')
    await flushPromises()
    expect(setCaretaker).toHaveBeenCalledWith('student', 'teacher', '')
    expect(toastTexts()).toContain('無法查看這位學員')
    expect(mentor.element.value).toBe('teacher') // not saved: the one the student still has

    await row.find('.parent-bindings select').setValue('p2')
    await row.find('.parent-bindings select').trigger('change')
    await flushPromises()
    expect(bind).toHaveBeenCalledWith('p2', 'student', true)
    await row.find('.parent-chip-remove').trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(bind).toHaveBeenLastCalledWith('parent', 'student', false)
    expect(toastTexts()).toContain('不同教會')
  })
})

describe('listening records and lecturers with the backend', () => {
  const STUDENT_A = { ...STUDENT, church: '愛與話語' }
  const LECTURER = {
    id: 'l-1',
    name: '張牧師',
    title: 'pastor',
    church: '愛與話語',
    courseIds: ['bible-01']
  }

  it('the student page loads its records, says while it loads and when it cannot', async () => {
    let finish: (r: { success: boolean; message: string }) => void = () => {}
    let finishAssignments = finish
    let loads: ReturnType<typeof vi.fn>[] = []
    const { wrapper } = mountPrepared(StudentDashboard, () => {
      useAuthStore().currentUser = { ...STUDENT_A }
      const courses = useCoursesStore()
      loads = [
        vi
          .spyOn(courses, 'loadProgress')
          .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
          .mockReturnValue(done()),
        vi
          .spyOn(courses, 'loadAssignments')
          .mockReturnValue(new Promise((resolve) => (finishAssignments = resolve))),
        vi.spyOn(courses, 'loadCourses').mockReturnValue(done()),
        vi.spyOn(courses, 'loadFeedback').mockReturnValue(done()),
        vi.spyOn(courses, 'loadLecturers').mockReturnValue(done()),
        vi.spyOn(useBookingsStore(), 'loadBookings').mockReturnValue(done()),
        vi.spyOn(courses, 'loadShining').mockReturnValue(done())
      ] as unknown as ReturnType<typeof vi.fn>[]
    })
    await flushPromises()
    for (const load of loads) expect(load).toHaveBeenCalled()
    expect(loads[0]).toHaveBeenCalledWith('student')
    // Not "not recorded yet" on every course while the server hasn't answered
    expect(wrapper.text()).toContain(t('student.records.loading'))
    expect(wrapper.find('.course-card').exists()).toBe(false)
    // nor "nobody cares for you yet"
    expect(wrapper.find('.no-teacher-hint').exists()).toBe(false)

    finish({ success: false, message: '連線失敗' })
    finishAssignments({ success: true, message: '' })
    await flushPromises()
    expect(toastTexts()).toContain('連線失敗')
    expect(wrapper.text()).toContain(t('student.records.loadFailed'))
    await wrapper.find('.records-notice button').trigger('click')
    await flushPromises()
    expect(loads[0]).toHaveBeenCalledTimes(2)
    await vi.waitFor(() => expect(wrapper.find('.course-card').exists()).toBe(true))
    expect(wrapper.find('.records-notice').exists()).toBe(false)
    expect(wrapper.find('.no-teacher-hint').exists()).toBe(true)
  })

  describe('each part of the student page on its own', () => {
    type Answer = { success: boolean; message: string }
    /** The student page, its requests answered by `answers` (success when not named) */
    function mountStudentPage(answers: Record<string, () => Promise<Answer>> = {}) {
      const loads: Record<string, ReturnType<typeof vi.fn>> = {}
      const result = mountPrepared(StudentDashboard, () => {
        useAuthStore().currentUser = { ...STUDENT_A }
        const courses = useCoursesStore()
        for (const name of [
          'loadProgress',
          'loadAssignments',
          'loadCourses',
          'loadFeedback',
          'loadLecturers',
          'loadShining'
        ] as const) {
          loads[name] = vi
            .spyOn(courses, name)
            .mockImplementation(() => (answers[name] ?? done)()) as never
        }
        loads.loadBookings = vi
          .spyOn(useBookingsStore(), 'loadBookings')
          .mockImplementation(() => (answers.loadBookings ?? done)()) as never
      })
      return { ...result, loads }
    }
    const saved = (name: string) => ({
      ...useCoursesStore().getShiningProject('nobody'),
      name,
      schoolGrade: '國一'
    })

    it('never shows a blank Shining form over what the server has', async () => {
      let answer: (a: Answer) => void = () => {}
      const { wrapper, loads } = mountStudentPage({
        loadShining: () => new Promise((resolve) => (answer = resolve))
      })
      await wrapper.find('#tab-shining').trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain(t('student.records.shiningLoading'))
      expect(wrapper.find('#shining-name').exists()).toBe(false)

      answer({ success: false, message: '連線失敗' })
      await flushPromises()
      expect(wrapper.find('[role="alert"]').text()).toContain(t('student.records.shiningFailed'))
      expect(wrapper.find('#shining-name').exists()).toBe(false)

      await wrapper.find('.records-notice button').trigger('click')
      useCoursesStore().shiningProjectDb = { student: saved('王小明') }
      answer({ success: true, message: '' })
      await vi.waitFor(() => expect(wrapper.find('#shining-name').exists()).toBe(true))
      expect(wrapper.find<HTMLInputElement>('#shining-name').element.value).toBe('王小明')
      // only what had failed was asked for again
      expect(loads.loadShining).toHaveBeenCalledTimes(2)
      expect(loads.loadProgress).toHaveBeenCalledTimes(1)
    })

    it('keeps the course page when something around it fails, and what was typed on a retry', async () => {
      let up = false
      const flaky = () => (up ? done() : refused('連線失敗'))
      const { wrapper, loads } = mountStudentPage({
        loadLecturers: flaky,
        loadAssignments: flaky,
        loadBookings: flaky
      })
      await vi.waitFor(() => expect(wrapper.find('.course-card').exists()).toBe(true))
      const notice = wrapper.find('.records-notice')
      expect(notice.text()).toContain(
        t('student.records.missing', {
          parts: `${t('student.records.parts.lecturers')}、${t('student.records.parts.assignments')}`
        })
      )
      // whether anyone cares for this student isn't known
      expect(wrapper.find('.no-teacher-hint').exists()).toBe(false)

      await wrapper.find('.course-card').trigger('click')
      await vi.waitFor(() => expect(wrapper.find('#notes-input').exists()).toBe(true))
      await wrapper.find('#notes-input').setValue('寫到一半')
      up = true
      await notice.find('button').trigger('click')
      await flushPromises()
      expect(wrapper.find('.records-notice').exists()).toBe(false)
      expect(wrapper.find<HTMLTextAreaElement>('#notes-input').element.value).toBe('寫到一半')
      expect(loads.loadLecturers).toHaveBeenCalledTimes(2)
      expect(loads.loadCourses).toHaveBeenCalledTimes(1)
    })

    it('says when the bookings could not be loaded, not that there are none', async () => {
      let up = false
      const { wrapper } = mountStudentPage({
        loadBookings: () => (up ? done() : refused('連線失敗'))
      })
      await flushPromises()
      // the course page doesn't mention it
      expect(wrapper.find('.records-notice').exists()).toBe(false)
      await wrapper.find('#tab-my-bookings').trigger('click')
      const panel = () => wrapper.find('#tabpanel-bookings')
      expect(panel().text()).toContain(t('student.records.bookingsFailed'))
      up = true
      await panel().find('button').trigger('click')
      await vi.waitFor(() => expect(wrapper.find('.empty-booking-hint').exists()).toBe(true))
    })

    it('loads again when another student signs in from another tab', async () => {
      const waiting: ((a: Answer) => void)[] = []
      const { wrapper, loads } = mountStudentPage({
        loadShining: () => new Promise((resolve) => waiting.push(resolve))
      })
      await wrapper.find('#tab-shining').trigger('click')
      useAuthStore().currentUser = { ...STUDENT_A, username: 'mei' }
      await flushPromises()
      expect(loads.loadShining.mock.calls).toEqual([['student'], ['mei']])

      // the answer meant for the first student doesn't open the second one's form
      waiting[0]({ success: true, message: '' })
      await flushPromises()
      expect(wrapper.text()).toContain(t('student.records.shiningLoading'))
      useCoursesStore().shiningProjectDb = { mei: saved('林美') }
      waiting[1]({ success: true, message: '' })
      await vi.waitFor(() => expect(wrapper.find('#shining-name').exists()).toBe(true))
      expect(wrapper.find<HTMLInputElement>('#shining-name').element.value).toBe('林美')
    })
  })

  it('records one listen however often the button is pressed, and leaves the next course alone', async () => {
    const { wrapper } = mountPrepared(
      StudentCourseDetail,
      () => {
        useAuthStore().currentUser = { ...STUDENT_A }
        useCoursesStore().lecturers = [{ ...LECTURER }]
      },
      { props: { selectedCourse: null } }
    )
    const courses = useCoursesStore()
    vi.spyOn(courses, 'markFeedbackSeenOnServer').mockReturnValue(done() as never)
    let answer: (r: { success: boolean; message: string }) => void = () => {}
    const add = vi
      .spyOn(courses, 'addListenSessionOnServer')
      .mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    const open = (id: string) =>
      wrapper.setProps({ selectedCourse: courses.courses.find((c) => c.id === id)! })
    const button = () => wrapper.find('.save-row button')
    const notes = () => wrapper.find<HTMLTextAreaElement>('#notes-input')

    await open('bible-01')
    await wrapper.find('#lecturer-select').setValue('張牧師 牧師')
    await notes().setValue('第一堂')
    await button().trigger('click')
    expect(button().text()).toBe(t('common.saving'))
    expect(button().attributes('aria-disabled')).toBe('true')
    await button().trigger('click')
    expect(add).toHaveBeenCalledTimes(1)

    // Gone on to the next course before the server answers
    await open('bible-02')
    await notes().setValue('第二堂')
    answer({ success: true, message: '' })
    await flushPromises()
    expect(notes().element.value).toBe('第二堂')
    expect(button().text()).toBe(t('student.course.recordSession'))
    await open('bible-01')
    expect(notes().element.value).toBe('')

    // Refused after leaving: said in passing, and what was written is still there
    await wrapper.find('#lecturer-select').setValue('張牧師 牧師')
    await notes().setValue('再一次')
    await button().trigger('click')
    await open('bible-02')
    answer({ success: false, message: '連線失敗' })
    await flushPromises()
    expect(toastTexts()).toContain('連線失敗')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    await open('bible-01')
    expect(notes().element.value).toBe('再一次')
  })

  it('a student records and edits a listen on the server', async () => {
    const course = { id: 'bible-01' }
    const { wrapper } = mountPrepared(
      StudentCourseDetail,
      () => {
        useAuthStore().currentUser = { ...STUDENT_A }
        useCoursesStore().lecturers = [{ ...LECTURER }]
      },
      { props: { selectedCourse: null } }
    )
    const courses = useCoursesStore()
    const add = vi
      .spyOn(courses, 'addListenSessionOnServer')
      .mockResolvedValueOnce({ success: false, message: '權限不足' })
      .mockImplementationOnce(async () => {
        courses.progressDb = {
          student: {
            'bible-01': {
              courseId: 'bible-01',
              completed: true,
              notes: '',
              lastUpdated: '',
              sessions: [
                {
                  id: 's-1',
                  lecturer: '張牧師 牧師',
                  listenedAt: '2026-03-01T19:30',
                  notes: '好',
                  createdAt: ''
                }
              ]
            }
          }
        }
        return { success: true, message: '' }
      })
    await wrapper.setProps({
      selectedCourse: courses.courses.find((c) => c.id === course.id)!
    })
    await wrapper.find('#lecturer-select').setValue('張牧師 牧師')
    await wrapper.find('#listened-time-input').setValue('2026-03-01T19:30')
    await wrapper.find('#notes-input').setValue('好')
    await wrapper.find('.save-row button').trigger('click')
    await flushPromises()
    expect(add).toHaveBeenCalledWith('student', 'bible-01', {
      lecturer: '張牧師 牧師',
      listenedAt: '2026-03-01T19:30',
      notes: '好'
    })
    expect(wrapper.find('[role="alert"]').text()).toBe('權限不足')
    await wrapper.find('.save-row button').trigger('click')
    await flushPromises()
    expect(toastTexts()).toContain(t('student.course.recorded'))

    const update = vi
      .spyOn(courses, 'updateListenSessionOnServer')
      .mockResolvedValue({ success: true, message: '' })
    await wrapper.find('.btn-edit-session').trigger('click')
    await wrapper.find('.edit-session-form textarea').setValue('改過')
    await wrapper.find('.edit-session-form .btn-primary').trigger('click')
    await flushPromises()
    expect(update).toHaveBeenCalledWith(
      'student',
      'bible-01',
      's-1',
      expect.objectContaining({ notes: '改過' })
    )
    expect(wrapper.find('.edit-session-form').exists()).toBe(false)

    const remove = vi
      .spyOn(courses, 'deleteListenSessionOnServer')
      .mockResolvedValue({ success: false, message: '權限不足' })
    await wrapper.find('.btn-delete-session').trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(remove).toHaveBeenCalledWith('student', 'bible-01', 's-1')
    expect(toastTexts().at(-1)).toBe('權限不足')
  })

  it('lecturers are added, changed and deleted on the server', async () => {
    const $ = (sel: string) => new DOMWrapper(document.body).find(sel)
    const modal = mountWith(TeacherLecturerModal, {
      props: { modelValue: true, lecturer: null, church: '愛與話語' },
      attachTo: document.body
    })
    const courses = useCoursesStore()
    const add = vi
      .spyOn(courses, 'addLecturerOnServer')
      .mockResolvedValue({ success: false, message: '這間教會已有同名、同稱謂的講師' })
    await $('#input-lecturer-name').setValue('林長老')
    await $('#btn-save-lecturer').trigger('click')
    await flushPromises()
    expect(add).toHaveBeenCalledWith('林長老', expect.any(String), [], '愛與話語', undefined)
    expect(document.body.textContent).toContain('這間教會已有同名、同稱謂的講師')
    expect(modal.wrapper.emitted('update:modelValue')).toBeUndefined()
    modal.wrapper.unmount()

    const editing = mountWith(TeacherLecturerModal, {
      props: { modelValue: true, lecturer: { ...LECTURER }, church: '愛與話語' },
      attachTo: document.body
    })
    const update = vi
      .spyOn(useCoursesStore(), 'updateLecturerOnServer')
      .mockResolvedValue({ success: true, message: '' })
    await $('#btn-save-lecturer').trigger('click')
    await flushPromises()
    expect(update).toHaveBeenCalledWith('l-1', '張牧師', 'pastor', ['bible-01'], '愛與話語', '')
    expect(editing.wrapper.emitted('update:modelValue')).toEqual([[false]])
    editing.wrapper.unmount()

    const panel = mountWith(TeacherSettingsPanel, {
      props: { isAdmin: false, church: '愛與話語' },
      attachTo: document.body
    })
    useCoursesStore().lecturers = [{ ...LECTURER }]
    await flushPromises()
    const remove = vi
      .spyOn(useCoursesStore(), 'deleteLecturerOnServer')
      .mockResolvedValue({ success: false, message: '權限不足' })
    await panel.wrapper.find('.lecturer-card .btn-danger').trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(remove).toHaveBeenCalledWith('l-1')
    expect(toastTexts()).toContain('權限不足')
    panel.wrapper.unmount()
  })
})

describe('replies to notes with the backend', () => {
  it('a teacher replies on the server, and sees why when it is refused', async () => {
    const student = {
      username: 'student',
      realName: '小明',
      avatarUrl: '',
      completedCount: 1,
      totalProgressPercent: 50,
      lastActive: '',
      quietDays: 0,
      records: [
        {
          courseId: 'c1',
          courseTitle: '課程 c1',
          listenedTime: 0,
          totalDuration: 180,
          percent: 100,
          completed: true,
          notes: '很有收穫',
          lastUpdated: '',
          sessions: []
        }
      ]
    }
    const { wrapper } = mountWith(TeacherNotesDialog, {
      props: { modelValue: true, student, totalCourses: 1, canSendFeedback: true },
      attachTo: document.body
    })
    useAuthStore().currentUser = {
      username: 'teacher',
      role: 'teacher',
      loginMethod: 'credentials'
    }
    const courses = useCoursesStore()
    const send = vi
      .spyOn(courses, 'addFeedbackOnServer')
      .mockResolvedValueOnce({ success: false, message: '權限不足' })
      .mockImplementationOnce(async () => {
        courses.feedbackDb = {
          student: {
            c1: [
              {
                id: 'f1',
                author: 't.server',
                authorName: '王老師',
                message: '寫得很好',
                createdAt: '2026-11-01T00:00:00.000Z'
              }
            ]
          }
        }
        return { success: true, message: '' }
      })
    const $ = (sel: string) => new DOMWrapper(document.body).find(sel)
    await $('.notes-feedback-area textarea').setValue('寫得很好')
    await $('.notes-feedback-area .btn-primary').trigger('click')
    await flushPromises()
    expect(send).toHaveBeenCalledWith('student', 'c1', '寫得很好')
    expect(toastTexts()).toContain('權限不足')
    expect(($('.notes-feedback-area textarea').element as HTMLTextAreaElement).value).toBe(
      '寫得很好'
    )

    await $('.notes-feedback-area .btn-primary').trigger('click')
    await flushPromises()
    expect(toastTexts()).toContain(t('teacher.notes.feedbackSaved'))
    expect(($('.notes-feedback-area textarea').element as HTMLTextAreaElement).value).toBe('')
    // The name the server gave (this browser doesn't know that account)
    expect($('.feedback-item').text()).toContain('王老師')
    wrapper.unmount()
  })

  it("a student's opening a course marks its replies seen on the server", async () => {
    const { wrapper } = mountPrepared(
      StudentCourseDetail,
      () => {
        useAuthStore().currentUser = { ...STUDENT, church: '愛與話語' }
        useCoursesStore().feedbackDb = {
          student: {
            'bible-01': [
              {
                id: 'f1',
                author: 't.server',
                authorName: '王老師',
                message: '寫得很好',
                createdAt: '2026-11-01T00:00:00.000Z'
              }
            ]
          }
        }
      },
      { props: { selectedCourse: null } }
    )
    const courses = useCoursesStore()
    const seen = vi.spyOn(courses, 'markFeedbackSeenOnServer').mockResolvedValue()
    await wrapper.setProps({ selectedCourse: courses.courses.find((c) => c.id === 'bible-01')! })
    expect(seen).toHaveBeenCalledWith('student', 'bible-01')
  })
})

describe('bookings with the backend', () => {
  const $ = (sel: string) => new DOMWrapper(document.body).find(sel)
  const $$ = (sel: string) => new DOMWrapper(document.body).findAll(sel)

  function mountPanel() {
    return mountPrepared(
      TeacherBookingPanel,
      () => {
        loadServerAccounts()
        useAuthStore().currentUser = {
          username: 'teacher',
          role: 'teacher',
          loginMethod: 'credentials',
          church: '愛與話語'
        }
        useCoursesStore().lecturers = [
          {
            id: 'l-1',
            name: '張牧師',
            title: 'pastor',
            church: '愛與話語',
            courseIds: ['bible-01']
          }
        ]
      },
      { attachTo: document.body }
    )
  }

  function existing(status: 'pending' | 'confirmed', confirmedAt?: string) {
    const bookings = useBookingsStore()
    const session = bookings.createSession({
      courseId: 'bible-01',
      courseTitle: '聖經時觀',
      lecturerId: 'l-1',
      lecturerName: '張牧師',
      lecturerTitle: 'pastor',
      teacherUsername: 'teacher',
      proposedAt: '2099-01-10T10:00',
      durationMinutes: 90,
      prep: { scriptures: [], readingNotes: '', materials: '' },
      studentUsernames: ['student'],
      church: '愛與話語'
    })
    if (status === 'confirmed')
      bookings.updateSessionStatus(session.id, 'confirmed', { confirmedAt })
    return session
  }

  it('a teacher proposes a booking on the server', async () => {
    const { wrapper } = mountPanel()
    const propose = vi
      .spyOn(useBookingsStore(), 'proposeSessionOnServer')
      .mockResolvedValueOnce({ success: false, message: '無法存取此學員' })
      .mockResolvedValue({ success: true, message: '' })
    await wrapper.find('#btn-create-booking').trigger('click')
    await $('#booking-course-select').setValue('bible-01')
    await $('#booking-lecturer-select').setValue('l-1')
    await $('#booking-time').setValue('2099-02-01T09:30')
    await $$('.attendee-check-item input')[0].setValue(true)
    await $('#btn-submit-booking').trigger('click')
    await flushPromises()
    expect(propose).toHaveBeenCalledWith(
      expect.objectContaining({
        courseId: 'bible-01',
        lecturerId: 'l-1',
        studentUsernames: ['student']
      })
    )
    expect(document.body.textContent).toContain('無法存取此學員')
    await $('#btn-submit-booking').trigger('click')
    await flushPromises()
    expect(toastTexts()).toContain(t('teacher.booking.toastCreated'))
    wrapper.unmount()
  })

  it('a teacher confirms and cancels on the server', async () => {
    const { wrapper } = mountPanel()
    const session = existing('pending')
    await flushPromises()
    const bookings = useBookingsStore()
    const confirmTime = vi
      .spyOn(bookings, 'confirmSessionOnServer')
      .mockResolvedValue({ success: true, message: '' })
    await wrapper.find('.booking-card-actions .btn-outline').trigger('click')
    await $('#confirm-time-input').setValue('2099-01-11T14:00')
    await $('#btn-submit-confirm').trigger('click')
    await flushPromises()
    expect(confirmTime).toHaveBeenCalledWith(session.id, '2099-01-11T14:00')
    expect(toastTexts()).toContain(t('teacher.booking.toastTimeConfirmed'))

    const cancel = vi
      .spyOn(bookings, 'cancelSessionOnServer')
      .mockResolvedValueOnce({ success: false, message: '場次狀態流轉不合法' })
      .mockResolvedValue({ success: true, message: '' })
    await wrapper.find('.booking-card-actions .btn-danger').trigger('click')
    await $('#booking-cancel-reason').setValue('  時間衝突  ')
    await $('#btn-confirm-cancel').trigger('click')
    await flushPromises()
    expect(cancel).toHaveBeenCalledWith(session.id, '時間衝突')
    expect(toastTexts()).toContain('場次狀態流轉不合法')
    await $('#btn-confirm-cancel').trigger('click')
    await flushPromises()
    expect(toastTexts()).toContain(t('teacher.booking.toastCancelled'))
    wrapper.unmount()
  })

  it('a teacher completes a booking on the server, with attendance in the same call', async () => {
    const { wrapper } = mountPanel()
    const session = existing('confirmed', '2020-01-10T10:00')
    await flushPromises()
    const finish = vi
      .spyOn(useBookingsStore(), 'finishSessionOnServer')
      .mockResolvedValue({ success: true, message: '' })
    await wrapper.find('.booking-card-actions .btn-primary').trigger('click')
    await $('#complete-session-notes').setValue('大家都很投入')
    await $('#btn-submit-complete').trigger('click')
    await flushPromises()
    expect(finish).toHaveBeenCalledWith(
      session.id,
      '大家都很投入',
      expect.objectContaining({
        student: expect.objectContaining({ attendanceStatus: 'attended' })
      })
    )
    expect(toastTexts()).toContain(t('teacher.booking.toastFeedbackSaved'))
    wrapper.unmount()
  })
})

describe('shining projects with the backend', () => {
  it('a student saves their project on the server', async () => {
    const { wrapper } = mountPrepared(
      StudentShiningDashboard,
      () => {
        useAuthStore().currentUser = { ...STUDENT, church: '愛與話語' }
      },
      { attachTo: document.body }
    )
    const courses = useCoursesStore()
    const basic = vi
      .spyOn(courses, 'updateShiningBasicInfoOnServer')
      .mockResolvedValueOnce({ success: false, message: '生日不可晚於今天' })
      .mockResolvedValue({ success: true, message: '' })
    const check = vi
      .spyOn(courses, 'updateShiningChecklistOnServer')
      .mockResolvedValue({ success: false, message: '權限不足' })

    await wrapper.find('#shining-name').setValue('小明')
    await wrapper.find('.shining-card-basic .btn-secondary').trigger('click')
    await flushPromises()
    expect(basic).toHaveBeenCalledWith('student', expect.objectContaining({ name: '小明' }))
    expect(wrapper.find('[role="alert"]').text()).toBe('生日不可晚於今天')
    await wrapper.find('.shining-card-basic .btn-secondary').trigger('click')
    await flushPromises()
    expect(wrapper.find('.save-alert-msg').text()).toBe(t('student.shining.saveMsgSuccess'))

    await wrapper.findAll('.checklist-card')[0].find('input[type="checkbox"]').trigger('change')
    await flushPromises()
    expect(check).toHaveBeenCalledWith('student', 'faithPhase1', 'worship', true)
    expect(toastTexts()).toContain('權限不足')
    wrapper.unmount()
  })
})

describe('the app with the backend', () => {
  it('returns to the login page and says why when the server ends the sign-in', async () => {
    localStorage.clear()
    localStorage.setItem('superstart_access_token', JSON.stringify('old'))
    localStorage.setItem('superstart_refresh_token', JSON.stringify('old-refresh'))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/auth/refresh')
          ? new Response(
              JSON.stringify({ success: false, error: { code: 'REFRESH_TOKEN_EXPIRED' } }),
              { status: 401 }
            )
          : new Response(JSON.stringify({ success: false, error: { code: 'TOKEN_EXPIRED' } }), {
              status: 401
            })
      )
    )
    const pinia = createPinia()
    setActivePinia(pinia)
    useToastProvider().toasts.value = []
    useAuthStore().currentUser = { ...STUDENT }
    await router.replace('/')
    const wrapper = mount(App, {
      global: { plugins: [pinia, router, i18n], stubs: { RouterView: true } },
      attachTo: document.body
    })
    await flushPromises()
    expect(useAuthStore().currentUser).toBeNull()
    // The login page loads on demand, so the navigation finishes a little later
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(sessionStorage.getItem('superstart_signout_reason')).toBe(JSON.stringify('expired'))
    wrapper.unmount()
  })
})
