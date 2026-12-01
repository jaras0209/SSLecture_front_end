/**
 * @file src/stores/parts/shiningBackend.ts
 * @description 閃耀計畫與專題主題：呼叫後端的版本（usesBackend() 時，見 utils/backendMode.ts；第二階段）。
 *
 * 端點見 docs/backend_api_spec.md 第 7 節。前端把回應放進原本的資料（`shiningProjectDb`、
 * `characterThemesDb`、`comingOfAgeThemesDb`），所以畫面照常運作。
 */
import type { ShiningProject } from '@/types/courses'
import { withShiningDefaults } from '@/stores/parts/shiningProject'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '@/utils/api'

type Lectures = Record<string, { speaker: string; date: string }>

interface ShiningView {
  username: string
  name: string
  birthday: string
  church: string
  schoolGrade: string
  faithPhase1: Record<string, boolean>
  faithPhase2: Record<string, boolean>
  advancedChallenges: Record<string, boolean>
  customChallenge: string
  characterLectures: Lectures
  comingOfAgeTopics: Lectures
}

export type ThemeType = 'character' | 'comingOfAge'

export interface ThemeView {
  id: string
  church: string
  type: ThemeType
  name: string
  sortOrder: number
}

/** A Shining Project as the app keeps it */
export function shiningRecord(v: ShiningView): ShiningProject {
  return withShiningDefaults({
    name: v.name ?? '',
    birthday: v.birthday ?? '',
    church: v.church ?? '',
    schoolGrade: v.schoolGrade ?? '',
    faithPhase1: v.faithPhase1 as ShiningProject['faithPhase1'],
    faithPhase2: v.faithPhase2 as ShiningProject['faithPhase2'],
    advancedChallenges: v.advancedChallenges as ShiningProject['advancedChallenges'],
    customChallenge: v.customChallenge ?? '',
    characterLectures: v.characterLectures ?? {},
    comingOfAgeTopics: v.comingOfAgeTopics ?? {}
  })
}

const shiningPath = (username: string) => `/shining/${encodeURIComponent(username)}`

export async function fetchShining(username: string): Promise<ShiningProject> {
  return shiningRecord(await apiGet<ShiningView>(shiningPath(username)))
}

/** The Shining Projects of every student this person may see (only those with one) */
export async function fetchShiningOverview(): Promise<Record<string, ShiningProject>> {
  const data = await apiGet<Record<string, ShiningView>>('/shining')
  return Object.fromEntries(Object.entries(data).map(([u, v]) => [u, shiningRecord(v)]))
}

/** Change only the fields given; returns the whole project as the server now has it */
export async function patchShining(
  username: string,
  body: Partial<
    Pick<ShiningProject, 'name' | 'birthday' | 'church' | 'schoolGrade' | 'customChallenge'> & {
      faithPhase1: Record<string, boolean>
      faithPhase2: Record<string, boolean>
      advancedChallenges: Record<string, boolean>
      characterLectures: Lectures
      comingOfAgeTopics: Lectures
    }
  >
): Promise<ShiningProject> {
  return shiningRecord(await apiPatch<ShiningView>(shiningPath(username), body))
}

export function fetchThemes(): Promise<ThemeView[]> {
  return apiGet<ThemeView[]>('/themes')
}

export function createThemeOnServer(church: string, type: ThemeType, name: string) {
  return apiPost<ThemeView>('/themes', { church, type, name })
}

export function renameThemeOnServer(id: string, name: string) {
  return apiPut<ThemeView>(`/themes/${encodeURIComponent(id)}`, { name })
}

export function deleteThemeOnServer(id: string) {
  return apiDelete<{ id: string; studentsWithRecords: number }>(`/themes/${encodeURIComponent(id)}`)
}
