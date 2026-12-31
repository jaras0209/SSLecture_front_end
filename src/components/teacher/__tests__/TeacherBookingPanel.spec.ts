import { describe, it, expect, afterEach } from 'vitest'
import { DOMWrapper, flushPromises } from '@vue/test-utils'
import TeacherBookingPanel from '@/components/teacher/TeacherBookingPanel.vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { mountWith, toastTexts, t } from '@/__tests__/helpers'

// The modals are teleported to <body>
const $ = (sel: string) => new DOMWrapper(document.body).find(sel)
const $$ = (sel: string) => new DOMWrapper(document.body).findAll(sel)

function mountAsTeacher() {
  const result = mountWith(TeacherBookingPanel, { attachTo: document.body })
  const auth = useAuthStore()
  const church = auth.usersDb.teacher.church!
  auth.currentUser = { username: 'teacher', role: 'teacher', loginMethod: 'credentials', church }
  // The demo teacher and student are both male; s2 too, so the teacher sees all three
  auth.usersDb.s2 = {
    passwordHash: 'x',
    role: 'student',
    church,
    realName: '李同學',
    gender: 'male'
  }
  const courses = useCoursesStore()
  const course = courses.courses[0]
  courses.addLecturer('測試講師', '牧師', [course.id], church)
  const lecturer = courses.lecturers.find((l) => l.name === '測試講師')!
  return { ...result, church, course, lecturer }
}

/** A booking made directly in the store, as if created earlier */
function existingBooking(ctx: ReturnType<typeof mountAsTeacher>, students = ['student', 's2']) {
  return useBookingsStore().createSession({
    courseId: ctx.course.id,
    courseTitle: ctx.course.title,
    lecturerId: ctx.lecturer.id,
    lecturerName: ctx.lecturer.name,
    lecturerTitle: ctx.lecturer.title,
    teacherUsername: 'teacher',
    proposedAt: '2099-01-10T10:00',
    durationMinutes: 90,
    prep: { scriptures: [], readingNotes: '', materials: '' },
    studentUsernames: students,
    church: ctx.church
  })
}

afterEach(() => {
  document.body.innerHTML = ''
})

/** A time that has passed: a booking confirmed for it has taken place */
const PAST = '2020-01-10T10:00'

describe('TeacherBookingPanel', () => {
  it('validates and creates a booking with the chosen students', async () => {
    const ctx = mountAsTeacher()
    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    await $('#btn-submit-booking').trigger('click')
    expect(toastTexts().at(-1)).toBe(t('teacher.booking.toastSelectCourse'))

    await $('#booking-course-select').setValue(ctx.course.id)
    await $('#booking-lecturer-select').setValue(ctx.lecturer.id)
    await $('#booking-time').setValue('2099-02-01T09:30')
    await $('#btn-submit-booking').trigger('click')
    expect(toastTexts().at(-1)).toBe(t('teacher.booking.toastSelectStudents'))

    await $$('.attendee-check-item input')[0].setValue(true)
    await $('#btn-add-scripture').trigger('click')
    await $('#btn-add-scripture').trigger('click')
    const verses = $$('.booking-modal-card .flex.gap-2 input')
    expect(verses).toHaveLength(2)
    await verses[0].setValue('約翰福音 3:16')
    await $('#btn-submit-booking').trigger('click')

    const [session] = useBookingsStore().getSessionsByTeacher('teacher')
    expect(session).toMatchObject({
      courseId: ctx.course.id,
      lecturerName: '測試講師',
      proposedAt: '2099-02-01T09:30',
      status: 'pending',
      church: ctx.church
    })
    expect(session.prep.scriptures).toEqual(['約翰福音 3:16']) // the blank one is dropped
    expect(useBookingsStore().getAttendeesForSession(session.id)).toHaveLength(1)
    expect(toastTexts().at(-1)).toBe(t('teacher.booking.toastCreated'))
    expect($('#booking-create-title').exists()).toBe(false) // modal closed
    expect(ctx.wrapper.findAll('.booking-card')).toHaveLength(1)
  })

  it("won't book a time that has already passed, and keeps the form as filled in", async () => {
    const ctx = mountAsTeacher()
    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    await $('#booking-course-select').setValue(ctx.course.id)
    await $('#booking-lecturer-select').setValue(ctx.lecturer.id)
    await $$('.attendee-check-item input')[0].setValue(true)
    expect($('#booking-time').attributes('min')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    await $('#booking-time').setValue(PAST)
    await $('#btn-submit-booking').trigger('click')

    expect($('[role="dialog"] [role="alert"]').text()).toBe(t('stores.bookings.timePast'))
    expect(useBookingsStore().getSessionsByTeacher('teacher')).toHaveLength(0)
    expect(($('#booking-course-select').element as HTMLSelectElement).value).toBe(ctx.course.id)

    await $('#booking-time').setValue('2099-02-01T09:30')
    await $('#btn-submit-booking').trigger('click')
    expect(useBookingsStore().getSessionsByTeacher('teacher')).toHaveLength(1)
  })

  it('starts the booking form afresh each time it is opened', async () => {
    const ctx = mountAsTeacher()
    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    await $('#booking-course-select').setValue(ctx.course.id)
    await $$('.attendee-check-item input')[0].setValue(true)
    await $('.booking-modal-card .modal-footer .btn-outline').trigger('click')
    expect($('#booking-create-title').exists()).toBe(false)

    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    expect(($('#booking-course-select').element as HTMLSelectElement).value).toBe('')
    expect($$('.attendee-check-item input:checked')).toHaveLength(0)
  })

  it("invites only students of the teacher's own church", async () => {
    const ctx = mountAsTeacher()
    useAuthStore().usersDb.sx = { passwordHash: 'x', role: 'student', church: '主大明' }
    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    const offered = $$('.attendee-check-item input').map(
      (i) => (i.element as HTMLInputElement).value
    )
    expect(offered).toEqual(['student', 's2'])
  })

  it('invites only students of the same gender, and none while genders are missing', async () => {
    const ctx = mountAsTeacher()
    const auth = useAuthStore()
    auth.usersDb.girl = { passwordHash: 'x', role: 'student', church: ctx.church, gender: 'female' }
    auth.usersDb.unset = { passwordHash: 'x', role: 'student', church: ctx.church }
    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    const offered = () =>
      $$('.attendee-check-item input').map((i) => (i.element as HTMLInputElement).value)
    expect(offered()).toEqual(['student', 's2'])

    auth.setGender('teacher', undefined)
    await ctx.wrapper.vm.$nextTick()
    expect(offered()).toEqual([])
  })

  it('leaves the names of students it may not see out of a mixed booking', async () => {
    const ctx = mountAsTeacher()
    const auth = useAuthStore()
    auth.usersDb.girl = {
      passwordHash: 'x',
      role: 'student',
      church: ctx.church,
      gender: 'female',
      realName: '小美'
    }
    const session = existingBooking(ctx, ['student', 'girl', 's2'])
    const bookings = useBookingsStore()
    await ctx.wrapper.vm.$nextTick()

    const card = ctx.wrapper.find('.booking-card')
    expect(card.findAll('.att-chip')).toHaveLength(2)
    expect(card.text()).not.toContain('小美')
    expect(card.find('.hidden-attendees-note').text()).toBe(t('gender.hiddenAttendees', { n: 1 }))

    // completing it (once it has taken place) records only the visible students
    bookings.updateSessionStatus(session.id, 'confirmed', { confirmedAt: PAST })
    await ctx.wrapper.vm.$nextTick()
    await ctx.wrapper.find('.booking-card-actions .btn-primary').trigger('click')
    expect($$('.complete-attendee-card')).toHaveLength(2)
    expect(document.body.textContent).not.toContain('小美')
    await $('#btn-submit-complete').trigger('click')
    const status = Object.fromEntries(
      bookings
        .getAttendeesForSession(session.id)
        .map((a) => [a.studentUsername, a.attendanceStatus])
    )
    expect(status).toEqual({ student: 'attended', girl: 'invited', s2: 'attended' })
  })

  it('only offers lecturers who teach the chosen course', async () => {
    const ctx = mountAsTeacher()
    useCoursesStore().addLecturer(
      '別門課講師',
      '講師',
      [useCoursesStore().courses[5].id],
      ctx.church
    )
    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    await $('#booking-course-select').setValue(ctx.course.id)
    const options = $$('#booking-lecturer-select option').map((o) => o.text())
    expect(options.some((o) => o.includes('測試講師'))).toBe(true)
    expect(options.some((o) => o.includes('別門課講師'))).toBe(false)
  })

  it('confirms the time of a pending booking', async () => {
    const ctx = mountAsTeacher()
    const session = existingBooking(ctx)
    await ctx.wrapper.vm.$nextTick()
    await ctx.wrapper.find('.booking-card-actions .btn-outline').trigger('click')
    expect(($('#confirm-time-input').element as HTMLInputElement).value).toBe(session.proposedAt)

    await $('#confirm-time-input').setValue('2099-01-11T14:00')
    await $('#btn-submit-confirm').trigger('click')
    expect(useBookingsStore().sessionsDb[session.id]).toMatchObject({
      status: 'confirmed',
      confirmedAt: '2099-01-11T14:00'
    })
    expect(toastTexts().at(-1)).toBe(t('teacher.booking.toastTimeConfirmed'))
  })

  it('completes a booking with attendance and feedback per student', async () => {
    const ctx = mountAsTeacher()
    const session = existingBooking(ctx)
    const bookings = useBookingsStore()
    bookings.updateSessionStatus(session.id, 'confirmed', { confirmedAt: PAST }) // it took place
    await ctx.wrapper.vm.$nextTick()
    await ctx.wrapper.find('.booking-card-actions .btn-primary').trigger('click')

    await $('#complete-session-notes').setValue('大家都很投入')
    const cards = $$('.complete-attendee-card')
    expect(cards).toHaveLength(2)
    await cards[1].findAll('.att-status-toggle button')[1].trigger('click') // second student absent
    await $('#btn-submit-complete').trigger('click')

    expect(bookings.sessionsDb[session.id]).toMatchObject({
      status: 'completed',
      teacherSessionNotes: '大家都很投入'
    })
    const statuses = Object.fromEntries(
      bookings
        .getAttendeesForSession(session.id)
        .map((a) => [a.studentUsername, a.attendanceStatus])
    )
    expect(statuses).toEqual({ student: 'attended', s2: 'absent' }) // invited defaults to attended
  })

  it("won't complete a booking before the lecture has started, and says why", async () => {
    const ctx = mountAsTeacher()
    const session = existingBooking(ctx) // 2099
    const bookings = useBookingsStore()
    bookings.updateSessionStatus(session.id, 'confirmed', { confirmedAt: session.proposedAt })
    await ctx.wrapper.vm.$nextTick()
    await ctx.wrapper.find('.booking-card-actions .btn-primary').trigger('click')
    await $('#complete-session-notes').setValue('預先寫好')
    await $('#btn-submit-complete').trigger('click')

    expect($('[role="dialog"] [role="alert"]').text()).toBe(t('stores.bookings.notStarted'))
    expect(bookings.sessionsDb[session.id]!.status).toBe('confirmed')
    expect(bookings.getAttendeesForSession(session.id).map((a) => a.attendanceStatus)).toEqual([
      'invited',
      'invited'
    ])
    expect(($('#complete-session-notes').element as HTMLTextAreaElement).value).toBe('預先寫好')
  })

  it('confirms a lecture already held, so that attendance can be recorded', async () => {
    const ctx = mountAsTeacher()
    const session = existingBooking(ctx, ['student'])
    const bookings = useBookingsStore()
    // booked long ago; its proposed time passed and nobody confirmed it
    bookings.sessionsDb[session.id]!.createdAt = '2020-01-01T02:00:00.000Z'
    bookings.sessionsDb[session.id]!.proposedAt = PAST
    await ctx.wrapper.vm.$nextTick()
    await ctx.wrapper.find('.booking-card-actions .btn-outline').trigger('click')
    // the proposed time is filled in already
    expect(($('#confirm-time-input').element as HTMLInputElement).value).toBe(PAST)
    expect($('#confirm-time-hint').text()).toBe(t('teacher.booking.confirmPastHint'))
    await $('#confirm-time-input').setValue('2099-01-11T14:00')
    expect($('#confirm-time-hint').text()).toBe(t('teacher.booking.confirmHeldHint'))
    await $('#confirm-time-input').setValue('2020-01-11T14:00')
    await $('#btn-submit-confirm').trigger('click')
    expect(bookings.sessionsDb[session.id]).toMatchObject({
      status: 'confirmed',
      confirmedAt: '2020-01-11T14:00'
    })

    await ctx.wrapper.find('.booking-card-actions .btn-primary').trigger('click')
    await $('#btn-submit-complete').trigger('click')
    expect(bookings.sessionsDb[session.id]!.status).toBe('completed')
  })

  it("won't confirm a time before the booking was made", async () => {
    const ctx = mountAsTeacher()
    const session = existingBooking(ctx)
    await ctx.wrapper.vm.$nextTick()
    await ctx.wrapper.find('.booking-card-actions .btn-outline').trigger('click')
    expect($('#confirm-time-input').attributes('min')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    await $('#confirm-time-input').setValue(PAST)
    // it can't be confirmed, so the hint doesn't say what to do afterwards
    expect($('#confirm-time-hint').text()).toBe(t('teacher.booking.confirmHeldHint'))
    await $('#btn-submit-confirm').trigger('click')
    expect($('[role="alert"]').text()).toBe(t('stores.bookings.timeBeforeBooked'))
    expect(useBookingsStore().sessionsDb[session.id]!.status).toBe('pending')
  })

  it('cancels a booking with the trimmed reason', async () => {
    const ctx = mountAsTeacher()
    const session = existingBooking(ctx)
    await ctx.wrapper.vm.$nextTick()
    await ctx.wrapper.find('.booking-card-actions .btn-danger').trigger('click')
    await $('#booking-cancel-reason').setValue('  時間衝突  ')
    await $('#btn-confirm-cancel').trigger('click')
    expect(useBookingsStore().sessionsDb[session.id]).toMatchObject({
      status: 'cancelled',
      cancelReason: '時間衝突'
    })
  })

  it('finds students to book for, keeping those already chosen in view', async () => {
    const ctx = mountAsTeacher()
    // One of their own students comes before the others
    useCoursesStore().assignStudentCaretaker('s2', 'teacher', 'teacher')
    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    const offered = () =>
      $$('.attendee-check-item input').map((i) => (i.element as HTMLInputElement).value)
    const chosen = () => $$('.chosen-student').map((b) => b.text())
    expect(offered()).toEqual(['s2', 'student'])
    expect($('.chosen-count').text()).toBe(t('teacher.booking.chosenStudents', { n: 0 }))

    await $('#booking-student-search').setValue(' 李同 ')
    expect(offered()).toEqual(['s2'])
    await $('.attendee-check-item input').setValue(true)
    await $('#booking-student-search').setValue('STUDENT')
    expect(offered()).toEqual(['student'])
    await $('.attendee-check-item input').setValue(true)
    await $('#booking-student-search').setValue('nobody')
    expect($('.picker-empty').text()).toBe(t('teacher.studentList.noMatch'))
    // both still chosen, though neither is listed now
    expect(chosen()).toEqual(['李同學', useAuthStore().displayNameOf('student')])
    expect($('.chosen-count').text()).toBe(t('teacher.booking.chosenStudents', { n: 2 }))

    await $$('.chosen-student')[1].trigger('click')
    expect(chosen()).toEqual(['李同學'])
    expect(document.activeElement).toBe($('.chosen-count').element)

    await $('#booking-course-select').setValue(ctx.course.id)
    await $('#booking-lecturer-select').setValue(ctx.lecturer.id)
    await $('#booking-time').setValue('2099-02-01T09:30')
    await $('#btn-submit-booking').trigger('click')
    const [session] = useBookingsStore().getSessionsByTeacher('teacher')
    expect(
      useBookingsStore()
        .getAttendeesForSession(session.id)
        .map((a) => a.studentUsername)
    ).toEqual(['s2'])

    // the search doesn't stay for the next booking
    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    expect(($('#booking-student-search').element as HTMLInputElement).value).toBe('')
    expect(chosen()).toEqual([])
  })

  it('lists bookings to act on first, and the rest in steps', async () => {
    const ctx = mountAsTeacher()
    const store = useBookingsStore()
    for (let i = 10; i < 22; i++) {
      const done = existingBooking(ctx)
      Object.assign(store.sessionsDb[done.id], {
        status: 'completed',
        proposedAt: `2026-01-${i}T10:00`
      })
    }
    const waiting = existingBooking(ctx)
    store.sessionsDb[waiting.id].proposedAt = '2025-01-01T10:00'
    await ctx.wrapper.vm.$nextTick()
    const cards = () => ctx.wrapper.findAll('.booking-card')
    expect(cards()).toHaveLength(10)
    expect(cards()[0].text()).toContain(t('booking.status.pending'))
    await ctx.wrapper.find('.show-more button').trigger('click')
    expect(cards()).toHaveLength(13)
    await ctx.wrapper.findAll('.status-filter-btn')[3].trigger('click') // completed
    expect(cards()).toHaveLength(10)
  })

  it('shows a booking just made, whatever the list was showing', async () => {
    const ctx = mountAsTeacher()
    const store = useBookingsStore()
    for (let i = 0; i < 12; i++) existingBooking(ctx) // all sooner than the new one
    await ctx.wrapper.vm.$nextTick()
    await ctx.wrapper.findAll('.status-filter-btn')[3].trigger('click') // completed: none
    expect(ctx.wrapper.findAll('.booking-card')).toHaveLength(0)

    await ctx.wrapper.find('#btn-create-booking').trigger('click')
    await $('#booking-course-select').setValue(ctx.course.id)
    await $('#booking-lecturer-select').setValue(ctx.lecturer.id)
    await $('#booking-time').setValue('2099-12-01T09:30')
    await $('.attendee-check-item input').setValue(true)
    await $('#btn-submit-booking').trigger('click')
    await flushPromises()

    const made = Object.values(store.sessionsDb).find((s) => s.proposedAt === '2099-12-01T09:30')!
    expect(ctx.wrapper.find(`[data-session="${made.id}"]`).exists()).toBe(true)
    expect(ctx.wrapper.findAll('.booking-card')).toHaveLength(13)
  })

  it('marks bookings whose time has come, and lists them first', async () => {
    const ctx = mountAsTeacher()
    const store = useBookingsStore()
    for (let i = 0; i < 12; i++) existingBooking(ctx)
    expect(ctx.wrapper.find('.due-banner').exists()).toBe(false)

    const held = existingBooking(ctx)
    store.updateSessionStatus(held.id, 'confirmed', { confirmedAt: PAST })
    await ctx.wrapper.vm.$nextTick()
    const first = ctx.wrapper.find('.booking-card')
    expect(first.attributes('data-session')).toBe(held.id)
    expect(first.find('.due-tag').text()).toBe(t('booking.overdue.toRecord'))
    expect(ctx.wrapper.findAll('.due-tag')).toHaveLength(1)
    expect(ctx.wrapper.find('.due-banner').text()).toBe(t('teacher.booking.dueToRecord', { n: 1 }))

    // cancelled: nothing left to do
    store.updateSessionStatus(held.id, 'cancelled')
    await ctx.wrapper.vm.$nextTick()
    expect(ctx.wrapper.find('.due-banner').exists()).toBe(false)
  })

  it('filters bookings by status and exposes the pending count', async () => {
    const ctx = mountAsTeacher()
    const a = existingBooking(ctx)
    existingBooking(ctx)
    useBookingsStore().updateSessionStatus(a.id, 'confirmed', { confirmedAt: a.proposedAt })
    await ctx.wrapper.vm.$nextTick()

    const tabs = ctx.wrapper.findAll('.status-filter-btn')
    expect(tabs.map((b) => b.text())).toEqual(
      expect.arrayContaining([expect.stringContaining('2'), expect.stringContaining('1')])
    )
    await tabs[2].trigger('click') // confirmed
    expect(ctx.wrapper.findAll('.booking-card')).toHaveLength(1)
    expect(
      (ctx.wrapper.vm as unknown as { pendingBookingsCount: number }).pendingBookingsCount
    ).toBe(1)
  })

  it('shows the reflections on a finished lecture, only of students this teacher may see', async () => {
    const ctx = mountAsTeacher()
    const auth = useAuthStore()
    auth.usersDb.girl = { ...auth.usersDb.s2, realName: '陳姊妹', gender: 'female' }
    const session = existingBooking(ctx, ['student', 's2', 'girl'])
    const bookings = useBookingsStore()
    bookings.completeSession(session.id, '')
    bookings.updateAttendee(session.id, 's2', { studentFeedback: '請為考試禱告' })
    bookings.updateAttendee(session.id, 'girl', { studentFeedback: '不該看到' })
    await flushPromises()
    const box = ctx.wrapper.find('.booking-reflections')
    expect(box.text()).toContain(t('teacher.booking.reflections', { n: 1 }))
    expect(box.text()).toContain('李同學')
    expect(box.text()).toContain('請為考試禱告')
    expect(box.text()).not.toContain('不該看到')
  })
})
