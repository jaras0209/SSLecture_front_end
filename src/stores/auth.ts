import { defineStore } from 'pinia'
import { ref, computed, watch, nextTick } from 'vue'
import { safeGet, safeSet, safeRemove, onStorageChange } from '@/utils/storage'
import { persistUnlessBackend } from '@/utils/persist'
import { socialLoginEnabled } from '@/utils/socialLogin'
import { nowIso, normalizeLegacyDateTime } from '@/utils/datetime'
import { randomPassword } from '@/utils/id'
import { demoAccounts } from '@/mocks/demoAccounts'
import { translate as t } from '@/i18n'
import { createInviteCodes } from '@/stores/parts/inviteCodes'
import { createAccountLinks } from '@/stores/parts/accountLinks'
import {
  backendChangePassword,
  backendCurrentUser,
  backendLogin,
  backendLogout,
  backendRegister,
  backendUpdateProfile,
  type AuthResult
} from '@/stores/parts/authBackend'
import {
  accountRecord,
  createAccountOnServer,
  createInviteCodeOnServer,
  deleteAccountOnServer,
  fetchAccounts,
  fetchInviteCodes,
  revokeInviteCodeOnServer,
  updateAccountOnServer,
  type CleanupCounts
} from '@/stores/parts/adminBackend'
import {
  bindOnServer,
  fetchMembers,
  memberRecord,
  previewInviteOnServer,
  setGenderOnServer,
  unbindOnServer,
  type InvitePreview
} from '@/stores/parts/careBackend'
import { keepNoteDraftsOf } from '@/utils/noteDrafts'
import { usesBackend } from '@/utils/backendMode'
import { ApiError, clearTokens, hasTokens } from '@/utils/api'

// 後端就緒後，在 exchangeOAuthCode / completeProfile 中：
// 移除 mock 區塊，改用 src/utils/api.ts 的 apiPost / apiPut 取代 fetch 呼叫

// 型別定義集中至 src/types/auth.ts—從這裡 re-export 保持向下相容
export type { UserRole, LoginMethod, User, InviteCode, Church } from '@/types/auth'
export { CHURCHES } from '@/types/auth'
export { INVITE_CODE_LENGTH } from '@/stores/parts/inviteCodes'

// 引入型別供 store 內部使用
import type { UserRole, User, InviteCode, Gender, LoginMethod } from '@/types/auth'
import { DEFAULT_CHURCH } from '@/types/auth'
import { defaultAvatarUrl, isAllowedAvatarUrl } from '@/utils/avatar'
import { beginSession, endSession } from '@/utils/session'
import {
  childUsernamesFrom,
  MAX_CHILDREN,
  normalizeUsername,
  normalizeEmail,
  usernameProblem,
  isValidEmail,
  USERNAME_MIN,
  USERNAME_MAX
} from '@/utils/account'

export const useAuthStore = defineStore('auth', () => {
  // Load initial state from LocalStorage if available
  const currentUser = ref<User | null>(
    safeGet<User | null>('superstart_user', null, { clearOnError: true })
  )
  // With the backend, a sign-in is its tokens: without them (e.g. signed out in a way that dropped
  // only the tokens) there is no sign-in to resume
  if (usesBackend() && currentUser.value && !hasTokens()) {
    currentUser.value = null
    safeRemove('superstart_user')
  }
  // Derived synchronously — always matches currentUser
  const isAuthenticated = computed<boolean>(() => currentUser.value !== null)
  const isAuthenticating = ref<boolean>(false)

  // Pre-configured mock accounts database
  const usersDb = ref<
    Record<
      string,
      {
        passwordHash: string
        role: UserRole
        church?: string
        childUsernames?: string[]
        displayName?: string
        realName?: string
        lastLoginAt?: string
        /** When the account was made (missing for older demo accounts) */
        createdAt?: string
        /** With the backend: last came to a booked lecture (students) */
        lastAttendedAt?: string
        /** With the backend: last used the site (later than the sign-in for who stays signed in) */
        lastActiveAt?: string
        avatarUrl?: string
        gender?: Gender
        /** How the account signs in; missing means a password ('credentials') */
        loginMethod?: LoginMethod
        /** Optional; can be used to sign in; unique (case-insensitive) */
        email?: string
        /** Set by an admin (new account or password reset): change it at next sign-in */
        mustChangePassword?: boolean
      }
    >
  >(
    // With the backend the accounts come from the server (loadVisibleAccounts), not the demo ones.
    // Written out (not usesBackend()) so the backend build leaves the demo accounts out entirely
    // (utils/backendMode.ts)
    import.meta.env.VITE_DEMO_MODE === 'false' && import.meta.env.VITE_API_BASE_URL
      ? {}
      : demoAccounts()
  )

  // Load registered users from localStorage if exists
  const savedDb = usesBackend()
    ? {}
    : safeGet<typeof usersDb.value>('superstart_users_db', {}, { clearOnError: true })
  if (Object.keys(savedDb).length > 0) {
    // Merge to preserve default mock accounts while applying saved data
    usersDb.value = { ...usersDb.value, ...savedDb }
  }

  // Migrate old accounts: add default church if missing
  Object.keys(usersDb.value).forEach((username) => {
    const user = usersDb.value[username]
    if (user.role !== 'admin' && !user.church) {
      user.church = DEFAULT_CHURCH
    }
  })

  // Migrate lastLoginAt from the old zh-TW locale string to ISO 8601
  let lastLoginMigrated = false
  Object.values(usersDb.value).forEach((user) => {
    if (!user.lastLoginAt) return
    const iso = normalizeLegacyDateTime(user.lastLoginAt)
    if (iso !== user.lastLoginAt) {
      user.lastLoginAt = iso
      lastLoginMigrated = true
    }
  })
  if (lastLoginMigrated) safeSet('superstart_users_db', usersDb.value)
  if (currentUser.value?.lastLoginAt) {
    const iso = normalizeLegacyDateTime(currentUser.value.lastLoginAt)
    if (iso !== currentUser.value.lastLoginAt) {
      currentUser.value.lastLoginAt = iso
      safeSet('superstart_user', currentUser.value)
    }
  }

  // Watchers to persist state
  let applyingRemoteUser = false
  watch(currentUser, (newUser) => {
    if (newUser) keepNoteDraftsOf(newUser.username)
    if (applyingRemoteUser) return
    if (newUser) {
      safeSet('superstart_user', newUser)
    } else {
      safeRemove('superstart_user')
    }
  })

  // Sign-in / sign-out in another tab: follow it. Bumped on each such change so App.vue can
  // redirect; changes made in this tab don't bump it (their own pages handle navigation).
  const sessionChangedElsewhere = ref(0)
  onStorageChange('superstart_user', (raw) => {
    let next: User | null = null
    if (raw !== null) {
      try {
        next = JSON.parse(raw) as User
      } catch {
        return
      }
    }
    applyingRemoteUser = true
    currentUser.value = next
    sessionChangedElsewhere.value++
    // Reset after the watcher has run (or right away if nothing changed and it never fires)
    void nextTick(() => {
      applyingRemoteUser = false
    })
  })

  /**
   * Give a Google / LINE user an account record once onboarding has set their church, so
   * pastors and admins can see them, set their gender, assign mentors and bind parents,
   * and they can edit their profile. Such accounts have no password.
   */
  function saveSocialAccount(user: User): void {
    if (user.loginMethod === 'credentials' || !user.church) return
    const existing = usersDb.value[user.username]
    usersDb.value[user.username] = {
      ...existing,
      passwordHash: existing?.passwordHash ?? '',
      role: user.role,
      church: user.church,
      displayName: existing?.displayName ?? user.displayName,
      avatarUrl: existing?.avatarUrl ?? user.avatarUrl,
      // Keep the provider's email unless another account already uses it
      email:
        existing?.email ??
        (user.email && !emailOwner(user.email, user.username)
          ? normalizeEmail(user.email)
          : undefined),
      loginMethod: user.loginMethod,
      lastLoginAt: user.lastLoginAt ?? existing?.lastLoginAt
    }
  }

  // Social users who finished onboarding before records were kept for them
  if (
    currentUser.value &&
    currentUser.value.loginMethod !== 'credentials' &&
    !usersDb.value[currentUser.value.username]
  ) {
    saveSocialAccount(currentUser.value)
  }

  persistUnlessBackend(usersDb, 'superstart_users_db')

  // ── Retired usernames ────────────────────────────────────────────────────
  // A deleted account's notes, Shining sheet, replies and bookings are kept as history, keyed by
  // username, so its name must never go to someone new, who would otherwise see all of it. (The
  // database keeps deleted accounts as inactive rows, which keeps their names taken the same way.)

  const retiredUsernames = ref<string[]>(
    usesBackend()
      ? []
      : safeGet<string[]>('superstart_retired_usernames', [], { clearOnError: true })
  )

  /** Names that still have records but no account: deleted before names were retired */
  function namesWithRecordsButNoAccount(): string[] {
    const names = new Set<string>()
    const keysOf = (key: string) => Object.keys(safeGet<Record<string, unknown>>(key, {}))
    keysOf('superstart_progress_db').forEach((n) => names.add(n))
    keysOf('superstart_shining_project_db').forEach((n) => names.add(n))
    keysOf('superstart_feedback_db').forEach((n) => names.add(n))
    const values = <T>(key: string) => Object.values(safeGet<Record<string, T>>(key, {}))
    values<{ studentUsername?: string }>('superstart_booking_attendees_db').forEach(
      (a) => a.studentUsername && names.add(a.studentUsername)
    )
    values<{ teacherUsername?: string }>('superstart_booking_sessions_db').forEach(
      (s) => s.teacherUsername && names.add(s.teacherUsername)
    )
    values<{ teacherUsername?: string }>('superstart_teaching_stats_db').forEach(
      (s) => s.teacherUsername && names.add(s.teacherUsername)
    )
    const accounts = new Set(Object.keys(usersDb.value).map((u) => u.toLowerCase()))
    const retired = new Set(retiredUsernames.value.map((u) => u.toLowerCase()))
    return [...names].filter((n) => !accounts.has(n.toLowerCase()) && !retired.has(n.toLowerCase()))
  }
  const unclaimed = namesWithRecordsButNoAccount()
  if (unclaimed.length) retiredUsernames.value.push(...unclaimed)

  persistUnlessBackend(retiredUsernames, 'superstart_retired_usernames')

  /**
   * Delete an account. Its records stay as history, and its username stays taken.
   * (Clean up what depends on its role first: useAccountCleanup().releaseRole().)
   */
  function deleteAccount(username: string): void {
    if (!usersDb.value[username]) return
    delete usersDb.value[username]
    if (!retiredUsernames.value.some((u) => u.toLowerCase() === username.toLowerCase())) {
      retiredUsernames.value.push(username)
    }
  }

  // ── Invite Codes DB ──────────────────────────────────────────────────────────

  const inviteCodesDb = ref<Record<string, InviteCode>>(
    usesBackend()
      ? {}
      : safeGet<Record<string, InviteCode>>('superstart_invite_codes', {}, { clearOnError: true })
  )

  persistUnlessBackend(inviteCodesDb, 'superstart_invite_codes')

  // Groups of functions kept in their own files (src/stores/parts/); they share the state above
  const invitesPart = createInviteCodes({ inviteCodesDb })
  const linksPart = createAccountLinks({ usersDb })
  const { validateInviteCode, consumeInviteCode } = invitesPart
  const { bindChild, childrenOf } = linksPart

  // ── Account names and emails ─────────────────────────────────────────────
  // Rules in src/utils/account.ts. Names and emails compare case-insensitively; usernames
  // stored before the rules existed (possibly with capitals) keep working.

  /** The account a username or email signs in to */
  function findUsername(identifier: string): string | undefined {
    const raw = identifier.trim()
    if (usersDb.value[raw]) return raw
    const wanted = raw.toLowerCase()
    return Object.keys(usersDb.value).find((u) => u.toLowerCase() === wanted) ?? emailOwner(wanted)
  }

  /** Whether `username` is taken by an account other than `except` */
  function isUsernameTaken(username: string, except?: string): boolean {
    const wanted = username.toLowerCase()
    return (
      Object.keys(usersDb.value).some((u) => u !== except && u.toLowerCase() === wanted) ||
      // a deleted account's name: its records are still kept under it
      retiredUsernames.value.some((u) => u.toLowerCase() === wanted)
    )
  }

  /** The account using `email`, other than `except` */
  function emailOwner(email: string, except?: string): string | undefined {
    const wanted = normalizeEmail(email)
    return Object.keys(usersDb.value).find(
      (u) => u !== except && normalizeEmail(usersDb.value[u].email ?? '') === wanted
    )
  }

  /** Why a new username can't be used (translated); undefined if it can */
  function usernameError(username: string, except?: string): string | undefined {
    const problem = usernameProblem(username)
    if (problem) return t(problem, { min: USERNAME_MIN, max: USERNAME_MAX })
    if (isUsernameTaken(username, except)) return t('stores.auth.usernameTaken')
    return undefined
  }

  /** Why an (optional) email can't be used (translated); undefined if it can */
  function emailError(email: string, except?: string): string | undefined {
    if (!email) return undefined
    if (!isValidEmail(email)) return t('account.emailInvalid')
    if (emailOwner(email, except)) return t('account.emailTaken')
    return undefined
  }

  // Actions
  /**
   * Sign in with a username or email and password. `remember` keeps the sign-in on this device
   * for 30 days of no use; otherwise it ends after 2 hours idle or when the browser closes
   * (utils/session.ts).
   */
  function login(
    identifier: string,
    passwordHash: string,
    remember = false
  ): { success: boolean; message: string } {
    const username = findUsername(identifier) ?? ''
    const user = usersDb.value[username]
    // The same answer for an unknown account and a wrong password, so trying names can't tell
    // which accounts exist (the API answers both with INVALID_CREDENTIALS)
    if (!user) {
      return { success: false, message: t('stores.auth.invalidCredentials') }
    }
    if (!user.passwordHash) {
      // A Google / LINE account has no password to sign in with
      return { success: false, message: t('stores.auth.useSocialLogin') }
    }
    if (user.passwordHash !== passwordHash) {
      return { success: false, message: t('stores.auth.invalidCredentials') }
    }

    const now = nowIso()
    const previousLoginAt = user.lastLoginAt
    // Save last login time
    usersDb.value[username].lastLoginAt = now

    currentUser.value = {
      username,
      role: user.role,
      loginMethod: 'credentials',
      avatarUrl: user.avatarUrl || defaultAvatarUrl(username),
      church: user.church,
      childUsernames: user.childUsernames,
      displayName: user.displayName,
      realName: user.realName,
      email: user.email,
      lastLoginAt: now,
      previousLoginAt,
      createdAt: user.createdAt,
      mustChangePassword: user.mustChangePassword || undefined
    }
    beginSession(remember)
    // An admin-set password must be replaced first; say so rather than just "signed in"
    const message = user.mustChangePassword
      ? t('stores.auth.loginMustChangePassword')
      : t('stores.auth.loginSuccess')
    return { success: true, message }
  }

  /**
   * Why a parent can't bind these children (what they typed), or undefined: every one must be a
   * student of the church. Like the server, it doesn't say which one or why, so the form can't be
   * used to find out other children's usernames.
   */
  function childrenError(entries: string[], church: string | undefined): string | undefined {
    const children = childUsernamesFrom(entries)
    if (children.length === 0) return t('auth.validation.parentBindStudent')
    if (children.length > MAX_CHILDREN) {
      return t('auth.validation.tooManyChildren', { n: MAX_CHILDREN })
    }
    const ok = children.every(
      (u) => usersDb.value[u]?.role === 'student' && usersDb.value[u].church === church
    )
    return ok ? undefined : t('api.codes.CHILD_NOT_FOUND')
  }

  function register(
    rawUsername: string,
    passwordHash: string,
    role: UserRole,
    church?: string,
    childUsernames?: string[],
    rawEmail = ''
  ): { success: boolean; message: string } {
    const username = normalizeUsername(rawUsername)
    const email = normalizeEmail(rawEmail)
    const error = usernameError(username) ?? emailError(email)
    if (error) return { success: false, message: error }
    const memberOf = role === 'admin' ? undefined : church || DEFAULT_CHURCH
    const children = role === 'parent' ? childUsernamesFrom(childUsernames ?? []) : undefined
    if (children) {
      const problem = childrenError(children, memberOf)
      if (problem) return { success: false, message: problem }
    }

    usersDb.value[username] = {
      passwordHash,
      role,
      church: memberOf,
      childUsernames: children,
      email: email || undefined,
      createdAt: nowIso()
    }

    currentUser.value = {
      username,
      role,
      loginMethod: 'credentials',
      avatarUrl: defaultAvatarUrl(username),
      church: memberOf,
      childUsernames: children,
      email: email || undefined
    }
    beginSession(false)
    return { success: true, message: t('stores.auth.registerSuccess') }
  }

  /**
   * Admin-only: create an account with a first password the person must change when they
   * first sign in (so an admin never knows a password in use).
   */
  function createAccount(account: {
    username: string
    password: string
    role: UserRole
    church?: string
    email?: string
  }): { success: boolean; message: string; username?: string } {
    const username = normalizeUsername(account.username)
    const email = normalizeEmail(account.email ?? '')
    const error = usernameError(username) ?? emailError(email)
    if (error) return { success: false, message: error }
    usersDb.value[username] = {
      passwordHash: account.password,
      role: account.role,
      church: account.role !== 'admin' ? account.church || DEFAULT_CHURCH : undefined,
      email: email || undefined,
      createdAt: nowIso(),
      mustChangePassword: true
    }
    return { success: true, message: '', username }
  }

  /**
   * 用短效一次性 code 換取 JWT。
   * OAuth2 授權成功後，後端 Redirect 到 /login/callback?code=XXX，
   * 前端再呼叫此函式換取真正的 JWT。
   *
   * TODO（後端就緒後）：
   *   1. 移除下方「=== 開發期 mock ===」區塊與它前面的檢查，並以 VITE_SOCIAL_LOGIN=true 建置
   *   2. 取消註解 fetch 呼叫區塊（已預先寫好，被 TODO 包圈）
   *   3. 確認 safeSet token 和 currentUser.value 欄位對應
   */
  async function exchangeOAuthCode(
    _code: string
  ): Promise<{ success: boolean; needsOnboarding: boolean; message: string }> {
    // TODO: 後端就緒後，移除 mock，取消註解以下 fetch 呼叫
    // try {
    //   const res = await fetch(`${API_BASE}/auth/exchange`, {
    //     method: 'POST',
    //     headers: { 'Content-Type': 'application/json' },
    //     body: JSON.stringify({ code })
    //   })
    //   const data = await res.json()
    //   if (!data.success) return { success: false, needsOnboarding: false, message: data.error?.message ?? '登入失敗' }
    //   safeSet('superstart_access_token', data.data.accessToken)
    //   safeSet('superstart_refresh_token', data.data.refreshToken)
    //   currentUser.value = data.data.user
    //   return { success: true, needsOnboarding: data.data.needsOnboarding, message: 'ok' }
    // } catch (err) {
    //   return { success: false, needsOnboarding: false, message: '網路錯誤，請稍後再試' }
    // }

    // 模擬的登入不檢查 code：未開放社群登入，或已接上後端時，都不能讓它登入任何人
    if (!socialLoginEnabled() || usesBackend()) {
      return { success: false, needsOnboarding: false, message: t('callback.errorGeneral') }
    }

    // === 開發期 mock（後端就緒後移除）===
    console.warn('[AUTH] exchangeOAuthCode: Using dev mock — 後端就緒後請替換為真實 API 呼叫')
    isAuthenticating.value = true
    await new Promise((r) => setTimeout(r, 1000))
    isAuthenticating.value = false
    currentUser.value = {
      username: `oauth_${Date.now()}`,
      role: 'student',
      loginMethod: 'google',
      church: undefined,
      displayName: 'OAuth 測試使用者',
      avatarUrl: defaultAvatarUrl('oauth')
    }
    // A social sign-in isn't remembered: it ends after 2 hours idle or when the browser closes
    beginSession(false)
    return { success: true, needsOnboarding: true, message: 'ok' }
  }

  /**
   * 首次社群登入後，補充所屬教會、username、邀請碼。
   *
   * TODO（後端就緒後）：
   *   1. 移除下方「=== 開發期 mock ===」區塊
   *   2. 取消註解 fetch PUT /auth/complete-profile 呼叫區塊
   *   3. 成功後更新 currentUser.value 為後端回傳的最新使用者資料
   */
  async function completeProfile(payload: {
    churchId: string
    username?: string
    inviteCode?: string
    /** A parent's children to bind, as typed (students of the chosen church) */
    childUsernames?: string[]
  }): Promise<{ success: boolean; message: string }> {
    // TODO: 後端就緒後，移除 mock，取消註解以下 fetch 呼叫
    // try {
    //   const token = safeGet<string>('superstart_access_token', '')
    //   const res = await fetch(`${API_BASE}/auth/complete-profile`, {
    //     method: 'PUT',
    //     headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    //     body: JSON.stringify(payload)
    //   })
    //   const data = await res.json()
    //   if (data.success) currentUser.value = data.data.user
    //   return { success: data.success, message: data.error?.message ?? '完成' }
    // } catch (err) {
    //   return { success: false, message: '網路錯誤，請稍後再試' }
    // }

    // === 開發期 mock（後端就緒後移除）===
    console.warn('[AUTH] completeProfile: Using dev mock — 後端就緒後請替換為真實 API 呼叫')
    if (!currentUser.value) return { success: false, message: t('stores.auth.notLoggedIn') }
    const wanted = payload.username ? normalizeUsername(payload.username) : ''
    if (wanted && wanted !== currentUser.value.username) {
      const error = usernameError(wanted, currentUser.value.username)
      if (error) return { success: false, message: error }
    }
    if (payload.inviteCode) {
      const invite = validateInviteCode(payload.inviteCode)
      if (invite?.role === 'parent') {
        const problem = childrenError(payload.childUsernames ?? [], payload.churchId)
        if (problem) return { success: false, message: problem }
      }
      if (invite) {
        currentUser.value = {
          ...currentUser.value,
          role: invite.role,
          church: payload.churchId,
          username: wanted || currentUser.value.username
        }
        consumeInviteCode(payload.inviteCode, currentUser.value.username)
      } else {
        return { success: false, message: t('stores.auth.invalidInviteCode') }
      }
    } else {
      currentUser.value = {
        ...currentUser.value,
        church: payload.churchId,
        username: wanted || currentUser.value.username
      }
    }
    saveSocialAccount(currentUser.value)
    if (currentUser.value.role === 'parent') {
      const me = currentUser.value.username
      const church = currentUser.value.church
      childUsernamesFrom(payload.childUsernames ?? [])
        .filter((u) => usersDb.value[u]?.role === 'student' && usersDb.value[u].church === church)
        .forEach((u) => bindChild(me, u))
      currentUser.value = { ...currentUser.value, childUsernames: childrenOf(me) }
    }
    return { success: true, message: t('stores.auth.profileComplete') }
  }

  function logout() {
    currentUser.value = null
    endSession()
    clearTokens()
    // With the backend: forget the accounts and invite codes the server showed this person
    if (usesBackend()) {
      usersDb.value = {}
      inviteCodesDb.value = {}
    }
  }

  // ── With the backend (utils/backendMode.ts) ───────────────────────────────
  // The same actions as above, against SSLecture_backend (stores/parts/authBackend.ts). Pages call
  // these when usesBackend(); in the demo they fall back to the in-browser versions.

  /** Sign in with the backend; see login() */
  async function signIn(
    identifier: string,
    password: string,
    remember = false
  ): Promise<AuthResult> {
    if (!usesBackend()) return login(identifier, password, remember)
    isAuthenticating.value = true
    try {
      const { result, user } = await backendLogin(identifier, password, remember)
      if (user) {
        currentUser.value = user
        beginSession(remember)
      }
      return result
    } finally {
      isAuthenticating.value = false
    }
  }

  /**
   * Register with the backend and sign in. With an invite code the server decides the role and
   * church; without one the account is a student of `church`.
   */
  async function signUp(account: {
    username: string
    password: string
    church?: string
    email?: string
    inviteCode?: string
    /** A parent's children to bind (with a parent invite code) */
    childUsernames?: string[]
  }): Promise<AuthResult> {
    if (!usesBackend()) {
      return register(
        account.username,
        account.password,
        'student',
        account.church,
        undefined,
        account.email
      )
    }
    isAuthenticating.value = true
    try {
      const { result, user } = await backendRegister(account)
      if (user) {
        currentUser.value = user
        beginSession(false)
      }
      return result
    } finally {
      isAuthenticating.value = false
    }
  }

  /** Sign out here and end the sign-in on the server */
  async function signOut(): Promise<void> {
    // backendLogout() takes the tokens along before logout() would drop them
    const ending = usesBackend() ? backendLogout() : Promise.resolve()
    logout()
    await ending
  }

  /** Change the signed-in user's own password; see updatePassword() */
  async function changeOwnPassword(oldPassword: string, newPassword: string): Promise<AuthResult> {
    const me = currentUser.value
    if (!me) return { success: false, message: t('stores.auth.notLoggedIn') }
    if (!usesBackend()) return updatePassword(me.username, oldPassword, newPassword)
    const { result, user } = await backendChangePassword(oldPassword, newPassword)
    if (user) updateCurrentUser(user)
    return result
  }

  /** Save the signed-in user's profile; see updateProfile() */
  async function saveProfile(patch: {
    displayName?: string
    realName?: string
    avatarUrl?: string
    email?: string
  }): Promise<AuthResult> {
    const me = currentUser.value
    if (!me) return { success: false, message: t('stores.auth.notLoggedIn') }
    if (!usesBackend()) return updateProfile(me.username, patch)
    if (patch.avatarUrl !== undefined && !isAllowedAvatarUrl(patch.avatarUrl)) {
      return { success: false, message: t('profile.avatarUrlInvalid') }
    }
    const { result, user } = await backendUpdateProfile(patch)
    if (user) updateCurrentUser(user)
    return result
  }

  // ── Admin, with the backend ───────────────────────────────────────────────
  // The admin pages call these when usesBackend(); the server's answer replaces what this browser
  // keeps (usersDb, inviteCodesDb), so every page shows the server's accounts and codes.

  /** A failed call as a result for the admin; anything unexpected is rethrown */
  function failure(err: unknown): { success: false; message: string } {
    if (err instanceof ApiError) return { success: false, message: err.message }
    throw err
  }

  /** Replace the accounts kept here with the server's (admin) */
  async function loadAccounts(): Promise<AuthResult> {
    try {
      const accounts = await fetchAccounts()
      usersDb.value = Object.fromEntries(accounts.map((u) => [u.username, accountRecord(u)]))
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  /** Replace the invite codes kept here with the server's (admin) */
  async function loadInviteCodes(): Promise<AuthResult> {
    try {
      inviteCodesDb.value = await fetchInviteCodes()
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  /** createAccount() on the server */
  async function adminCreateAccount(account: {
    username: string
    password: string
    role: UserRole
    church?: string
    email?: string
  }): Promise<AuthResult & { username?: string }> {
    try {
      const created = await createAccountOnServer(account)
      usersDb.value[created.username] = accountRecord(created)
      return { success: true, message: '', username: created.username }
    } catch (err) {
      return failure(err)
    }
  }

  /** Change an account on the server (role, gender); returns what was cleaned up */
  async function adminUpdateAccount(
    username: string,
    patch: { role?: UserRole; gender?: Gender | '' }
  ): Promise<AuthResult & { cleanup?: CleanupCounts }> {
    try {
      const { user, cleanup } = await updateAccountOnServer(username, patch)
      usersDb.value[user.username] = accountRecord(user)
      return { success: true, message: '', cleanup }
    } catch (err) {
      return failure(err)
    }
  }

  /** adminResetPassword() on the server: a new random temporary password, returned to show once */
  async function adminResetPasswordOnServer(
    username: string
  ): Promise<AuthResult & { password?: string }> {
    const password = randomPassword()
    try {
      const { user } = await updateAccountOnServer(username, { password })
      usersDb.value[user.username] = accountRecord(user)
      return { success: true, message: t('stores.auth.passwordReset', { username }), password }
    } catch (err) {
      return failure(err)
    }
  }

  /** deleteAccount() on the server, which also cleans up; returns what was cleaned up */
  async function adminDeleteAccount(
    username: string
  ): Promise<AuthResult & { cleanup?: CleanupCounts }> {
    try {
      const { cleanup } = await deleteAccountOnServer(username)
      deleteAccount(username)
      return { success: true, message: '', cleanup }
    } catch (err) {
      return failure(err)
    }
  }

  /** generateInviteCode() on the server */
  async function adminGenerateInviteCode(
    role: UserRole,
    church: string | undefined,
    expiryDays: number
  ): Promise<AuthResult & { code?: string }> {
    try {
      const { code } = await createInviteCodeOnServer(role, church, expiryDays)
      await loadInviteCodes()
      return { success: true, message: '', code }
    } catch (err) {
      return failure(err)
    }
  }

  /** revokeInviteCode() on the server */
  async function adminRevokeInviteCode(code: string): Promise<AuthResult> {
    try {
      await revokeInviteCodeOnServer(code)
      await loadInviteCodes()
      return { success: true, message: t('stores.auth.inviteRevoked', { code }) }
    } catch (err) {
      return failure(err)
    }
  }

  // ── Care, with the backend (step 3) ───────────────────────────────────────
  // Teachers, pastors and parents see the accounts the server says they may (GET /users), kept in
  // usersDb so the pages' lists and rules work as before.

  /** Replace the accounts kept here with the ones the server lets this person see */
  async function loadVisibleAccounts(): Promise<AuthResult> {
    try {
      const members = await fetchMembers()
      usersDb.value = Object.fromEntries(members.map((m) => [m.username, memberRecord(m)]))
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  /** bindChild() / unbindChild() on the server (a pastor of the church, or an admin) */
  async function setChildBinding(
    parent: string,
    student: string,
    bound: boolean
  ): Promise<AuthResult> {
    try {
      const { children } = bound
        ? await bindOnServer(parent, student)
        : await unbindOnServer(parent, student)
      const account = usersDb.value[parent]
      if (account) account.childUsernames = children
      return { success: true, message: '' }
    } catch (err) {
      return failure(err)
    }
  }

  /**
   * setGender() on the server (a pastor of the church). `mentorMismatch`: a mentor can no longer
   * see a student they mentor, so the pastor should assign another.
   */
  async function setGenderOnServerAction(
    username: string,
    gender: Gender | undefined
  ): Promise<AuthResult & { mentorMismatch?: boolean }> {
    try {
      const result = await setGenderOnServer(username, gender)
      const account = usersDb.value[username]
      if (account) account.gender = result.gender ?? undefined
      return { success: true, message: '', mentorMismatch: result.mentorMismatch }
    } catch (err) {
      return failure(err)
    }
  }

  /** What an invite code gives before registering (role and church) */
  async function previewInviteCode(code: string): Promise<AuthResult & { invite?: InvitePreview }> {
    try {
      return { success: true, message: '', invite: await previewInviteOnServer(code) }
    } catch (err) {
      return failure(err)
    }
  }

  /** The account as the server has it now; only signing in tells when they did so before */
  function updateCurrentUser(user: User): void {
    currentUser.value = { ...user, previousLoginAt: currentUser.value?.previousLoginAt }
  }

  /** Bring the signed-in user up to date with the server (role or profile changed elsewhere) */
  async function refreshCurrentUser(): Promise<void> {
    if (!usesBackend() || !currentUser.value) return
    const user = await backendCurrentUser()
    if (user && currentUser.value) updateCurrentUser(user)
  }

  function updatePassword(
    username: string,
    oldPasswordHash: string,
    newPasswordHash: string
  ): { success: boolean; message: string } {
    const user = usersDb.value[username]
    if (!user) {
      return { success: false, message: t('stores.auth.accountNotFoundShort') }
    }
    if (user.passwordHash !== oldPasswordHash) {
      return { success: false, message: t('stores.auth.wrongOldPassword') }
    }
    user.passwordHash = newPasswordHash
    delete user.mustChangePassword
    if (currentUser.value?.username === username && currentUser.value.mustChangePassword) {
      currentUser.value = { ...currentUser.value, mustChangePassword: undefined }
    }
    return { success: true, message: t('stores.auth.passwordChanged') }
  }

  /**
   * Admin-only: reset any user's password to the default value.
   * In production this would trigger an email with a reset link instead.
   */
  /**
   * Give an account a new random temporary password, returned for the admin to pass on. Not a
   * fixed default: anyone who knew it could sign in before the owner and take the account.
   */
  function adminResetPassword(username: string): {
    success: boolean
    message: string
    password?: string
  } {
    const user = usersDb.value[username]
    if (!user) {
      return { success: false, message: t('stores.auth.accountNotFoundShort') }
    }
    if (!user.passwordHash) {
      // A Google / LINE account has no password. Giving it the known default one would let
      // anyone who knows it sign in with a password and take the account over.
      return { success: false, message: t('stores.auth.noPasswordToReset', { username }) }
    }
    const password = randomPassword()
    user.passwordHash = password
    // The admin knows it too: it must be replaced at the next sign-in
    user.mustChangePassword = true
    return { success: true, message: t('stores.auth.passwordReset', { username }), password }
  }

  /**
   * Update profile (displayName and/or avatarUrl).
   * Syncs both currentUser and usersDb for persistence.
   */
  function updateProfile(
    username: string,
    patch: { displayName?: string; realName?: string; avatarUrl?: string; email?: string }
  ): { success: boolean; message: string } {
    const dbUser = usersDb.value[username]
    if (!dbUser) {
      return { success: false, message: t('stores.auth.accountNotFoundShort') }
    }
    // Check everything before changing anything
    if (patch.avatarUrl !== undefined && !isAllowedAvatarUrl(patch.avatarUrl)) {
      return { success: false, message: t('profile.avatarUrlInvalid') }
    }
    if (patch.email !== undefined) {
      const email = normalizeEmail(patch.email)
      const error = emailError(email, username)
      if (error) return { success: false, message: error }
      dbUser.email = email || undefined
    }
    if (patch.displayName !== undefined) {
      dbUser.displayName = patch.displayName.trim() || undefined
    }
    if (patch.realName !== undefined) {
      dbUser.realName = patch.realName.trim() || undefined
    }
    if (patch.avatarUrl !== undefined) {
      dbUser.avatarUrl = patch.avatarUrl
    }
    // Sync into currentUser if it's the same person
    if (currentUser.value && currentUser.value.username === username) {
      currentUser.value = {
        ...currentUser.value,
        displayName: dbUser.displayName,
        realName: dbUser.realName,
        email: dbUser.email,
        avatarUrl: dbUser.avatarUrl || currentUser.value.avatarUrl
      }
    }
    return { success: true, message: t('stores.auth.profileUpdated') }
  }

  return {
    ...invitesPart,
    ...linksPart,
    findUsername,
    isUsernameTaken,
    retiredUsernames,
    deleteAccount,
    emailOwner,
    usernameError,
    emailError,
    createAccount,
    currentUser,
    sessionChangedElsewhere,
    isAuthenticated,
    isAuthenticating,
    usersDb,
    inviteCodesDb,
    login,
    register,
    exchangeOAuthCode,
    completeProfile,
    logout,
    signIn,
    signUp,
    signOut,
    changeOwnPassword,
    saveProfile,
    refreshCurrentUser,
    loadAccounts,
    loadVisibleAccounts,
    setChildBinding,
    setGenderOnServer: setGenderOnServerAction,
    previewInviteCode,
    loadInviteCodes,
    adminCreateAccount,
    adminUpdateAccount,
    adminResetPasswordOnServer,
    adminDeleteAccount,
    adminGenerateInviteCode,
    adminRevokeInviteCode,
    updatePassword,
    adminResetPassword,
    updateProfile
  }
})
