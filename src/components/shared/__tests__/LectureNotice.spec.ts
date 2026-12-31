import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import LectureNotice from '@/components/shared/LectureNotice.vue'
import i18n from '@/i18n'
import { useAuthStore } from '@/stores/auth'
import { useBookingsStore } from '@/stores/bookings'
import { mountPrepared, t } from '@/__tests__/helpers'

function signIn(username: string) {
  const auth = useAuthStore()
  auth.currentUser = {
    username,
    role: auth.usersDb[username].role,
    loginMethod: 'credentials'
  } as typeof auth.currentUser
}

function book(proposedAt: string, courseTitle: string, students = ['student'], readingNotes = '') {
  return useBookingsStore().createSession({
    courseId: 'bible-01',
    courseTitle,
    lecturerId: 'l1',
    lecturerName: '李恩典',
    lecturerTitle: 'pastor',
    teacherUsername: 'teacher',
    proposedAt,
    durationMinutes: 90,
    prep: { scriptures: [], readingNotes, materials: '' },
    studentUsernames: students,
    church: '愛與話語'
  })
}

describe('LectureNotice', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 5, 1, 12, 0))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const notice = (seed: () => void, props = {}) =>
    mountPrepared(
      LectureNotice,
      () => {
        signIn('student')
        seed()
      },
      { props: { students: ['student'], ...props } }
    ).wrapper

  it('shows nothing without a lecture to come', () => {
    const wrapper = notice(() => {
      book('2026-05-20T10:00', '上過的課')
      const past = book('2026-05-21T10:00', '取消的舊課')
      useBookingsStore().updateSessionStatus(past.id, 'cancelled')
      book('2026-06-02T10:00', '別人的課', ['someone-else'])
    })
    expect(wrapper.find('.lecture-notice').exists()).toBe(false)
  })

  it('tells the student of the next lecture only: which day, and what to prepare', async () => {
    const wrapper = notice(() => {
      book('2026-06-09T10:00', '下週的課')
      const next = book('2026-06-02T14:00', '日月停止', ['student'], '先讀約書亞記')
      useBookingsStore().updateSessionStatus(next.id, 'confirmed', {
        confirmedAt: '2026-06-02T14:00'
      })
    })
    expect(wrapper.findAll('.lecture-notice-item')).toHaveLength(1)
    const text = wrapper.text()
    expect(text).toContain(t('lectureNotice.next', { day: '明天' }))
    expect(text).toMatch(/日月停止\s／\s牧師 李恩典\s／\s2026\/06\/02\s14:00/)
    expect(text).toContain(t('lectureNotice.prep'))
    expect(text).not.toContain(t('lectureNotice.pending'))
    await wrapper.find('button').trigger('click')
    expect(wrapper.emitted('open-bookings')).toHaveLength(1)
  })

  it('says that a proposed time is not certain yet', () => {
    const wrapper = notice(() => book('2026-06-01T18:00', '論五'))
    expect(wrapper.text()).toContain(t('lectureNotice.next', { day: '今天' }))
    expect(wrapper.text()).toContain(t('lectureNotice.pending'))
    expect(wrapper.text()).not.toContain(t('lectureNotice.prep'))
  })

  it('warns of a cancelled lecture with the reason, until seen', async () => {
    const wrapper = notice(() => {
      const gone = book('2026-06-03T10:00', '聖經時觀')
      useBookingsStore().updateSessionStatus(gone.id, 'cancelled', { cancelReason: '講師請假' })
    })
    expect(wrapper.find('.is-cancelled').text()).toContain(t('lectureNotice.cancelled'))
    expect(wrapper.text()).toContain('講師請假')
    await wrapper.find('.is-cancelled button').trigger('click')
    expect(wrapper.find('.lecture-notice').exists()).toBe(false)
    // and it stays away after opening the page again
    const again = mount(LectureNotice, {
      props: { students: ['student'] },
      global: { plugins: [i18n] }
    })
    expect(again.find('.lecture-notice').exists()).toBe(false)
    again.unmount()
  })

  it('goes away once the time has passed while the page stays open', async () => {
    const wrapper = notice(() => {
      const gone = book('2026-06-01T12:30', '聖經時觀')
      useBookingsStore().updateSessionStatus(gone.id, 'cancelled')
      book('2026-06-01T12:40', '論五')
    })
    expect(wrapper.findAll('.lecture-notice-item')).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(60 * 60_000)
    expect(wrapper.find('.lecture-notice').exists()).toBe(false)
  })

  it('names each child to a parent', () => {
    const wrapper = notice(
      () => {
        book('2026-06-02T14:00', '日月停止', ['student', 'student01'])
        const gone = book('2026-06-04T14:00', '論五', ['student01'])
        useBookingsStore().updateSessionStatus(gone.id, 'cancelled')
      },
      { students: ['student', 'student01'], named: true }
    )
    const auth = useAuthStore()
    const [cancelled, first, second] = wrapper.findAll('.lecture-notice-title').map((p) => p.text())
    const name = (u: string) => auth.displayNameOf(u)
    expect(cancelled).toBe(t('lectureNotice.cancelledOf', { name: name('student01') }))
    expect(first).toBe(t('lectureNotice.nextOf', { name: name('student'), day: '明天' }))
    expect(second).toBe(t('lectureNotice.nextOf', { name: name('student01'), day: '明天' }))
  })

  it('shows it all the same when the browser refuses its storage', async () => {
    const wrapper = notice(() => {
      const gone = book('2026-06-03T10:00', '聖經時觀')
      useBookingsStore().updateSessionStatus(gone.id, 'cancelled')
      localStorage.setItem('superstart_cancelled_seen:student', 'not json')
    })
    expect(wrapper.findAll('.is-cancelled')).toHaveLength(1)
    const refused = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused')
    })
    await wrapper.find('.is-cancelled button').trigger('click')
    refused.mockRestore()
    expect(wrapper.findAll('.is-cancelled')).toHaveLength(0)
  })
})
