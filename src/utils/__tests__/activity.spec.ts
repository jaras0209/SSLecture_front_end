import { describe, it, expect } from 'vitest'
import { daysSince, quietDays, QUIET_DAYS } from '@/utils/activity'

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

describe('quietDays', () => {
  const student = (days: number, completedCount = 3) => ({ lastActive: ago(days), completedCount })

  it(`speaks up from ${QUIET_DAYS} days on`, () => {
    expect(quietDays(student(QUIET_DAYS - 1), 30, NOW)).toBe(0)
    expect(quietDays(student(QUIET_DAYS), 30, NOW)).toBe(QUIET_DAYS)
  })

  it('leaves alone those who have finished, or not started', () => {
    expect(quietDays(student(90, 30), 30, NOW)).toBe(0)
    expect(quietDays({ lastActive: '', completedCount: 0 }, 30, NOW)).toBe(0)
  })
})
