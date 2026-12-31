import { describe, it, expect, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import StudentBookingList from '../StudentBookingList.vue'
import i18n from '@/i18n'
import { t } from '@/__tests__/helpers'
import { useCoursesStore } from '@/stores/courses'
import { useToastProvider } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useBookingsStore } from '@/stores/bookings'

/** Sign the student in; returns what books them for a lecture at a time */
function signedInBooking() {
  useAuthStore().currentUser = {
    username: 'student',
    role: 'student',
    loginMethod: 'credentials'
  }
  const bookings = useBookingsStore()
  return (proposedAt: string) =>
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
}

describe('StudentBookingList', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('names the two sections, and says so when they are empty', () => {
    const wrapper = mount(StudentBookingList, {
      props: { recordsReady: true },
      global: { plugins: [i18n] }
    })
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
    const book = signedInBooking()
    const day = (n: number) => String(n).padStart(2, '0')
    for (let n = 1; n <= 12; n++) {
      book(`2020-01-${day(n)}T10:00`)
      book(`2099-01-${day(n)}T10:00`)
    }
    const wrapper = mount(StudentBookingList, {
      props: { recordsReady: true },
      global: { plugins: [i18n] }
    })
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

  it('lists the lectures not written about yet alone, until the last is written', async () => {
    const book = signedInBooking()
    const bookings = useBookingsStore()
    /** A lecture that is over, with the student there or not, and what they wrote */
    const held = (at: string, attendanceStatus: 'attended' | 'absent', studentFeedback = '') => {
      const { id } = book(at)
      bookings.updateSessionStatus(id, 'completed')
      bookings.updateAttendee(id, 'student', { attendanceStatus, studentFeedback })
      return id
    }
    for (let n = 10; n < 21; n++) held(`2020-02-${n}T10:00`, 'attended', '很有收穫')
    held('2020-03-01T10:00', 'absent')
    const wrapper = mount(StudentBookingList, {
      props: { recordsReady: true },
      global: { plugins: [i18n] }
    })
    const buttons = () => wrapper.findAll('.past-filters button')
    const cards = () => wrapper.findAll('.booking-section')[1].findAll('.student-booking-card')
    expect(buttons()).toHaveLength(0) // nothing to write

    const older = held('2020-01-02T10:00', 'attended')
    await flushPromises()
    expect(buttons().map((b) => b.text())).toEqual(['全部 13', '還沒寫心得 1'])
    expect(cards()).toHaveLength(10) // and the one to write is further down
    await buttons()[1].trigger('click')
    expect(cards().map((c) => c.text())).toEqual([expect.stringContaining('2020/01/02')])
    expect(wrapper.find('.show-more').exists()).toBe(false)

    bookings.updateAttendee(older, 'student', { studentFeedback: '謝謝' })
    await flushPromises()
    expect(buttons()).toHaveLength(0)
    expect(cards()).toHaveLength(10)
  })

  describe('a lecture the student came to', () => {
    function mountHeld(attendanceStatus: 'attended' | 'absent' = 'attended') {
      const book = signedInBooking()
      const bookings = useBookingsStore()
      const { id } = book('2020-02-10T10:00')
      bookings.updateSessionStatus(id, 'completed')
      bookings.updateAttendee(id, 'student', { attendanceStatus, studentFeedback: '很有收穫' })
      const wrapper = mount(StudentBookingList, {
        props: { recordsReady: true },
        global: { plugins: [i18n] }
      })
      const recorded = () => useCoursesStore().getStudentProgress('student', 'bible-01').sessions
      return { wrapper, recorded, button: () => wrapper.find(`#btn-record-${id}`) }
    }

    it('goes among their listening records with what they wrote, once', async () => {
      const { wrapper, recorded, button } = mountHeld()
      await button().trigger('click')
      const { confirmState } = useToastProvider()
      const answerConfirm = (ok: boolean) => confirmState.value.resolve?.(ok)
      expect(confirmState.value.message).toContain('張牧師 牧師')
      expect(confirmState.value.message).toContain('心得會一起帶入')
      answerConfirm(false)
      await flushPromises()
      expect(recorded()).toHaveLength(0)

      await button().trigger('click')
      await button().trigger('click') // twice: still one question, one record
      answerConfirm(true)
      await flushPromises()
      expect(recorded()).toEqual([
        expect.objectContaining({
          lecturer: '張牧師 牧師',
          listenedAt: '2020-02-10T10:00',
          notes: '很有收穫'
        })
      ])
      expect(button().exists()).toBe(false)
      expect(wrapper.find('.sbc-recorded').text()).toBe(t('student.attendance.recorded'))
    })

    it('is not offered when recorded by hand that day, or before the records are here', async () => {
      const { wrapper, button } = mountHeld()
      await wrapper.setProps({ recordsReady: false })
      expect(button().exists()).toBe(false)
      expect(wrapper.find('.sbc-recorded').exists()).toBe(false)
      await wrapper.setProps({ recordsReady: true })
      expect(button().exists()).toBe(true)
      useCoursesStore().addListenSession('student', 'bible-01', {
        lecturer: '張牧師 牧師',
        listenedAt: '2020-02-10T10:30',
        notes: ''
      })
      await flushPromises()
      expect(button().exists()).toBe(false)
      expect(wrapper.find('.sbc-recorded').exists()).toBe(true)
    })

    it('is not offered to who was absent', () => {
      const { button } = mountHeld('absent')
      expect(button().exists()).toBe(false)
    })
  })

  it('says why a lecture was cancelled, not that the student was invited', () => {
    const book = signedInBooking()
    const gone = book('2099-01-02T10:00')
    useBookingsStore().updateSessionStatus(gone.id, 'cancelled', { cancelReason: '講師請假' })
    const wrapper = mount(StudentBookingList, {
      props: { recordsReady: true },
      global: { plugins: [i18n] }
    })
    const card = wrapper.find('.student-booking-card')
    expect(card.find('.sbc-cancel-reason').text()).toContain('講師請假')
    expect(card.find('.att-chip').exists()).toBe(false)
  })

  it('opens web addresses in the prep in a new tab', () => {
    const book = signedInBooking()
    const next = book('2099-01-02T10:00')
    useBookingsStore().sessionsDb[next.id].prep.materials = '影片：https://a.example/v 請先看'
    const wrapper = mount(StudentBookingList, {
      props: { recordsReady: true },
      global: { plugins: [i18n] }
    })
    const link = wrapper.find('.sbc-prep a')
    expect(link.attributes()).toMatchObject({
      href: 'https://a.example/v',
      target: '_blank',
      rel: 'noopener noreferrer'
    })
    expect(wrapper.find('.sbc-prep').text()).toContain('影片：https://a.example/v 請先看')
  })
})
