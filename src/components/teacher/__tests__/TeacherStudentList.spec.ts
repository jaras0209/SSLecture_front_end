import { describe, it, expect } from 'vitest'
import TeacherStudentList from '@/components/teacher/TeacherStudentList.vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { mountPrepared, t, toastTexts } from '@/__tests__/helpers'

/** Three students of one church; only the last one (小華) has written notes */
function mountList(role: 'teacher' | 'parent' | 'pastor' = 'teacher') {
  const { wrapper } = mountPrepared(TeacherStudentList, () => {
    const auth = useAuthStore()
    const child = { role: 'student' as const, church: '愛與話語', gender: 'male' as const }
    auth.usersDb = {
      me: {
        role,
        church: '愛與話語',
        gender: 'male',
        childUsernames: role === 'parent' ? ['s3'] : undefined
      },
      s1: { ...child, realName: '小明', displayName: 'Sunny' },
      s2: { ...child, realName: '小美' },
      s3: { ...child, realName: '小華' }
    } as unknown as typeof auth.usersDb
    auth.currentUser = { username: 'me', role, church: '愛與話語', loginMethod: 'credentials' }
    const saved = useCoursesStore().addListenSession('s3', 'bible-01', {
      lecturer: '張牧師',
      listenedAt: '2026-01-01T10:00',
      notes: '很有收穫'
    })
    expect(saved.success).toBe(true)
  })
  const names = () => wrapper.findAll('.student-name').map((n) => n.text())
  return { wrapper, names }
}

describe('TeacherStudentList', () => {
  it('finds students by real name, nickname or username', async () => {
    const { wrapper, names } = mountList()
    await wrapper.findAll('.tab-btn')[1].trigger('click')
    const search = (text: string) => wrapper.find('.search-input').setValue(text)
    await search('小明')
    expect(names()).toEqual(['小明'])
    await search(' sunny ')
    expect(names()).toEqual(['小明'])
    await search('S2')
    expect(names()).toEqual(['小美'])
    await search('   ')
    expect(names()).toHaveLength(3)
  })

  it('lists students whose notes wait for a reply first, until they are answered', async () => {
    const { wrapper, names } = mountList()
    await wrapper.findAll('.tab-btn')[1].trigger('click')
    expect(names()).toEqual(['小華', '小明', '小美'])
    expect(wrapper.findAll('.badge-awaiting').map((b) => b.text())).toEqual([
      t('teacher.studentList.awaitingReply', { n: 1 })
    ])

    useCoursesStore().addFeedback('s3', 'bible-01', 'me', '寫得很好')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.badge-awaiting').exists()).toBe(false)
    expect(names()).toEqual(['小明', '小美', '小華'])
  })

  it('calls nothing unanswered until the replies have come from the server', async () => {
    const { wrapper } = mountList()
    await wrapper.findAll('.tab-btn')[1].trigger('click')
    expect(wrapper.find('.badge-awaiting').exists()).toBe(true)
    useCoursesStore().feedbackOverviewReady = false
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.badge-awaiting').exists()).toBe(false)
  })

  it('says nothing about replies to parents, who cannot reply', () => {
    const { wrapper, names } = mountList('parent')
    expect(names()).toEqual(['小華'])
    expect(wrapper.find('.badge-awaiting').exists()).toBe(false)
  })

  it('narrows the list to who needs something, with how many that is', async () => {
    const { wrapper, names } = mountList()
    const buttons = () => wrapper.findAll('.status-filter-btn').map((b) => b.text())
    const press = (label: string) =>
      wrapper
        .findAll('.status-filter-btn')
        .find((b) => b.text().startsWith(t(`teacher.studentList.${label}`)))!
        .trigger('click')
    useCoursesStore().assignStudentCaretaker('s1', 'teacher', 'me')
    await wrapper.vm.$nextTick()
    // in "my students" everyone has a mentor
    expect(buttons().some((b) => b.startsWith(t('teacher.studentList.filterUnassigned')))).toBe(
      false
    )

    await wrapper.findAll('.tab-btn')[1].trigger('click')
    expect(buttons()).toEqual([
      `${t('teacher.studentList.filterAll')} 3`,
      `${t('teacher.studentList.filterAwaiting')} 1`,
      `${t('teacher.studentList.filterQuiet')} 0`,
      `${t('teacher.studentList.filterUnassigned')} 2`,
      `${t('teacher.studentList.filterNotStarted')} 2`
    ])
    await press('filterAwaiting')
    expect(names()).toEqual(['小華'])
    await press('filterNotStarted')
    expect(names()).toEqual(['小明', '小美'])
    await press('filterUnassigned')
    expect(names()).toEqual(['小華', '小美'])
    expect(wrapper.find('.status-filter-btn.active').attributes('aria-pressed')).toBe('true')

    // together with the search; nobody left says so
    await wrapper.find('.search-input').setValue('小明')
    expect(wrapper.find('.empty-row').text()).toBe(t('teacher.studentList.noMatch'))
    await wrapper.find('.search-input').setValue('')

    // a filter the other tab doesn't have is dropped
    await wrapper.findAll('.tab-btn')[0].trigger('click')
    expect(names()).toEqual(['小明'])
  })

  it('does not say "0 to answer" before the replies are here, and has no filters for parents', async () => {
    const { wrapper } = mountList()
    await wrapper.findAll('.tab-btn')[1].trigger('click')
    useCoursesStore().feedbackOverviewReady = false
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.status-filter-btn')).toHaveLength(4)
    expect(mountList('parent').wrapper.find('.status-filter-btn').exists()).toBe(false)
  })

  it('lets a pastor assign the mentors, keeping those just assigned in view', async () => {
    const { wrapper, names } = mountList('pastor')
    const auth = useAuthStore()
    const courses = useCoursesStore()
    const teacher = { passwordHash: '', role: 'teacher' as const, church: '愛與話語' }
    auth.usersDb.amy = { ...teacher, gender: 'male', realName: '李老師', displayName: 'Amy' }
    auth.usersDb.eve = { ...teacher, gender: 'female', realName: '陳老師' }
    auth.usersDb.none = { ...teacher, gender: 'male', church: '' }
    await wrapper.vm.$nextTick()
    expect(wrapper.find('thead').text()).toContain(t('teacher.pastor.colTeacher'))
    const mentor = (name: string) =>
      wrapper
        .findAll('tbody tr')
        .find((tr) => tr.text().includes(name))!
        .find<HTMLSelectElement>('select')
    expect(mentor('小明').attributes('aria-label')).toContain('小明')
    // of their church and gender only
    expect(
      mentor('小明')
        .findAll('option')
        .map((o) => o.text())
    ).toEqual([t('teacher.pastor.noAssigned'), '李老師「Amy」'])

    const unassigned = () => wrapper.findAll('.student-filters button')[3]
    await unassigned().trigger('click')
    expect(names()).toHaveLength(3)
    await mentor('小明').setValue('amy')
    expect(courses.getStudentCaretaker('s1', 'teacher')).toBe('amy')
    expect(toastTexts()).toContain(
      t('teacher.pastor.mentorSet', { student: '小明', mentor: '李老師' })
    )
    // counted as assigned, but still there to change
    expect(unassigned().text()).toContain('2')
    expect(names()).toHaveLength(3)
    await mentor('小明').setValue('')
    expect(courses.getStudentCaretaker('s1', 'teacher')).toBe('')
    expect(toastTexts()).toContain(t('teacher.pastor.mentorRemoved', { student: '小明' }))
    await mentor('小明').setValue('amy')

    // chosen again: only those still without a mentor
    await wrapper.findAll('.student-filters button')[0].trigger('click')
    await unassigned().trigger('click')
    expect(names()).toHaveLength(2)
    expect(names()).not.toContain('小明')
  })

  it('shows by name who mentors each student', async () => {
    for (const role of ['pastor', 'teacher'] as const) {
      const { wrapper } = mountList(role)
      const auth = useAuthStore()
      const courses = useCoursesStore()
      auth.usersDb.amy = {
        passwordHash: '',
        role: 'teacher',
        church: '愛與話語',
        realName: '李老師'
      }
      courses.assignStudentCaretaker('s1', 'teacher', 'amy')
      if (role === 'teacher') {
        courses.assignStudentCaretaker('s3', 'teacher', 'me')
        await wrapper.findAll('.tab-btn')[1].trigger('click')
      }
      await wrapper.vm.$nextTick()
      const row = (name: string) =>
        wrapper.findAll('tbody tr').find((tr) => tr.text().includes(name))!
      const status = (name: string) => row(name).find('.badge-status').text()
      if (role === 'teacher') {
        expect(status('小明')).toBe(t('teacher.studentList.managedBy', { name: '李老師' }))
        expect(status('小美')).toBe(t('teacher.studentList.noManager'))
        expect(status('小華')).toBe(t('teacher.studentList.youManage'))
        expect(row('小明').find('select').exists()).toBe(false)
        continue
      }
      // for a pastor the select shows the mentor
      expect(row('小明').find('select').element.value).toBe('amy')
      expect(row('小美').find('select').element.value).toBe('')
      expect(wrapper.find('.badge-status').exists()).toBe(false)

      // and a pastor of the student's own is named above it
      auth.usersDb.paul = {
        passwordHash: '',
        role: 'pastor',
        church: '愛與話語',
        realName: '陳牧師'
      }
      courses.assignStudentCaretaker('s1', 'pastor', 'paul')
      courses.assignStudentCaretaker('s2', 'pastor', 'me')
      await wrapper.vm.$nextTick()
      expect(status('小明')).toBe(t('teacher.studentList.pastoredBy', { name: '陳牧師' }))
      expect(status('小美')).toBe(t('teacher.studentList.youPastor'))
    }
  })

  it('shows a long list in steps, and searches all of it', async () => {
    const { wrapper, names } = mountList('pastor')
    const auth = useAuthStore()
    for (let i = 1; i <= 65; i++) {
      auth.usersDb[`k${i}`] = { passwordHash: '', role: 'student', church: '愛與話語' }
    }
    await wrapper.vm.$nextTick()
    const more = () => wrapper.find('.show-more button')
    expect(names()).toHaveLength(30)
    expect(wrapper.find('.show-more').text()).toContain(
      t('common.shownOf', { shown: 30, total: 68 })
    )
    await more().trigger('click')
    expect(names()).toHaveLength(60)
    // someone new arriving (a refresh) keeps what was opened
    auth.usersDb.k66 = { passwordHash: '', role: 'student', church: '愛與話語' }
    await wrapper.vm.$nextTick()
    expect(names()).toHaveLength(60)
    await more().trigger('click')
    expect(names()).toHaveLength(69)
    expect(more().exists()).toBe(false)

    await wrapper.find('.search-input').setValue('k65')
    expect(names()).toEqual(['k65'])
    expect(wrapper.find('.show-more').exists()).toBe(false)
    await wrapper.find('.search-input').setValue('')
    expect(names()).toHaveLength(30)
  })

  describe('students not heard of for a while', () => {
    const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
    /** s1 was last heard of 20 days ago, s2 40 days ago; s3 today, s4 never */
    async function mountQuiet(role: 'teacher' | 'parent' = 'teacher') {
      const result = mountList(role)
      const courses = useCoursesStore()
      const auth = useAuthStore()
      auth.usersDb.s4 = { ...auth.usersDb.s1, realName: '小新' }
      for (const [who, days] of [
        ['s1', 20],
        ['s2', 40]
      ] as const) {
        courses.addListenSession(who, 'bible-01', {
          lecturer: '張牧師',
          listenedAt: '2026-01-01T10:00',
          notes: ''
        })
        courses.progressDb[who]['bible-01'].lastUpdated = daysAgo(days)
      }
      if (role === 'teacher') await result.wrapper.findAll('.tab-btn')[1].trigger('click')
      return result
    }
    const filterButton = (wrapper: ReturnType<typeof mountList>['wrapper']) =>
      wrapper
        .findAll('.student-filters button')
        .find((b) => b.text().includes(t('teacher.studentList.filterQuiet')))!

    it('are marked, and can be listed with the longest first', async () => {
      const { wrapper, names } = await mountQuiet()
      const row = (name: string) =>
        wrapper.findAll('tbody tr').find((r) => r.text().includes(name))!
      expect(row('小明').find('.badge-quiet').text()).toBe(
        t('teacher.studentList.quietFor', { n: 20 })
      )
      expect(row('小華').find('.badge-quiet').exists()).toBe(false)
      expect(row('小華').find('.last-active').text()).toContain('今天')
      // not started, and an older account: nothing to count from
      expect(row('小新').find('.badge-quiet').exists()).toBe(false)
      expect(row('小新').find('.last-active').exists()).toBe(false)

      expect(filterButton(wrapper).text()).toContain('2')
      await filterButton(wrapper).trigger('click')
      expect(names()).toEqual(['小美', '小明'])
    })

    it('are no longer marked once they record a lecture', async () => {
      const { wrapper, names } = await mountQuiet()
      await filterButton(wrapper).trigger('click')
      useCoursesStore().addListenSession('s2', 'bible-02', {
        lecturer: '張牧師',
        listenedAt: '2026-01-02T10:00',
        notes: ''
      })
      await wrapper.vm.$nextTick()
      expect(names()).toEqual(['小明'])
    })

    it('are not marked while they come to booked lectures, whoever booked those', async () => {
      const { wrapper, names } = await mountQuiet()
      await filterButton(wrapper).trigger('click')
      // the server says when they last came: this teacher does not see another's bookings
      useAuthStore().usersDb.s2.lastAttendedAt = daysAgo(3)
      await wrapper.vm.$nextTick()
      expect(names()).toEqual(['小明'])

      // too long ago as well: counted from then
      useAuthStore().usersDb.s2.lastAttendedAt = daysAgo(16)
      await wrapper.vm.$nextTick()
      expect(names()).toEqual(['小明', '小美'])
      expect(wrapper.findAll('.badge-quiet')[1].text()).toBe(
        t('teacher.studentList.quietFor', { n: 16 })
      )
    })

    it('include who registered a while ago and has not started', async () => {
      const { wrapper, names } = await mountQuiet()
      useAuthStore().usersDb.s4.createdAt = daysAgo(30)
      await wrapper.vm.$nextTick()
      await filterButton(wrapper).trigger('click')
      expect(names()).toEqual(['小美', '小新', '小明'])
      expect(wrapper.findAll('.badge-quiet')[1].text()).toBe(
        t('teacher.studentList.quietNew', { n: 30 })
      )
    })

    it('are not pointed out to parents', async () => {
      const { wrapper } = await mountQuiet('parent')
      useCoursesStore().progressDb.s3['bible-01'].lastUpdated = daysAgo(50)
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.badge-quiet').exists()).toBe(false)
    })
  })
})
