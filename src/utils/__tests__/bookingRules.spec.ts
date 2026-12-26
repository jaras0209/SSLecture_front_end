import { describe, it, expect } from 'vitest'
import {
  bookingTimeProblem,
  recordingProblem,
  completionProblem,
  bookingStart,
  nowLocal,
  byWhatIsLeftToDo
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

describe('byWhatIsLeftToDo', () => {
  it('puts what is open first, soonest on top, then what is over, latest on top', () => {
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
      b('pending-late', 'pending', '2026-09-01T10:00'),
      b('done-late', 'completed', '2026-05-01T10:00'),
      b('confirmed-soon', 'confirmed', '2026-04-01T10:00'),
      b('pending-soon', 'pending', '2026-08-01T10:00')
    ].sort(byWhatIsLeftToDo)
    expect(sorted.map((x) => x.id)).toEqual([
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
