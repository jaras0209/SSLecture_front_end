import { describe, it, expect, afterEach, vi } from 'vitest'
import TeacherDashboard from '@/views/TeacherDashboard.vue'
import { DOMWrapper, flushPromises } from '@vue/test-utils'
import { resolveConfirm, useToastProvider } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import type { UserRole } from '@/types/auth'
import { mountPrepared, t } from '@/__tests__/helpers'

const CHURCH = '愛與話語'

/** Sign in as one of the demo accounts, run `seed`, then mount the dashboard */
async function mountAs(username: string, seed: () => void = () => {}) {
  const result = mountPrepared(
    TeacherDashboard,
    () => {
      const auth = useAuthStore()
      const account = auth.usersDb[username]
      auth.currentUser = {
        username,
        role: account.role as UserRole,
        loginMethod: 'credentials',
        church: account.church
      }
      seed()
    },
    { attachTo: document.body }
  )
  // The tab contents are loaded on demand
  await vi.waitFor(() =>
    expect(result.wrapper.findComponent({ name: 'TeacherStudentList' }).exists()).toBe(true)
  )
  return result
}

/** Wait until an on-demand part of the page has rendered */
const rendered = (wrapper: Awaited<ReturnType<typeof mountAs>>['wrapper'], selector: string) =>
  vi.waitFor(() => expect(wrapper.find(selector).exists()).toBe(true))

const tabTexts = (wrapper: Awaited<ReturnType<typeof mountAs>>['wrapper']) =>
  wrapper.findAll('.main-tab-btn').map((b) => b.text())

/** A booking by `teacherUsername` given by `lecturerId` */
function book(teacherUsername: string, lecturerId: string, proposedAt: string) {
  return useBookingsStore().createSession({
    courseId: 'bible-01',
    courseTitle: '聖經時觀',
    lecturerId,
    lecturerName: '王講師',
    lecturerTitle: '牧師',
    teacherUsername,
    proposedAt,
    durationMinutes: 90,
    prep: { scriptures: [], readingNotes: '', materials: '' },
    studentUsernames: ['student'],
    church: CHURCH
  })
}

describe('TeacherDashboard', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('gives a teacher the care, settings and bookings tabs', async () => {
    const { wrapper } = await mountAs('teacher')
    expect(tabTexts(wrapper)).toEqual([
      `${t('teacher.tabs.careTeacher')}`,
      `${t('teacher.tabs.settings')}`,
      `${t('teacher.tabs.bookings')}`
    ])
    expect(wrapper.find('.page-title').text()).toBe(t('teacher.header.teacherTitle'))
  })

  it('greets by nickname, else real name, else account', async () => {
    const { wrapper } = await mountAs('teacher')
    const auth = useAuthStore()
    const welcome = (name: string) => t('teacher.header.welcome', { name })
    expect(wrapper.text()).toContain(welcome('teacher'))
    auth.currentUser = { ...auth.currentUser!, realName: '王老師' }
    await flushPromises()
    expect(wrapper.text()).toContain(welcome('王老師'))
    auth.currentUser = { ...auth.currentUser!, displayName: 'Amy' }
    await flushPromises()
    expect(wrapper.text()).toContain(welcome('Amy'))
  })

  it("gives the roster the whole width until a student's details are open", async () => {
    const { wrapper } = await mountAs('teacher')
    await rendered(wrapper, '.empty-drawer')
    const care = wrapper.find('.care-body')
    expect(care.classes()).not.toContain('details-open')
    await wrapper.findAll('.students-list-panel .tab-btn')[1].trigger('click')
    await wrapper.find('.students-table .btn-secondary').trigger('click')
    expect(care.classes()).toContain('details-open')
    await wrapper.find('.student-details-drawer .close-btn').trigger('click')
    expect(care.classes()).not.toContain('details-open')
  })

  it('gives a pastor the church overview instead of bookings', async () => {
    const { wrapper } = await mountAs('pastor')
    expect(tabTexts(wrapper)).toEqual([
      `${t('teacher.tabs.carePastor')}`,
      `${t('teacher.tabs.pastorOverview')}`,
      `${t('teacher.tabs.settings')}`
    ])
    expect(wrapper.find('.page-title').text()).toBe(t('teacher.header.pastorTitle'))

    await wrapper.findAll('.main-tab-btn')[1].trigger('click')
    await rendered(wrapper, '.church-bookings-panel')
  })

  it('shows a parent no tabs, only their children', async () => {
    const { wrapper } = await mountAs('parent')
    expect(wrapper.find('.main-tabs').exists()).toBe(false)
    expect(wrapper.findAll('.stat-val')[0].text()).toBe('1') // the bound child
  })

  it('speaks to a parent about their children, not about students in their care', async () => {
    const { wrapper } = await mountAs('parent', () => {
      const courses = useCoursesStore()
      const listen = (notes: string) => ({
        lecturer: '張牧師 牧師',
        listenedAt: '2025-01-01T10:00',
        notes
      })
      courses.addListenSession('student', 'bible-01', listen('很有收穫'))
    })
    expect(wrapper.find('.page-title').text()).toBe(t('teacher.header.parentTitle'))
    expect(wrapper.text()).not.toContain(t('teacher.header.teacherTitle'))
    expect(wrapper.text()).not.toContain('感謝您的服事')
    expect(wrapper.findAll('.stat-lbl').map((l) => l.text())).toEqual([
      t('teacher.header.myChildren'),
      t('teacher.header.childCompleted'),
      t('teacher.header.childNotes')
    ])
    const stats = wrapper.findAll('.stat-val').map((s) => s.text())
    expect([stats[0], stats[2]]).toEqual(['1', '1'])

    // Every row is their own child: no column for who looks after them
    const headers = wrapper.findAll('.students-table th').map((h) => h.text())
    expect(headers).toEqual([
      t('teacher.studentList.colChild'),
      t('teacher.studentList.colCompleted'),
      t('teacher.studentList.colProgress'),
      t('teacher.studentList.colDetails')
    ])
    expect(wrapper.findAll('.students-table tbody tr')[0].findAll('td')).toHaveLength(4)
    expect(wrapper.find('.students-table caption').text()).toBe(
      t('teacher.studentList.childrenCaption')
    )
    await rendered(wrapper, '.empty-drawer')
    expect(wrapper.find('.empty-drawer').text()).toContain(t('teacher.drawer.emptyDescParent'))
  })

  it('tells a parent with no linked child whom to ask', async () => {
    const { wrapper } = await mountAs('parent', () => {
      useAuthStore().usersDb.parent.childUsernames = []
    })
    expect(wrapper.find('.empty-row').text()).toBe(t('teacher.studentList.noChildren'))
    expect(wrapper.find('.empty-row').attributes('colspan')).toBe('4')
  })

  it('counts visible students, the ones in my care and the notes they wrote', async () => {
    const { wrapper } = await mountAs('teacher', () => {
      const auth = useAuthStore()
      auth.usersDb.s2 = { passwordHash: 'x', role: 'student', church: CHURCH, gender: 'male' }
      auth.usersDb.girl = { passwordHash: 'x', role: 'student', church: CHURCH, gender: 'female' }
      const courses = useCoursesStore()
      courses.assignStudentCaretaker('s2', 'teacher', 'teacher')
      const listen = (notes: string) => ({
        lecturer: '張牧師 牧師',
        listenedAt: '2025-01-01T10:00',
        notes
      })
      courses.addListenSession('student', 'bible-01', listen('很有收穫'))
      courses.addListenSession('student', 'bible-02', listen(''))
    })
    const stats = wrapper.findAll('.stat-val').map((s) => s.text())
    // student and s2 (the girl is hidden from a male teacher); s2 is in my care; one note
    expect(stats).toEqual(['2', '1', '1'])
  })

  it('tells a teacher without a gender why they see no students', async () => {
    const { wrapper } = await mountAs('teacher', () => {
      delete useAuthStore().usersDb.teacher.gender
    })
    expect(wrapper.find('.gender-unset-banner').text()).toContain(t('gender.teacherUnsetNotice'))
    expect(wrapper.findAll('.stat-val')[0].text()).toBe('0')
  })

  it('marks pending bookings on the bookings tab', async () => {
    const { wrapper } = await mountAs('teacher', () => {
      book('teacher', 'l1', '2099-01-01T10:00')
      const confirmed = book('teacher', 'l1', '2099-02-01T10:00')
      useBookingsStore().updateSessionStatus(confirmed.id, 'confirmed')
      book('pastor', 'l1', '2099-03-01T10:00') // someone else's
    })
    expect(wrapper.find('#tab-bookings .tab-badge').text()).toBe('1')
  })

  it('counts bookings left to record on the bookings tab too', async () => {
    const { wrapper } = await mountAs('teacher', () => {
      book('teacher', 'l1', '2099-01-01T10:00')
      const held = book('teacher', 'l1', '2020-02-01T10:00')
      useBookingsStore().updateSessionStatus(held.id, 'confirmed')
    })
    const tab = wrapper.find('#tab-bookings')
    expect(tab.find('.tab-badge').text()).toBe('2')
    expect(tab.text()).toContain(t('teacher.booking.tabBadge', { n: 2 }))
  })

  it('opens My Lectures for a linked lecturer and counts lectures left to record', async () => {
    const { wrapper } = await mountAs('pastor', () => {
      const courses = useCoursesStore()
      courses.addLecturer('王牧師', '牧師', [], CHURCH, 'pastor')
      const lecturerId = courses.lecturers.at(-1)!.id
      const past = book('teacher', lecturerId, '2020-01-01T10:00')
      useBookingsStore().updateSessionStatus(past.id, 'confirmed', {
        confirmedAt: past.proposedAt
      })
    })
    const tab = wrapper.find('#tab-lectures')
    expect(tab.find('.tab-badge').text()).toBe('1')
    expect(tab.text()).toContain(t('teacher.lecture.tabBadge', { n: 1 }))

    await tab.trigger('click')
    await rendered(wrapper, '.lecture-schedule .lecture-card')
  })

  it('shows a teacher with nobody in their care how to add students', async () => {
    const { wrapper } = await mountAs('teacher')
    const empty = wrapper.find('.empty-mine')
    expect(empty.text()).toContain(t('teacher.studentList.emptyMineTitle'))
    expect(empty.text()).toContain(t('teacher.studentList.manage'))

    await wrapper.find('[data-testid="show-all-students"]').trigger('click')
    expect(wrapper.find('.empty-mine').exists()).toBe(false)
    expect(
      wrapper.findAll('.students-table tbody tr .student-name').map((n) => n.text())
    ).toContain('student')
  })

  it('says only "no students" when a search finds nobody in my care', async () => {
    const { wrapper } = await mountAs('teacher')
    await wrapper.find('.search-input').setValue('nobody-like-this')
    expect(wrapper.find('.empty-mine').exists()).toBe(false)
    expect(wrapper.find('.empty-row').text()).toBe(t('teacher.studentList.emptyList'))
  })

  it('takes a student into and out of my care from the list', async () => {
    const { wrapper } = await mountAs('teacher')
    const courses = useCoursesStore()
    const list = wrapper.findComponent({ name: 'TeacherStudentList' })
    list.vm.$emit('manage-student', 'student')
    expect(courses.getStudentCaretaker('student', 'teacher')).toBe('teacher')
    // Asks first, naming the student; "cancel" changes nothing
    list.vm.$emit('unmanage-student', 'student')
    await flushPromises()
    const { confirmState, toasts } = useToastProvider()
    expect(confirmState.value.message).toBe(
      t('teacher.studentList.unmanageConfirm', { student: 'student' })
    )
    resolveConfirm(false)
    await flushPromises()
    expect(courses.getStudentCaretaker('student', 'teacher')).toBe('teacher')

    list.vm.$emit('unmanage-student', 'student')
    await flushPromises()
    resolveConfirm(true)
    await flushPromises()
    expect(courses.getStudentCaretaker('student', 'teacher')).toBe('')
    expect(toasts.value.map((x) => x.text)).toContain(
      t('teacher.studentList.unmanaged', { student: 'student' })
    )
  })

  it('saves a lecturer an admin adds to the church they switched to in settings', async () => {
    const { wrapper } = await mountAs('admin')
    await wrapper.findAll('.main-tab-btn')[1].trigger('click') // settings
    await rendered(wrapper, '.lecturers-grid')
    await wrapper.find('.dashboard-body select').setValue('主大明')

    const add = wrapper
      .findAll('button')
      .find((b) => b.text().includes(t('teacher.settings.addLecturer')))!
    await add.trigger('click')
    const body = new DOMWrapper(document.body)
    await vi.waitFor(() => expect(body.find('#input-lecturer-name').exists()).toBe(true))
    await body.find('#input-lecturer-name').setValue('外地講師')
    await body.find('#btn-save-lecturer').trigger('click')

    const saved = useCoursesStore().lecturers.find((l) => l.name === '外地講師')
    expect(saved?.church).toBe('主大明')
    await vi.waitFor(() => expect(wrapper.find('.lecturers-grid').text()).toContain('外地講師'))
  })

  it("opens the students not heard of for a while from the pastor's number", async () => {
    const { wrapper } = await mountAs('pastor', () => {
      for (const u of Object.values(useAuthStore().usersDb)) u.createdAt = '2020-01-01T00:00:00Z'
      useCoursesStore().progressDb = {}
    })
    await wrapper.findAll('.main-tab-btn')[1].trigger('click')
    const number = wrapper.find<HTMLButtonElement>('.stat-button')
    expect(number.element.disabled).toBe(false)
    await number.trigger('click')
    await rendered(wrapper, '.student-filters')
    await vi.waitFor(() =>
      expect(wrapper.find('.student-filters [aria-pressed="true"]').text()).toContain(
        t('teacher.studentList.filterQuiet')
      )
    )
  })

  it("tells a parent of their children's next lecture", async () => {
    const { wrapper } = await mountAs('parent', () => {
      const child = useAuthStore().childrenOf('parent')[0]
      const booking = book('teacher', 'l1', '2099-01-02T10:00')
      useBookingsStore().addAttendeeToSession(booking.id, child)
    })
    expect(wrapper.findAll('.lecture-notice-item')).toHaveLength(1)
    expect(wrapper.find('.lecture-notice button').exists()).toBe(false)
  })
})
