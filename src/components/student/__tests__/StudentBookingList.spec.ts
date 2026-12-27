import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import StudentBookingList from '../StudentBookingList.vue'
import i18n from '@/i18n'
import { useAuthStore } from '@/stores/auth'
import { useBookingsStore } from '@/stores/bookings'

describe('StudentBookingList', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('names the two sections, and says so when they are empty', () => {
    const wrapper = mount(StudentBookingList, { global: { plugins: [i18n] } })
    expect(wrapper.findAll('.booking-section-title').map((h) => h.text())).toEqual([
      '即將到來的預約',
      '過去的預約'
    ])
    expect(wrapper.findAll('.empty-booking-hint').map((p) => p.text())).toEqual([
      '目前沒有即將到來的預約',
      '目前沒有過去的預約紀錄'
    ])
    expect(wrapper.find('.show-more').exists()).toBe(false)
  })

  it('shows the past bookings ten at a time, latest first, and every upcoming one', async () => {
    useAuthStore().currentUser = {
      username: 'student',
      role: 'student',
      loginMethod: 'credentials'
    }
    const bookings = useBookingsStore()
    const book = (proposedAt: string) =>
      bookings.createSession({
        courseId: 'bible-01',
        courseTitle: '聖經時觀',
        lecturerId: 'l1',
        lecturerName: '張牧師',
        lecturerTitle: 'pastor',
        teacherUsername: 'teacher',
        proposedAt,
        durationMinutes: 90,
        prep: { scriptures: [], readingNotes: '', materials: '' },
        studentUsernames: ['student'],
        church: '愛與話語'
      })
    const day = (n: number) => String(n).padStart(2, '0')
    for (let n = 1; n <= 12; n++) {
      book(`2020-01-${day(n)}T10:00`)
      book(`2099-01-${day(n)}T10:00`)
    }
    const wrapper = mount(StudentBookingList, { global: { plugins: [i18n] } })
    const [upcoming, past] = wrapper.findAll('.booking-section')
    const cards = () => past.findAll('.student-booking-card')
    expect(upcoming.findAll('.student-booking-card')).toHaveLength(12)
    expect(upcoming.find('.show-more').exists()).toBe(false)
    expect(cards()).toHaveLength(10)
    expect(cards()[0].text()).toContain('2020/01/12')
    expect(past.find('.show-more-status').text()).toContain('12')

    await past.find('.show-more button').trigger('click')
    expect(cards()).toHaveLength(12)
    expect(cards()[11].text()).toContain('2020/01/01')
    expect(past.find('.show-more button').exists()).toBe(false)
  })
})
