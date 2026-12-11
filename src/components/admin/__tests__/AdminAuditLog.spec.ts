import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import AdminAuditLog from '@/components/admin/AdminAuditLog.vue'
import * as adminBackend from '@/stores/parts/adminBackend'
import type { AuditEntry } from '@/stores/parts/adminBackend'
import { ApiError } from '@/utils/api'
import { mountWith, t } from '@/__tests__/helpers'

const at = '2026-12-10T02:30:00.000Z'
const entry = (id: number, action: string, extra: Partial<AuditEntry> = {}): AuditEntry => ({
  id,
  actor: 'admin',
  action,
  target: 'amy',
  detail: null,
  createdAt: at,
  ...extra
})

const page = (items: AuditEntry[], total = items.length) => ({
  items,
  total,
  page: 1,
  pageSize: 50
})

const backend = () => {
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test')
}

const rows = (wrapper: ReturnType<typeof mountWith>['wrapper']) =>
  wrapper.findAll('tbody tr').map((tr) => tr.findAll('td').map((td) => td.text()))

describe('AdminAuditLog', () => {
  const tRole = (role: string) => t(`roleLabel.${role}`)

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('lists who did what to whom, in words, newest first', async () => {
    backend()
    const fetch = vi.spyOn(adminBackend, 'fetchAuditLog').mockResolvedValue(
      page([
        entry(9, 'user_update', {
          detail: { role: ['student', 'teacher'], gender: [null, 'female'], password: true }
        }),
        entry(8, 'user_create', { detail: { role: 'student', church: '愛與話語' } }),
        entry(7, 'user_delete', { detail: { role: 'teacher' } }),
        entry(6, 'invite_create', {
          target: null,
          detail: { code: 'SS-TCH-…AB12', role: 'teacher', church: '愛與話語' }
        }),
        entry(5, 'invite_revoke', { target: null, detail: { code: 'SS-TCH-…AB12' } }),
        entry(4, 'page_restriction', { detail: { page: '/shining', restricted: true } }),
        entry(3, 'page_restriction', { detail: { page: '/shining', restricted: false } }),
        entry(2, 'parent_bind', { actor: 'pastor', target: 'mom', detail: { student: 'kid' } }),
        entry(1, 'parent_unbind', { actor: 'pastor', target: 'mom', detail: { student: 'kid' } }),
        entry(0, 'something_new', { detail: { x: 1 } }),
        entry(-1, 'user_update', { detail: { email: ['a@x.org', 'b@x.org'] } })
      ])
    )
    const { wrapper } = mountWith(AdminAuditLog)
    await flushPromises()
    expect(fetch).toHaveBeenCalledWith({ action: '', username: '', page: 1, pageSize: 50 })
    const r = rows(wrapper)
    expect(r[0].slice(1, 4)).toEqual(['admin', t('admin.auditLog.actions.user_update'), 'amy'])
    expect(r[0][0]).toContain('2026/12/10')
    expect(r[0][4]).toBe(
      [
        t('admin.auditLog.detail.changed', {
          field: '角色',
          from: tRole('student'),
          to: tRole('teacher')
        }),
        t('admin.auditLog.detail.changed', { field: '性別', from: '（無）', to: '女' }),
        t('admin.auditLog.detail.password')
      ].join('；')
    )
    expect(r[1][4]).toContain('愛與話語')
    expect(r[2][4]).toContain(tRole('teacher'))
    expect(r[3][3]).toBe('—')
    expect(r[3][4]).toContain('SS-TCH-…AB12')
    expect(r[4][4]).toBe('SS-TCH-…AB12')
    expect(r[5][4]).toBe(t('admin.auditLog.detail.pageClosed', { page: '/shining' }))
    expect(r[6][4]).toBe(t('admin.auditLog.detail.pageOpened', { page: '/shining' }))
    expect(r[7].slice(1)).toEqual([
      'pastor',
      t('admin.auditLog.actions.parent_bind'),
      'mom',
      t('admin.auditLog.detail.parentBind', { student: 'kid' })
    ])
    expect(r[8][4]).toBe(t('admin.auditLog.detail.parentUnbind', { student: 'kid' }))
    // an action this page doesn't know yet still shows
    expect(r[9][2]).toBe('something_new')
    // a field the page has no label for yet shows by its name
    expect(r[10][4]).toBe(
      t('admin.auditLog.detail.changed', { field: 'email', from: 'a@x.org', to: 'b@x.org' })
    )
  })

  it('filters by action and account, and loads more', async () => {
    backend()
    const fetch = vi
      .spyOn(adminBackend, 'fetchAuditLog')
      .mockResolvedValueOnce(page([entry(3, 'user_create')], 3))
      .mockResolvedValueOnce(page([entry(2, 'user_update'), entry(1, 'user_delete')], 3))
      .mockResolvedValueOnce(page([entry(4, 'user_update')], 2))
      .mockResolvedValueOnce(page([entry(5, 'user_update')], 2))
    const { wrapper } = mountWith(AdminAuditLog)
    await flushPromises()
    expect(wrapper.find('#btn-audit-more').text()).toContain('1')

    await wrapper.find('#btn-audit-more').trigger('click')
    await flushPromises()
    expect(fetch).toHaveBeenLastCalledWith({ action: '', username: '', page: 2, pageSize: 50 })
    expect(rows(wrapper)).toHaveLength(3)
    expect(wrapper.find('#btn-audit-more').exists()).toBe(false)

    await wrapper.find('#audit-action').setValue('user_update')
    await wrapper.find('#audit-username').setValue('  amy ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(fetch).toHaveBeenLastCalledWith({
      action: 'user_update',
      username: 'amy',
      page: 1,
      pageSize: 50
    })
    expect(rows(wrapper)).toHaveLength(1)
    // more pages keep the filters of the list shown, not what was typed since
    await wrapper.find('#audit-username').setValue('bob')
    await wrapper.find('#btn-audit-more').trigger('click')
    await flushPromises()
    expect(fetch).toHaveBeenLastCalledWith({
      action: 'user_update',
      username: 'amy',
      page: 2,
      pageSize: 50
    })
  })

  it('says when there is nothing, and when it could not load', async () => {
    backend()
    vi.spyOn(adminBackend, 'fetchAuditLog')
      .mockResolvedValueOnce(page([]))
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'down'))
    const { wrapper } = mountWith(AdminAuditLog)
    await flushPromises()
    expect(wrapper.text()).toContain(t('admin.auditLog.empty'))
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toBe('down')
  })

  it('is not shown in the demo', async () => {
    const fetch = vi.spyOn(adminBackend, 'fetchAuditLog')
    const { wrapper } = mountWith(AdminAuditLog)
    await flushPromises()
    expect(wrapper.find('section').exists()).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })
})
