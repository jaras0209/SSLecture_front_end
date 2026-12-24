import { describe, it, expect, afterEach, vi } from 'vitest'
import RegisterForm from '@/components/auth/RegisterForm.vue'
import { useAuthStore } from '@/stores/auth'
import { mountWith, toastTexts, t } from '@/__tests__/helpers'

const STRONG = 'Abcdef1!'

async function fill(
  wrapper: ReturnType<typeof mountWith>['wrapper'],
  username: string,
  pwd: string
) {
  await wrapper.find('#reg-username').setValue(username)
  await wrapper.find('#reg-password').setValue(pwd)
  // Not shown when the invite code already sets the church
  const church = wrapper.find('#reg-church')
  if (church.exists()) await church.setValue('愛與話語')
}

describe('RegisterForm', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('rejects empty fields and weak passwords', async () => {
    const { wrapper } = mountWith(RegisterForm)
    await wrapper.find('form').trigger('submit')
    expect(toastTexts()).toEqual([t('auth.validation.fillAll')])

    await fill(wrapper, 'newbie', 'abcdef')
    await wrapper.find('form').trigger('submit')
    expect(toastTexts().at(-1)).toBe(t('auth.passwordRules.tooWeak'))
    expect(useAuthStore().usersDb.newbie).toBeUndefined()
  })

  it('asks for the account first and the invite code (which students skip) after the role', () => {
    const { wrapper } = mountWith(RegisterForm)
    const ids = wrapper.findAll('input, select').map((el) => el.attributes('id'))
    expect(ids.slice(0, 3)).toEqual(['reg-username', 'reg-email', 'reg-password'])
    expect(ids.indexOf('reg-invite-code')).toBeGreaterThan(ids.indexOf('reg-password'))
    const before = (a: string, b: string) =>
      !!(
        wrapper.find(a).element.compareDocumentPosition(wrapper.find(b).element) &
        Node.DOCUMENT_POSITION_FOLLOWING
      )
    expect(before('#reg-role-title', '#reg-invite-code')).toBe(true)
    expect(wrapper.find('label[for="reg-invite-code"]').text()).toContain(
      t('auth.register.inviteCodeHint')
    )
  })

  it('makes a student choose their church rather than picking one for them', async () => {
    const { wrapper } = mountWith(RegisterForm)
    const select = wrapper.find<HTMLSelectElement>('#reg-church')
    expect(select.element.value).toBe('')
    expect(select.find('option[value=""]').text()).toBe(t('auth.register.churchPlaceholder'))
    expect(select.find('option[value=""]').attributes('disabled')).toBeDefined()

    await wrapper.find('#reg-username').setValue('newbie')
    await wrapper.find('#reg-password').setValue(STRONG)
    await wrapper.find('form').trigger('submit')
    expect(toastTexts().at(-1)).toBe(t('auth.validation.selectChurch'))
    expect(useAuthStore().usersDb.newbie).toBeUndefined()
  })

  it('shows the password strength meter while typing', async () => {
    const { wrapper } = mountWith(RegisterForm)
    expect(wrapper.find('.pwd-strength-section').exists()).toBe(false)
    await wrapper.find('#reg-password').setValue(STRONG)
    expect(wrapper.find('.pwd-strength-label').text()).toBe(t('passwordStrength.strong'))
    expect(wrapper.findAll('.pwd-bar.bar-strong')).toHaveLength(3)
  })

  it('registers a student without an invite code and goes home', async () => {
    vi.useFakeTimers()
    const { wrapper, router } = mountWith(RegisterForm)
    const push = vi.spyOn(router, 'push')
    await fill(wrapper, 'newbie', STRONG)
    await wrapper.find('form').trigger('submit')

    const auth = useAuthStore()
    expect(auth.usersDb.newbie).toMatchObject({ role: 'student' })
    expect(auth.currentUser?.username).toBe('newbie')
    await vi.advanceTimersByTimeAsync(500)
    expect(push).toHaveBeenCalledWith('/')
  })

  it('after registering, goes back to the page that sent them to sign in', async () => {
    vi.useFakeTimers()
    const { wrapper, router } = mountWith(RegisterForm)
    await router.push('/login?redirect=/student/courses')
    const push = vi.spyOn(router, 'push')
    await fill(wrapper, 'newbie', STRONG)
    await wrapper.find('form').trigger('submit')
    await vi.advanceTimersByTimeAsync(500)
    expect(push).toHaveBeenCalledWith('/student/courses')
  })

  it('validates invite codes as they are typed', async () => {
    const { wrapper } = mountWith(RegisterForm)
    const auth = useAuthStore()
    const code = auth.generateInviteCode('teacher', '愛與話語', 'admin', 7)
    const input = wrapper.find('#reg-invite-code')

    await input.setValue('SS-T') // too short to check yet
    expect(wrapper.find('.invite-badge').exists()).toBe(false)

    await input.setValue('SS-TCH-0000')
    expect(wrapper.find('.invite-badge.invalid').exists()).toBe(true)

    await input.setValue(code.toLowerCase()) // case-insensitive
    expect(wrapper.find('.invite-badge.valid').exists()).toBe(true)
    expect(wrapper.find('.invite-tag.role-tag').text()).toBe(t('roleLabel.teacher'))
  })

  it('uses the invite code role and marks the code as used', async () => {
    const { wrapper } = mountWith(RegisterForm)
    const auth = useAuthStore()
    const code = auth.generateInviteCode('teacher', '愛與話語', 'admin', 7)
    await wrapper.find('#reg-invite-code').setValue(code)
    await fill(wrapper, 'newteacher', STRONG)
    await wrapper.find('form').trigger('submit')

    expect(auth.usersDb.newteacher).toMatchObject({ role: 'teacher', church: '愛與話語' })
    expect(auth.validateInviteCode(code)).toBeNull()
    expect(auth.getInviteCodes().find((c) => c.code === code)?.usedBy).toBe('newteacher')
  })

  it("asks a parent for their children's usernames without listing the church's students", async () => {
    const { wrapper } = mountWith(RegisterForm)
    const auth = useAuthStore()
    const code = auth.generateInviteCode('parent', '愛與話語', 'admin', 7)
    await wrapper.find('#reg-invite-code').setValue(code)
    await wrapper.find('#reg-invite-code').trigger('input')
    await fill(wrapper, 'mom', STRONG)
    // no list of the church's students: one field to type into
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('student')
    expect(wrapper.findAll('[id^="reg-child-"]')).toHaveLength(1)

    await wrapper.find('form').trigger('submit')
    expect(toastTexts().at(-1)).toBe(t('auth.validation.parentBindStudent'))
    expect(auth.usersDb.mom).toBeUndefined()

    await wrapper.find('#reg-child-0').setValue('nobody')
    await wrapper.find('form').trigger('submit')
    expect(toastTexts().at(-1)).toBe(t('api.codes.CHILD_NOT_FOUND'))
    expect(auth.usersDb.mom).toBeUndefined()

    // a second child, then removed again
    await wrapper.find('#btn-add-child').trigger('click')
    expect(wrapper.findAll('[id^="reg-child-"]')).toHaveLength(2)
    await wrapper.find('.btn-remove-child').trigger('click')
    expect(wrapper.findAll('[id^="reg-child-"]')).toHaveLength(1)

    await wrapper.find('#reg-child-0').setValue(' Student ')
    await wrapper.find('form').trigger('submit')
    expect(auth.usersDb.mom).toMatchObject({ role: 'parent', childUsernames: ['student'] })
  })

  it('lets a parent add up to ten children', async () => {
    const { wrapper } = mountWith(RegisterForm)
    const code = useAuthStore().generateInviteCode('parent', '愛與話語', 'admin', 7)
    await wrapper.find('#reg-invite-code').setValue(code)
    await wrapper.find('#reg-invite-code').trigger('input')
    for (let i = 1; i < 10; i++) await wrapper.find('#btn-add-child').trigger('click')
    expect(wrapper.findAll('[id^="reg-child-"]')).toHaveLength(10)
    expect(wrapper.find('#btn-add-child').exists()).toBe(false)
  })

  it('registers with an optional email and the username as stored', async () => {
    const { wrapper } = mountWith(RegisterForm)
    const auth = useAuthStore()
    const code = auth.generateInviteCode('teacher', '愛與話語', 'admin')
    await wrapper.find('#reg-invite-code').setValue(code)
    await wrapper.find('#reg-invite-code').trigger('input')
    await fill(wrapper, '  NewTeacher ', STRONG)
    await wrapper.find('#reg-email').setValue('New@Church.org')
    await wrapper.find('form').trigger('submit')

    expect(auth.usersDb.newteacher).toMatchObject({ role: 'teacher', email: 'new@church.org' })
    expect(auth.getInviteCodes().find((c) => c.code === code)?.usedBy).toBe('newteacher')
  })

  it('explains the username rules and refuses names that break them', async () => {
    const { wrapper } = mountWith(RegisterForm)
    expect(wrapper.find('#reg-username').attributes('aria-describedby')).toBe('reg-username-hint')
    await fill(wrapper, 'amy lin', STRONG)
    await wrapper.find('form').trigger('submit')
    expect(toastTexts().at(-1)).toBe(t('account.usernameChars'))
    expect(useAuthStore().currentUser).toBeNull()
  })
})
