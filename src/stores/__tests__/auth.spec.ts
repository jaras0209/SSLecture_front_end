import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { translate as t } from '@/i18n'
import { flushPersistence } from '@/utils/persist'
import { sessionMeta } from '@/utils/session'

describe('useAuthStore', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  // ── login ────────────────────────────────────────────────────────────────

  describe('login()', () => {
    it('returns failure when account does not exist', () => {
      const auth = useAuthStore()
      const result = auth.login('ghost', '123456')
      expect(result.success).toBe(false)
      expect(result.message).toBeTruthy() // message is i18n-translated; locale depends on test env
    })

    it('gives the same answer for an unknown account and a wrong password', () => {
      const auth = useAuthStore()
      const unknown = auth.login('ghost', '123456')
      const wrong = auth.login('student', 'wrong_password')
      expect(unknown).toEqual({ success: false, message: t('stores.auth.invalidCredentials') })
      expect(wrong).toEqual(unknown) // trying names can't tell which accounts exist
    })

    it('returns failure when password is wrong', () => {
      const auth = useAuthStore()
      const result = auth.login('student', 'wrong_password')
      expect(result.success).toBe(false)
      expect(result.message).toBeTruthy()
    })

    it('sets currentUser on successful login', () => {
      const auth = useAuthStore()
      const result = auth.login('student', '123456')
      expect(result.success).toBe(true)
      expect(auth.currentUser?.username).toBe('student')
      expect(auth.currentUser?.role).toBe('student')
      expect(auth.isAuthenticated).toBe(true)
    })

    it('says to set a new password first, rather than just "signed in", when one is required', () => {
      const auth = useAuthStore()
      expect(auth.login('student', '123456').message).toBe(t('stores.auth.loginSuccess'))
      auth.logout()
      auth.usersDb.student.mustChangePassword = true
      expect(auth.login('student', '123456').message).toBe(t('stores.auth.loginMustChangePassword'))
    })

    it('times the sign-in, remembered only when asked, and stops on sign-out', () => {
      const auth = useAuthStore()
      auth.login('student', '123456')
      expect(sessionMeta()?.remember).toBe(false)
      auth.logout()
      expect(sessionMeta()).toBeNull()
      auth.login('student', '123456', true)
      expect(sessionMeta()?.remember).toBe(true)
    })

    it('records lastLoginAt after login', () => {
      const auth = useAuthStore()
      auth.login('teacher', '123456')
      expect(auth.currentUser?.lastLoginAt).toBeTruthy()
    })

    it('keeps when the account was last used before, to show as the last sign-in', () => {
      const auth = useAuthStore()
      auth.usersDb.teacher.lastLoginAt = undefined
      auth.login('teacher', '123456')
      expect(auth.currentUser?.previousLoginAt).toBeUndefined()
      auth.usersDb.teacher.lastLoginAt = '2026-01-02T03:04:05.000Z'
      auth.login('teacher', '123456')
      expect(auth.currentUser?.previousLoginAt).toBe('2026-01-02T03:04:05.000Z')
    })
  })

  // ── register ─────────────────────────────────────────────────────────────

  describe('deleted accounts', () => {
    it('keep their name taken, so nobody new sees the records kept under it', async () => {
      const auth = useAuthStore()
      const { useCoursesStore } = await import('@/stores/courses')
      const courses = useCoursesStore()
      const courseId = courses.courses[0].id
      courses.addListenSession('student', courseId, {
        lecturer: '張牧師',
        listenedAt: '2026-01-01T10:00',
        notes: '私人心得'
      })

      auth.deleteAccount('student')
      expect(auth.usersDb.student).toBeUndefined()
      // the records stay, as history
      expect(courses.getStudentProgress('student', courseId).sessions).toHaveLength(1)

      for (const name of ['student', 'STUDENT']) {
        const r = auth.register(name, 'Another#2026', 'student', '愛與話語')
        expect(r).toEqual({ success: false, message: t('stores.auth.usernameTaken') })
      }
      expect(
        auth.createAccount({ username: 'student', password: 'x', role: 'student' }).success
      ).toBe(false)
      expect(auth.usersDb.student).toBeUndefined()
    })

    it('include those deleted before names were kept: any name with records but no account', () => {
      localStorage.setItem('superstart_progress_db', JSON.stringify({ gone: {}, student: {} }))
      localStorage.setItem(
        'superstart_booking_sessions_db',
        JSON.stringify({ s1: { teacherUsername: 'oldteacher' } })
      )
      setActivePinia(createPinia())
      const auth = useAuthStore()
      expect(auth.retiredUsernames).toEqual(expect.arrayContaining(['gone', 'oldteacher']))
      expect(auth.retiredUsernames).not.toContain('student') // still has an account
      expect(auth.isUsernameTaken('gone')).toBe(true)
      expect(auth.isUsernameTaken('newcomer')).toBe(false)
    })

    it('are remembered across reloads', async () => {
      useAuthStore().deleteAccount('teacher')
      flushPersistence()
      setActivePinia(createPinia())
      expect(useAuthStore().isUsernameTaken('teacher')).toBe(true)
    })
  })

  describe('register()', () => {
    it('returns failure when username is already taken', () => {
      const auth = useAuthStore()
      const result = auth.register('student', '123456', 'student')
      expect(result.success).toBe(false)
      expect(result.message).toBeTruthy()
    })

    it('registers a new user successfully', () => {
      const auth = useAuthStore()
      const result = auth.register('newuser', 'mypass', 'student', '愛與話語')
      expect(result.success).toBe(true)
      expect(auth.currentUser?.username).toBe('newuser')
      expect(auth.currentUser?.role).toBe('student')
    })

    it('new user can then log in', () => {
      const auth = useAuthStore()
      auth.logout()
      auth.register('newuser2', 'pass2', 'teacher', '主大明')
      auth.logout()
      const result = auth.login('newuser2', 'pass2')
      expect(result.success).toBe(true)
    })

    it('admin role is assigned without church', () => {
      const auth = useAuthStore()
      auth.register('newadmin', 'adminpass', 'admin')
      expect(auth.currentUser?.church).toBeUndefined()
    })

    it('parent role stores childUsernames', () => {
      const auth = useAuthStore()
      auth.register('newparent', 'parpass', 'parent', '愛與話語', ['student'])
      expect(auth.currentUser?.childUsernames).toEqual(['student'])
    })
  })

  // ── logout ───────────────────────────────────────────────────────────────

  describe('logout()', () => {
    it('clears currentUser and isAuthenticated', () => {
      const auth = useAuthStore()
      auth.login('student', '123456')
      auth.logout()
      expect(auth.currentUser).toBeNull()
      expect(auth.isAuthenticated).toBe(false)
    })
  })

  // ── updatePassword ───────────────────────────────────────────────────────

  describe('updatePassword()', () => {
    it('fails when old password is wrong', () => {
      const auth = useAuthStore()
      const result = auth.updatePassword('student', 'wrongOld', 'newPass')
      expect(result.success).toBe(false)
      expect(result.message).toBeTruthy()
    })

    it('fails when account does not exist', () => {
      const auth = useAuthStore()
      const result = auth.updatePassword('nobody', '123456', 'newPass')
      expect(result.success).toBe(false)
    })

    it('changes the password and can login with new password', () => {
      const auth = useAuthStore()
      auth.login('teacher', '123456')
      const result = auth.updatePassword('teacher', '123456', 'newSecret')
      expect(result.success).toBe(true)
      auth.logout()
      expect(auth.login('teacher', 'newSecret').success).toBe(true)
    })
  })

  // ── updateProfile ─────────────────────────────────────────────────────────

  describe('updateProfile()', () => {
    it('updates displayName and syncs to currentUser', () => {
      const auth = useAuthStore()
      auth.login('student', '123456')
      auth.updateProfile('student', { displayName: '小明' })
      expect(auth.currentUser?.displayName).toBe('小明')
    })

    it('refuses an avatar address that is not https, changing nothing', () => {
      const auth = useAuthStore()
      auth.login('student', '123456')
      const before = auth.currentUser?.avatarUrl
      const result = auth.updateProfile('student', {
        displayName: '小明',
        avatarUrl: 'http://tracker.example/pixel.gif'
      })
      expect(result).toEqual({ success: false, message: t('profile.avatarUrlInvalid') })
      expect(auth.currentUser?.avatarUrl).toBe(before)
      expect(auth.usersDb.student.displayName).toBeUndefined() // nothing half-saved
    })

    it('updates realName', () => {
      const auth = useAuthStore()
      auth.login('student', '123456')
      auth.updateProfile('student', { realName: '王小明' })
      expect(auth.currentUser?.realName).toBe('王小明')
    })

    it('returns failure for non-existent account', () => {
      const auth = useAuthStore()
      const result = auth.updateProfile('nobody', { displayName: '????' })
      expect(result.success).toBe(false)
    })

    it('trims empty displayName to undefined', () => {
      const auth = useAuthStore()
      auth.login('student', '123456')
      auth.updateProfile('student', { displayName: '  ' })
      expect(auth.currentUser?.displayName).toBeUndefined()
    })
  })

  // ── Invite Code System ────────────────────────────────────────────────────

  describe('generateInviteCode()', () => {
    it('generates a code and stores it in inviteCodesDb', () => {
      const auth = useAuthStore()
      auth.login('admin', '123456')
      const code = auth.generateInviteCode('student', '愛與話語', 'admin', 7)
      expect(code).toBeTruthy()
      expect(code.length).toBeGreaterThan(4)
      const stored = auth.inviteCodesDb[code]
      expect(stored).toBeDefined()
      expect(stored.role).toBe('student')
      expect(stored.church).toBe('愛與話語')
      expect(stored.revoked).toBe(false)
    })

    it('generates unique codes on successive calls', () => {
      const auth = useAuthStore()
      auth.login('admin', '123456')
      const code1 = auth.generateInviteCode('student', undefined, 'admin', 7)
      const code2 = auth.generateInviteCode('student', undefined, 'admin', 7)
      expect(code1).not.toBe(code2)
    })

    it('generates code without church for admin role', () => {
      const auth = useAuthStore()
      auth.login('admin', '123456')
      const code = auth.generateInviteCode('admin', undefined, 'admin', 30)
      const stored = auth.inviteCodesDb[code]
      expect(stored.church).toBeUndefined()
    })
  })

  describe('validateInviteCode()', () => {
    it('returns the InviteCode object for a valid active code', () => {
      const auth = useAuthStore()
      auth.login('admin', '123456')
      const code = auth.generateInviteCode('teacher', '愛與話語', 'admin', 7)
      const result = auth.validateInviteCode(code)
      expect(result).not.toBeNull()
      expect(result?.role).toBe('teacher')
      expect(result?.church).toBe('愛與話語')
    })

    it('returns null for a non-existent code', () => {
      const auth = useAuthStore()
      const result = auth.validateInviteCode('INVALID-CODE-XYZ')
      expect(result).toBeNull()
    })

    it('returns null for a revoked code', () => {
      const auth = useAuthStore()
      auth.login('admin', '123456')
      const code = auth.generateInviteCode('student', undefined, 'admin', 7)
      auth.revokeInviteCode(code)
      const result = auth.validateInviteCode(code)
      expect(result).toBeNull()
    })

    it('returns null for an already used code', () => {
      const auth = useAuthStore()
      auth.login('admin', '123456')
      const code = auth.generateInviteCode('student', '愛與話語', 'admin', 7)
      auth.consumeInviteCode(code, 'newstudent')
      const result = auth.validateInviteCode(code)
      expect(result).toBeNull()
    })
  })

  describe('consumeInviteCode()', () => {
    it('marks code as used and records the consumer username', () => {
      const auth = useAuthStore()
      auth.login('admin', '123456')
      const code = auth.generateInviteCode('student', '愛與話語', 'admin', 7)
      auth.consumeInviteCode(code, 'newstudent')
      const stored = auth.inviteCodesDb[code]
      expect(stored.usedBy).toBe('newstudent')
      expect(stored.usedAt).toBeTruthy()
    })

    it('does nothing for a non-existent code (no throw)', () => {
      const auth = useAuthStore()
      expect(() => auth.consumeInviteCode('NO-SUCH-CODE', 'someone')).not.toThrow()
    })
  })

  describe('revokeInviteCode()', () => {
    it('marks an active code as revoked', () => {
      const auth = useAuthStore()
      auth.login('admin', '123456')
      const code = auth.generateInviteCode('pastor', undefined, 'admin', 14)
      const result = auth.revokeInviteCode(code)
      expect(result.success).toBe(true)
      const stored = auth.inviteCodesDb[code]
      expect(stored.revoked).toBe(true)
    })

    it('returns failure when code does not exist', () => {
      const auth = useAuthStore()
      const result = auth.revokeInviteCode('FAKE-CODE')
      expect(result.success).toBe(false)
    })

    it('returns failure when code is already used', () => {
      const auth = useAuthStore()
      auth.login('admin', '123456')
      const code = auth.generateInviteCode('student', '愛與話語', 'admin', 7)
      auth.consumeInviteCode(code, 'newstudent')
      const result = auth.revokeInviteCode(code)
      expect(result.success).toBe(false)
    })
  })

  // ── timestamps & legacy migration ─────────────────────────────────────────

  describe('lastLoginAt format', () => {
    const originalTz = process.env.TZ

    afterEach(() => {
      process.env.TZ = originalTz
      vi.useRealTimers()
    })

    it('stores lastLoginAt as ISO 8601', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-10-28T06:30:00Z'))
      const auth = useAuthStore()
      auth.login('teacher', '123456')
      expect(auth.currentUser?.lastLoginAt).toBe('2026-10-28T06:30:00.000Z')
      expect(auth.usersDb['teacher'].lastLoginAt).toBe('2026-10-28T06:30:00.000Z')
    })

    it('migrates a legacy zh-TW lastLoginAt to ISO on load and persists it', () => {
      process.env.TZ = 'Asia/Taipei'
      localStorage.setItem(
        'superstart_users_db',
        JSON.stringify({
          alice: {
            passwordHash: 'x',
            role: 'student',
            church: '愛與話語',
            lastLoginAt: '2026/10/28 14:30:00'
          }
        })
      )
      localStorage.setItem(
        'superstart_user',
        JSON.stringify({
          username: 'alice',
          role: 'student',
          loginMethod: 'credentials',
          lastLoginAt: '2026/10/28 14:30:00'
        })
      )
      const auth = useAuthStore()
      expect(auth.usersDb['alice'].lastLoginAt).toBe('2026-10-28T06:30:00.000Z')
      expect(auth.currentUser?.lastLoginAt).toBe('2026-10-28T06:30:00.000Z')
      expect(
        JSON.parse(localStorage.getItem('superstart_users_db') || '{}').alice.lastLoginAt
      ).toBe('2026-10-28T06:30:00.000Z')
      expect(JSON.parse(localStorage.getItem('superstart_user') || '{}').lastLoginAt).toBe(
        '2026-10-28T06:30:00.000Z'
      )
    })
  })

  describe('generateInviteCode() uniqueness', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('has 8 characters that are hard to guess and easy to read', () => {
      const auth = useAuthStore()
      for (let i = 0; i < 50; i++) {
        // no 0/O or 1/I, which are easily mistaken for each other
        expect(auth.generateInviteCode('student', '愛與話語', 'admin')).toMatch(
          /^SS-STU-[A-HJ-NP-Z2-9]{8}$/
        )
      }
    })

    it('still accepts a 4-character code handed out before codes got longer', () => {
      const auth = useAuthStore()
      auth.inviteCodesDb['SS-TCH-A3F7'] = {
        code: 'SS-TCH-A3F7',
        role: 'teacher',
        church: '愛與話語',
        createdBy: 'admin',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        revoked: false
      }
      expect(auth.validateInviteCode('ss-tch-a3f7')?.role).toBe('teacher') // any case
    })

    it('regenerates when the random part collides with an existing code', () => {
      const auth = useAuthStore()
      // The first two draws are all 0s (AAAAAAAA), the third all 1s (BBBBBBBB)
      const draws = [0, 0, 1]
      vi.spyOn(crypto, 'getRandomValues').mockImplementation((arr) => {
        ;(arr as unknown as Uint8Array).fill(draws.shift() ?? 2)
        return arr
      })
      expect(auth.generateInviteCode('student', '愛與話語', 'admin')).toBe('SS-STU-AAAAAAAA')
      expect(auth.generateInviteCode('student', '愛與話語', 'admin')).toBe('SS-STU-BBBBBBBB')
      expect(Object.keys(auth.inviteCodesDb)).toHaveLength(2)
    })
  })

  // ── session changes from another tab ──────────────────────────────────────

  describe('session changes from another tab', () => {
    const otherTabWrites = (key: string, value: unknown) =>
      window.dispatchEvent(
        new StorageEvent('storage', {
          key,
          newValue: value === null ? null : JSON.stringify(value)
        })
      )

    it('signs out when another tab signs out, and later sign-ins still persist', async () => {
      const auth = useAuthStore()
      auth.login('student', '123456')
      await nextTick()

      localStorage.removeItem('superstart_user') // what the other tab's logout did
      otherTabWrites('superstart_user', null)
      await nextTick()
      expect(auth.currentUser).toBeNull()
      expect(auth.sessionChangedElsewhere).toBe(1)

      auth.login('teacher', '123456')
      await nextTick()
      expect(auth.sessionChangedElsewhere).toBe(1) // local sign-ins don't count
      expect(JSON.parse(localStorage.getItem('superstart_user') || 'null')?.username).toBe(
        'teacher'
      )
    })

    it('follows a sign-in made in another tab', async () => {
      const auth = useAuthStore()
      otherTabWrites('superstart_user', {
        username: 'admin',
        role: 'admin',
        loginMethod: 'credentials'
      })
      await nextTick()
      expect(auth.currentUser?.username).toBe('admin')
    })
  })

  // ── parent ↔ child bindings ─────────────────────────────────────────────────

  describe('parent bindings', () => {
    it('binds and unbinds children on the parent account', () => {
      const auth = useAuthStore()
      auth.usersDb.mom = { passwordHash: 'x', role: 'parent', church: '愛與話語' }
      auth.usersDb.s2 = { passwordHash: 'x', role: 'student', church: '愛與話語' }

      auth.bindChild('mom', 's2')
      auth.bindChild('mom', 's2') // no duplicates
      auth.bindChild('parent', 's2')
      expect(auth.childrenOf('mom')).toEqual(['s2'])
      expect(auth.parentsOf('s2')).toEqual(['parent', 'mom'])

      auth.unbindChild('mom', 's2')
      expect(auth.parentsOf('s2')).toEqual(['parent'])

      auth.unbindChildEverywhere('s2')
      expect(auth.parentsOf('s2')).toEqual([])
      expect(auth.childrenOf('parent')).toEqual(['student'])
    })

    it('ignores accounts that are not parents', () => {
      const auth = useAuthStore()
      auth.bindChild('teacher', 'student')
      expect(auth.usersDb.teacher.childUsernames).toBeUndefined()
      expect(auth.childrenOf('teacher')).toEqual([])
      expect(auth.parentsOf('student')).toEqual(['parent'])
    })
  })

  describe('displayNameOf()', () => {
    it('prefers the real name, then the nickname, then the username', () => {
      const auth = useAuthStore()
      auth.usersDb.teacher.realName = '王老師'
      auth.usersDb.teacher.displayName = '阿王'
      auth.usersDb.pastor.displayName = '李牧'
      expect(auth.displayNameOf('teacher')).toBe('王老師')
      expect(auth.displayNameOf('pastor')).toBe('李牧')
      expect(auth.displayNameOf('parent')).toBe('parent')
      expect(auth.displayNameOf('ghost')).toBe('ghost')
    })
  })

  describe('gender', () => {
    it('is set and cleared on teachers and students only', () => {
      const auth = useAuthStore()
      auth.setGender('student', 'female')
      auth.setGender('teacher', 'male')
      expect(auth.usersDb.student.gender).toBe('female')
      expect(auth.usersDb.teacher.gender).toBe('male')

      auth.setGender('student', undefined)
      expect('gender' in auth.usersDb.student).toBe(false)

      for (const other of ['parent', 'pastor', 'admin', 'nobody']) {
        auth.setGender(other, 'male')
        expect(auth.usersDb[other]?.gender).toBeUndefined()
        expect(auth.hasGender(other)).toBe(false)
      }
    })

    it('is saved with the accounts', async () => {
      vi.useFakeTimers()
      const auth = useAuthStore()
      auth.setGender('teacher', 'female')
      await nextTick()
      vi.runAllTimers()
      expect(JSON.parse(localStorage.getItem('superstart_users_db')!).teacher.gender).toBe('female')
      vi.useRealTimers()
    })
  })

  describe('social sign-in accounts', () => {
    const google = (username = 'oauth_1') => ({
      username,
      role: 'student' as const,
      loginMethod: 'google' as const,
      displayName: 'Google 使用者',
      email: 'g@example.com'
    })

    it('keeps a record once onboarding sets the church, without a password', async () => {
      const auth = useAuthStore()
      auth.currentUser = google()
      expect(auth.usersDb.oauth_1).toBeUndefined()

      const result = await auth.completeProfile({ churchId: '愛與話語', username: 'amy' })
      expect(result.success).toBe(true)
      expect(auth.currentUser?.username).toBe('amy')
      expect(auth.usersDb.amy).toMatchObject({
        passwordHash: '',
        role: 'student',
        church: '愛與話語',
        loginMethod: 'google',
        displayName: 'Google 使用者',
        email: 'g@example.com'
      })
      expect(auth.usersDb.oauth_1).toBeUndefined()

      // ...so staff can manage them and they can edit their profile
      auth.setGender('amy', 'female')
      expect(auth.usersDb.amy.gender).toBe('female')
      expect(auth.updateProfile('amy', { realName: '王小美' }).success).toBe(true)
    })

    it('binds the children a parent types, only if all are students of their church', async () => {
      const auth = useAuthStore()
      auth.usersDb.s2 = { passwordHash: 'x', role: 'student', church: '愛與話語' }
      auth.usersDb.far = { passwordHash: 'x', role: 'student', church: '主大明' }
      const code = auth.generateInviteCode('parent', '愛與話語', 'admin')
      auth.currentUser = google()
      // the same answer whether a username is someone else's church, not a student, or no one
      for (const wrong of ['far', 'teacher', 'ghost']) {
        expect(
          await auth.completeProfile({
            churchId: '愛與話語',
            username: 'dad',
            inviteCode: code,
            childUsernames: ['student', wrong]
          })
        ).toEqual({ success: false, message: t('api.codes.CHILD_NOT_FOUND') })
      }
      expect(
        (
          await auth.completeProfile({
            churchId: '愛與話語',
            inviteCode: code,
            childUsernames: [' ']
          })
        ).message
      ).toBe(t('auth.validation.parentBindStudent'))
      expect(auth.currentUser?.role).toBe('student')

      await auth.completeProfile({
        churchId: '愛與話語',
        username: 'dad',
        inviteCode: code,
        childUsernames: [' Student ', 's2', '', 'student']
      })
      expect(auth.childrenOf('dad')).toEqual(['student', 's2'])
      expect(auth.currentUser?.childUsernames).toEqual(['student', 's2'])
      expect(auth.parentsOf('student')).toContain('dad')
    })

    it('registers a parent only with children of their church, at most ten', () => {
      const auth = useAuthStore()
      const many = Array.from({ length: 11 }, (_, i) => `kid${i}`)
      expect(auth.register('mom', 'x', 'parent', '愛與話語', many).message).toBe(
        t('auth.validation.tooManyChildren', { n: 10 })
      )
      expect(auth.register('mom', 'x', 'parent', '主大明', ['student']).message).toBe(
        t('api.codes.CHILD_NOT_FOUND')
      )
      expect(auth.register('mom', 'x', 'parent', '愛與話語', []).message).toBe(
        t('auth.validation.parentBindStudent')
      )
      expect(auth.usersDb.mom).toBeUndefined()
      expect(auth.register('mom', 'x', 'parent', '愛與話語', ['STUDENT']).success).toBe(true)
      expect(auth.usersDb.mom.childUsernames).toEqual(['student'])
    })

    it('binds no children for anyone but a parent', async () => {
      const auth = useAuthStore()
      auth.currentUser = google()
      await auth.completeProfile({ churchId: '愛與話語', childUsernames: ['student'] })
      expect(auth.parentsOf('student')).not.toContain('oauth_1')
      expect(auth.usersDb.oauth_1.childUsernames).toBeUndefined()
      expect(auth.currentUser?.childUsernames).toBeUndefined()
    })

    it('records the role an invite code gives', async () => {
      const auth = useAuthStore()
      const code = auth.generateInviteCode('teacher', '愛與話語', 'admin')
      auth.currentUser = google()
      await auth.completeProfile({ churchId: '愛與話語', inviteCode: code })
      expect(auth.usersDb.oauth_1).toMatchObject({ role: 'teacher', church: '愛與話語' })
    })

    it('refuses a username that is already taken', async () => {
      const auth = useAuthStore()
      auth.currentUser = google()
      const result = await auth.completeProfile({ churchId: '愛與話語', username: 'teacher' })
      expect(result).toEqual({ success: false, message: t('stores.auth.usernameTaken') })
      expect(auth.currentUser?.username).toBe('oauth_1')
      expect(auth.usersDb.teacher.role).toBe('teacher')
    })

    it('cannot be signed in to with a password', async () => {
      const auth = useAuthStore()
      auth.currentUser = google()
      await auth.completeProfile({ churchId: '愛與話語' })
      auth.logout()
      expect(auth.login('oauth_1', '')).toEqual({
        success: false,
        message: t('stores.auth.useSocialLogin')
      })
      expect(auth.currentUser).toBeNull()
    })

    it('adds a record for a social user who onboarded before records were kept', () => {
      localStorage.setItem('superstart_user', JSON.stringify({ ...google(), church: '愛與話語' }))
      expect(useAuthStore().usersDb.oauth_1).toMatchObject({ church: '愛與話語', role: 'student' })

      setActivePinia(createPinia())
      localStorage.clear()
      localStorage.setItem('superstart_user', JSON.stringify(google('oauth_2'))) // still onboarding
      expect(useAuthStore().usersDb.oauth_2).toBeUndefined()
    })
  })

  describe('usernames, emails and admin-set passwords', () => {
    it('signs in by username or email, ignoring case and surrounding spaces', () => {
      const auth = useAuthStore()
      auth.usersDb.student.email = 'kid@example.com'
      expect(auth.login('  STUDENT ', '123456').success).toBe(true)
      auth.logout()
      expect(auth.login('Kid@Example.com', '123456').success).toBe(true)
      expect(auth.currentUser).toMatchObject({ username: 'student', email: 'kid@example.com' })
    })

    it('still signs in to an older account whose username has capitals', () => {
      const auth = useAuthStore()
      auth.usersDb.OldUser = { passwordHash: 'pw', role: 'student', church: '愛與話語' }
      expect(auth.login('olduser', 'pw').success).toBe(true)
      expect(auth.currentUser?.username).toBe('OldUser')
      auth.logout()
      // ...and nobody can register its lower-case twin
      expect(auth.register('olduser', 'pw', 'student', '愛與話語').message).toBe(
        t('stores.auth.usernameTaken')
      )
    })

    it('registers a normalized username and optional email, refusing clashes', () => {
      const auth = useAuthStore()
      expect(
        auth.register(' Amy ', 'pw', 'student', '愛與話語', undefined, ' Amy@Mail.com ')
      ).toEqual({ success: true, message: t('stores.auth.registerSuccess') })
      expect(auth.usersDb.amy).toMatchObject({ email: 'amy@mail.com' })
      auth.logout()

      expect(auth.register('AMY', 'pw', 'student', '愛與話語').message).toBe(
        t('stores.auth.usernameTaken')
      )
      expect(
        auth.register('amy2', 'pw', 'student', '愛與話語', undefined, 'amy@mail.com').message
      ).toBe(t('account.emailTaken'))
      expect(
        auth.register('amy3', 'pw', 'student', '愛與話語', undefined, 'not-an-email').message
      ).toBe(t('account.emailInvalid'))
      expect(auth.register('a b', 'pw', 'student', '愛與話語').message).toBe(
        t('account.usernameChars')
      )
      expect(auth.usersDb.amy2).toBeUndefined()
      // no email is fine, and two accounts without one don't clash
      expect(auth.register('amy4', 'pw', 'student', '愛與話語').success).toBe(true)
      expect(auth.usersDb.amy4.email).toBeUndefined()
    })

    it('makes people replace a password an admin set, then forgets that', () => {
      const auth = useAuthStore()
      const created = auth.createAccount({
        username: 'NewKid',
        password: 'first',
        role: 'student',
        church: '愛與話語',
        email: 'new@kid.org'
      })
      expect(created).toMatchObject({ success: true, username: 'newkid' })
      expect(auth.usersDb.newkid).toMatchObject({ mustChangePassword: true, email: 'new@kid.org' })

      auth.login('newkid', 'first')
      expect(auth.currentUser?.mustChangePassword).toBe(true)
      expect(auth.updatePassword('newkid', 'first', 'Better#2026').success).toBe(true)
      expect(auth.currentUser?.mustChangePassword).toBeUndefined()
      expect(auth.usersDb.newkid.mustChangePassword).toBeUndefined()

      auth.adminResetPassword('newkid')
      expect(auth.usersDb.newkid.mustChangePassword).toBe(true)
    })

    it('refuses an admin-created account with a bad or taken name', () => {
      const auth = useAuthStore()
      const make = (username: string) =>
        auth.createAccount({ username, password: 'x', role: 'student', church: '愛與話語' })
      expect(make('Teacher').message).toBe(t('stores.auth.usernameTaken'))
      expect(make('no').success).toBe(false)
    })

    it('sets, changes and clears the email on the profile', () => {
      const auth = useAuthStore()
      auth.usersDb.pastor.email = 'pastor@church.org'
      auth.login('teacher', '123456')
      expect(auth.updateProfile('teacher', { email: ' T@Church.org ' }).success).toBe(true)
      expect(auth.usersDb.teacher.email).toBe('t@church.org')
      expect(auth.currentUser?.email).toBe('t@church.org')

      expect(auth.updateProfile('teacher', { email: 'PASTOR@church.org' })).toEqual({
        success: false,
        message: t('account.emailTaken')
      })
      expect(auth.updateProfile('teacher', { email: 't@church.org' }).success).toBe(true) // own
      expect(auth.updateProfile('teacher', { email: '' }).success).toBe(true)
      expect(auth.usersDb.teacher.email).toBeUndefined()
    })

    it('applies the username rules when a social user picks one', async () => {
      const auth = useAuthStore()
      auth.currentUser = { username: 'oauth_9', role: 'student', loginMethod: 'google' }
      const bad = await auth.completeProfile({ churchId: '愛與話語', username: 'a b' })
      expect(bad).toEqual({ success: false, message: t('account.usernameChars') })
      const taken = await auth.completeProfile({ churchId: '愛與話語', username: 'TEACHER' })
      expect(taken.message).toBe(t('stores.auth.usernameTaken'))
      await auth.completeProfile({ churchId: '愛與話語', username: ' Mia ' })
      expect(auth.currentUser?.username).toBe('mia')
    })

    it("doesn't give a social account an email another account already uses", async () => {
      const auth = useAuthStore()
      auth.usersDb.student.email = 'shared@example.com'
      auth.currentUser = {
        username: 'oauth_7',
        role: 'student',
        loginMethod: 'google',
        email: 'Shared@example.com'
      }
      await auth.completeProfile({ churchId: '愛與話語' })
      expect(auth.usersDb.oauth_7.email).toBeUndefined()
    })
  })
})
