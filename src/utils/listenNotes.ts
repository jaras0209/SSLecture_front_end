import type { ListenSession } from '@/types/courses'

/**
 * How many notes a course's record holds: one for each listen that has some. Records older than
 * listens kept a single note on the record itself.
 */
export function notesCount(record: { notes?: string; sessions?: ListenSession[] }): number {
  if (record.sessions?.length) return record.sessions.filter((s) => s.notes?.trim()).length
  return record.notes?.trim() ? 1 : 0
}

/**
 * Notes written since the last reply on that course, i.e. what a caretaker still has to answer.
 * A reply answers every note written before it.
 */
export function unansweredNotes(
  record: { notes?: string; sessions?: ListenSession[]; lastUpdated?: string },
  replies: { createdAt: string }[]
): number {
  const lastReply = Math.max(0, ...replies.map((f) => Date.parse(f.createdAt) || 0))
  if (!lastReply) return notesCount(record)
  const since = (at?: string) => Date.parse(at ?? '') > lastReply
  if (record.sessions?.length)
    return record.sessions.filter((s) => s.notes?.trim() && since(s.createdAt)).length
  return record.notes?.trim() && since(record.lastUpdated) ? 1 : 0
}
