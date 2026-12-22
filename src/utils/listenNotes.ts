import type { ListenSession } from '@/types/courses'

/**
 * How many notes a course's record holds: one for each listen that has some. Records older than
 * listens kept a single note on the record itself.
 */
export function notesCount(record: { notes?: string; sessions?: ListenSession[] }): number {
  if (record.sessions?.length) return record.sessions.filter((s) => s.notes?.trim()).length
  return record.notes?.trim() ? 1 : 0
}
