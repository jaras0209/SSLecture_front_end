import { describe, it, expect } from 'vitest'
import { daysSince, latest, quietDays, QUIET_DAYS } from '@/utils/activity'

/** Local noon, `days` before 2026-12-31 */
const ago = (days: number) => new Date(2026, 11, 31 - days, 12).toISOString()
const NOW = '2026-12-31T09:00'

describe('daysSince', () => {
  it('counts calendar days, not periods of 24 hours', () => {
    expect(daysSince(new Date(2026, 11, 30, 23, 59).toISOString(), '2026-12-31T00:01')).toBe(1)
    expect(daysSince(ago(0), NOW)).toBe(0) // later today (a clock a little ahead)
    expect(daysSince(ago(40), NOW)).toBe(40)
  })

  it('knows when there is nothing to count from', () => {
    expect(daysSince(undefined, NOW)).toBeNull()
    expect(daysSince('', NOW)).toBeNull()
    expect(daysSince('?', NOW)).toBeNull()
  })
})

describe('latest', () => {
  it('compares moments, whatever way they are written', () => {
    // half past nine in the evening in UTC is later than the local morning of that day
    expect(latest('2026-12-01T09:00', undefined, '2026-12-01T21:30:00.000Z', '')).toBe(
      '2026-12-01T21:30:00.000Z'
    )
    expect(latest('2026-12-03T09:00', '2026-12-01T21:30:00.000Z')).toBe('2026-12-03T09:00')
    expect(latest(undefined, '')).toBe('')
  })
})

describe('quietDays', () => {
  const student = (days: number, completedCount = 3) => ({ lastActive: ago(days), completedCount })

  it(`speaks up from ${QUIET_DAYS} days on`, () => {
    expect(quietDays(student(QUIET_DAYS - 1), 30, NOW)).toBe(0)
    expect(quietDays(student(QUIET_DAYS), 30, NOW)).toBe(QUIET_DAYS)
  })

  it('counts from registration for who has not started', () => {
    const fresh = (days: number) => ({ lastActive: '', registeredAt: ago(days), completedCount: 0 })
    expect(quietDays(fresh(30), 30, NOW)).toBe(30)
    expect(quietDays(fresh(QUIET_DAYS - 1), 30, NOW)).toBe(0)
    // once started, only what they did last counts
    expect(quietDays({ ...student(3), registeredAt: ago(90) }, 30, NOW)).toBe(0)
  })

  it('leaves alone those who have finished, or about whom nothing is known', () => {
    expect(quietDays(student(90, 30), 30, NOW)).toBe(0)
    expect(quietDays({ lastActive: '', completedCount: 0 }, 30, NOW)).toBe(0)
  })
})
