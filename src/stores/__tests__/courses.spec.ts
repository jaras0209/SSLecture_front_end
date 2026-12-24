import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { nextTick } from 'vue'
import { t } from '@/__tests__/helpers'

// ── Helpers ──────────────────────────────────────────────────────────────────

function seedLocalStorage(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
}

// ── Tests ─────────────────────────────────────────────────────────────────────

/** A listen session that passes the rules, for tests that don't care what it says */
const LISTEN = { lecturer: '張牧師', listenedAt: '2026-10-01T10:00', notes: '' }

describe('useCoursesStore', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('lecturer titles', () => {
    it('stores them as codes', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.lecturers.map((l) => l.title)).toEqual(['pastor', 'preacher', 'counselor'])
      store.addLecturer('新講師', '師母', [], '愛與話語')
      expect(store.lecturers.at(-1)?.title).toBe('pastor_wife')
    })

    it('turns the Chinese titles of saved lecturers into codes', async () => {
      seedLocalStorage('superstart_lecturers_db', [
        { id: 'a', name: '甲', title: '牧師', courseIds: [], church: '愛與話語' },
        { id: 'b', name: '乙', title: '執事', courseIds: [], church: '愛與話語' }
      ])
      const { useCoursesStore } = await import('@/stores/courses')
      expect(useCoursesStore().lecturers.map((l) => l.title)).toEqual(['pastor', '執事'])
    })
  })

  // ── courses list ──────────────────────────────────────────────────────────

  describe('courses list', () => {
    it('initializes 30 courses', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.courses).toHaveLength(30)
    })

    it('assigns unique ids to all courses', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const ids = store.courses.map((c) => c.id)
      const uniqueIds = new Set(ids)
      expect(uniqueIds.size).toBe(ids.length)
    })
  })

  // ── studentTeacherDb migration ────────────────────────────────────────────

  describe('studentTeacherDb — old-format migration', () => {
    it('migrates string value to { teacher: string } format', async () => {
      // Seed OLD format: { "student1": "teacher1" }
      seedLocalStorage('superstart_student_teacher_db', {
        student1: 'teacher_alice',
        student2: 'teacher_bob'
      })

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.studentTeacherDb['student1']).toEqual({ teacher: 'teacher_alice' })
      expect(store.studentTeacherDb['student2']).toEqual({ teacher: 'teacher_bob' })
    })

    it('keeps new-format object values unchanged', async () => {
      // Seed NEW format
      seedLocalStorage('superstart_student_teacher_db', {
        student1: { teacher: 'teacher_alice', pastor: 'pastor_bob' }
      })

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.studentTeacherDb['student1']).toEqual({
        teacher: 'teacher_alice',
        pastor: 'pastor_bob'
      })
    })

    it('handles corrupted JSON gracefully (returns empty object)', async () => {
      localStorage.setItem('superstart_student_teacher_db', 'not-json{{')

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.studentTeacherDb).toEqual({})
    })
  })

  // ── characterThemesDb migration ───────────────────────────────────────────

  describe('characterThemesDb — old-array migration', () => {
    it('migrates old array format to { 愛與話語: [...] }', async () => {
      // OLD format was just an array, not an object
      seedLocalStorage('superstart_character_themes_db', ['品格力 - 自律', '品格力 - 勇氣'])

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.characterThemesDb['愛與話語']).toEqual(['品格力 - 自律', '品格力 - 勇氣'])
    })

    it('keeps new-format object unchanged', async () => {
      seedLocalStorage('superstart_character_themes_db', {
        愛與話語: ['品格力 - 正直'],
        主大明: ['誠實']
      })

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.characterThemesDb['主大明']).toEqual(['誠實'])
    })
  })

  // ── comingOfAgeThemesDb migration ─────────────────────────────────────────

  describe('comingOfAgeThemesDb — old-array migration', () => {
    it('migrates old array format', async () => {
      seedLocalStorage('superstart_coming_of_age_themes_db', ['台灣攝理歷史', '情感教育'])

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.comingOfAgeThemesDb['愛與話語']).toEqual(['台灣攝理歷史', '情感教育'])
    })
  })

  // ── lecturers defaults ─────────────────────────────────────────────────────

  describe('lecturers', () => {
    it('loads default lecturers when localStorage is empty', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.lecturers.length).toBeGreaterThanOrEqual(3)
    })

    it('restores persisted lecturers from localStorage', async () => {
      seedLocalStorage('superstart_lecturers_db', [
        { id: 'custom1', name: '自訂講師', title: '傳道', courseIds: [], church: '愛與話語' }
      ])

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.lecturers[0].name).toBe('自訂講師')
    })

    it('migrates lecturers missing church field', async () => {
      seedLocalStorage('superstart_lecturers_db', [
        { id: 'l_old', name: '舊講師', title: '牧師', courseIds: [] } // no church
      ])

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.lecturers[0].church).toBe('愛與話語')
    })

    it('gives every course one default lecturer, by the ids the courses have', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.lecturers.flatMap((l) => l.courseIds)).toEqual(store.courses.map((c) => c.id))
      // saved progress is keyed by these ids: they must not change
      expect(store.courses.map((c) => c.id).slice(14, 16)).toEqual(['bible-15', 'lecture-16'])
      expect(store.courses.at(-1)?.id).toBe('lecture-30')
    })

    it("moves saved lecturers' lecture-01..15 to lecture-16..30, and saves that", async () => {
      seedLocalStorage('superstart_lecturers_db', [
        {
          id: 'l2',
          name: '陳傳道',
          title: 'preacher',
          // lecture-16 was added by hand: the same course as the old lecture-01
          courseIds: ['bible-15', 'lecture-01', 'lecture-05', 'lecture-16', 'lecture-30'],
          church: '愛與話語'
        },
        {
          id: 'l3',
          name: '林輔導',
          title: 'counselor',
          courseIds: ['lecture-06', 'lecture-15'],
          church: '愛與話語'
        }
      ])
      const moved = [
        ['bible-15', 'lecture-16', 'lecture-20', 'lecture-30'],
        ['lecture-21', 'lecture-30']
      ]

      const { useCoursesStore } = await import('@/stores/courses')
      expect(useCoursesStore().lecturers.map((l) => l.courseIds)).toEqual(moved)
      const saved = () =>
        JSON.parse(localStorage.getItem('superstart_lecturers_db')!) as { courseIds: string[] }[]
      expect(saved().map((l) => l.courseIds)).toEqual(moved)

      // The next load finds nothing left to move
      setActivePinia(createPinia())
      expect(useCoursesStore().lecturers.map((l) => l.courseIds)).toEqual(moved)
      expect(saved().map((l) => l.courseIds)).toEqual(moved)
    })

    it('leaves saved progress on the lecture courses as it is', async () => {
      const progress = {
        student: {
          'lecture-16': {
            courseId: 'lecture-16',
            completed: true,
            notes: '',
            lastUpdated: '2026-10-01T02:00:00.000Z',
            sessions: []
          }
        }
      }
      seedLocalStorage('superstart_progress_db', progress)
      seedLocalStorage('superstart_lecturers_db', [
        {
          id: 'l2',
          name: '陳傳道',
          title: 'preacher',
          courseIds: ['lecture-01'],
          church: '愛與話語'
        }
      ])
      const { useCoursesStore } = await import('@/stores/courses')
      expect(useCoursesStore().progressDb).toEqual(progress)
    })
  })

  // ── progressDb ────────────────────────────────────────────────────────────

  describe('progressDb', () => {
    it('starts empty when no data in localStorage', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.progressDb).toEqual({})
    })

    it('restores persisted progress', async () => {
      seedLocalStorage('superstart_progress_db', {
        student: {
          'bible-01': {
            courseId: 'bible-01',
            completed: true,
            notes: '',
            lastUpdated: '2025-01-01',
            sessions: []
          }
        }
      })

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.progressDb['student']['bible-01'].completed).toBe(true)
    })

    it('returns empty object when localStorage is corrupted', async () => {
      localStorage.setItem('superstart_progress_db', '}{bad json')

      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.progressDb).toEqual({})
      expect(console.warn).toHaveBeenCalled()
    })
  })

  // ── lecturer statistics ───────────────────────────────────────────────────

  describe('lecturer statistics', () => {
    const usersDb = {
      student: { role: 'student', church: '愛與話語' },
      other: { role: 'student', church: '其他教會' }
    }

    it('counts lecturers recorded on listen sessions', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.addListenSession('student', 'bible-01', {
        lecturer: '張牧師',
        listenedAt: '2026-10-01T10:00',
        notes: ''
      })
      store.addListenSession('student', 'bible-01', {
        lecturer: ' 張牧師 ',
        listenedAt: '2026-10-08T10:00',
        notes: ''
      })
      store.addListenSession('student', 'bible-02', {
        lecturer: '陳傳道',
        listenedAt: '2026-10-15T10:00',
        notes: ''
      })
      store.addListenSession('student', 'bible-03', {
        lecturer: '',
        listenedAt: '2026-10-22T10:00',
        notes: ''
      })
      store.addListenSession('other', 'bible-01', {
        lecturer: '張牧師',
        listenedAt: '2026-10-01T10:00',
        notes: ''
      })

      expect(store.getActualTeachingCourseCounts(usersDb, '張牧師', '愛與話語')).toBe(2)
      expect(store.getLecturerStatsForChurch(usersDb, '愛與話語')).toEqual([
        { lecturerName: '張牧師', sessionCount: 2 },
        { lecturerName: '陳傳道', sessionCount: 1 }
      ])
    })

    it('falls back to the legacy record.lecturer field for unmigrated records', async () => {
      seedLocalStorage('superstart_progress_db', {
        student: {
          'bible-01': {
            courseId: 'bible-01',
            completed: true,
            notes: '',
            lastUpdated: '',
            lecturer: '張牧師'
          }
        }
      })
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()

      expect(store.getActualTeachingCourseCounts(usersDb, '張牧師', '愛與話語')).toBe(1)
      expect(store.getLecturerStatsForChurch(usersDb, '愛與話語')).toEqual([
        { lecturerName: '張牧師', sessionCount: 1 }
      ])
    })
  })

  // ── read functions are pure ───────────────────────────────────────────────

  describe('read functions do not write', () => {
    it('getShiningProject() returns a blank template without storing it', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const proj = store.getShiningProject('student')
      expect(proj.name).toBe('')
      expect(proj.faithPhase2.courses30).toBe(false)
      expect(store.shiningProjectDb).toEqual({})
    })

    it('getShiningProject() returns the same stored object on every call', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.updateShiningChecklist('student', 'faithPhase1', 'worship', true)
      expect(store.getShiningProject('student')).toBe(store.getShiningProject('student'))
      expect(store.getShiningProject('student').faithPhase1.worship).toBe(true)
    })

    it('getShiningProject() does not store courses30 even when all courses are done', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.updateShiningChecklist('student', 'faithPhase1', 'worship', true)
      store.courses.forEach((c) =>
        store.addListenSession('student', c.id, {
          lecturer: '張牧師',
          listenedAt: '2026-10-01T10:00',
          notes: ''
        })
      )
      expect(store.getShiningProject('student').faithPhase2.courses30).toBe(false)
      expect(store.isShiningChecked('student', 'faithPhase2', 'courses30')).toBe(true)
    })

    it('getStudentProgress() returns a blank record without storing it', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.getStudentProgress('student', 'bible-01').completed).toBe(false)
      expect(store.progressDb).toEqual({})
    })
  })

  // ── course completion ─────────────────────────────────────────────────────

  describe('course completion', () => {
    it('counts only completed courses that exist in the catalog', async () => {
      seedLocalStorage('superstart_progress_db', {
        student: {
          'bible-01': {
            courseId: 'bible-01',
            completed: true,
            notes: '',
            lastUpdated: '',
            sessions: []
          },
          'bible-02': {
            courseId: 'bible-02',
            completed: false,
            notes: '',
            lastUpdated: '',
            sessions: []
          },
          'removed-course': {
            courseId: 'removed-course',
            completed: true,
            notes: '',
            lastUpdated: '',
            sessions: []
          }
        }
      })
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.getCompletedCourseCount('student')).toBe(1)
      expect(store.hasCompletedAllCourses('student')).toBe(false)
    })

    it('auto-checks courses30 only after every catalog course is completed', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const [last, ...rest] = store.courses
      rest.forEach((c) =>
        store.addListenSession('student', c.id, {
          lecturer: '張牧師',
          listenedAt: '2026-10-01T10:00',
          notes: ''
        })
      )
      expect(store.isShiningChecked('student', 'faithPhase2', 'courses30')).toBe(false)
      store.addListenSession('student', last.id, {
        lecturer: '張牧師',
        listenedAt: '2026-10-01T10:00',
        notes: ''
      })
      expect(store.isShiningChecked('student', 'faithPhase2', 'courses30')).toBe(true)
    })

    it('still honours a manually stored courses30 check', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.updateShiningChecklist('student', 'faithPhase2', 'courses30', true)
      expect(store.isShiningChecked('student', 'faithPhase2', 'courses30')).toBe(true)
    })
  })

  // ── legacy data migration on load ─────────────────────────────────────────

  describe('legacy data migration on load', () => {
    const originalTz = process.env.TZ

    beforeEach(() => {
      process.env.TZ = 'Asia/Taipei'
    })

    afterEach(() => {
      process.env.TZ = originalTz
    })

    it('adds sessions to old records and converts zh-TW dates to ISO, then persists', async () => {
      seedLocalStorage('superstart_progress_db', {
        student: {
          'bible-01': {
            courseId: 'bible-01',
            completed: true,
            notes: '心得',
            lastUpdated: '2026/9/5 14:30:00',
            lecturer: '張牧師'
          }
        }
      })
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const record = store.progressDb['student']['bible-01']

      expect(record.lastUpdated).toBe('2026-09-05T06:30:00.000Z')
      expect(record.sessions).toHaveLength(1)
      expect(record.sessions[0]).toMatchObject({
        lecturer: '張牧師',
        listenedAt: '2026-09-05T14:30', // datetime-local format, local time
        notes: '心得',
        createdAt: '2026-09-05T06:30:00.000Z'
      })
      const persisted = JSON.parse(localStorage.getItem('superstart_progress_db') || '{}')
      expect(persisted.student['bible-01'].lastUpdated).toBe('2026-09-05T06:30:00.000Z')
    })

    it('converts session createdAt and teaching stats submittedAt to ISO', async () => {
      seedLocalStorage('superstart_progress_db', {
        student: {
          'bible-01': {
            courseId: 'bible-01',
            completed: true,
            notes: '',
            lastUpdated: '2026/10/28 09:00:00',
            sessions: [
              {
                id: 's1',
                lecturer: '',
                listenedAt: '',
                notes: '',
                createdAt: '2026/10/28 09:00:00'
              }
            ]
          }
        }
      })
      seedLocalStorage('superstart_teaching_stats_db', {
        teacher_2026: {
          teacherUsername: 'teacher',
          year: 2026,
          church: '愛與話語',
          oneOnOne30: 1,
          oneToMany30: 0,
          oneOnOneShining: 0,
          oneToManyShining: 0,
          submittedAt: '2026/10/1 08:00:00'
        }
      })
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.progressDb['student']['bible-01'].sessions[0].createdAt).toBe(
        '2026-10-28T01:00:00.000Z'
      )
      expect(store.teachingStatsDb['teacher_2026'].submittedAt).toBe('2026-10-01T00:00:00.000Z')
    })

    it('fills fields missing from old Shining Projects', async () => {
      seedLocalStorage('superstart_shining_project_db', {
        student: { name: '小明', faithPhase1: { worship: true } }
      })
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const proj = store.getShiningProject('student')
      expect(proj.name).toBe('小明')
      expect(proj.faithPhase1.worship).toBe(true)
      expect(proj.faithPhase1.prayer).toBe(false)
      expect(proj.faithPhase2.courses30).toBe(false)
      expect(proj.characterLectures).toEqual({})
      expect(proj.comingOfAgeTopics).toEqual({})
    })

    it('moves the ticks of the older Shining form to their place on the new one, once', async () => {
      seedLocalStorage('superstart_shining_project_db', {
        student: {
          faithPhase1: { prayer: true },
          faithPhase2: { readBible: true, prayerLong: true, churchService: true },
          advancedChallenges: { wednesday: true, copySermon: false, shareFaith: true },
          customChallenge: '每天背經文'
        }
      })
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const proj = store.getShiningProject('student')
      expect(proj.faithPhase1.prayer).toBe(true)
      expect(proj.faithPhase2).toMatchObject({
        churchService: true,
        wednesday: true,
        copySermon: false,
        readOldTestament: true,
        readNewTestament: true
      })
      // "willing to share" was another item than telling a new friend: not ticked for them
      expect(proj.advancedChallenges.witness).toBe(false)
      expect(proj.customChallenge).toBe('每天背經文') // nothing typed is lost

      // unticked afterwards, it stays so on the next load
      store.updateShiningChecklist('student', 'faithPhase2', 'wednesday', false)
      store.updateShiningChecklist('student', 'faithPhase2', 'readOldTestament', false)
      const { withShiningDefaults } = await import('@/stores/parts/shiningProject')
      const again = withShiningDefaults(JSON.parse(JSON.stringify(proj)))
      expect(again.faithPhase2).toMatchObject({ wednesday: false, readOldTestament: false })
    })
  })

  // ── ids and timestamps ────────────────────────────────────────────────────

  describe('lecturers', () => {
    it('keeps each lecturer once per church, and an account to one lecturer', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const church = '主勝利'
      expect(store.addLecturer(' 李講師 ', 'pastor', [], church).success).toBe(true)
      expect(store.addLecturer('趙講師', 'pastor', [], church, 'teacher').success).toBe(true)
      const [li, zhao] = store.lecturers.filter((l) => l.church === church)

      expect(li!.name).toBe('李講師') // trimmed
      // editing keeps its own name and account without clashing with itself
      expect(store.updateLecturer(li!.id, '李講師', 'pastor', [], church).success).toBe(true)
      expect(
        store.updateLecturer(zhao!.id, '趙講師', 'pastor', [], church, 'teacher').success
      ).toBe(true)
      // but not another lecturer's name and title, or account
      expect(store.updateLecturer(zhao!.id, '李講師', 'pastor', [], church).message).toBe(
        t('stores.courses.lecturerExists', { name: '李講師' })
      )
      expect(store.updateLecturer(li!.id, '李講師', 'pastor', [], church, 'teacher').success).toBe(
        false
      )
      expect(store.lecturerLinkedTo('teacher')?.id).toBe(zhao!.id)
      // the same name in another church is someone else
      expect(store.addLecturer('李講師', 'pastor', [], '愛與話語').success).toBe(true)
      expect(store.updateLecturer('nope', 'x', 'pastor', []).message).toBe(
        t('stores.courses.lecturerNotFound')
      )
    })
  })

  describe('themes', () => {
    it("moves the church's students' records when a theme is renamed, and no one else's", async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const { useAuthStore } = await import('@/stores/auth')
      const store = useCoursesStore()
      const auth = useAuthStore()
      auth.usersDb.away = { passwordHash: 'x', role: 'student', church: '主勝利' }
      store.addTheme('character', '自律', '主勝利')
      const [theme] = store.getThemesByChurch('character', '愛與話語')
      store.updateShiningLecture('student', 'character', theme!, '王講師', '2026-01-01')
      store.updateShiningLecture('away', 'character', theme!, '李講師', '2026-01-02')

      expect(store.studentsWithThemeRecords('character', theme!, '愛與話語')).toEqual(['student'])
      expect(store.updateTheme('character', theme!, ' 自律與節制 ', '愛與話語').success).toBe(true)
      expect(store.getShiningProject('student').characterLectures).toEqual({
        自律與節制: { speaker: '王講師', date: '2026-01-01' }
      })
      // another church has its own themes: its student's record is left alone
      expect(Object.keys(store.getShiningProject('away').characterLectures)).toEqual([theme])
    })

    it('refuses a blank, too long or taken name, and a theme that is gone', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const church = '主勝利'
      expect(store.addTheme('character', ' 誠實 ', church).success).toBe(true)
      expect(store.getThemesByChurch('character', church)).toEqual(['誠實'])
      expect(store.addTheme('character', '誠實', church).message).toBe(
        t('stores.courses.themeExists')
      )
      expect(store.addTheme('character', '   ', church).message).toBe(
        t('stores.courses.themeRequired')
      )
      expect(store.addTheme('character', '講'.repeat(51), church).message).toBe(
        t('stores.courses.themeTooLong', { themeMax: 50 })
      )
      // the same name on the other list, or keeping its own name, is fine
      expect(store.addTheme('comingOfAge', '誠實', church).success).toBe(true)
      expect(store.updateTheme('character', '誠實', '誠實', church).success).toBe(true)
      expect(store.updateTheme('character', '不存在', '新名', church).message).toBe(
        t('stores.courses.themeNotFound')
      )
    })
  })

  describe('records of things that already happened', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 10, 18, 14, 30)) // local time
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    it('saves a listen session only with a lecturer and a time that has passed', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const add = (patch: object) =>
        store.addListenSession('student', 'bible-01', { ...LISTEN, ...patch })

      expect(add({ lecturer: '' })).toEqual({
        success: false,
        message: t('stores.courses.lecturerRequired')
      })
      expect(add({ listenedAt: '' }).message).toBe(t('stores.courses.listenedAtRequired'))
      expect(add({ listenedAt: '2026-12-25T10:00' }).message).toBe(
        t('stores.courses.listenedAtFuture')
      )
      // nothing was saved, so the course doesn't count as heard
      expect(store.progressDb.student?.['bible-01']).toBeUndefined()

      expect(add({ lecturer: ' 張牧師 ', listenedAt: '2026-11-18T15:00' }).success).toBe(true)
      expect(store.progressDb.student!['bible-01']!.sessions[0]!.lecturer).toBe('張牧師')
    })

    it('applies the same rules when a session is edited', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.addListenSession('student', 'bible-01', LISTEN)
      const id = store.progressDb.student!['bible-01']!.sessions[0]!.id

      const future = store.updateListenSession('student', 'bible-01', id, {
        listenedAt: '2027-01-01T10:00'
      })
      expect(future.message).toBe(t('stores.courses.listenedAtFuture'))
      expect(store.progressDb.student!['bible-01']!.sessions[0]!.listenedAt).toBe(LISTEN.listenedAt)

      expect(store.updateListenSession('student', 'bible-01', id, { notes: '補充' }).success).toBe(
        true
      )
      expect(store.progressDb.student!['bible-01']!.sessions[0]!.notes).toBe('補充')
      expect(store.updateListenSession('student', 'bible-01', 'nope', {}).message).toBe(
        t('stores.courses.sessionNotFound')
      )
    })

    it('deletes a listen; without any left the course is not done', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.addListenSession('student', 'bible-01', { ...LISTEN, notes: '第一次' })
      store.addListenSession('student', 'bible-01', { ...LISTEN, notes: '第二次' })
      store.addListenSession('student', 'bible-02', LISTEN)
      const [first, second] = store.progressDb.student!['bible-01']!.sessions

      expect(store.deleteListenSession('student', 'bible-01', 'nope').message).toBe(
        t('stores.courses.sessionNotFound')
      )
      expect(store.deleteListenSession('student', 'bible-01', second!.id).success).toBe(true)
      expect(store.getStudentProgress('student', 'bible-01')).toMatchObject({
        completed: true,
        notes: '第一次',
        sessions: [{ id: first!.id }]
      })

      expect(store.deleteListenSession('student', 'bible-01', first!.id).success).toBe(true)
      expect(store.getStudentProgress('student', 'bible-01').completed).toBe(false)
      expect(Object.keys(store.progressDb.student!)).toEqual(['bible-02'])
    })

    it('keeps Shining Project dates in the past', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const info = { name: '小明', birthday: '2026-12-01', church: '', schoolGrade: '' }
      expect(store.updateShiningBasicInfo('student', info).message).toBe(
        t('stores.courses.birthdayFuture')
      )
      expect(store.getShiningProject('student').name).toBe('')
      expect(
        store.updateShiningBasicInfo('student', { ...info, birthday: '2012-05-04' }).success
      ).toBe(true)

      expect(
        store.updateShiningLecture('student', 'character', '自律', '王講師', '2026-11-19').message
      ).toBe(t('stores.courses.lectureDateFuture'))
      expect(store.getShiningProject('student').characterLectures['自律']).toBeUndefined()
      expect(
        store.updateShiningLecture('student', 'character', '自律', ' 王講師 ', '2026-11-18').success
      ).toBe(true)
      expect(store.getShiningProject('student').characterLectures['自律']).toEqual({
        speaker: '王講師',
        date: '2026-11-18'
      })
    })
  })

  describe('ids and timestamps', () => {
    it('gives listen sessions unique ids and ISO createdAt within the same millisecond', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-10-28T06:00:00Z'))
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.addListenSession('student', 'bible-01', { ...LISTEN, notes: 'a' })
      store.addListenSession('student', 'bible-01', { ...LISTEN, notes: 'b' })
      const record = store.progressDb['student']['bible-01']
      vi.useRealTimers()

      expect(record.sessions[0].id).not.toBe(record.sessions[1].id)
      expect(record.sessions[0].createdAt).toBe('2026-10-28T06:00:00.000Z')
      expect(record.lastUpdated).toBe('2026-10-28T06:00:00.000Z')
    })

    it('gives lecturers added in the same millisecond unique ids', async () => {
      vi.useFakeTimers()
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.addLecturer('甲', '牧師', [], '愛與話語')
      store.addLecturer('乙', '牧師', [], '愛與話語')
      vi.useRealTimers()
      const ids = store.lecturers.map((l) => l.id)
      expect(new Set(ids).size).toBe(ids.length)
    })
  })

  describe('church membership queries', () => {
    const usersDb = {
      a: { role: 'student', church: '愛與話語' },
      b: { role: 'teacher', church: '愛與話語' },
      c: { role: 'student', church: '主大明' },
      d: { role: 'pastor', church: '愛與話語' },
      e: { role: 'parent', church: '愛與話語' },
      f: { role: 'admin' },
      g: { role: 'student', church: '愛與話語' }
    }

    it('lists members of a church by role, in account order', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.getStudentsByChurch(usersDb, '愛與話語')).toEqual(['a', 'g'])
      expect(store.getTeachersByChurch(usersDb, '愛與話語')).toEqual(['b'])
      expect(store.getPastorsByChurch(usersDb, '愛與話語')).toEqual(['d'])
      expect(store.getParentsByChurch(usersDb, '愛與話語')).toEqual(['e'])
      expect(store.getStudentsByChurch(usersDb, '主大明')).toEqual(['c'])
      expect(store.getStudentsByChurch(usersDb, '不存在')).toEqual([])
    })

    it('summarises teachers and students per church', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      expect(useCoursesStore().getChurchSummaries(usersDb)).toEqual([
        { church: '愛與話語', teacherCount: 1, studentCount: 2 },
        { church: '主大明', teacherCount: 0, studentCount: 1 }
      ])
    })
  })

  describe('studentTeacherDb — parent bindings move to the parent accounts', () => {
    it('moves a saved parent onto the parent account and drops it from storage', async () => {
      seedLocalStorage('superstart_users_db', {
        mom: { passwordHash: 'x', role: 'parent', church: '愛與話語' }
      })
      seedLocalStorage('superstart_student_teacher_db', {
        student: { teacher: 'teacher', parent: 'mom' },
        s2: { parent: 'mom' }
      })
      const { useCoursesStore } = await import('@/stores/courses')
      const { useAuthStore } = await import('@/stores/auth')
      const store = useCoursesStore()

      expect(useAuthStore().childrenOf('mom')).toEqual(['student', 's2'])
      expect(store.studentTeacherDb).toEqual({ student: { teacher: 'teacher' } })
      expect(JSON.parse(localStorage.getItem('superstart_student_teacher_db')!)).toEqual({
        student: { teacher: 'teacher' }
      })
      expect(store.isStudentCaredBy('s2', 'parent', 'mom')).toBe(true)
      expect(store.isStudentCaredBy('student', 'teacher', 'teacher')).toBe(true)
    })
  })

  describe('releasing an account', () => {
    it('removes a teacher or pastor from every assignment, leaving the others', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.assignStudentCaretaker('a', 'teacher', 't1')
      store.assignStudentCaretaker('b', 'teacher', 't1')
      store.assignStudentCaretaker('b', 'pastor', 'p1')
      store.assignStudentCaretaker('c', 'teacher', 't2')

      expect(store.releaseCaretaker('t1', 'teacher')).toBe(2)
      expect(store.studentTeacherDb).toEqual({ b: { pastor: 'p1' }, c: { teacher: 't2' } })
      expect(store.releaseCaretaker('p1', 'pastor')).toBe(1)
      expect(store.studentTeacherDb).toEqual({ c: { teacher: 't2' } })

      store.releaseStudent('c')
      expect(store.studentTeacherDb).toEqual({})
    })

    it('unlinks lecturers from a teacher account but keeps them by name', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.addLecturer('王老師', '講師', [], '愛與話語', 't1')
      store.addLecturer('李老師', '講師', [], '愛與話語', 't2')
      expect(store.unlinkLecturerAccount('t1')).toBe(1)
      const byName = (n: string) => store.lecturers.find((l) => l.name === n)
      expect(byName('王老師')).toBeDefined()
      expect(byName('王老師')?.linkedUsername).toBeUndefined()
      expect(byName('李老師')?.linkedUsername).toBe('t2')
    })
  })

  describe('replies to notes', () => {
    it('keeps replies per student and course, oldest first, and ignores blanks', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      expect(store.getFeedback('student', 'bible-01')).toEqual([])
      expect(store.addFeedback('student', 'bible-01', 'teacher', '   ')).toBeUndefined()
      // as long as the API allows, and no longer
      expect(store.addFeedback('student', 'bible-09', 'teacher', '好'.repeat(1001))).toBeUndefined()
      expect(store.addFeedback('student', 'bible-09', 'teacher', '好'.repeat(1000))).toBeDefined()
      store.feedbackDb.student!['bible-09'] = []
      store.addFeedback('student', 'bible-01', 'teacher', ' 寫得很好 ')
      store.addFeedback('student', 'bible-01', 'pastor', '繼續加油')
      store.addFeedback('student', 'bible-02', 'teacher', '另一課')

      expect(store.getFeedback('student', 'bible-01')).toMatchObject([
        { author: 'teacher', message: '寫得很好' },
        { author: 'pastor', message: '繼續加油' }
      ])
      expect(store.getFeedback('student', 'bible-02')).toHaveLength(1)
      expect(store.getFeedback('s2', 'bible-01')).toEqual([])
      const [first, second] = store.getFeedback('student', 'bible-01')
      expect(first.id).not.toBe(second.id)
      expect(first.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    })

    it('are saved and come back after a reload', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      useCoursesStore().addFeedback('reloaded', 'bible-01', 'teacher', '寫得很好')
      await nextTick() // the save is scheduled by a watcher
      window.dispatchEvent(new Event('pagehide')) // flush the debounced write
      setActivePinia(createPinia())
      expect(useCoursesStore().getFeedback('reloaded', 'bible-01')).toMatchObject([
        { message: '寫得很好' }
      ])
    })
  })

  describe('new replies', () => {
    it('counts replies a student has not seen, per course, until they look', async () => {
      vi.useFakeTimers()
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      const reply = (course: string, at: string) => {
        vi.setSystemTime(new Date(at))
        store.addFeedback('student', course, 'teacher', '回覆 ' + at)
      }
      reply('bible-01', '2026-01-01T00:00:00Z')
      reply('bible-01', '2026-01-02T00:00:00Z')
      reply('bible-02', '2026-01-03T00:00:00Z')
      expect(store.unreadFeedback('student', 'bible-01')).toHaveLength(2)
      expect(store.coursesWithUnreadFeedback('student')).toEqual(['bible-01', 'bible-02'])

      store.markFeedbackSeen('student', 'bible-01')
      expect(store.feedbackSeenAt('student', 'bible-01')).toBe('2026-01-02T00:00:00.000Z')
      expect(store.unreadFeedback('student', 'bible-01')).toEqual([])
      expect(store.coursesWithUnreadFeedback('student')).toEqual(['bible-02'])

      reply('bible-01', '2026-01-04T00:00:00Z') // a later reply is new again
      expect(store.unreadFeedback('student', 'bible-01')).toHaveLength(1)
      expect(store.coursesWithUnreadFeedback('other')).toEqual([])
      vi.useRealTimers()
    })

    it('does nothing when there is nothing new to mark', async () => {
      const { useCoursesStore } = await import('@/stores/courses')
      const store = useCoursesStore()
      store.markFeedbackSeen('student', 'bible-09')
      expect(store.feedbackSeenAt('student', 'bible-09')).toBe('')
    })
  })
})
