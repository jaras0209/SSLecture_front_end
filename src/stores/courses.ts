import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { membersOf } from '@/utils/scope'
import { useAuthStore } from '@/stores/auth'
import { safeGet, safeSet } from '@/utils/storage'
import { persistUnlessBackend } from '@/utils/persist'
import { usesBackend } from '@/utils/backendMode'
import { toLocalDateTimeInput, nowIso, normalizeLegacyDateTime } from '@/utils/datetime'
import { createId } from '@/utils/id'
import { buildMockCourses, coverColorAt, defaultDescription, demoCourseId } from '@/mocks/courses'
import { createCourseThemes } from '@/stores/parts/courseThemes'
import { createCourseLecturers } from '@/stores/parts/courseLecturers'
import { createCourseFeedback } from '@/stores/parts/courseFeedback'
import { createShiningProject, withShiningDefaults } from '@/stores/parts/shiningProject'
import { createTeachingStats } from '@/stores/parts/teachingStats'

// 型別定義集中至 src/types/courses.ts—從這裡 re-export 保持向下相容
export type {
  Course,
  ListenSession,
  ProgressRecord,
  UserProgressDb,
  PageRestrictionsDb,
  StudentCaretakers,
  StudentTeacherDb,
  ShiningProject,
  ShiningProjectDb,
  Lecturer,
  TeachingStats,
  TeachingStatsDb,
  CourseFeedback,
  CourseFeedbackDb
} from '@/types/courses'

// 引入型別供 store 內部使用
import type {
  Course,
  ListenSession,
  ProgressRecord,
  UserProgressDb,
  PageRestrictionsDb,
  StudentCaretakers,
  CaretakerRole,
  AssignedCaretakerRole,
  StudentTeacherDb,
  ShiningProjectDb,
  Lecturer,
  TeachingStatsDb,
  CourseFeedbackDb
} from '@/types/courses'
import { DEFAULT_CHURCH } from '@/types/auth'
import { normalizeLecturerTitle } from '@/utils/lecturerTitle'
import { translate as t } from '@/i18n'
import { listenSessionProblem } from '@/utils/recordRules'
import { refused, SAVED, type SaveResult } from '@/stores/parts/results'
import {
  assignOnServer,
  caretakerNames,
  fetchAssignments,
  unassignOnServer
} from '@/stores/parts/careBackend'
import {
  addSessionOnServer,
  deleteSessionOnServer,
  fetchProgress,
  fetchProgressOverview,
  progressRecords,
  updateSessionOnServer
} from '@/stores/parts/progressBackend'
import { ApiError, apiGet, apiPost } from '@/utils/api'

export type { SaveResult } from '@/stores/parts/results'

export const useCoursesStore = defineStore('courses', () => {
  // Course catalog: the built-in list (src/mocks/courses.ts, the same as the database's seed);
  // with the backend, replaced by the server's when a page loads (loadCourses())
  const courses = ref<Course[]>(buildMockCourses())

  // Progress database (persistent)
  const progressDb = ref<UserProgressDb>(
    usesBackend()
      ? {}
      : safeGet<UserProgressDb>('superstart_progress_db', {}, { clearOnError: true })
  )

  // Page restrictions database (persistent)
  const restrictionsDb = ref<PageRestrictionsDb>(
    usesBackend()
      ? {}
      : safeGet<PageRestrictionsDb>('superstart_restrictions_db', {}, { clearOnError: true })
  )

  // Student-Teacher care assignments mapping database (persistent)
  const studentTeacherDb = ref<StudentTeacherDb>({})
  /** With the backend: the caretakers' names, for people who may not see those accounts */
  const caretakerNamesDb = ref<Record<string, string>>({})
  const _rawStudentTeacher = usesBackend()
    ? {}
    : safeGet<Record<string, unknown>>('superstart_student_teacher_db', {}, { clearOnError: true })
  if (Object.keys(_rawStudentTeacher).length > 0) {
    try {
      const migrated: StudentTeacherDb = {}
      Object.keys(_rawStudentTeacher).forEach((studentKey) => {
        const val = _rawStudentTeacher[studentKey]
        if (typeof val === 'string') {
          migrated[studentKey] = { teacher: val }
        } else if (val && typeof val === 'object') {
          migrated[studentKey] = val as StudentCaretakers
        }
      })
      studentTeacherDb.value = migrated
    } catch (e) {
      console.error('Failed to migrate studentTeacherDb:', e)
      studentTeacherDb.value = {}
    }
  }

  // Parent bindings live only on the parent accounts (childUsernames). Older data also
  // kept a parent here: move it to the account and drop it, saving right away so a stale
  // entry can't re-bind a parent that has since been unbound.
  if (Object.values(studentTeacherDb.value).some((c) => c.parent)) {
    const authStore = useAuthStore()
    for (const [student, caretakers] of Object.entries(studentTeacherDb.value)) {
      if (!caretakers.parent) continue
      authStore.bindChild(caretakers.parent, student)
      delete caretakers.parent
      if (Object.keys(caretakers).length === 0) delete studentTeacherDb.value[student]
    }
    safeSet('superstart_student_teacher_db', studentTeacherDb.value)
  }

  // Shining Project database (persistent)
  // With the backend the projects and themes come from the server, kept in memory only
  const shiningProjectDb = ref<ShiningProjectDb>(
    usesBackend()
      ? {}
      : safeGet<ShiningProjectDb>('superstart_shining_project_db', {}, { clearOnError: true })
  )

  // Dynamic themes (persistent)
  const characterThemesDb = ref<Record<string, string[]>>(
    usesBackend()
      ? {}
      : { [DEFAULT_CHURCH]: ['品格力 - 自律', '品格力 - 感謝', '品格力 - 勇氣', '品格力 - 正直'] }
  )
  const _rawCharThemes = usesBackend()
    ? null
    : safeGet<unknown>('superstart_character_themes_db', null)
  if (_rawCharThemes !== null) {
    try {
      if (Array.isArray(_rawCharThemes)) {
        // Migrate old array format
        characterThemesDb.value[DEFAULT_CHURCH] = _rawCharThemes as string[]
      } else {
        characterThemesDb.value = _rawCharThemes as Record<string, string[]>
      }
    } catch {
      /* ignore */
    }
  }

  const comingOfAgeThemesDb = ref<Record<string, string[]>>(
    usesBackend()
      ? {}
      : { [DEFAULT_CHURCH]: ['基督教歷史', '台灣攝理歷史', '情感教育', 'R的使命與精神'] }
  )
  const _rawAgeThemes = usesBackend()
    ? null
    : safeGet<unknown>('superstart_coming_of_age_themes_db', null)
  if (_rawAgeThemes !== null) {
    try {
      if (Array.isArray(_rawAgeThemes)) {
        // Migrate old array format
        comingOfAgeThemesDb.value[DEFAULT_CHURCH] = _rawAgeThemes as string[]
      } else {
        comingOfAgeThemesDb.value = _rawAgeThemes as Record<string, string[]>
      }
    } catch {
      /* ignore */
    }
  }

  // Lecturers list (persistent) — migrate existing entries to have church
  // With the backend the lecturers come from the server (loadLecturers), not the demo ones
  const lecturers = ref<Lecturer[]>(
    usesBackend() ? [] : safeGet<Lecturer[]>('superstart_lecturers_db', [], { clearOnError: true })
  )
  if (usesBackend()) {
    // nothing here until the server answers
  } else if (lecturers.value.length > 0) {
    // Migrate existing to have church
    lecturers.value.forEach((l) => {
      if (!l.church) l.church = DEFAULT_CHURCH
      // titles used to be stored as Chinese text
      l.title = normalizeLecturerTitle(l.title)
    })
  } else {
    // Default initial mock database
    lecturers.value = [
      {
        id: 'l1',
        name: '張牧師',
        title: 'pastor',
        courseIds: [
          'bible-01',
          'bible-02',
          'bible-03',
          'bible-04',
          'bible-05',
          'bible-06',
          'bible-07',
          'bible-08',
          'bible-09',
          'bible-10'
        ],
        church: DEFAULT_CHURCH
      },
      {
        id: 'l2',
        name: '陳傳道',
        title: 'preacher',
        courseIds: [
          'bible-11',
          'bible-12',
          'bible-13',
          'bible-14',
          'bible-15',
          'lecture-16',
          'lecture-17',
          'lecture-18',
          'lecture-19',
          'lecture-20'
        ],
        church: DEFAULT_CHURCH
      },
      {
        id: 'l3',
        name: '林輔導',
        title: 'counselor',
        courseIds: [
          'lecture-21',
          'lecture-22',
          'lecture-23',
          'lecture-24',
          'lecture-25',
          'lecture-26',
          'lecture-27',
          'lecture-28',
          'lecture-29',
          'lecture-30'
        ],
        church: DEFAULT_CHURCH
      }
    ]
  }

  // Teaching Stats database (persistent)
  const teachingStatsDb = ref<TeachingStatsDb>(
    usesBackend()
      ? {}
      : safeGet<TeachingStatsDb>('superstart_teaching_stats_db', {}, { clearOnError: true })
  )

  // Caretakers' replies to a student's notes on a course (kept as history)
  const feedbackDb = ref<CourseFeedbackDb>(
    usesBackend()
      ? {}
      : safeGet<CourseFeedbackDb>('superstart_feedback_db', {}, { clearOnError: true })
  )

  // When each student last looked at the replies on each course (ISO time), for "new reply" marks
  const feedbackSeenDb = ref<Record<string, Record<string, string>>>(
    usesBackend()
      ? {}
      : safeGet<Record<string, Record<string, string>>>(
          'superstart_feedback_seen_db',
          {},
          { clearOnError: true }
        )
  )

  // ── One-time data migration on load ─────────────────────────────────────────
  // 讀取函式（getStudentProgress / getShiningProject）不再修改資料，
  // 舊格式資料在 store 建立時一次轉換完成，並寫回 localStorage。
  migrateLoadedData()

  function migrateLoadedData(): void {
    const before = {
      progress: JSON.stringify(progressDb.value),
      shining: JSON.stringify(shiningProjectDb.value),
      stats: JSON.stringify(teachingStatsDb.value),
      lecturerCourses: JSON.stringify(lecturers.value.map((l) => l.courseIds))
    }

    for (const userRecords of Object.values(progressDb.value)) {
      for (const record of Object.values(userRecords)) {
        if (record.lastUpdated) record.lastUpdated = normalizeLegacyDateTime(record.lastUpdated)
        migrateRecord(record)
        for (const session of record.sessions) {
          if (session.createdAt) session.createdAt = normalizeLegacyDateTime(session.createdAt)
        }
      }
    }

    for (const [username, project] of Object.entries(shiningProjectDb.value)) {
      shiningProjectDb.value[username] = withShiningDefaults(project)
    }

    for (const stats of Object.values(teachingStatsDb.value)) {
      if (stats.submittedAt) stats.submittedAt = normalizeLegacyDateTime(stats.submittedAt)
    }

    // The default lecturers used to be saved with ids no lecture course here has. With the
    // backend the list is still empty: the server's ids are never changed
    for (const lecturer of lecturers.value) {
      lecturer.courseIds = [...new Set((lecturer.courseIds ?? []).map(demoCourseId))]
    }

    if (JSON.stringify(progressDb.value) !== before.progress) {
      safeSet('superstart_progress_db', progressDb.value)
    }
    if (JSON.stringify(shiningProjectDb.value) !== before.shining) {
      safeSet('superstart_shining_project_db', shiningProjectDb.value)
    }
    if (JSON.stringify(teachingStatsDb.value) !== before.stats) {
      safeSet('superstart_teaching_stats_db', teachingStatsDb.value)
    }
    if (JSON.stringify(lecturers.value.map((l) => l.courseIds)) !== before.lecturerCourses) {
      safeSet('superstart_lecturers_db', lecturers.value)
    }
  }

  // Watchers to persist state
  persistUnlessBackend(progressDb, 'superstart_progress_db')

  persistUnlessBackend(restrictionsDb, 'superstart_restrictions_db')

  persistUnlessBackend(studentTeacherDb, 'superstart_student_teacher_db')
  // With the backend: the caretakers and listening records the server showed one person are
  // forgotten when they sign out or someone else signs in
  if (usesBackend()) {
    watch(
      () => useAuthStore().currentUser?.username,
      (now, before) => {
        if (now === before) return
        studentTeacherDb.value = {}
        caretakerNamesDb.value = {}
        progressDb.value = {}
        feedbackDb.value = {}
        feedbackSeenDb.value = {}
        shiningProjectDb.value = {}
      }
    )
  }

  persistUnlessBackend(shiningProjectDb, 'superstart_shining_project_db')

  persistUnlessBackend(characterThemesDb, 'superstart_character_themes_db')

  persistUnlessBackend(comingOfAgeThemesDb, 'superstart_coming_of_age_themes_db')

  persistUnlessBackend(lecturers, 'superstart_lecturers_db')

  persistUnlessBackend(teachingStatsDb, 'superstart_teaching_stats_db')

  persistUnlessBackend(feedbackDb, 'superstart_feedback_db')

  persistUnlessBackend(feedbackSeenDb, 'superstart_feedback_seen_db')

  // Groups of functions kept in their own files (src/stores/parts/); they share the state above
  const themesPart = createCourseThemes({
    characterThemesDb,
    comingOfAgeThemesDb,
    shiningProjectDb
  })
  const lecturersPart = createCourseLecturers({ lecturers })
  const feedbackPart = createCourseFeedback({ feedbackDb, feedbackSeenDb })
  const shiningPart = createShiningProject({ shiningProjectDb, progressDb, courses })
  const teachingStatsPart = createTeachingStats({ teachingStatsDb })

  // Actions

  /**
   * Migrate a legacy ProgressRecord (no sessions array) to the new format.
   * Runs once on load (migrateLoadedData); expects lastUpdated already normalized to ISO.
   */
  function migrateRecord(record: ProgressRecord): ProgressRecord {
    if (!record.sessions) {
      record.sessions = []
      // If old record had lecturer/listenedAt info, promote it as the first session
      if (record.completed || record.lecturer || record.listenedAt) {
        const lastUpdated = record.lastUpdated ? new Date(record.lastUpdated) : null
        const fallbackListenedAt =
          lastUpdated && !Number.isNaN(lastUpdated.getTime())
            ? toLocalDateTimeInput(lastUpdated)
            : ''
        record.sessions.push({
          id: 'migrated_' + record.courseId,
          lecturer: record.lecturer || '',
          listenedAt: record.listenedAt || fallbackListenedAt,
          notes: record.notes || '',
          createdAt: record.lastUpdated || nowIso()
        })
      }
    }
    return record
  }

  /**
   * Add a new listening session to a course record, creating the record if needed.
   * Refused (nothing saved) without a lecturer or time, or with a time in the future:
   * a lecture counts towards progress only once it has been heard (utils/recordRules.ts).
   */
  function addListenSession(
    username: string,
    courseId: string,
    session: Omit<ListenSession, 'id' | 'createdAt'>
  ): SaveResult {
    const problem = listenSessionProblem(session)
    if (problem) return refused(problem)
    session = { ...session, lecturer: session.lecturer.trim() }
    if (!progressDb.value[username]) {
      progressDb.value[username] = {}
    }

    const existing = progressDb.value[username][courseId]
    const now = nowIso()
    const newSession: ListenSession = {
      id: createId('session'),
      lecturer: session.lecturer,
      listenedAt: session.listenedAt,
      notes: session.notes,
      createdAt: now
    }

    if (existing) {
      const migrated = migrateRecord(existing)
      migrated.sessions.push(newSession)
      migrated.completed = true
      migrated.notes = session.notes || migrated.notes
      migrated.lastUpdated = now
      progressDb.value[username][courseId] = migrated
    } else {
      progressDb.value[username][courseId] = {
        courseId,
        completed: true,
        notes: session.notes,
        lastUpdated: now,
        sessions: [newSession]
      }
    }
    return SAVED
  }

  /**
   * Update an existing session's editable fields (listenedAt and notes).
   * The lecturer field is intentionally immutable after creation to preserve audit integrity.
   */
  function updateListenSession(
    username: string,
    courseId: string,
    sessionId: string,
    patch: { listenedAt?: string; notes?: string; lecturer?: string }
  ): SaveResult {
    const record = progressDb.value[username]?.[courseId]
    const session = record?.sessions.find((s) => s.id === sessionId)
    if (!record || !session) return { success: false, message: t('stores.courses.sessionNotFound') }
    // The session as it would be after the change must follow the same rules as a new one
    const next = {
      lecturer: (patch.lecturer ?? session.lecturer).trim(),
      listenedAt: patch.listenedAt ?? session.listenedAt,
      notes: patch.notes ?? session.notes
    }
    const problem = listenSessionProblem(next)
    if (problem) return refused(problem)
    Object.assign(session, next)
    record.lastUpdated = nowIso()
    // Trigger reactivity
    progressDb.value = { ...progressDb.value }
    return SAVED
  }

  /** Delete a listen (e.g. recorded on the wrong course). Without any left, the course is not done */
  function deleteListenSession(username: string, courseId: string, sessionId: string): SaveResult {
    const records = progressDb.value[username]
    const record = records?.[courseId]
    if (!record?.sessions.some((s) => s.id === sessionId)) {
      return { success: false, message: t('stores.courses.sessionNotFound') }
    }
    const sessions = record.sessions.filter((s) => s.id !== sessionId)
    const next = { ...records }
    if (sessions.length === 0) delete next[courseId]
    else {
      next[courseId] = {
        ...record,
        sessions,
        notes: sessions.at(-1)!.notes,
        lastUpdated: nowIso()
      }
    }
    progressDb.value = { ...progressDb.value, [username]: next }
    return SAVED
  }

  function getStudentProgress(username: string, courseId: string): ProgressRecord {
    const record = progressDb.value[username]?.[courseId]
    if (record) return record
    return {
      courseId,
      completed: false,
      notes: '',
      lastUpdated: '',
      sessions: []
    }
  }

  // Toggle page restriction (pages like: '/student', '/teacher')
  function toggleRestriction(username: string, page: string): void {
    if (!restrictionsDb.value[username]) {
      restrictionsDb.value[username] = []
    }

    const index = restrictionsDb.value[username].indexOf(page)
    if (index > -1) {
      restrictionsDb.value[username].splice(index, 1)
    } else {
      restrictionsDb.value[username].push(page)
    }
  }

  function isPageRestricted(username: string, page: string): boolean {
    // With the backend the signed-in person's own come with their account (GET /auth/me)
    const me = useAuthStore().currentUser
    if (usesBackend() && me?.username === username) {
      return (me.restrictedPages ?? []).includes(page)
    }
    const userRestrictions = restrictionsDb.value[username]
    if (!userRestrictions) return false
    return userRestrictions.includes(page)
  }

  /**
   * With the backend: the course catalog from the server (GET /courses), in its order. A course
   * added to the database shows without rebuilding the site; one that is no longer active goes.
   * Without a cover colour or description of its own a course keeps the built-in card look. If it
   * can't be loaded the built-in list stays (the same as the database's seed).
   */
  async function loadCourses(): Promise<{ success: boolean; message: string }> {
    try {
      const list = await apiGet<{
        items: {
          id: string
          title: string
          category: Course['category']
          description?: string | null
          coverColor?: string | null
          duration: number
        }[]
      }>('/courses')
      courses.value = list.items.map((c, index) => ({
        id: c.id,
        title: c.title,
        category: c.category,
        speaker: '',
        duration: c.duration,
        description: c.description?.trim() || defaultDescription(c.title),
        coverColor: c.coverColor?.trim() || coverColorAt(index)
      }))
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  /** With the backend: every account's closed pages (the admin's account table) */
  async function loadRestrictions(): Promise<{ success: boolean; message: string }> {
    try {
      restrictionsDb.value = await apiGet<PageRestrictionsDb>('/page-restrictions')
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  async function toggleRestrictionOnServer(
    username: string,
    page: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      const saved = await apiPost<{ username: string; restrictedPages: string[] }>(
        `/admin/page-restrictions/${encodeURIComponent(username)}/toggle`,
        { page }
      )
      restrictionsDb.value = { ...restrictionsDb.value, [username]: saved.restrictedPages }
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  // ── Care, with the backend (step 3; utils/backendMode.ts) ─────────────────
  // The server decides who may assign whom; its answer replaces what this browser keeps.

  /** A failed call as a result for the page; anything unexpected is rethrown */
  function failure(err: unknown): { success: false; message: string } {
    if (err instanceof ApiError) return { success: false, message: err.message }
    throw err
  }

  /** Replace the caretakers kept here with the server's (for the students this person may see) */
  async function loadAssignments(): Promise<{ success: boolean; message: string }> {
    try {
      const { caretakers, names } = await fetchAssignments()
      studentTeacherDb.value = caretakers
      caretakerNamesDb.value = names
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  /** assignStudentCaretaker() / removeStudentCaretaker() on the server; `username` empty removes */
  async function setCaretakerOnServer(
    studentUsername: string,
    role: AssignedCaretakerRole,
    username: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      if (username) {
        const saved = await assignOnServer(studentUsername, role, username)
        studentTeacherDb.value[studentUsername] = {
          teacher: saved.teacher ?? undefined,
          pastor: saved.pastor ?? undefined
        }
        Object.assign(caretakerNamesDb.value, caretakerNames([saved]))
      } else {
        await unassignOnServer(studentUsername, role)
        const current = studentTeacherDb.value[studentUsername]
        if (current) delete current[role]
      }
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  // ── Listening records, with the backend (step 4) ──────────────────────────
  // The same rules are checked here first (for the same messages), then the server's answer is
  // put where the in-browser version keeps it, so the pages read it the same way.

  /** One student's records, with every listen (their own page) */
  async function loadProgress(username: string): Promise<{ success: boolean; message: string }> {
    try {
      const view = await fetchProgress(username)
      progressDb.value = { ...progressDb.value, [username]: progressRecords(view) }
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  /** The records of every student this person may see (teacher, pastor and parent pages) */
  async function loadProgressOverview(): Promise<{ success: boolean; message: string }> {
    try {
      const list = await fetchProgressOverview()
      progressDb.value = Object.fromEntries(list.map((v) => [v.username, progressRecords(v)]))
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  async function addListenSessionOnServer(
    username: string,
    courseId: string,
    entry: Omit<ListenSession, 'id' | 'createdAt'>
  ): Promise<SaveResult> {
    const problem = listenSessionProblem(entry)
    if (problem) return refused(problem)
    try {
      const saved = await addSessionOnServer(username, courseId, {
        ...entry,
        lecturer: entry.lecturer.trim()
      })
      const records = progressDb.value[username] ?? {}
      const record = records[courseId]
      progressDb.value = {
        ...progressDb.value,
        [username]: {
          ...records,
          [courseId]: {
            courseId,
            completed: true,
            notes: saved.notes || record?.notes || '',
            lastUpdated: saved.createdAt,
            sessions: [...(record?.sessions ?? []), saved]
          }
        }
      }
      return SAVED
    } catch (err) {
      return failure(err)
    }
  }

  async function updateListenSessionOnServer(
    username: string,
    courseId: string,
    sessionId: string,
    patch: { listenedAt?: string; notes?: string; lecturer?: string }
  ): Promise<SaveResult> {
    const record = progressDb.value[username]?.[courseId]
    const session = record?.sessions.find((s) => s.id === sessionId)
    if (!record || !session) return { success: false, message: t('stores.courses.sessionNotFound') }
    const next = {
      lecturer: (patch.lecturer ?? session.lecturer).trim(),
      listenedAt: patch.listenedAt ?? session.listenedAt,
      notes: patch.notes ?? session.notes
    }
    const problem = listenSessionProblem(next)
    if (problem) return refused(problem)
    try {
      const saved = await updateSessionOnServer(username, courseId, sessionId, next)
      Object.assign(session, saved)
      record.lastUpdated = nowIso()
      progressDb.value = { ...progressDb.value }
      return SAVED
    } catch (err) {
      return failure(err)
    }
  }

  async function deleteListenSessionOnServer(
    username: string,
    courseId: string,
    sessionId: string
  ): Promise<SaveResult> {
    try {
      await deleteSessionOnServer(username, courseId, sessionId)
    } catch (err) {
      return failure(err)
    }
    deleteListenSession(username, courseId, sessionId)
    return SAVED
  }

  // Student-Teacher care actions
  function assignStudentCaretaker(
    studentUsername: string,
    role: AssignedCaretakerRole,
    username: string
  ): void {
    if (
      !studentTeacherDb.value[studentUsername] ||
      typeof studentTeacherDb.value[studentUsername] !== 'object'
    ) {
      studentTeacherDb.value[studentUsername] = {}
    }
    studentTeacherDb.value[studentUsername][role] = username
    studentTeacherDb.value = { ...studentTeacherDb.value }
  }

  function removeStudentCaretaker(studentUsername: string, role: AssignedCaretakerRole): void {
    if (
      studentTeacherDb.value[studentUsername] &&
      typeof studentTeacherDb.value[studentUsername] === 'object'
    ) {
      delete studentTeacherDb.value[studentUsername][role]
      if (Object.keys(studentTeacherDb.value[studentUsername]).length === 0) {
        delete studentTeacherDb.value[studentUsername]
      }
      studentTeacherDb.value = { ...studentTeacherDb.value }
    }
  }

  function getStudentCaretaker(studentUsername: string, role: AssignedCaretakerRole): string {
    const caretakers = studentTeacherDb.value[studentUsername]
    if (caretakers && typeof caretakers === 'object') {
      return caretakers[role] || ''
    }
    return ''
  }

  /** The caretaker's name to show ('' without one): real name, else nickname, else username */
  function getStudentCaretakerName(studentUsername: string, role: AssignedCaretakerRole): string {
    const username = getStudentCaretaker(studentUsername, role)
    if (!username) return ''
    const name = useAuthStore().displayNameOf(username)
    return name === username ? caretakerNamesDb.value[username] || username : name
  }

  /** Remove `username` wherever they are a student's mentor teacher or pastor; returns how many */
  function releaseCaretaker(username: string, role: AssignedCaretakerRole): number {
    let count = 0
    for (const student of Object.keys(studentTeacherDb.value)) {
      if (studentTeacherDb.value[student]?.[role] === username) {
        removeStudentCaretaker(student, role)
        count++
      }
    }
    return count
  }

  /** Drop a student's mentor/pastor assignments (e.g. when the student account goes away) */
  function releaseStudent(studentUsername: string): void {
    if (!studentTeacherDb.value[studentUsername]) return
    delete studentTeacherDb.value[studentUsername]
    studentTeacherDb.value = { ...studentTeacherDb.value }
  }

  /** Unlink lecturers from a teacher account (they stay as lecturers by name); returns how many */
  function unlinkLecturerAccount(username: string): number {
    const linked = lecturers.value.filter((l) => l.linkedUsername === username)
    linked.forEach((l) => (l.linkedUsername = undefined))
    return linked.length
  }

  /** Whether `username` cares for the student as `role` (parents: a binding on their account) */
  function isStudentCaredBy(
    studentUsername: string,
    role: CaretakerRole,
    username: string
  ): boolean {
    if (role === 'parent') return useAuthStore().parentsOf(studentUsername).includes(username)
    return getStudentCaretaker(studentUsername, role) === username
  }

  /**
   * 取得一筆紀錄中每次聽課的講師名稱（已 trim、排除空白）。
   * 講師記錄在 sessions[].lecturer；尚未遷移的舊紀錄則退回 record.lecturer。
   * 不修改 record，可安全用於統計。
   */
  function getSessionLecturers(record: ProgressRecord): string[] {
    const names = record.sessions ? record.sessions.map((s) => s.lecturer) : [record.lecturer]
    return names.map((n) => (n ?? '').trim()).filter((n) => n !== '')
  }

  /**
   * 取得某帳號實際被學員登記為講師的課程授課次數統計
   * 回傳該講師在指定教會學員紀錄中的聽課次數總和
   */
  function getActualTeachingCourseCounts(
    authUsersDb: Record<string, { role: string; church?: string }>,
    lecturerName: string,
    church: string
  ): number {
    const target = lecturerName.trim()
    let count = 0
    getStudentsByChurch(authUsersDb, church).forEach((studentUsername) => {
      Object.values(progressDb.value[studentUsername] ?? {}).forEach((record) => {
        count += getSessionLecturers(record).filter((name) => name === target).length
      })
    })
    return count
  }

  // Church-based query functions
  function getStudentsByChurch(
    authUsersDb: Record<string, { role: string; church?: string }>,
    church: string
  ): string[] {
    return membersOf(authUsersDb, 'student', church)
  }

  function getTeachersByChurch(
    authUsersDb: Record<string, { role: string; church?: string }>,
    church: string
  ): string[] {
    return membersOf(authUsersDb, 'teacher', church)
  }

  function getPastorsByChurch(
    authUsersDb: Record<string, { role: string; church?: string }>,
    church: string
  ): string[] {
    return membersOf(authUsersDb, 'pastor', church)
  }

  function getParentsByChurch(
    authUsersDb: Record<string, { role: string; church?: string }>,
    church: string
  ): string[] {
    return membersOf(authUsersDb, 'parent', church)
  }

  function getStudentsManagedByTeacher(teacherUsername: string): string[] {
    const managed: string[] = []
    Object.keys(studentTeacherDb.value).forEach((studentUsername) => {
      const caretakers = studentTeacherDb.value[studentUsername]
      if (caretakers && typeof caretakers === 'object' && caretakers.teacher === teacherUsername) {
        managed.push(studentUsername)
      }
    })
    return managed
  }

  function getChurchSummaries(
    authUsersDb: Record<string, { role: string; church?: string }>
  ): { church: string; teacherCount: number; studentCount: number }[] {
    const churchMap: Record<string, { teacherCount: number; studentCount: number }> = {}
    Object.keys(authUsersDb).forEach((username) => {
      const user = authUsersDb[username]
      if (!user.church) return
      if (!churchMap[user.church]) {
        churchMap[user.church] = { teacherCount: 0, studentCount: 0 }
      }
      if (user.role === 'teacher') churchMap[user.church].teacherCount++
      if (user.role === 'student') churchMap[user.church].studentCount++
    })
    return Object.entries(churchMap).map(([church, stats]) => ({ church, ...stats }))
  }

  function getLecturerStatsForChurch(
    authUsersDb: Record<string, { role: string; church?: string }>,
    church: string
  ): { lecturerName: string; sessionCount: number }[] {
    // Get students in this church
    const churchStudents = getStudentsByChurch(authUsersDb, church)
    const lecturerCounts: Record<string, number> = {}

    churchStudents.forEach((studentUsername) => {
      Object.values(progressDb.value[studentUsername] ?? {}).forEach((record) => {
        getSessionLecturers(record).forEach((name) => {
          lecturerCounts[name] = (lecturerCounts[name] || 0) + 1
        })
      })
    })

    return Object.entries(lecturerCounts)
      .map(([lecturerName, sessionCount]) => ({ lecturerName, sessionCount }))
      .sort((a, b) => b.sessionCount - a.sessionCount)
  }

  return {
    ...themesPart,
    ...lecturersPart,
    ...feedbackPart,
    ...shiningPart,
    ...teachingStatsPart,
    courses,
    progressDb,
    restrictionsDb,
    studentTeacherDb,
    shiningProjectDb,
    characterThemesDb,
    comingOfAgeThemesDb,
    lecturers,
    teachingStatsDb,
    addListenSession,
    updateListenSession,
    deleteListenSession,
    getStudentProgress,
    toggleRestriction,
    isPageRestricted,
    loadRestrictions,
    loadCourses,
    toggleRestrictionOnServer,
    assignStudentCaretaker,
    removeStudentCaretaker,
    loadAssignments,
    setCaretakerOnServer,
    loadProgress,
    loadProgressOverview,
    addListenSessionOnServer,
    updateListenSessionOnServer,
    deleteListenSessionOnServer,
    getStudentCaretaker,
    getStudentCaretakerName,
    isStudentCaredBy,
    releaseCaretaker,
    releaseStudent,
    unlinkLecturerAccount,
    getStudentsByChurch,
    getTeachersByChurch,
    getPastorsByChurch,
    getParentsByChurch,
    getStudentsManagedByTeacher,
    getChurchSummaries,
    getLecturerStatsForChurch,
    feedbackDb,
    getActualTeachingCourseCounts
  }
})
