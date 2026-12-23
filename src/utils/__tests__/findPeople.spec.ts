import { describe, it, expect } from 'vitest'
import { matchesPerson } from '@/utils/findPeople'

describe('matchesPerson', () => {
  const account = { realName: '王小明', displayName: 'Sunny' }

  it('looks in the real name, nickname and username, in any case', () => {
    expect(matchesPerson('小明', 'ming01', account)).toBe(true)
    expect(matchesPerson(' sunny ', 'ming01', account)).toBe(true)
    expect(matchesPerson('MING', 'ming01', account)).toBe(true)
    expect(matchesPerson('小華', 'ming01', account)).toBe(false)
  })

  it('matches everyone when nothing is typed, and accounts without names by username', () => {
    expect(matchesPerson('  ', 'ming01', account)).toBe(true)
    expect(matchesPerson('ming', 'ming01')).toBe(true)
    expect(matchesPerson('小明', 'ming01', {})).toBe(false)
  })
})
