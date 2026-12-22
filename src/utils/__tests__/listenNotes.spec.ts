import { describe, it, expect } from 'vitest'
import type { ListenSession } from '@/types/courses'
import { notesCount, unansweredNotes } from '@/utils/listenNotes'

const listen = (createdAt: string, notes: string): ListenSession => ({
  id: createdAt,
  lecturer: '張牧師',
  listenedAt: '2026-10-01T10:00',
  notes,
  createdAt
})
const reply = (createdAt: string) => ({ createdAt })

describe('listenNotes', () => {
  const record = {
    notes: '',
    sessions: [
      listen('2026-10-01T02:00:00.000Z', '第一次'),
      listen('2026-10-08T02:00:00Z', '第二次'),
      listen('2026-10-15T02:00:00.000Z', '  ')
    ]
  }

  it('counts the listens that have notes', () => {
    expect(notesCount(record)).toBe(2)
    expect(notesCount({ notes: '舊的', sessions: [] })).toBe(1)
    expect(notesCount({ notes: ' ' })).toBe(0)
  })

  it('counts the notes written since the last reply', () => {
    expect(unansweredNotes(record, [])).toBe(2)
    expect(unansweredNotes(record, [reply('2026-10-02T00:00:00.000Z')])).toBe(1)
    // the last reply counts, in whatever order they come; a listen without notes needs none
    expect(
      unansweredNotes(record, [reply('2026-10-09T00:00:00Z'), reply('2026-10-02T00:00:00Z')])
    ).toBe(0)
  })

  it('goes by the last update for a record older than listens', () => {
    const old = { notes: '舊的', sessions: [], lastUpdated: '2026-10-05T00:00:00.000Z' }
    expect(unansweredNotes(old, [])).toBe(1)
    expect(unansweredNotes(old, [reply('2026-10-04T00:00:00.000Z')])).toBe(1)
    expect(unansweredNotes(old, [reply('2026-10-06T00:00:00.000Z')])).toBe(0)
  })
})
