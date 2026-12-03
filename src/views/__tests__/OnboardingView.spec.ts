import { describe, it, expect, afterEach, vi } from 'vitest'
import OnboardingView from '@/views/OnboardingView.vue'
import { useAuthStore } from '@/stores/auth'
import { mountPrepared, toastTexts, t } from '@/__tests__/helpers'

const CHURCH = '愛與話語'

/** A Google user who has not finished onboarding; `invite` is a code for that role */
function mountOnboarding(inviteRole?: 'parent' | 'teacher') {
  let code = ''
  const result = mountPrepared(OnboardingView, () => {
    const auth = useAuthStore()
    if (inviteRole) code = auth.generateInviteCode(inviteRole, CHURCH, 'admin')
    auth.usersDb.s2 = { passwordHash: 'x', role: 'student', church: CHURCH }
    auth.currentUser = { username: 'oauth_1', role: 'student', loginMethod: 'google' }
  })
  return { ...result, code }
}

type Wrapper = ReturnType<typeof mountOnboarding>['wrapper']

async function enterInvite(wrapper: Wrapper, code: string) {
  const input = wrapper.find('#ob-invite-code')
  await input.setValue(code)
  await input.trigger('input')
}

const submit = (wrapper: Wrapper) => wrapper.find('form').trigger('submit')

describe('OnboardingView', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("asks a parent for their children's usernames in the church the invite names", async () => {
    vi.useFakeTimers()
    const { wrapper, code } = mountOnboarding('parent')
    expect(wrapper.find('#reg-child-0').exists()).toBe(false)

    await enterInvite(wrapper, code) // fills in the invite's church
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)

    await submit(wrapper)
    expect(toastTexts().at(-1)).toBe(t('auth.validation.parentBindStudent'))
    expect(useAuthStore().currentUser?.church).toBeUndefined()

    await wrapper.find('#reg-child-0').setValue('someone')
    await submit(wrapper)
    expect(toastTexts().at(-1)).toBe(t('api.codes.CHILD_NOT_FOUND'))

    await wrapper.find('#reg-child-0').setValue('s2')
    await submit(wrapper)
    await vi.runAllTimersAsync()
    const auth = useAuthStore()
    expect(auth.currentUser).toMatchObject({ role: 'parent', church: CHURCH })
    expect(auth.childrenOf('oauth_1')).toEqual(['s2'])
  })

  it('asks no one else about children', async () => {
    vi.useFakeTimers()
    const { wrapper, code } = mountOnboarding('teacher')
    await enterInvite(wrapper, code)
    expect(wrapper.find('#reg-child-0').exists()).toBe(false)
    await submit(wrapper)
    await vi.runAllTimersAsync()
    expect(useAuthStore().currentUser).toMatchObject({ role: 'teacher', church: CHURCH })
  })
})
