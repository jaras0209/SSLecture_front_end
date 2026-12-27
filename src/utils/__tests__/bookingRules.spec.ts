import { describe, it, expect } from 'vitest'
import {
  bookingTimeProblem,
  confirmedTimeProblem,
  earliestConfirmation,
  recordingProblem,
  completionProblem,
  bookingStart,
  nowLocal,
  byWhatIsLeftToDo,
  overdueFor
} from '@/utils/bookingRules'

const now = new Date(2026, 10, 18, 14, 30) // local time
const booking = (status: string, proposedAt: string, confirmedAt?: string) => ({
  status,
  proposedAt,
  confirmedAt
})

describe('booking times', () => {
  it('must be still to come', () => {
    expect(nowLocal(now)).toBe('2026-11-18T14:30')
    expect(bookingTimeProblem('2026-11-18T14:31', now)).toBeNull()
    expect(bookingTimeProblem('2026-11-25T19:30:00', now)).toBeNull()
    expect(bookingTimeProblem('2026-11-18T14:30', now)).toBe('timePast')
    expect(bookingTimeProblem('2026-11-01T10:00', now)).toBe('timePast')
  })

  it('must be given, and real', () => {
    expect(bookingTimeProblem('', now)).toBe('timeRequired')
    expect(bookingTimeProblem('2026-11-31T10:00', now)).toBe('timeInvalid')
    expect(bookingTimeProblem('next Tuesday', now)).toBe('timeInvalid')
  })

  it('can be confirmed after the lecture was held, but not before it was booked', () => {
    const session = { createdAt: new Date(2026, 10, 10, 9, 15, 40).toISOString() }
    expect(earliestConfirmation(session)).toBe('2026-11-10T09:15')
    expect(confirmedTimeProblem('2026-11-15T19:30', session)).toBeNull()
    expect(confirmedTimeProblem('2026-11-10T09:15', session)).toBeNull()
    expect(confirmedTimeProblem('2099-01-01T10:00', session)).toBeNull()
    expect(confirmedTimeProblem('2026-11-10T09:14', session)).toBe('timeBeforeBooked')
    expect(confirmedTimeProblem('', session)).toBe('timeRequired')
    expect(confirmedTimeProblem('2026-11-31T10:00', session)).toBe('timeInvalid')
    // when it was booked isn't known: nothing to compare with
    expect(confirmedTimeProblem('2026-01-01T10:00', { createdAt: '' })).toBeNull()
  })
})

describe('recording what happened', () => {
  it('starts at the confirmed time, or the proposed one until then', () => {
    expect(bookingStart(booking('pending', '2026-11-20T10:00'))).toBe('2026-11-20T10:00')
    expect(bookingStart(booking('confirmed', '2026-11-20T10:00', '2026-11-21T09:00'))).toBe(
      '2026-11-21T09:00'
    )
  })

  it('waits for a confirmed time that has been reached', () => {
    expect(recordingProblem(booking('pending', '2026-11-01T10:00'), now)).toBe('notConfirmed')
    expect(recordingProblem(booking('cancelled', '2026-11-01T10:00'), now)).toBe('notConfirmed')
    expect(
      recordingProblem(booking('confirmed', '2026-11-01T10:00', '2026-11-18T15:00'), now)
    ).toBe('notStarted')
    expect(
      recordingProblem(booking('confirmed', '2026-11-01T10:00', '2026-11-18T14:30'), now)
    ).toBeNull()
  })

  it('lets attendance be corrected after completion, but completes a booking only once', () => {
    const done = booking('completed', '2026-11-01T10:00', '2026-11-01T10:00')
    expect(recordingProblem(done, now)).toBeNull()
    expect(completionProblem(done, now)).toBe('notConfirmed')
    expect(
      completionProblem(booking('confirmed', '2026-11-01T10:00', '2026-11-01T10:00'), now)
    ).toBeNull()
  })
})

describe('overdueFor', () => {
  const at = '2026-11-18T14:30'
  it('says what an open booking waits for once its time has come', () => {
    expect(overdueFor(booking('confirmed', '2026-12-01T10:00', at), at)).toBe('toRecord')
    expect(overdueFor(booking('pending', '2026-11-18T14:00:00'), at)).toBe('unconfirmed')
  })

  it('is null before that, and for what is over', () => {
    expect(overdueFor(booking('confirmed', '2026-11-01T10:00', '2026-11-18T14:31'), at)).toBeNull()
    expect(overdueFor(booking('pending', '2026-11-18T14:31'), at)).toBeNull()
    expect(overdueFor(booking('completed', '2026-11-01T10:00'), at)).toBeNull()
    expect(overdueFor(booking('cancelled', '2026-11-01T10:00'), at)).toBeNull()
  })
})

describe('byWhatIsLeftToDo', () => {
  it('puts what is overdue first, then what is open, soonest on top, then what is over, latest on top', () => {
    const b = (id: string, status: string, proposedAt: string, confirmedAt?: string) => ({
      id,
      status,
      proposedAt,
      confirmedAt
    })
    const sorted = [
      b('done-early', 'completed', '2026-01-01T10:00'),
      b('confirmed-late', 'confirmed', '2026-01-02T10:00', '2026-06-02T10:00'),
      b('cancelled', 'cancelled', '2026-03-01T10:00'),
      b('unconfirmed', 'pending', '2026-02-10T10:00'),
      b('to-record', 'confirmed', '2026-05-01T10:00', '2026-02-01T10:00'),
      b('pending-late', 'pending', '2026-09-01T10:00'),
      b('done-late', 'completed', '2026-05-01T10:00'),
      b('confirmed-soon', 'confirmed', '2026-04-01T10:00'),
      b('pending-soon', 'pending', '2026-08-01T10:00')
    ].sort(byWhatIsLeftToDo('2026-02-20T10:00'))
    expect(sorted.map((x) => x.id)).toEqual([
      'to-record',
      'unconfirmed',
      'pending-soon',
      'pending-late',
      'confirmed-soon',
      'confirmed-late',
      'done-late',
      'cancelled',
      'done-early'
    ])
  })
})
