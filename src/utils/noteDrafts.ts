/**
 * What a student has typed about a course but not sent yet, so choosing another course, opening
 * another tab of the page or reloading doesn't lose it.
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

interface Stored {
  username: string
  courses: Record<string, CourseDrafts>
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

function change(username: string, courseId: string, update: (drafts: CourseDrafts) => void) {
  if (!username) return
  const stored = read()
  const courses = stored?.username === username ? stored.courses : {}
  const drafts = courses[courseId] ?? {}
  update(drafts)
  if (drafts.edits && Object.keys(drafts.edits).length === 0) delete drafts.edits
  if (drafts.entry || drafts.edits) courses[courseId] = drafts
  else delete courses[courseId]
  if (Object.keys(courses).length === 0) return clearNoteDrafts()
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ username, courses } satisfies Stored))
  } catch {
    /* full or blocked: the text is still in the form */
  }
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
