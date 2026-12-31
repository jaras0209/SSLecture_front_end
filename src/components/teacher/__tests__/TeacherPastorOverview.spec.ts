import { flushPromises } from '@vue/test-utils'
import { resolveConfirm, useToastProvider } from '@/composables/useToast'
import { describe, it, expect } from 'vitest'
import TeacherPastorOverview from '@/components/teacher/TeacherPastorOverview.vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { mountWith, t } from '@/__tests__/helpers'

const OTHER = '主大明'

function mountAsPastor() {
  const result = mountWith(TeacherPastorOverview)
  const auth = useAuthStore()
  const church = auth.usersDb.pastor.church!
  auth.currentUser = { username: 'pastor', role: 'pastor', loginMethod: 'credentials', church }
  // One more of each role in this church, and one of each in another church
  // The demo student and teacher are male; s2 and t2 too, so any teacher can mentor
  auth.usersDb.s2 = { passwordHash: 'x', role: 'student', church, gender: 'male' }
  auth.usersDb.t2 = { passwordHash: 'x', role: 'teacher', church, gender: 'male' }
  auth.usersDb.p2 = { passwordHash: 'x', role: 'parent', church }
  auth.usersDb.sx = { passwordHash: 'x', role: 'student', church: OTHER }
  auth.usersDb.tx = { passwordHash: 'x', role: 'teacher', church: OTHER }
  auth.usersDb.px = { passwordHash: 'x', role: 'parent', church: OTHER }
  return { ...result, auth, church }
}

const rowUsers = (wrapper: ReturnType<typeof mountWith>['wrapper']) =>
  wrapper.findAll('.match-table tbody tr').map((tr) => tr.text())

describe('TeacherPastorOverview', () => {
  it("lists only the pastor's own church", async () => {
    const { wrapper } = mountAsPastor()
    await wrapper.vm.$nextTick()
    const [students, teachers] = wrapper.findAll('.stat-val').map((s) => s.text())
    expect(students).toBe('2') // student, s2
    expect(teachers).toBe('2') // teacher, t2

    const rows = rowUsers(wrapper)
    expect(rows.some((r) => r.includes('s2'))).toBe(true)
    expect(rows.some((r) => r.includes('sx'))).toBe(false)

    const firstRow = wrapper.findAll('.match-table tbody tr')[0]
    const [teacherSelect, parentSelect] = firstRow.findAll('select:not(.gender-select)')
    const options = (s: typeof teacherSelect) =>
      s.findAll('option').map((o) => o.attributes('value'))
    expect(options(teacherSelect)).toEqual(['', 'teacher', 't2'])
    // "student" is already bound to "parent" (on the parent account), so only p2 is left to add
    expect(firstRow.findAll('.parent-chip').map((c) => c.text())).toEqual([
      expect.stringContaining('parent')
    ])
    expect(options(parentSelect)).toEqual(['', 'p2'])
  })

  it('finds students on the pairing board by name; the totals stay', async () => {
    const { wrapper, auth } = mountAsPastor()
    auth.usersDb.s2.realName = '王小明'
    await wrapper.vm.$nextTick()
    await wrapper.find('#match-search').setValue('小明')
    expect(rowUsers(wrapper)).toHaveLength(1)
    expect(rowUsers(wrapper)[0]).toContain('王小明')
    expect(wrapper.find('.stat-val').text()).toBe('2')

    await wrapper.find('#match-search').setValue('nobody')
    expect(rowUsers(wrapper)).toEqual([t('teacher.pastor.noMatch')])
  })

  it('assigns a mentor teacher to a student', async () => {
    const { wrapper } = mountAsPastor()
    await wrapper.vm.$nextTick()
    const row = wrapper.findAll('.match-table tbody tr').find((tr) => tr.text().includes('s2'))!
    await row.findAll('select:not(.gender-select)')[0].setValue('t2')
    expect(useCoursesStore().getStudentCaretaker('s2', 'teacher')).toBe('t2')
    expect(useCoursesStore().getStudentsManagedByTeacher('t2')).toEqual(['s2'])
  })

  it('binds several parents to a student and unbinds them, on the parent accounts', async () => {
    const { wrapper, auth } = mountAsPastor()
    await wrapper.vm.$nextTick()
    const row = () =>
      wrapper.findAll('.match-table tbody tr').find((tr) => tr.text().includes('s2'))!
    const chips = () =>
      row()
        .findAll('.parent-chip')
        .map((c) => c.text().replace('×', '').trim())
    const addParent = (pa: string) => row().find('.parent-bindings select').setValue(pa)

    expect(chips()).toEqual([])
    await addParent('parent')
    await addParent('p2')
    expect(chips()).toEqual(['parent', 'p2'])
    expect(auth.parentsOf('s2')).toEqual(['parent', 'p2'])
    expect(auth.usersDb.p2.childUsernames).toEqual(['s2'])
    expect(row().find('.parent-bindings select').exists()).toBe(false) // nobody left to add

    // Asks first: the parent would lose sight of their child
    await row().findAll('.parent-chip-remove')[0].trigger('click')
    expect(useToastProvider().confirmState.value.message).toContain('s2')
    resolveConfirm(false)
    await flushPromises()
    expect(chips()).toEqual(['parent', 'p2'])
    await row().findAll('.parent-chip-remove')[0].trigger('click')
    resolveConfirm(true)
    await flushPromises()
    expect(chips()).toEqual(['p2'])
    expect(auth.usersDb.parent.childUsernames).not.toContain('s2')
    expect(auth.usersDb.parent.childUsernames).toContain('student') // other children untouched
  })

  it('sets the gender of students and teachers and counts who is still missing one', async () => {
    const { wrapper, auth } = mountAsPastor()
    for (const u of ['student', 's2', 'teacher', 't2']) auth.setGender(u, undefined)
    await wrapper.vm.$nextTick()
    const hint = () => wrapper.find('.gender-missing-hint')
    expect(hint().text()).toContain('4') // student, s2, teacher, t2 (not the other church)

    const studentRow = wrapper
      .findAll('.match-table tbody tr')
      .find((tr) => tr.text().includes('s2'))!
    await studentRow.find('.gender-select').setValue('female')
    expect(auth.usersDb.s2.gender).toBe('female')
    expect(hint().text()).toContain('3')

    const teacherTable = wrapper.find('.pastor-teacher-panel')
    const teacherSelects = teacherTable.findAll('.gender-select')
    expect(teacherSelects).toHaveLength(2)
    await teacherSelects[0].setValue('male')
    expect(auth.usersDb.teacher.gender).toBe('male')

    auth.setGender('student', 'male')
    auth.setGender('t2', 'female')
    await wrapper.vm.$nextTick()
    expect(hint().exists()).toBe(false)
    expect(auth.usersDb.sx.gender).toBeUndefined() // other church untouched
  })

  it('offers as mentors only teachers of the same gender', async () => {
    const { wrapper, auth } = mountAsPastor()
    auth.setGender('s2', 'female')
    auth.setGender('t2', 'female')
    await wrapper.vm.$nextTick()
    const mentorOptions = (student: string) =>
      wrapper
        .findAll('.match-table tbody tr')
        .find((tr) => tr.text().includes(student))!
        .find('select:not(.gender-select)')
        .findAll('option')
        .map((o) => o.attributes('value'))
    expect(mentorOptions('s2')).toEqual(['', 't2'])
    expect(mentorOptions('student')).toEqual(['', 'teacher'])

    auth.setGender('s2', undefined)
    await wrapper.vm.$nextTick()
    expect(mentorOptions('s2')).toEqual(['', '-']) // nobody until the gender is set
    expect(wrapper.text()).toContain(t('teacher.pastor.studentGenderFirst'))
    auth.setGender('s2', 'male')
    auth.setGender('teacher', 'female')
    await wrapper.vm.$nextTick()
    expect(mentorOptions('s2')).toEqual(['', '-'])
    expect(wrapper.text()).toContain(t('teacher.pastor.noMentorFits'))
  })

  it('flags mentor assignments the teacher can no longer act on', async () => {
    const { wrapper, auth } = mountAsPastor()
    useCoursesStore().assignStudentCaretaker('s2', 'teacher', 'teacher')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.match-table .mentor-mismatch').exists()).toBe(false)

    auth.setGender('s2', 'female') // now a different gender from their mentor
    await wrapper.vm.$nextTick()
    const row = wrapper.findAll('.match-table tbody tr').find((tr) => tr.text().includes('s2'))!
    const mentor = row.find('select:not(.gender-select)')
    expect(mentor.classes()).toContain('mentor-mismatch')
    expect((mentor.element as HTMLSelectElement).value).toBe('teacher') // still shown
    expect(wrapper.text()).toContain(t('gender.mismatch', { n: 1 }))
    const teacherTable = wrapper.find('.pastor-teacher-panel')
    expect(teacherTable.find('.badge.mentor-mismatch').text()).toContain('s2')

    await mentor.setValue('') // the pastor unassigns
    expect(wrapper.find('.mentor-mismatch').exists()).toBe(false)
  })

  it('says while the roster loads from the server, and offers to try again when it cannot', async () => {
    const { wrapper } = mountWith(TeacherPastorOverview, { props: { rosterState: 'loading' } })
    expect(wrapper.text()).toContain(t('teacher.roster.loading'))
    await wrapper.setProps({ rosterState: 'failed' })
    expect(wrapper.text()).toContain(t('teacher.roster.loadFailed'))
    await wrapper.find('.roster-notice button').trigger('click')
    expect(wrapper.emitted('reload-roster')).toHaveLength(1)
    await wrapper.setProps({ rosterState: 'ready' })
    expect(wrapper.find('.roster-notice').exists()).toBe(false)
  })

  it('shows how each teacher has been lately', async () => {
    const { wrapper, auth } = mountAsPastor()
    const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
    const row = (name: string) =>
      wrapper.findAll('.pastor-teacher-panel tbody tr').find((r) => r.text().includes(name))!
    auth.usersDb.teacher.lastLoginAt = daysAgo(20)
    await wrapper.vm.$nextTick()
    expect(row('teacher').find('.badge-quiet').text()).toBe(t('teacher.pastor.quietFor', { n: 20 }))
    expect(row('t2').find('.last-active').text()).toBe(t('teacher.pastor.neverUsed'))

    // still signed in from back then, and using the site
    auth.usersDb.teacher.lastActiveAt = daysAgo(1)
    await wrapper.vm.$nextTick()
    expect(row('teacher').find('.badge-quiet').exists()).toBe(false)
    expect(row('teacher').find('.last-active').text()).toBe(
      t('teacher.pastor.lastUsed', { when: '昨天' })
    )

    // notes of the students they look after that nobody has answered
    const courses = useCoursesStore()
    expect(row('t2').find('.badge-awaiting').exists()).toBe(false)
    courses.assignStudentCaretaker('s2', 'teacher', 't2')
    courses.addListenSession('s2', 'bible-01', {
      lecturer: '張牧師',
      listenedAt: '2026-01-01T10:00',
      notes: '很有收穫'
    })
    await wrapper.vm.$nextTick()
    expect(row('t2').find('.badge-awaiting').text()).toBe(
      t('teacher.studentList.awaitingReply', { n: 1 })
    )
    courses.addFeedback('s2', 'bible-01', 'pastor', '寫得很好')
    await wrapper.vm.$nextTick()
    expect(row('t2').find('.badge-awaiting').exists()).toBe(false)
  })
})
