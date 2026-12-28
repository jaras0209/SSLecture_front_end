import { describe, it, expect } from 'vitest'
import StudentCourseGrid from '../StudentCourseGrid.vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { mountWith } from '@/__tests__/helpers'

function mountGrid() {
  const { wrapper } = mountWith(StudentCourseGrid)
  useAuthStore().currentUser = { username: 'student', role: 'student', loginMethod: 'credentials' }
  const courses = useCoursesStore()
  return {
    wrapper,
    courses,
    hear: (id: string) =>
      courses.addListenSession('student', id, {
        lecturer: '張牧師',
        listenedAt: '2026-01-02T10:00',
        notes: ''
      }),
    filter: (n: number) => wrapper.findAll('.filter-btn')[n],
    ids: () => wrapper.findAll('.course-card').map((c) => c.attributes('data-course-id'))
  }
}

describe('StudentCourseGrid', () => {
  it('lists the courses not heard yet; one recorded since stays until the filter is pressed again', async () => {
    const { wrapper, courses, hear, filter, ids } = mountGrid()
    const all = courses.courses.map((c) => c.id)
    hear(all[0])
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.filter-btn').map((b) => b.text())).toEqual([
      '全部',
      '聖經課程',
      '專題課',
      '還沒聽'
    ])
    expect(ids()).toEqual(all)

    await filter(3).trigger('click')
    expect(filter(3).attributes('aria-pressed')).toBe('true')
    expect(ids()).toEqual(all.slice(1))

    // the one being recorded doesn't vanish from under the student
    hear(all[1])
    await wrapper.vm.$nextTick()
    expect(ids()).toEqual(all.slice(1))
    expect(wrapper.find(`[data-course-id="${all[1]}"]`).text()).toContain('已聽 1 次')
    await filter(3).trigger('click')
    expect(ids()).toEqual(all.slice(2))

    await filter(1).trigger('click')
    expect(ids()).toEqual(all.filter((id) => id.startsWith('bible')))
  })

  it('says so when every course has been heard', async () => {
    const { wrapper, courses, hear, filter, ids } = mountGrid()
    for (const { id } of courses.courses) hear(id)
    await filter(3).trigger('click')
    expect(ids()).toEqual([])
    expect(wrapper.find('.all-heard').text()).toBe('每一門課都聽過了！')
  })

  it('shows a description only when the course has one of its own', async () => {
    const { wrapper, courses } = mountGrid()
    expect(wrapper.find('.course-desc').exists()).toBe(false)
    courses.courses[2].description = '後端寫的介紹'
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.course-desc').map((p) => p.text())).toEqual(['後端寫的介紹'])
  })
})
