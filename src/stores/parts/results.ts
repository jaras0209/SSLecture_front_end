/**
 * @file src/stores/parts/results.ts
 * @description What the courses and bookings stores' checked saves return.
 */
import { translate as t } from '@/i18n'
import { MAX_LENGTH } from '@/utils/limits'
import type { RuleProblem } from '@/utils/recordRules'

/** Outcome of a save that checks its input first */
export interface SaveResult {
  success: boolean
  message: string
}

export const refused = (problem: RuleProblem): SaveResult => ({
  success: false,
  message: t(`stores.courses.${problem}`, {
    max: MAX_LENGTH.lecturerName,
    notesMax: MAX_LENGTH.sessionNotes
  })
})
export const SAVED: SaveResult = { success: true, message: '' }
