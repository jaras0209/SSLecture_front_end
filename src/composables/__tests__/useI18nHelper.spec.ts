import { describe, it, expect, afterEach } from 'vitest'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { setLocale } from '@/i18n'
import { withSetup } from '@/__tests__/helpers'

// Intl may put a narrow or non-breaking space between date and time, depending on the
// Node / ICU version; compare with plain spaces
const plainSpaces = (text: string) => text.replace(/\s+/g, ' ')

describe('useI18nHelper()', () => {
  afterEach(async () => {
    await setLocale('zh-TW')
  })

  it('translates roles, booking statuses and dynamic keys in the current locale', async () => {
    const { tRole, tStatus, tDynamic } = withSetup(() => useI18nHelper())
    expect(tRole('teacher')).toBe('輔導教師')
    expect(tStatus('pending')).toBe('待確認')
    expect(tDynamic('passwordStrength.strong')).toBe('強密碼')

    await setLocale('en')
    expect(tRole('teacher')).not.toBe('輔導教師')
    expect(tRole('teacher')).toMatch(/teacher/i)
  })

  it('formats timestamps for the current locale', async () => {
    const { tDateTime } = withSetup(() => useI18nHelper())
    expect(tDateTime(undefined)).toBe('')
    const zh = tDateTime('2026-10-28T06:30:00.000Z')
    expect(zh).toContain('2026')

    await setLocale('en')
    expect(tDateTime('2026-10-28T06:30:00.000Z')).not.toBe(zh)
  })

  it('shows a booking time in the current language, marking a time that is only proposed', async () => {
    const helper = withSetup(() => useI18nHelper())
    const tBookingTime = (s: Parameters<typeof helper.tBookingTime>[0]) =>
      plainSpaces(helper.tBookingTime(s))
    const pending = { proposedAt: '2099-02-01T14:00', status: 'pending' }
    const confirmed = { ...pending, confirmedAt: '2099-02-03T09:30', status: 'confirmed' }
    expect(tBookingTime(pending)).toBe('2099/02/01 14:00（提議）')
    expect(tBookingTime(confirmed)).toBe('2099/02/03 09:30')
    // a cancelled booking that never got a time is not "proposed" any more
    expect(tBookingTime({ ...pending, status: 'cancelled' })).toBe('2099/02/01 14:00')

    await setLocale('en')
    expect(tBookingTime(pending)).toBe('02/01/2099, 14:00 (Proposed)')
    expect(tBookingTime(confirmed)).toBe('02/03/2099, 09:30')
  })

  it('formats a date without the time for the current locale', async () => {
    const { tDate } = withSetup(() => useI18nHelper())
    expect(tDate(undefined)).toBe('')
    expect(tDate('2026-11-07T10:00')).toBe('2026/11/07')
    expect(tDate('not a date')).toBe('not a date')
    await setLocale('en')
    expect(tDate('2026-11-07T10:00')).toBe('11/07/2026')
  })

  it("shows a lecturer's title in the current language, old Chinese ones included", async () => {
    const { tLecturerTitle } = withSetup(() => useI18nHelper())
    expect(tLecturerTitle('pastor')).toBe('牧師')
    expect(tLecturerTitle('傳道')).toBe('傳道人')
    expect(tLecturerTitle('執事')).toBe('執事')
    expect(tLecturerTitle(undefined)).toBe('')

    await setLocale('en')
    expect(tLecturerTitle('pastor')).toBe('Pastor')
    expect(tLecturerTitle('牧師')).toBe('Pastor')
    expect(tLecturerTitle('輔導')).toBe('Counselor')
    expect(tLecturerTitle('執事')).toBe('執事')
  })

  it("shows a listen session's lecturer with the title in the current language", async () => {
    const { tLecturerLabel } = withSetup(() => useI18nHelper())
    expect(tLecturerLabel('張牧師 pastor')).toBe('張牧師 牧師')
    expect(tLecturerLabel('張牧師 牧師')).toBe('張牧師 牧師')
    expect(tLecturerLabel('王老師')).toBe('王老師') // no title
    expect(tLecturerLabel('客座 執事')).toBe('客座 執事') // a title it doesn't know
    expect(tLecturerLabel('')).toBe('')

    await setLocale('en')
    expect(tLecturerLabel('張牧師 牧師')).toBe('張牧師 Pastor')
    expect(tLecturerLabel('林輔導 輔導')).toBe('林輔導 Counselor')
  })

  it('joins names as the current language lists them', async () => {
    const { tList } = withSetup(() => useI18nHelper())
    expect(tList(['媽媽', '爸爸'])).toBe('媽媽、爸爸')
    expect(tList(['甲', '乙', '丙'])).toBe('甲、乙、丙')
    expect(tList(['媽媽'])).toBe('媽媽')
    expect(tList([])).toBe('')

    await setLocale('en')
    expect(tList(['Mom', 'Dad'])).toBe('Mom and Dad')
    expect(tList(['A', 'B', 'C'])).toBe('A, B, and C')
  })

  it('says how many days ago something was, by calendar day', async () => {
    const { tDaysAgo } = withSetup(() => useI18nHelper())
    const now = new Date(2026, 10, 10, 9, 0).getTime()
    expect(tDaysAgo(new Date(2026, 10, 10, 1, 0).getTime(), now)).toBe('今天')
    expect(tDaysAgo(new Date(2026, 10, 9, 23, 59).getTime(), now)).toBe('昨天')
    expect(tDaysAgo(new Date(2026, 10, 1, 12, 0).getTime(), now)).toBe('9 天前')
    await setLocale('en')
    expect(tDaysAgo(new Date(2026, 10, 9, 23, 59).getTime(), now)).toBe('yesterday')
    expect(tDaysAgo(new Date(2026, 10, 7).getTime(), now)).toBe('3 days ago')
  })

  it('says how many calendar days until a time', async () => {
    const { tDaysUntil } = withSetup(() => useI18nHelper())
    const now = '2026-11-10T23:30'
    expect(tDaysUntil('2026-11-10T23:45', now)).toBe('今天')
    expect(tDaysUntil('2026-11-11T00:10', now)).toBe('明天')
    expect(tDaysUntil('2026-11-15T10:00', now)).toBe('5 天後')
    await setLocale('en')
    expect(tDaysUntil('2026-11-11T00:10', now)).toBe('tomorrow')
  })
})
