/**
 * What a student has typed about a course but not sent yet, so choosing another course, opening
 * another tab of the page or reloading doesn't lose it; likewise a caretaker's unsent replies to
 * students' notes.
 *
 * Kept in sessionStorage, not localStorage: churches share computers, and this goes when the
 * browser tab is closed. One person's at a time: signing out by hand or signing in as someone else
 * drops it; being signed out for inactivity doesn't (they come back to what they were writing).
 */
const KEY = 'superstart_note_drafts'

export interface NoteDraft {
  lecturer: string
  listenedAt: string
  notes: string
}

/** Unsent text on one course: a new record, and changes to existing ones by session id */
export interface CourseDrafts {
  entry?: NoteDraft
  edits?: Record<string, NoteDraft>
}

/** Unsent replies to one student, by course id */
export type ReplyDrafts = Record<string, string>

interface Stored {
  username: string
  courses: Record<string, CourseDrafts>
  /** By the student they are for */
  replies?: Record<string, ReplyDrafts>
}

function read(): Stored | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Stored | null
    return stored?.username && stored.courses ? stored : null
  } catch {
    return null
  }
}

/** Forget every draft (signing out) */
export function clearNoteDrafts(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* no sessionStorage: nothing was kept */
  }
}

/** Someone signed in: forget another person's drafts */
export function keepNoteDraftsOf(username: string): void {
  const stored = read()
  if (stored && stored.username !== username) clearNoteDrafts()
}

export function noteDraftsOf(username: string, courseId: string): CourseDrafts {
  const stored = read()
  return (stored?.username === username && stored.courses[courseId]) || {}
}

function ownDrafts(username: string) {
  const stored = read()
  if (stored?.username !== username) return { courses: {}, replies: {} }
  return { courses: stored.courses, replies: stored.replies ?? {} }
}

function write(drafts: Required<Stored>): void {
  if (Object.keys(drafts.courses).length + Object.keys(drafts.replies).length === 0)
    return clearNoteDrafts()
  try {
    sessionStorage.setItem(KEY, JSON.stringify(drafts))
  } catch {
    /* full or blocked: the text is still in the form */
  }
}

function change(username: string, courseId: string, update: (drafts: CourseDrafts) => void) {
  if (!username) return
  const { courses, replies } = ownDrafts(username)
  const drafts = courses[courseId] ?? {}
  update(drafts)
  if (drafts.edits && Object.keys(drafts.edits).length === 0) delete drafts.edits
  if (drafts.entry || drafts.edits) courses[courseId] = drafts
  else delete courses[courseId]
  write({ username, courses, replies })
}

/** Keep a new record being written; null once it is sent or emptied */
export function saveEntryDraft(username: string, courseId: string, draft: NoteDraft | null): void {
  change(username, courseId, (drafts) => {
    if (draft) drafts.entry = draft
    else delete drafts.entry
  })
}

/** Keep changes being made to an existing record; null once they are saved or cancelled */
export function saveEditDraft(
  username: string,
  courseId: string,
  sessionId: string,
  draft: NoteDraft | null
): void {
  change(username, courseId, (drafts) => {
    drafts.edits ??= {}
    if (draft) drafts.edits[sessionId] = draft
    else delete drafts.edits[sessionId]
  })
}

/** What `username` was still writing to `student` */
export function replyDraftsOf(username: string, student: string): ReplyDrafts {
  return ownDrafts(username).replies[student] ?? {}
}

/** Keep a reply being written; empty once it is sent or cleared */
export function saveReplyDraft(
  username: string,
  student: string,
  courseId: string,
  text: string
): void {
  if (!username || !student) return
  const { courses, replies } = ownDrafts(username)
  const drafts = replies[student] ?? {}
  if (text.trim()) drafts[courseId] = text
  else delete drafts[courseId]
  if (Object.keys(drafts).length) replies[student] = drafts
  else delete replies[student]
  write({ username, courses, replies })
}
