/**
 * @file src/utils/bookingRules.ts
 * @description When a booking may be proposed, confirmed and recorded. A booking arranges a
 * lecture yet to come; what happened there (completion, attendance, feedback) can only be
 * recorded once it has started. A lecture held before anyone confirmed its time can still be
 * confirmed, so that it can be recorded. Same rules as the API (docs/backend_api_spec.md 第 10 節),
 * checked by the bookings store's actions before saving.
 *
 * Times are local wall time ("2026-11-20T19:30"), which compare correctly as strings.
 */

import { toLocalDateTimeInput } from '@/utils/datetime'

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/

/** A key under stores.bookings in the language files */
export type BookingProblem =
  | 'timeRequired'
  | 'timeInvalid'
  | 'timePast'
  | 'timeBeforeBooked'
  | 'notPending'
  | 'notConfirmed'
  | 'notStarted'

/** The current time as a datetime-local value: a new booking must be later than this */
export function nowLocal(now: Date = new Date()): string {
  return toLocalDateTimeInput(now)
}

/** When a booking starts: the confirmed time, or the proposed one until it is confirmed */
export function bookingStart(session: { proposedAt: string; confirmedAt?: string }): string {
  return session.confirmedAt || session.proposedAt
}

/**
 * What an open booking whose time has come waits for: its time was agreed, so record who came
 * ('toRecord'), or never was ('unconfirmed': confirm when it was held, agree on another time, or
 * cancel it). Null: nothing yet.
 */
export function overdueFor(
  session: { status: string; proposedAt: string; confirmedAt?: string },
  now: string = nowLocal()
): 'toRecord' | 'unconfirmed' | null {
  if (session.status !== 'pending' && session.status !== 'confirmed') return null
  if (bookingStart(session).slice(0, 16) > now) return null
  return session.status === 'confirmed' ? 'toRecord' : 'unconfirmed'
}

/**
 * The order bookings are listed in: those whose time has come but are still open, then to be
 * confirmed, then confirmed, each soonest first; after them what is completed or cancelled,
 * latest first.
 */
export function byWhatIsLeftToDo(now: string = nowLocal()) {
  type S = { status: string; proposedAt: string; confirmedAt?: string }
  const CLOSED = 3
  const rank = (s: S) =>
    overdueFor(s, now) ? 0 : s.status === 'pending' ? 1 : s.status === 'confirmed' ? 2 : CLOSED
  return (a: S, b: S): number => {
    const byTime = bookingStart(a).localeCompare(bookingStart(b))
    return rank(a) - rank(b) || (rank(a) < CLOSED ? byTime : -byTime)
  }
}

function isRealDate(value: string): boolean {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number) as [number, number, number]
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

function timeProblem(time: string): BookingProblem | null {
  if (!time) return 'timeRequired'
  if (!DATE_TIME.test(time) || !isRealDate(time)) return 'timeInvalid'
  return null
}

/** What is wrong with the time proposed for a new booking, or null: it must be still to come */
export function bookingTimeProblem(time: string, now: Date = new Date()): BookingProblem | null {
  return timeProblem(time) ?? (time.slice(0, 16) <= nowLocal(now) ? 'timePast' : null)
}

/** The earliest time a booking can be confirmed at, as a datetime-local value: when it was made */
export function earliestConfirmation(session: { createdAt: string }): string {
  const made = new Date(session.createdAt)
  return Number.isNaN(made.getTime()) ? '' : nowLocal(made)
}

/**
 * What is wrong with the time confirmed for a booking, or null. It may have passed (the lecture
 * was held, and confirming was forgotten), but not before the booking was made.
 */
export function confirmedTimeProblem(
  time: string,
  session: { createdAt: string }
): BookingProblem | null {
  return (
    timeProblem(time) ??
    (time.slice(0, 16) < earliestConfirmation(session) ? 'timeBeforeBooked' : null)
  )
}

/**
 * Why attendance can't be recorded for a booking yet, or null: its time must be confirmed and
 * reached. A completed booking stays open to corrections (e.g. by the lecturer afterwards).
 */
export function recordingProblem(
  session: { status: string; proposedAt: string; confirmedAt?: string },
  now: Date = new Date()
): BookingProblem | null {
  if (session.status !== 'confirmed' && session.status !== 'completed') return 'notConfirmed'
  if (bookingStart(session).slice(0, 16) > nowLocal(now)) return 'notStarted'
  return null
}

/** Why a booking can't be marked done yet, or null: confirmed, and started */
export function completionProblem(
  session: { status: string; proposedAt: string; confirmedAt?: string },
  now: Date = new Date()
): BookingProblem | null {
  if (session.status !== 'confirmed') return 'notConfirmed'
  return recordingProblem(session, now)
}
