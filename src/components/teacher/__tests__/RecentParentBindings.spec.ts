import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import RecentParentBindings from '@/components/teacher/RecentParentBindings.vue'
import { useAuthStore } from '@/stores/auth'
import { ApiError } from '@/utils/api'
import * as careBackend from '@/stores/parts/careBackend'
import type { UserRole } from '@/types/auth'
import { mountPrepared, t } from '@/__tests__/helpers'

const binding = {
  parentUsername: 'mom.lin',
  parentName: '林媽媽',
  studentUsername: 'kid.lin',
  boundAt: '2026-12-08T02:30:00.000Z'
}

function mountAs(role: UserRole) {
  return mountPrepared(RecentParentBindings, () => {
    const auth = useAuthStore()
    auth.currentUser = { username: 'me', role, loginMethod: 'credentials' }
    auth.usersDb['kid.lin'] = { passwordHash: '', role: 'student', displayName: '小林' }
  })
}

const backend = () => {
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test')
}

describe('RecentParentBindings', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('shows a mentor the parents newly bound to their students, to check', async () => {
    backend()
    const fetch = vi.spyOn(careBackend, 'fetchRecentBindings').mockResolvedValue([binding])
    const { wrapper } = mountAs('teacher')
    await flushPromises()
    expect(fetch).toHaveBeenCalledOnce()
    expect(wrapper.find('#recent-bindings-title').text()).toContain(
      t('teacher.recentBindings.title')
    )
    expect(wrapper.text()).toContain(t('teacher.recentBindings.introTeacher', { days: 14 }))
    const item = wrapper.find('.recent-bindings-list li').text()
    expect(item).toContain('林媽媽（mom.lin）')
    expect(item).toContain('小林（kid.lin）')
    expect(item).toContain('2026/12/08')
  })

  it('tells a pastor where to remove a wrong one; a parent without a name shows the username', async () => {
    backend()
    vi.spyOn(careBackend, 'fetchRecentBindings').mockResolvedValue([
      { ...binding, parentName: 'mom.lin', studentUsername: 'other.kid' }
    ])
    const { wrapper } = mountAs('pastor')
    await flushPromises()
    expect(wrapper.text()).toContain(t('teacher.recentBindings.introPastor', { days: 14 }))
    const item = wrapper.find('.recent-bindings-list li').text()
    expect(item).toContain('mom.lin')
    expect(item).not.toContain('（mom.lin）')
    expect(item).toContain('other.kid')
  })

  it('starts with the newest five of a long list, so the roster stays in reach', async () => {
    backend()
    vi.spyOn(careBackend, 'fetchRecentBindings').mockResolvedValue(
      Array.from({ length: 7 }, (_, i) => ({ ...binding, parentUsername: `mom${i}` }))
    )
    const { wrapper } = mountAs('pastor')
    await flushPromises()
    const more = wrapper.find('.recent-bindings-more')
    expect(wrapper.findAll('li')).toHaveLength(5)
    expect(more.text()).toBe(t('teacher.recentBindings.showAll', { n: 7 }))
    await more.trigger('click')
    expect(wrapper.findAll('li')).toHaveLength(7)
    expect(more.attributes('aria-expanded')).toBe('true')
    await more.trigger('click')
    expect(wrapper.findAll('li')).toHaveLength(5)
  })

  it('shows nothing without new bindings, when it could not load, or in the demo', async () => {
    backend()
    vi.spyOn(careBackend, 'fetchRecentBindings').mockResolvedValueOnce([])
    let { wrapper } = mountAs('teacher')
    await flushPromises()
    expect(wrapper.find('.recent-bindings').exists()).toBe(false)

    vi.spyOn(careBackend, 'fetchRecentBindings').mockRejectedValueOnce(
      new ApiError(500, 'INTERNAL_ERROR', 'down')
    )
    ;({ wrapper } = mountAs('admin'))
    await flushPromises()
    expect(wrapper.find('.recent-bindings').exists()).toBe(false)

    vi.unstubAllEnvs()
    const fetch = vi.spyOn(careBackend, 'fetchRecentBindings')
    fetch.mockClear()
    mountAs('teacher')
    await flushPromises()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not ask for parents or students', async () => {
    backend()
    const fetch = vi.spyOn(careBackend, 'fetchRecentBindings').mockResolvedValue([binding])
    for (const role of ['parent', 'student'] as const) mountAs(role)
    await flushPromises()
    expect(fetch).not.toHaveBeenCalled()
  })
})
