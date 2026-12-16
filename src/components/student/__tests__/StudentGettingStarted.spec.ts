import { describe, it, expect, afterEach, vi } from 'vitest'
import StudentGettingStarted from '@/components/student/StudentGettingStarted.vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { mountPrepared, t } from '@/__tests__/helpers'

/** Mount the guide for a signed-in student; `seed` runs before mounting */
function mountFor(
  username: string,
  { hasCaretaker = false, seed = () => {} }: { hasCaretaker?: boolean; seed?: () => void } = {}
) {
  return mountPrepared(
    StudentGettingStarted,
    () => {
      useAuthStore().currentUser = { username, role: 'student', loginMethod: 'credentials' }
      seed()
    },
    { props: { hasCaretaker } }
  ).wrapper
}

const listen = { lecturer: '張牧師 牧師', listenedAt: '2025-01-01T10:00', notes: '' }

describe('StudentGettingStarted', () => {
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('shows a student with no records the three steps', () => {
    const wrapper = mountFor('newkid')
    expect(wrapper.find('h2').text()).toContain(t('student.guide.title'))
    const steps = wrapper.findAll('li').map((li) => li.text())
    expect(steps).toHaveLength(3)
    // Step 2 names the button the student will press
    expect(steps[1]).toContain(t('student.course.recordSession'))
  })

  it('tells a student nobody looks after yet that their notes wait for a teacher', () => {
    expect(mountFor('newkid').findAll('li')[2].text()).toBe(t('student.guide.step3NoCaretaker'))
    expect(mountFor('newkid2', { hasCaretaker: true }).findAll('li')[2].text()).toBe(
      t('student.guide.step3')
    )
  })

  it('goes away once the student has recorded a lecture', async () => {
    const wrapper = mountFor('newkid')
    expect(wrapper.find('.getting-started').exists()).toBe(true)
    useCoursesStore().addListenSession('newkid', useCoursesStore().courses[0].id, listen)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.getting-started').exists()).toBe(false)
  })

  it('is not shown to a student who already has records', () => {
    const wrapper = mountFor('veteran', {
      seed: () => useCoursesStore().addListenSession('veteran', 'bible-01', listen)
    })
    expect(wrapper.find('.getting-started').exists()).toBe(false)
  })

  it('stays closed on this device after "Got it", for that student only', async () => {
    const wrapper = mountFor('newkid')
    await wrapper.find('[data-testid="guide-dismiss"]').trigger('click')
    expect(wrapper.find('.getting-started').exists()).toBe(false)

    // Opening the page again: mounting starts from empty storage, so put back what was saved
    const saved = Object.fromEntries(
      Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).map((k) => [
        k,
        localStorage.getItem(k)!
      ])
    )
    expect(Object.keys(saved)).toContain('superstart_guide_dismissed:newkid')
    const reload = () => Object.entries(saved).forEach(([k, v]) => localStorage.setItem(k, v))
    expect(mountFor('newkid', { seed: reload }).find('.getting-started').exists()).toBe(false)
    expect(mountFor('otherkid', { seed: reload }).find('.getting-started').exists()).toBe(true)
  })

  it('still works where the browser refuses storage', async () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    try {
      const wrapper = mountFor('newkid')
      expect(wrapper.find('.getting-started').exists()).toBe(true)
      await wrapper.find('[data-testid="guide-dismiss"]').trigger('click')
      expect(wrapper.find('.getting-started').exists()).toBe(false)
    } finally {
      // Put storage back here, not only in afterEach: these replace methods every test shares,
      // and the next test (in a shuffled order) must be able to save again
      getItem.mockRestore()
      setItem.mockRestore()
    }
  })
})
