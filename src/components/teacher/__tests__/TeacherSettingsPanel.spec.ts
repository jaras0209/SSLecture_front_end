import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import TeacherSettingsPanel from '@/components/teacher/TeacherSettingsPanel.vue'
import { useCoursesStore } from '@/stores/courses'
import { resolveConfirm } from '@/composables/useToast'
import { mountWith, t } from '@/__tests__/helpers'

const CHURCH = '愛與話語'
const OTHER = '主大明'

function mountPanel(isAdmin = false, church = CHURCH) {
  const result = mountWith(TeacherSettingsPanel, {
    props: {
      isAdmin,
      church,
      'onUpdate:church': (c: string) => result.wrapper.setProps({ church: c })
    }
  })
  return { ...result, courses: useCoursesStore() }
}

type Wrapper = ReturnType<typeof mountPanel>['wrapper']

const button = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').filter((b) => b.text().includes(text))

describe('TeacherSettingsPanel', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("shows the default lecturers' courses by title, never by id", () => {
    const { wrapper, courses } = mountPanel()
    const shown = wrapper.findAll('.course-badges .badge').map((b) => b.text())
    expect(shown).toEqual(courses.courses.map((c) => c.title))
  })

  it('deletes a lecturer only once confirmed', async () => {
    const { wrapper, courses } = mountPanel()
    courses.addLecturer('王講師', '牧師', [], CHURCH)
    await wrapper.vm.$nextTick()
    const before = courses.lecturers.length
    const card = () => wrapper.findAll('.lecturer-card').find((c) => c.text().includes('王講師'))!

    await card().find('.btn-danger').trigger('click')
    resolveConfirm(false)
    await flushPromises()
    expect(courses.lecturers).toHaveLength(before)

    await card().find('.btn-danger').trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(courses.lecturers).toHaveLength(before - 1)
    expect(courses.lecturers.some((l) => l.name === '王講師')).toBe(false)
  })

  it("lists the church's lecturers with their link and courses, and asks to add or edit", async () => {
    const { wrapper, courses } = mountPanel()
    const [course] = courses.courses
    courses.addLecturer('王講師', '牧師', [course.id], CHURCH, 'teacher')
    courses.addLecturer('外地講師', '傳道', [], OTHER)
    await wrapper.vm.$nextTick()

    const cards = wrapper.findAll('.lecturer-card')
    const mine = cards.find((c) => c.text().includes('王講師'))!
    expect(cards.some((c) => c.text().includes('外地講師'))).toBe(false)
    expect(mine.text()).toContain('@teacher')
    expect(mine.text()).toContain(course.title)

    await button(wrapper, t('teacher.settings.addLecturer'))[0].trigger('click')
    await mine.findAll('button')[0].trigger('click')
    expect(wrapper.emitted('open-add-lecturer')).toHaveLength(1)
    expect(wrapper.emitted('open-edit-lecturer')![0][0]).toMatchObject({ name: '王講師' })
  })

  it('lets an admin switch church, and reports it so the lecturer dialog uses it', async () => {
    const { wrapper, courses } = mountPanel(true)
    courses.addLecturer('外地講師', '傳道', [], OTHER)
    expect(mountPanel(false).wrapper.find('select').exists()).toBe(false)

    await wrapper.find('select').setValue(OTHER)
    expect(wrapper.emitted('update:church')![0]).toEqual([OTHER])
    expect(wrapper.findAll('.lecturer-card').map((c) => c.find('strong').text())).toEqual([
      '外地講師'
    ])
  })
})
