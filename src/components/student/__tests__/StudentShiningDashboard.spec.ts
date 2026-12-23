import { describe, it, expect, afterEach, vi } from 'vitest'
import StudentShiningDashboard from '@/components/student/StudentShiningDashboard.vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { mountPrepared, t } from '@/__tests__/helpers'

const CHURCH = '愛與話語'

/** Sign in as the demo student, run `seed`, then mount the Shining page */
function mountShining(seed: () => void = () => {}) {
  return mountPrepared(
    StudentShiningDashboard,
    () => {
      useAuthStore().currentUser = {
        username: 'student',
        role: 'student',
        loginMethod: 'credentials',
        church: CHURCH
      }
      seed()
    },
    { attachTo: document.body }
  )
}

type Wrapper = ReturnType<typeof mountShining>['wrapper']

const project = () => useCoursesStore().getShiningProject('student')
/** The checkboxes of one section of a stage, by its title (the titles are those of the paper form) */
const boxes = (wrapper: Wrapper, stage: 1 | 2, section: string) =>
  wrapper
    .findAll('.shining-stage')
    [stage - 1].findAll('.checklist-card')
    .find((card) => card.find('.shining-card-title').text() === section)!
    .findAll<HTMLInputElement>('input[type="checkbox"]')
const value = (wrapper: Wrapper, id: string) =>
  wrapper.find<HTMLInputElement>(`#${id}`).element.value

describe('StudentShiningDashboard', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('fills the form with what was saved', () => {
    const { wrapper } = mountShining(() => {
      useCoursesStore().updateShiningBasicInfo('student', {
        name: '小明',
        birthday: '2012-05-01',
        church: CHURCH,
        schoolGrade: '國一'
      })
    })
    expect(value(wrapper, 'shining-name')).toBe('小明')
    expect(value(wrapper, 'shining-birthday')).toBe('2012-05-01')
    expect(value(wrapper, 'shining-school')).toBe('國一')
  })

  it('saves the basic info and says so for a moment', async () => {
    vi.useFakeTimers()
    const { wrapper } = mountShining()
    await wrapper.find('#shining-name').setValue('小明')
    await wrapper.find('#shining-school').setValue('國一')
    await wrapper.find('.shining-card-basic .btn-secondary').trigger('click')
    expect(project()).toMatchObject({ name: '小明', schoolGrade: '國一' })
    expect(wrapper.find('.save-alert-msg').text()).toBe(t('student.shining.saveMsgSuccess'))

    vi.advanceTimersByTime(3000)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.save-alert-msg').exists()).toBe(false)
  })

  it('keeps unsaved input while items are ticked', async () => {
    const { wrapper } = mountShining()
    await wrapper.find('#shining-name').setValue('還沒存')
    await boxes(wrapper, 1, '信仰指標')[0].setValue(true)
    expect(value(wrapper, 'shining-name')).toBe('還沒存')
  })

  it('ticks and unticks checklist items', async () => {
    const { wrapper } = mountShining()
    await boxes(wrapper, 1, '信仰指標')[1].setValue(true)
    await boxes(wrapper, 1, '聖經人物')[4].setValue(true)
    await boxes(wrapper, 2, '進階挑戰')[3].setValue(true)
    expect(project().faithPhase1).toMatchObject({ prayer: true, personDavid: true })
    expect(project().advancedChallenges.witness).toBe(true)
    expect(boxes(wrapper, 1, '信仰指標')[1].element.checked).toBe(true)

    await boxes(wrapper, 1, '信仰指標')[1].setValue(false)
    expect(project().faithPhase1.prayer).toBe(false)
  })

  it('lists the two stages as on the paper form', () => {
    const { wrapper } = mountShining()
    const stages = wrapper.findAll('.shining-stage').map((stage) => ({
      name: stage.find('.shining-stage-title').text(),
      sections: Object.fromEntries(
        stage
          .findAll('.checklist-card')
          .map((card) => [
            card.find('.shining-card-title').text(),
            card.findAll('.check-item-row').length
          ])
      )
    }))
    expect(stages).toEqual([
      { name: '第一階段', sections: { 信仰指標: 5, 讀經目標: 6, 聖經人物: 10, 基本信仰: 4 } },
      {
        name: '第二階段',
        sections: { 信仰指標: 5, 讀經目標: 2, 傳道目標: 1, 信仰教育: 2, 進階教育: 1, 進階挑戰: 4 }
      }
    ])
    expect(wrapper.findAll('.shining-group-title').map((h) => h.text())).toEqual([
      '閱讀老師的書',
      '傳道'
    ])
    // Signed by the pastor and SS Central
    expect(wrapper.findAll('.sig-title-p').map((s) => s.text())).toEqual(['牧者', 'SS中央'])
  })

  it("won't save a birthday after today, and says why", async () => {
    const { wrapper } = mountShining(() => {})
    const birthday = wrapper.find('#shining-birthday')
    expect(birthday.attributes('min')).toBe('1900-01-01')
    expect(birthday.attributes('max')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    await wrapper.find('#shining-name').setValue('小明')
    await birthday.setValue('2099-01-01')
    await wrapper.find('.text-right .btn-secondary').trigger('click')
    expect(wrapper.find('[role="alert"]').text()).toBe(t('stores.courses.birthdayFuture'))
    expect(useCoursesStore().getShiningProject('student').name).toBe('') // nothing saved

    await birthday.setValue('2012-05-04')
    await wrapper.find('.text-right .btn-secondary').trigger('click')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(useCoursesStore().getShiningProject('student')).toMatchObject({
      name: '小明',
      birthday: '2012-05-04'
    })
  })

  it('counts the courses heard, and leaves "all 30" to be ticked by hand until then', async () => {
    const { wrapper } = mountShining(() => {
      const courses = useCoursesStore()
      courses.addListenSession('student', courses.courses[0].id, {
        lecturer: '張牧師',
        listenedAt: '2026-03-01T19:30',
        notes: ''
      })
    })
    const all30 = boxes(wrapper, 2, '信仰指標')[0]
    expect(wrapper.find('.progress-sub').text()).toBe(
      t('student.shining.phase2ProgressSub', { count: 1 })
    )
    expect(all30.element.checked).toBe(false)
    expect(all30.element.disabled).toBe(false)
  })

  it('ticks "all 30" by itself once every course is done, and keeps it ticked', async () => {
    const { wrapper } = mountShining(() => {
      const courses = useCoursesStore()
      courses.courses.forEach((c) =>
        courses.addListenSession('student', c.id, {
          lecturer: '張牧師',
          listenedAt: '2026-03-01T19:30',
          notes: ''
        })
      )
    })
    const all30 = boxes(wrapper, 2, '信仰指標')[0]
    expect(all30.element.checked).toBe(true)
    expect(all30.element.disabled).toBe(true) // can't be unticked: the progress says it's done
  })

  it('shows the lectures recorded for each theme', () => {
    const { wrapper } = mountShining(() => {
      const courses = useCoursesStore()
      const [theme] = courses.getThemesByChurch('character', CHURCH)
      courses.updateShiningLecture('student', 'character', theme, '王講師', '2026-02-01')
    })
    const first = wrapper.findAll('.shining-lecture-table')[0].find('tbody tr')
    expect(first.text()).toContain('王講師')
    expect(first.text()).toContain('2026-02-01')
  })

  it('says a theme with nothing recorded is waiting for the teacher once, not per column', () => {
    const { wrapper } = mountShining(() => {
      const courses = useCoursesStore()
      const [, second] = courses.getThemesByChurch('character', CHURCH)
      courses.updateShiningLecture('student', 'character', second, '王講師', '')
    })
    const [empty, partly] = wrapper.findAll('.shining-lecture-table')[0].findAll('tbody tr')
    const waiting = empty.findAll('td')[1]
    expect(waiting.attributes('colspan')).toBe('2')
    expect(waiting.text()).toBe(t('student.shining.pendingTeacher'))
    // A lecturer without a date: the lecturer, and a dash for the date
    expect(partly.findAll('td').map((td) => td.text())).toEqual([expect.any(String), '王講師', '—'])
  })

  it('tells the student that ticks are saved without a button', () => {
    const { wrapper } = mountShining()
    expect(wrapper.find('.shining-dashboard-body').text()).toContain(
      t('student.shining.autoSaveHint')
    )
  })

  it('prints the sheet', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print) // happy-dom has no window.print
    const { wrapper } = mountShining()
    await wrapper.find('.shining-toolbar .btn-primary').trigger('click')
    expect(print).toHaveBeenCalledOnce()
  })
})
