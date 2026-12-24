import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import StudentCourseDetail from '@/components/student/StudentCourseDetail.vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore, type Course } from '@/stores/courses'
import { noteDraftsOf } from '@/utils/noteDrafts'
import { mountPrepared, t } from '@/__tests__/helpers'
import type { User } from '@/types/auth'

/** What a student typed but didn't send survives leaving the course and the page */

const ME: User = {
  username: 'student',
  role: 'student',
  loginMethod: 'credentials',
  church: '愛與話語'
}
const course = (id: string): Course => useCoursesStore().courses.find((c) => c.id === id)!
const value = (w: Wrapper, selector: string) =>
  (w.find(selector).element as HTMLTextAreaElement).value

function open(id: string, seed: () => void = () => {}) {
  const { wrapper } = mountPrepared(
    StudentCourseDetail,
    () => {
      useAuthStore().currentUser = { ...ME }
      seed()
    },
    { props: { selectedCourse: null } }
  )
  return wrapper.setProps({ selectedCourse: course(id) }).then(() => wrapper)
}
type Wrapper = Awaited<ReturnType<typeof open>>

const heard = () =>
  useCoursesStore().addListenSession('student', 'bible-01', {
    lecturer: '張牧師 牧師',
    listenedAt: '2025-01-01T10:00',
    notes: '原來的心得'
  })

beforeEach(() => sessionStorage.clear())

describe('unsent notes', () => {
  it('are there again after another course, and only on their own course', async () => {
    const wrapper = await open('bible-01')
    expect(wrapper.find('.draft-note').exists()).toBe(false)
    await wrapper.find('#notes-input').setValue('寫到一半')
    await wrapper.find('#listened-time-input').setValue('2025-02-03T09:30')

    await wrapper.setProps({ selectedCourse: course('bible-02') })
    expect(value(wrapper, '#notes-input')).toBe('')
    expect(wrapper.find('.draft-note').exists()).toBe(false)

    await wrapper.setProps({ selectedCourse: course('bible-01') })
    expect(value(wrapper, '#notes-input')).toBe('寫到一半')
    expect(value(wrapper, '#listened-time-input')).toBe('2025-02-03T09:30')
    expect(wrapper.find('.draft-note').text()).toContain(t('student.course.draftRestored'))
  })

  it('are there after a reload, also where the form is folded away', async () => {
    const first = await open('bible-01', heard)
    await first.find('.btn-review-toggle').trigger('click')
    await first.find('#review-notes-input').setValue('第二次聽')
    first.unmount()

    const again = await open('bible-01', heard)
    expect(value(again, '#review-notes-input')).toBe('第二次聽')
  })

  it('can be cleared, and are gone once sent', async () => {
    const wrapper = await open('bible-01')
    await wrapper.find('#notes-input').setValue('不要了')
    await wrapper.setProps({ selectedCourse: course('bible-02') })
    await wrapper.setProps({ selectedCourse: course('bible-01') })
    await wrapper.find('.draft-discard').trigger('click')
    expect(value(wrapper, '#notes-input')).toBe('')
    expect(noteDraftsOf('student', 'bible-01')).toEqual({})

    await wrapper.find('#notes-input').setValue('送出')
    const select = wrapper.find('#lecturer-select')
    await select.setValue(select.findAll('option')[1]!.attributes('value'))
    expect(noteDraftsOf('student', 'bible-01').entry?.notes).toBe('送出')
    await wrapper.find('.save-row button').trigger('click')
    await flushPromises()
    expect(sessionStorage.getItem('superstart_note_drafts')).toBeNull()
    expect(wrapper.find('.review-form').exists()).toBe(false)
  })

  it('include changes to an existing record, until saved or cancelled', async () => {
    const wrapper = await open('bible-01', heard)
    await wrapper.find('.btn-edit-session').trigger('click')
    // opening it changes nothing yet
    expect(noteDraftsOf('student', 'bible-01')).toEqual({})
    await wrapper.find('#edit-session-notes').setValue('改到一半')
    await wrapper.setProps({ selectedCourse: course('bible-02') })
    await wrapper.setProps({ selectedCourse: course('bible-01') })
    expect(value(wrapper, '#edit-session-notes')).toBe('改到一半')

    await wrapper.find('.edit-session-actions .btn-ghost').trigger('click')
    expect(noteDraftsOf('student', 'bible-01')).toEqual({})
    await wrapper.find('.btn-edit-session').trigger('click')
    expect(value(wrapper, '#edit-session-notes')).toBe('原來的心得')
  })

  it('are not shown to, or kept for, the next person', async () => {
    const wrapper = await open('bible-01')
    await wrapper.find('#notes-input').setValue('我的心得')
    useAuthStore().currentUser = { ...ME, username: 'mei' }
    await flushPromises()
    expect(value(wrapper, '#notes-input')).toBe('')
    expect(sessionStorage.getItem('superstart_note_drafts')).toBeNull()
  })

  it('survive storage that holds nonsense or refuses to keep them', async () => {
    sessionStorage.setItem('superstart_note_drafts', '{"username":"student"')
    const wrapper = await open('bible-01')
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    await wrapper.find('#notes-input').setValue('照常輸入')
    full.mockRestore()
    expect(value(wrapper, '#notes-input')).toBe('照常輸入')
  })
})
