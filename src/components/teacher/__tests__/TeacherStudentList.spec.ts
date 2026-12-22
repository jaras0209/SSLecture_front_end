import { describe, it, expect } from 'vitest'
import TeacherStudentList from '@/components/teacher/TeacherStudentList.vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { mountPrepared, t } from '@/__tests__/helpers'

/** Three students of one church; only the last one (小華) has written notes */
function mountList(role: 'teacher' | 'parent' = 'teacher') {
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
})
