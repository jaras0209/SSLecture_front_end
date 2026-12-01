/**
 * @file src/stores/parts/teachingStats.ts
 * @description The courses store's yearly teaching statistics (年度教學人次申報).
 */
import type { Ref } from 'vue'
import type { TeachingStats, TeachingStatsDb } from '@/types/courses'
import { nowIso } from '@/utils/datetime'
import { ApiError, apiGet, apiPut } from '@/utils/api'
import { SAVED, type SaveResult } from '@/stores/parts/results'

/** `GET /teaching-stats`, `PUT /teaching-stats/:teacher/:year` */
interface StatView {
  teacherUsername: string
  year: number
  church?: string | null
  oneOnOne30: number
  oneToMany30: number
  oneOnOneShining: number
  oneToManyShining: number
  submittedAt?: string | null
}

function statRecord(v: StatView): TeachingStats {
  return {
    teacherUsername: v.teacherUsername,
    year: v.year,
    church: v.church ?? '',
    oneOnOne30: v.oneOnOne30,
    oneToMany30: v.oneToMany30,
    oneOnOneShining: v.oneOnOneShining,
    oneToManyShining: v.oneToManyShining,
    submittedAt: v.submittedAt ?? undefined
  }
}

/** A failed call as a result for the page; anything unexpected is rethrown */
function failed(err: unknown): SaveResult {
  if (err instanceof ApiError) return { success: false, message: err.message }
  throw err
}

export function createTeachingStats({
  teachingStatsDb
}: {
  teachingStatsDb: Ref<TeachingStatsDb>
}) {
  // ── Teaching Stats Actions ──────────────────────────────

  /**
   * 教師填報或更新某年度的教學人次統計
   */
  function saveTeachingStats(
    teacherUsername: string,
    year: number,
    church: string,
    stats: Omit<TeachingStats, 'teacherUsername' | 'year' | 'church' | 'submittedAt'>
  ): void {
    const key = `${teacherUsername}_${year}`
    teachingStatsDb.value[key] = {
      teacherUsername,
      year,
      church,
      ...stats,
      submittedAt: nowIso()
    }
  }

  /**
   * 取得指定教師在某年度的統計（若無則回傳預設空值）
   */
  function getTeachingStats(teacherUsername: string, year: number): TeachingStats {
    const key = `${teacherUsername}_${year}`
    return (
      teachingStatsDb.value[key] ?? {
        teacherUsername,
        year,
        church: '',
        oneOnOne30: 0,
        oneToMany30: 0,
        oneOnOneShining: 0,
        oneToManyShining: 0
      }
    )
  }

  /**
   * 取得所有教師的統計（可選年份篩選）；SS 中央用
   */
  function getAllTeachingStats(year?: number): TeachingStats[] {
    const all = Object.values(teachingStatsDb.value)
    if (year !== undefined) {
      return all.filter((s) => s.year === year)
    }
    return all
  }

  // ── With the backend (phase 2; utils/backendMode.ts) ──────────────────────

  /** The stats this person may see: a teacher's own, or everyone's for an admin */
  async function loadTeachingStats(): Promise<SaveResult> {
    try {
      const list = await apiGet<StatView[]>('/teaching-stats')
      teachingStatsDb.value = Object.fromEntries(
        list.map((v) => [`${v.teacherUsername}_${v.year}`, statRecord(v)])
      )
      return SAVED
    } catch (err) {
      return failed(err)
    }
  }

  async function saveTeachingStatsOnServer(
    teacherUsername: string,
    year: number,
    stats: Omit<TeachingStats, 'teacherUsername' | 'year' | 'church' | 'submittedAt'>
  ): Promise<SaveResult> {
    try {
      const saved = await apiPut<StatView>(
        `/teaching-stats/${encodeURIComponent(teacherUsername)}/${year}`,
        stats
      )
      teachingStatsDb.value[`${teacherUsername}_${year}`] = statRecord(saved)
      return SAVED
    } catch (err) {
      return failed(err)
    }
  }

  return {
    saveTeachingStats,
    getTeachingStats,
    getAllTeachingStats,
    loadTeachingStats,
    saveTeachingStatsOnServer
  }
}
