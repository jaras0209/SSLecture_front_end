import { describe, it, expect, afterEach, vi } from 'vitest'
import { useBookingRecord } from '@/composables/useBookingRecord'
import { useCoursesStore } from '@/stores/courses'
import * as backendMode from '@/utils/backendMode'
import { withSetup } from '@/__tests__/helpers'

const item = {
  session: {
    courseId: 'bible-01',
    proposedAt: '2026-05-01T10:00',
    confirmedAt: '2026-05-02T14:00'
  },
  attendee: { studentUsername: 'student' }
}

function prepare(notes: string, listenedAt = '2026-05-02T14:00') {
  const use = withSetup(() => useBookingRecord())
  const courses = useCoursesStore()
  courses.progressDb = {}
  const added = courses.addListenSession('student', 'bible-01', {
    lecturer: '李恩典 牧師',
    listenedAt,
    notes
  })
  expect(added.success).toBe(true)
  const noted = () => courses.getStudentProgress('student', 'bible-01').sessions.map((s) => s.notes)
  return { ...use, courses, noted }
}

describe('useBookingRecord', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('adds a reflection written later to the record made without one', async () => {
    const { carryOver, noted } = prepare('')
    expect(await carryOver(item, '', '很有收穫')).toBe('changed')
    expect(noted()).toEqual(['很有收穫'])
  })

  it('changes the record that said the same', async () => {
    const { carryOver, noted } = prepare('很有收穫')
    expect(await carryOver(item, '很有收穫', '更有收穫')).toBe('changed')
    expect(noted()).toEqual(['更有收穫'])
  })

  it("leaves what the student wrote there by hand, other days, and doesn't clear it", async () => {
    const own = prepare('自己寫的')
    expect(await own.carryOver(item, '很有收穫', '更有收穫')).toBe('none')
    expect(await own.carryOver(item, '自己寫的', '')).toBe('none')
    expect(await own.carryOver(item, '自己寫的', '自己寫的')).toBe('none')
    expect(own.noted()).toEqual(['自己寫的'])

    const otherDay = prepare('', '2026-05-01T10:00')
    expect(await otherDay.carryOver(item, '', '很有收穫')).toBe('none')
    expect(otherDay.noted()).toEqual([''])
  })

  it('says so when the server could not change the record', async () => {
    const { carryOver, courses } = prepare('')
    vi.spyOn(backendMode, 'usesBackend').mockReturnValue(true)
    const save = vi
      .spyOn(courses, 'updateListenSessionOnServer')
      .mockResolvedValue({ success: false, message: 'x' })
    expect(await carryOver(item, '', '很有收穫')).toBe('failed')
    expect(save).toHaveBeenCalledWith('student', 'bible-01', expect.any(String), {
      notes: '很有收穫'
    })
  })
})
