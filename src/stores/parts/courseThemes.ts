/**
 * @file src/stores/parts/courseThemes.ts
 * @description The courses store's special-topic themes (專題大綱), per church.
 */
import { ref, type Ref } from 'vue'
import type { ShiningProjectDb } from '@/types/courses'
import { membersOf } from '@/utils/scope'
import { useAuthStore } from '@/stores/auth'
import { translate as t } from '@/i18n'
import { MAX_LENGTH } from '@/utils/limits'
import { refused, SAVED, type SaveResult, type ThemeProblem } from '@/stores/parts/results'
import { ApiError } from '@/utils/api'
import {
  createThemeOnServer,
  deleteThemeOnServer as deleteThemeRequest,
  fetchThemes,
  renameThemeOnServer,
  type ThemeType
} from '@/stores/parts/shiningBackend'

/** A failed call as a result for the page; anything unexpected is rethrown */
function failed(err: unknown): SaveResult {
  if (err instanceof ApiError) return { success: false, message: err.message }
  throw err
}

export function createCourseThemes({
  characterThemesDb,
  comingOfAgeThemesDb,
  shiningProjectDb
}: {
  characterThemesDb: Ref<Record<string, string[]>>
  comingOfAgeThemesDb: Ref<Record<string, string[]>>
  shiningProjectDb: Ref<ShiningProjectDb>
}) {
  // Dynamic themes actions
  function getThemesByChurch(type: 'character' | 'comingOfAge', church: string): string[] {
    const db = type === 'character' ? characterThemesDb : comingOfAgeThemesDb
    return db.value[church] || []
  }

  /** Why `name` (trimmed) can't name a theme of the church, or null; `current` is the one renamed */
  function themeNameProblem(
    type: 'character' | 'comingOfAge',
    name: string,
    church: string,
    current?: string
  ): ThemeProblem | null {
    if (!name) return 'themeRequired'
    if (name.length > MAX_LENGTH.themeName) return 'themeTooLong'
    const themes = getThemesByChurch(type, church)
    if (name !== current && themes.includes(name)) return 'themeExists'
    return null
  }

  function addTheme(
    type: 'character' | 'comingOfAge',
    themeName: string,
    church: string
  ): SaveResult {
    const name = themeName.trim()
    const problem = themeNameProblem(type, name, church)
    if (problem) return refused(problem)
    const db = type === 'character' ? characterThemesDb : comingOfAgeThemesDb
    ;(db.value[church] ??= []).push(name)
    return SAVED
  }

  /** The church's students whose Shining Project records a lecture under this theme */
  function studentsWithThemeRecords(
    type: 'character' | 'comingOfAge',
    theme: string,
    church: string
  ): string[] {
    const field = type === 'character' ? 'characterLectures' : 'comingOfAgeTopics'
    return membersOf(useAuthStore().usersDb, 'student', church).filter(
      (username) => !!shiningProjectDb.value[username]?.[field][theme]
    )
  }

  function deleteTheme(type: 'character' | 'comingOfAge', themeName: string, church: string): void {
    const db = type === 'character' ? characterThemesDb : comingOfAgeThemesDb
    if (db.value[church]) {
      const index = db.value[church].indexOf(themeName)
      if (index > -1) {
        db.value[church].splice(index, 1)
      }
    }
  }

  /**
   * Rename a theme. Students' Shining Project records are filed under the theme's name, so
   * theirs move to the new name too; otherwise they would vanish from every page.
   */
  function updateTheme(
    type: 'character' | 'comingOfAge',
    oldName: string,
    newName: string,
    church: string
  ): SaveResult {
    const name = newName.trim()
    const db = type === 'character' ? characterThemesDb : comingOfAgeThemesDb
    const index = db.value[church]?.indexOf(oldName) ?? -1
    if (index === -1) return { success: false, message: t('stores.courses.themeNotFound') }
    const problem = themeNameProblem(type, name, church, oldName)
    if (problem) return refused(problem)
    if (name === oldName) return SAVED

    const field = type === 'character' ? 'characterLectures' : 'comingOfAgeTopics'
    for (const username of studentsWithThemeRecords(type, oldName, church)) {
      const lectures = shiningProjectDb.value[username]![field]
      lectures[name] = lectures[oldName]!
      delete lectures[oldName]
    }
    db.value[church]![index] = name
    return SAVED
  }

  // ── With the backend (phase 2; utils/backendMode.ts) ──────────────────────
  // The pages name themes; the server knows them by id. The ids are kept here (in memory only).

  const themeIds = ref<Record<ThemeType, Record<string, Record<string, string>>>>({
    character: {},
    comingOfAge: {}
  })

  function idOf(type: ThemeType, church: string, name: string): string | undefined {
    return themeIds.value[type][church]?.[name]
  }

  /** Every church's themes, in order, from the server */
  async function loadThemes(): Promise<SaveResult> {
    try {
      const list = await fetchThemes()
      const names: Record<ThemeType, Record<string, string[]>> = { character: {}, comingOfAge: {} }
      const ids: Record<ThemeType, Record<string, Record<string, string>>> = {
        character: {},
        comingOfAge: {}
      }
      for (const theme of list) {
        ;(names[theme.type][theme.church] ??= []).push(theme.name)
        ;(ids[theme.type][theme.church] ??= {})[theme.name] = theme.id
      }
      characterThemesDb.value = names.character
      comingOfAgeThemesDb.value = names.comingOfAge
      themeIds.value = ids
      return SAVED
    } catch (err) {
      return failed(err)
    }
  }

  async function addThemeOnServer(
    type: ThemeType,
    themeName: string,
    church: string
  ): Promise<SaveResult> {
    const name = themeName.trim()
    const problem = themeNameProblem(type, name, church)
    if (problem) return refused(problem)
    try {
      const saved = await createThemeOnServer(church, type, name)
      const db = type === 'character' ? characterThemesDb : comingOfAgeThemesDb
      ;(db.value[church] ??= []).push(saved.name)
      ;(themeIds.value[type][church] ??= {})[saved.name] = saved.id
      return SAVED
    } catch (err) {
      return failed(err)
    }
  }

  /** Rename on the server, which moves the church's students' records too; the same here */
  async function updateThemeOnServer(
    type: ThemeType,
    oldName: string,
    newName: string,
    church: string
  ): Promise<SaveResult> {
    const id = idOf(type, church, oldName)
    if (!id) return { success: false, message: t('stores.courses.themeNotFound') }
    const name = newName.trim()
    const problem = themeNameProblem(type, name, church, oldName)
    if (problem) return refused(problem)
    if (name === oldName) return SAVED
    try {
      await renameThemeOnServer(id, name)
    } catch (err) {
      return failed(err)
    }
    // The same here: the name in the list, and the students' records under it
    updateTheme(type, oldName, name, church)
    moveId(type, church, oldName, name)
    return SAVED
  }

  function moveId(type: ThemeType, church: string, oldName: string, newName: string) {
    const ids = themeIds.value[type][church]
    if (!ids?.[oldName]) return
    ids[newName] = ids[oldName]
    delete ids[oldName]
  }

  async function deleteThemeOnServer(
    type: ThemeType,
    themeName: string,
    church: string
  ): Promise<SaveResult> {
    const id = idOf(type, church, themeName)
    if (!id) return { success: false, message: t('stores.courses.themeNotFound') }
    try {
      await deleteThemeRequest(id)
    } catch (err) {
      return failed(err)
    }
    deleteTheme(type, themeName, church)
    delete themeIds.value[type][church]![themeName]
    return SAVED
  }

  return {
    getThemesByChurch,
    addTheme,
    studentsWithThemeRecords,
    deleteTheme,
    updateTheme,
    loadThemes,
    addThemeOnServer,
    updateThemeOnServer,
    deleteThemeOnServer
  }
}
