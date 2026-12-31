import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { DOMWrapper } from '@vue/test-utils'
import TeacherNotesDialog from '@/components/teacher/TeacherNotesDialog.vue'
import type { StudentProgressSummary } from '@/types/student'
import type { ListenSession } from '@/types/courses'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import {
  keepNoteDraftsOf,
  noteDraftsOf,
  replyDraftsOf,
  saveEntryDraft,
  saveReplyDraft
} from '@/utils/noteDrafts'
import { mountPrepared, mountWith, toastTexts, t } from '@/__tests__/helpers'

const $ = (sel: string) => new DOMWrapper(document.body).find(sel)
const $$ = (sel: string) => new DOMWrapper(document.body).findAll(sel)

const listen = (
  id: string,
  listenedAt: string,
  notes: string,
  lecturer = '張牧師'
): ListenSession => ({ id, lecturer, listenedAt, notes, createdAt: '2026-10-01T02:00:00.000Z' })

const record = (
  courseId: string,
  completed: boolean,
  notes = ''
): StudentProgressSummary['records'][number] => ({
  courseId,
  courseTitle: `課程 ${courseId}`,
  listenedTime: 0,
  totalDuration: 180,
  percent: completed ? 100 : 0,
  completed,
  notes,
  lastUpdated: completed ? '2026-10-01T02:00:00.000Z' : '',
  sessions: completed ? [listen(`${courseId}-1`, '2026-10-01T10:00', notes)] : []
})

const student: StudentProgressSummary = {
  username: 'student',
  realName: '小明',
  avatarUrl: 'https://example.com/a.png',
  completedCount: 2,
  totalProgressPercent: 50,
  lastActive: '2026-10-01T02:00:00.000Z',
  quietDays: 0,
  records: [
    record('c1', true, '很有收穫'),
    record('c2', true),
    record('c3', false),
    record('c4', false)
  ]
}

function open(
  props: Partial<{ canSendFeedback: boolean; student: StudentProgressSummary | null }> = {}
) {
  return mountWith(TeacherNotesDialog, {
    props: { modelValue: true, student, totalCourses: 4, canSendFeedback: true, ...props },
    attachTo: document.body
  })
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('TeacherNotesDialog', () => {
  it('filters the records', async () => {
    const { wrapper } = open()
    const titles = () => $$('.notes-record-title').map((h) => h.text())
    const filter = (i: number) => $$('.filter-btns button')[i].trigger('click')
    // opens on the courses with notes
    expect(titles()).toEqual(['課程 c1'])
    await filter(0) // all
    expect(titles()).toHaveLength(4)

    await filter(1) // completed
    expect(titles()).toEqual(['課程 c1', '課程 c2'])
    expect($$('.filter-btns button')[1].text()).toContain(t('teacher.drawer.completed'))
    await filter(2) // not completed
    expect(titles()).toEqual(['課程 c3', '課程 c4'])
    await filter(3) // with notes
    expect(titles()).toEqual(['課程 c1'])
    wrapper.unmount()
  })

  it('shows every listen with its time, lecturer and notes, newest first', async () => {
    const three = {
      ...record('c1', true),
      sessions: [
        listen('a', '2026-10-01T10:00', '第一次的心得'),
        listen('b', '2026-10-08T14:30', '第二次的心得', ''),
        listen('c', '2026-10-15T09:00', '')
      ]
    }
    const { wrapper } = open({ student: { ...student, records: [three] } })
    const listens = $$('.notes-text-box').map((b) => b.text())
    expect(listens).toHaveLength(3)
    expect(listens[0]).toContain(t('student.course.sessionNo', { n: 3 }))
    expect(listens[0]).toContain(t('student.course.noNotes'))
    expect(listens[1]).toMatch(/2026\/10\/08\s14:30/)
    expect(listens[1]).toContain(t('student.course.noLecturerFull'))
    expect(listens[1]).toContain('第二次的心得')
    expect(listens[2]).toMatch(/2026\/10\/01\s10:00/)
    expect(listens[2]).toContain('張牧師')
    expect(listens[2]).toContain('第一次的心得')

    // The last listen has no notes, but earlier ones do: still listed under notes, and answerable
    await $$('.filter-btns button')[3].trigger('click')
    expect($$('.notes-record-title')).toHaveLength(1)
    expect($('.feedback-input-row').exists()).toBe(true)
    wrapper.unmount()
  })

  it('starts at the notes, not in the reply (a phone would cover them with its keyboard)', () => {
    const { wrapper } = open()
    expect(document.activeElement).toBe($('[role=dialog]').element)
    wrapper.unmount()
  })

  it('still shows the one note of a record older than listens', () => {
    const old = { ...record('c1', true, '舊的心得'), sessions: [] }
    const { wrapper } = open({ student: { ...student, records: [old] } })
    expect($('.notes-text-box').text()).toBe('舊的心得')
    expect($('.feedback-input-row').exists()).toBe(true)
    wrapper.unmount()
  })

  it('opens on every course when the student has written nothing yet', async () => {
    const quiet = { ...student, records: [record('c2', true), record('c3', false)] }
    const { wrapper } = open({ student: quiet })
    expect($$('.notes-record-title')).toHaveLength(2)

    // reopened for someone with notes: on the notes again
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true, student })
    expect($$('.notes-record-title')).toHaveLength(1)
    wrapper.unmount()
  })

  it("does not carry a draft reply over to another student's course", async () => {
    const { wrapper } = open()
    await $('.notes-feedback-area textarea').setValue('寫給小明的')
    await wrapper.setProps({ student: { ...student, username: 'other', realName: '小華' } })
    expect(($('.notes-feedback-area textarea').element as HTMLTextAreaElement).value).toBe('')
    wrapper.unmount()
  })

  it('marks the course until its notes are answered', async () => {
    const { wrapper } = open()
    expect($('.badge-awaiting').text()).toBe(t('teacher.studentList.awaitingReply', { n: 1 }))
    useCoursesStore().addFeedback('student', 'c1', 'teacher', '寫得很好')
    await wrapper.vm.$nextTick()
    expect($('.badge-awaiting').exists()).toBe(false)
    wrapper.unmount()
  })

  it('saves a reply to a note, lists it and clears the field', async () => {
    const { wrapper } = open()
    const auth = useAuthStore()
    auth.currentUser = { username: 'teacher', role: 'teacher', loginMethod: 'credentials' }
    auth.usersDb.teacher.realName = '王老師'
    const courses = useCoursesStore()
    const input = $('.notes-feedback-area textarea')
    const send = $('.notes-feedback-area .btn-primary')
    expect(input.attributes('aria-label')).toBe(
      t('teacher.notes.feedbackInputLabel', { course: '課程 c1' })
    )

    await send.trigger('click') // empty: nothing is saved
    expect(courses.getFeedback('student', 'c1')).toEqual([])

    await input.setValue('  寫得很好  ')
    await send.trigger('click')
    expect(courses.getFeedback('student', 'c1')).toMatchObject([
      { author: 'teacher', message: '寫得很好' }
    ])
    expect((input.element as HTMLTextAreaElement).value).toBe('')
    expect(toastTexts().at(-1)).toBe(t('teacher.notes.feedbackSaved'))

    // Enter doesn't send: an input method uses it to confirm what is being typed
    await input.setValue('繼續加油')
    await input.trigger('keydown', { key: 'Enter' })
    expect($$('.feedback-item')).toHaveLength(1)
    await send.trigger('click')
    const items = $$('.feedback-item').map((i) => i.text())
    expect(items).toHaveLength(2)
    expect(items[0]).toContain('王老師')
    expect(items[0]).toContain('寫得很好')
    expect(items[1]).toContain('繼續加油')
    wrapper.unmount()
  })

  it('shows replies, but no reply field, to viewers who cannot reply (parents)', async () => {
    const { wrapper } = open({ canSendFeedback: false })
    expect($('.notes-text-box').exists()).toBe(true)
    expect($('.notes-feedback-area').exists()).toBe(false)

    useCoursesStore().addFeedback('student', 'c1', 'teacher', '寫得很好')
    await wrapper.vm.$nextTick()
    expect($('.notes-feedback-area').text()).toContain('寫得很好')
    expect($('.notes-feedback-area textarea').exists()).toBe(false)
    wrapper.unmount()
  })

  it('closes from the close button and from Escape', async () => {
    const { wrapper } = open()
    await $('.notes-close-btn').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(wrapper.emitted('update:modelValue')).toEqual([[false], [false]])
    wrapper.unmount()
  })

  it('renders nothing without a student', () => {
    const { wrapper } = open({ student: null })
    expect($('[role="dialog"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('unsent replies', () => {
  const box = () => $('.notes-feedback-area textarea')
  const text = () => (box().element as HTMLTextAreaElement).value
  const other = { ...student, username: 'student2', realName: '小華' }
  const asTeacher = () => {
    useAuthStore().currentUser = {
      username: 'teacher',
      role: 'teacher',
      loginMethod: 'credentials'
    }
  }
  const openAsTeacher = () =>
    mountPrepared(TeacherNotesDialog, asTeacher, {
      props: { modelValue: true, student, totalCourses: 4, canSendFeedback: true },
      attachTo: document.body
    }).wrapper
  beforeEach(() => sessionStorage.clear())

  it('are there again after another student and after a reload, and say so', async () => {
    const wrapper = openAsTeacher()
    await box().setValue('寫到一半')
    expect($('.draft-note').exists()).toBe(false)

    await wrapper.setProps({ student: other })
    expect(text()).toBe('')
    expect($('.draft-note').exists()).toBe(false)
    await wrapper.setProps({ student })
    expect(text()).toBe('寫到一半')
    wrapper.unmount()

    const again = openAsTeacher()
    expect(text()).toBe('寫到一半')
    expect($('.draft-note').text()).toContain(t('teacher.notes.draftRestored'))
    again.unmount()
  })

  it('can be cleared, and are gone once sent', async () => {
    saveReplyDraft('teacher', 'student', 'c1', '不要了')
    let wrapper = openAsTeacher()
    await $('.draft-discard').trigger('click')
    expect(text()).toBe('')
    expect($('.draft-note').exists()).toBe(false)
    expect(replyDraftsOf('teacher', 'student')).toEqual({})
    wrapper.unmount()

    saveReplyDraft('teacher', 'student', 'c1', '繼續加油')
    wrapper = openAsTeacher()
    await $('.notes-feedback-area .btn-primary').trigger('click')
    expect($$('.feedback-item')).toHaveLength(1)
    expect(text()).toBe('')
    expect($('.draft-note').exists()).toBe(false)
    expect(replyDraftsOf('teacher', 'student')).toEqual({})
    wrapper.unmount()
  })

  it("belong to who wrote them, and leave the writer's other drafts alone", () => {
    saveReplyDraft('teacher', 'student', 'c1', '老師的')
    saveReplyDraft('teacher', 'student2', 'c1', '給小華的')
    saveEntryDraft('teacher', 'c1', { lecturer: '', listenedAt: '', notes: '心得' })
    saveReplyDraft('teacher', 'student', 'c1', '')
    expect(replyDraftsOf('teacher', 'student2')).toEqual({ c1: '給小華的' })
    expect(noteDraftsOf('teacher', 'c1').entry?.notes).toBe('心得')
    saveEntryDraft('teacher', 'c1', null)
    expect(replyDraftsOf('teacher', 'student2')).toEqual({ c1: '給小華的' })

    expect(replyDraftsOf('pastor', 'student2')).toEqual({})
    keepNoteDraftsOf('pastor') // someone else signed in
    expect(sessionStorage.getItem('superstart_note_drafts')).toBeNull()
  })
})
