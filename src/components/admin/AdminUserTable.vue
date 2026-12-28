<template>
  <section class="admin-main glass-panel">
    <div class="main-header">
      <h3 aria-level="2"><AppIcon name="users" /> {{ $t('admin.userList.title') }}</h3>
      <span class="user-count-badge" role="status">{{
        filtering
          ? $t('admin.userList.countShown', { shown: foundUsers.length, n: usersList.length })
          : $t('admin.userList.count', { n: usersList.length })
      }}</span>
    </div>

    <div class="user-filters mt-4">
      <input
        id="user-search"
        v-model="searchQuery"
        type="search"
        class="form-input"
        :maxlength="MAX_LENGTH.search"
        :aria-label="$t('admin.userList.search')"
        :placeholder="$t('admin.userList.search')"
      />
      <select
        id="user-filter-church"
        v-model="churchFilter"
        class="form-input"
        :aria-label="$t('admin.userList.filterChurch')"
      >
        <option value="">{{ $t('admin.userList.allChurches') }}</option>
        <option v-for="church in CHURCHES" :key="church" :value="church">{{ church }}</option>
      </select>
      <select
        id="user-filter-role"
        v-model="roleFilter"
        class="form-input"
        :aria-label="$t('admin.userList.filterRole')"
      >
        <option value="">{{ $t('admin.userList.allRoles') }}</option>
        <option v-for="role in ROLES" :key="role" :value="role">
          {{ $t(`admin.roles.${role}`) }}
        </option>
      </select>
    </div>

    <div
      class="table-container mt-4"
      tabindex="0"
      role="region"
      :aria-label="$t('a11y.tableScroll', { title: $t('admin.userList.tableCaption') })"
    >
      <table class="admin-table member-table stack-on-phone">
        <caption class="sr-only">
          {{
            $t('admin.userList.tableCaption')
          }}
        </caption>
        <thead>
          <tr>
            <th>{{ $t('admin.userList.colName') }}</th>
            <th>{{ $t('admin.userList.colRole') }} / {{ $t('gender.label') }}</th>
            <th>
              <span class="page-col">{{ $t('admin.userList.colRestrictStudent') }}</span>
            </th>
            <th>
              <span class="page-col">{{ $t('admin.userList.colRestrictTeacher') }}</span>
            </th>
            <th>
              <span class="password-col">{{ $t('admin.userList.colResetPwd') }}</span>
            </th>
            <th>{{ $t('admin.userList.colDelete') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in shownUsers" :key="user.username">
            <td>
              <div class="username-cell">
                <span class="avatar-dot" :class="getAvatarClass(user.role)"></span>
                <div class="admin-name-col">
                  <strong>{{ user.realName || user.username }}</strong>
                  <span v-if="user.realName" class="admin-id-tag">@{{ user.username }}</span>
                  <span v-if="user.church" class="admin-church-tag">{{ user.church }}</span>
                  <span v-if="user.socialLogin" class="admin-id-tag social-login-tag">{{
                    $t('admin.userList.signsInWith', { method: user.socialLogin })
                  }}</span>
                </div>
                <span v-if="user.username === authStore.currentUser?.username" class="me-tag">{{
                  $t('admin.userList.me')
                }}</span>
              </div>
            </td>
            <td :data-label="$t('admin.userList.colRole')">
              <!-- Dynamic Role Selector -->
              <select
                v-model="user.role"
                class="form-input table-select-input"
                :aria-label="$t('a11y.roleFor', { username: user.username })"
                :disabled="user.username === authStore.currentUser?.username"
                @change="updateUserRole(user.username, user.role)"
              >
                <option value="student">{{ $t('admin.roles.student') }}</option>
                <option value="teacher">{{ $t('admin.roles.teacher') }}</option>
                <option value="parent">{{ $t('admin.roles.parent') }}</option>
                <option value="pastor">{{ $t('admin.roles.pastor') }}</option>
                <option value="admin">{{ $t('admin.roles.admin') }}</option>
              </select>
              <template v-if="authStore.hasGender(user.username)">
                <!-- On phones the select has a line of its own; it is named for screen readers -->
                <span class="gender-label" aria-hidden="true">{{ $t('gender.label') }}</span>
                <GenderSelect :username="user.username" class="table-select-input mt-1" />
              </template>
            </td>
            <td class="text-center" :data-label="$t('admin.userList.colRestrictStudent')">
              <!-- Checkbox to restrict student dashboard -->
              <label class="check-container">
                <input
                  type="checkbox"
                  :checked="coursesStore.isPageRestricted(user.username, '/student')"
                  :aria-label="$t('a11y.restrictStudentFor', { username: user.username })"
                  :disabled="user.username === authStore.currentUser?.username"
                  @change="toggleRestriction(user.username, '/student')"
                />
                <span class="checkmark"></span>
              </label>
            </td>
            <td class="text-center" :data-label="$t('admin.userList.colRestrictTeacher')">
              <!-- Checkbox to restrict teacher dashboard -->
              <label class="check-container">
                <input
                  type="checkbox"
                  :checked="coursesStore.isPageRestricted(user.username, '/teacher')"
                  :aria-label="$t('a11y.restrictTeacherFor', { username: user.username })"
                  :disabled="user.username === authStore.currentUser?.username"
                  @change="toggleRestriction(user.username, '/teacher')"
                />
                <span class="checkmark"></span>
              </label>
            </td>
            <td :data-label="$t('admin.userList.colResetPwd')">
              <!-- Google / LINE accounts have no password to reset -->
              <button
                class="reset-pwd-btn"
                :disabled="user.username === authStore.currentUser?.username || !!user.socialLogin"
                :title="
                  user.socialLogin
                    ? $t('admin.userList.noPasswordToReset', { method: user.socialLogin })
                    : $t('admin.userList.colResetPwd')
                "
                :aria-label="$t('a11y.resetPasswordFor', { username: user.username })"
                @click="resetUserPassword(user.username)"
              >
                <AppIcon name="key" />
              </button>
            </td>
            <td :data-label="$t('admin.userList.colDelete')">
              <button
                class="delete-btn"
                :disabled="user.username === authStore.currentUser?.username"
                :aria-label="$t('a11y.deleteUser', { username: user.username })"
                @click="deleteUser(user.username)"
              >
                <AppIcon name="trash" />
              </button>
            </td>
          </tr>
          <tr v-if="shownUsers.length === 0">
            <td colspan="6" class="text-center text-muted no-match">
              {{ $t('admin.userList.noMatch') }}
            </td>
          </tr>
        </tbody>
      </table>
      <ShowMore :shown="shownUsers.length" :total="foundUsers.length" @more="showMore" />
    </div>

    <!-- The new temporary password: stays up until the admin has passed it on -->
    <div v-if="resetResult" class="modal-overlay" @click.self="resetResult = null">
      <div
        v-dialog="() => (resetResult = null)"
        class="modal-card reset-result"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reset-result-title"
        aria-describedby="reset-result-desc"
      >
        <h3 id="reset-result-title" aria-level="2">
          {{ $t('admin.userList.resetDialog.title', { username: resetResult.username }) }}
        </h3>
        <p id="reset-result-desc" class="text-sm text-muted">
          {{ $t('admin.userList.resetDialog.desc') }}
        </p>
        <p id="reset-result-label" class="form-label mt-4">
          {{ $t('admin.userList.resetDialog.label') }}
        </p>
        <output class="temp-password" aria-labelledby="reset-result-label">{{
          resetResult.password
        }}</output>
        <div class="reset-result-actions mt-4">
          <button type="button" class="btn btn-outline" @click="copyTempPassword">
            <AppIcon name="copy" /> {{ $t('admin.userList.resetDialog.copy') }}
          </button>
          <button type="button" class="btn btn-primary" autofocus @click="resetResult = null">
            {{ $t('admin.userList.resetDialog.done') }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import ShowMore from '@/components/shared/ShowMore.vue'
import { useShowMore } from '@/composables/useShowMore'
import AppIcon from '@/components/shared/AppIcon.vue'
import { useAccountCleanup, type ReleaseSummary } from '@/composables/useAccountCleanup'
import GenderSelect from '@/components/shared/GenderSelect.vue'
import { computed, ref } from 'vue'
import { vDialog } from '@/directives/dialog'
import { useI18n } from 'vue-i18n'
import { useToast } from '@/composables/useToast'
import { useAuthStore, CHURCHES } from '@/stores/auth'
import type { UserRole } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { usesBackend } from '@/utils/backendMode'
import { matchesPerson } from '@/utils/findPeople'
import { MAX_LENGTH } from '@/utils/limits'

const { confirm, toast } = useToast()
const { t } = useI18n()
const authStore = useAuthStore()
const { releaseRole } = useAccountCleanup()
const coursesStore = useCoursesStore()

// Transform db object into array
/** Shown next to accounts that sign in with Google / LINE instead of a password */
const SOCIAL_LOGIN_NAMES: Record<string, string | undefined> = { google: 'Google', line: 'LINE' }

const usersList = computed(() => {
  return Object.keys(authStore.usersDb).map((username) => ({
    username,
    role: authStore.usersDb[username].role,
    realName: authStore.usersDb[username].realName,
    church: authStore.usersDb[username].church,
    socialLogin: SOCIAL_LOGIN_NAMES[authStore.usersDb[username].loginMethod ?? 'credentials']
  }))
})

// ── Finding someone in the list ──────────────────────────────────────────────

const ROLES: UserRole[] = ['student', 'teacher', 'parent', 'pastor', 'admin']
const searchQuery = ref('')
const churchFilter = ref('')
const roleFilter = ref<UserRole | ''>('')

const filtering = computed(
  () => !!(searchQuery.value.trim() || churchFilter.value || roleFilter.value)
)
const foundUsers = computed(() =>
  usersList.value.filter(
    (u) =>
      (!churchFilter.value || u.church === churchFilter.value) &&
      (!roleFilter.value || authStore.usersDb[u.username]?.role === roleFilter.value) &&
      matchesPerson(searchQuery.value, u.username, authStore.usersDb[u.username])
  )
)

const { shown: shownUsers, showMore } = useShowMore(foundUsers, [
  searchQuery,
  churchFilter,
  roleFilter
])

/** With the backend (utils/backendMode.ts) the server changes and cleans up accounts */
const backend = usesBackend()

async function updateUserRole(username: string, newRole: UserRole) {
  const account = authStore.usersDb[username]
  if (!account || account.role === newRole) return
  if (backend) {
    const result = await authStore.adminUpdateAccount(username, { role: newRole })
    if (result.cleanup) reportCleanup(result.cleanup)
    // Refused: show the role the server still has
    if (!result.success) {
      toast(result.message, 'error')
      void authStore.loadAccounts()
    }
    return
  }
  reportCleanup(releaseRole(username, account.role, 'roleChanged', newRole))
  account.role = newRole
}

/** Tell the admin what else was cleaned up, if anything */
function reportCleanup(s: ReleaseSummary) {
  if (s.mentorAssignments + s.lecturerLinks + s.cancelledBookings === 0) return
  toast(
    t('admin.cleanup.summary', {
      mentors: s.mentorAssignments,
      lecturers: s.lecturerLinks,
      bookings: s.cancelledBookings
    }),
    'info',
    6000
  )
}

async function toggleRestriction(username: string, page: string) {
  // With the backend the server keeps them (utils/backendMode.ts)
  if (backend) {
    const result = await coursesStore.toggleRestrictionOnServer(username, page)
    if (!result.success) toast(result.message, 'error')
    return
  }
  coursesStore.toggleRestriction(username, page)
}

async function deleteUser(username: string) {
  const ok = await confirm(t('admin.userList.deleteConfirm', { username }))
  if (ok && backend) {
    const result = await authStore.adminDeleteAccount(username)
    if (!result.success) return toast(result.message, 'error')
    toast(t('admin.userList.deletedToast', { username }), 'info')
    if (result.cleanup) reportCleanup(result.cleanup)
    return
  }
  if (ok) {
    const role = authStore.usersDb[username]?.role
    const summary = role ? releaseRole(username, role, 'deleted') : undefined
    authStore.deleteAccount(username)
    // Clean up restrictions as well
    if (coursesStore.restrictionsDb[username]) {
      delete coursesStore.restrictionsDb[username]
    }
    toast(t('admin.userList.deletedToast', { username }), 'info')
    if (summary) reportCleanup(summary)
  }
}

/** The account whose password was just reset, and its temporary password (shown once) */
const resetResult = ref<{ username: string; password: string } | null>(null)

async function resetUserPassword(username: string) {
  const ok = await confirm(t('admin.userList.resetPwdConfirm', { username }))
  if (!ok) return
  const result = backend
    ? await authStore.adminResetPasswordOnServer(username)
    : authStore.adminResetPassword(username)
  if (result.success && result.password) {
    resetResult.value = { username, password: result.password }
  } else {
    toast(result.message, 'error')
  }
}

function copyTempPassword() {
  if (!resetResult.value) return
  // No clipboard (an older browser, or a page not served over HTTPS): it stays on screen
  const write =
    navigator.clipboard?.writeText(resetResult.value.password) ??
    Promise.reject(new Error('no clipboard'))
  write
    .then(() => toast(t('admin.userList.resetDialog.copied'), 'info'))
    .catch(() => toast(t('admin.userList.resetDialog.copyFallback'), 'info'))
}

function getAvatarClass(role: UserRole) {
  if (role === 'admin') return 'avatar-admin'
  if (role === 'teacher' || role === 'pastor') return 'avatar-teacher'
  return 'avatar-student'
}
</script>

<style scoped src="./admin-shared.css"></style>

<style scoped>
/* 「不能看／學員頁」: two lines of three characters, not three of two */
.page-col:not(:lang(en)) {
  display: inline-block;
  width: 3.1em;
}

/* 「重設／密碼」 */
.password-col:not(:lang(en)) {
  display: inline-block;
  width: 2.1em;
}

.gender-label {
  display: none;
}

/*
 * Phones: a member's card (.stack-on-phone, main.css) in two columns, so it isn't half a screen
 * tall: who, role and gender across it, then the two pages and the two buttons side by side
 */
@media (max-width: 640px) {
  table.member-table.stack-on-phone.stack-on-phone tbody tr {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 0.75rem;
  }

  .member-table td:nth-child(-n + 2) {
    grid-column: 1 / -1;
  }

  table.member-table.stack-on-phone.stack-on-phone td:nth-child(n + 3) {
    /* Each control right after its own name, not against the next one's */
    justify-content: flex-start;
    flex-wrap: nowrap;
  }

  table.member-table.stack-on-phone.stack-on-phone td:nth-child(n + 3)::before {
    flex: 0 1 auto;
  }

  /* Short names: the selects fit beside them on a 360px phone */
  table.member-table.stack-on-phone.stack-on-phone td:nth-child(2)::before {
    flex-basis: 5rem;
  }

  /* As the names of the other cells */
  .gender-label {
    display: block;
    flex: 0 0 5rem;
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--text-secondary);
  }

  .member-table .table-select-input {
    margin-top: 0;
  }
}

.user-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.user-filters .form-input {
  flex: 1 1 9rem;
  width: auto;
  min-width: 0;
  padding: 0.5rem 0.75rem;
}

.user-filters input.form-input {
  flex: 2 1 14rem;
}

.no-match {
  padding: 2rem 1rem;
}

.reset-result h3 {
  margin: 0 0 0.5rem;
}

/* Large, monospaced and selectable in one go, to read out or copy by hand */
.temp-password {
  display: block;
  padding: 0.75rem 1rem;
  border: 1px dashed var(--primary);
  border-radius: var(--radius-sm);
  background: #eff6ff;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 1.5rem;
  letter-spacing: 0.12em;
  text-align: center;
  user-select: all;
}

.reset-result-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.admin-main {
  background: white;
  padding: 2rem;
  border-radius: var(--radius-lg);
}

.avatar-student {
  background-color: var(--primary);
}
.avatar-admin {
  background-color: var(--info);
}

.me-tag {
  font-size: 0.75rem;
  color: var(--text-muted);
  font-weight: 600;
}

.table-select-input {
  padding: 0.35rem 0.75rem;
  font-size: 0.85rem;
  width: auto;
  border-radius: var(--radius-sm);
  cursor: pointer;
}

/* Custom Checkbox */
.check-container {
  display: inline-block;
  position: relative;
  cursor: pointer;
  font-size: 22px;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
  width: 22px;
  height: 22px;
}

.check-container input {
  position: absolute;
  opacity: 0;
  cursor: pointer;
  height: 0;
  width: 0;
}

.checkmark {
  position: absolute;
  top: 0;
  left: 0;
  height: 20px;
  width: 20px;
  background-color: #f1f5f9;
  border: 2px solid #cbd5e1;
  border-radius: 4px;
  transition: all var(--transition-fast);
}

.check-container:hover input ~ .checkmark {
  border-color: var(--danger);
  background-color: #fef2f2;
}

.check-container input:checked ~ .checkmark {
  background-color: var(--danger);
  border-color: var(--danger);
}

.checkmark:after {
  content: '';
  position: absolute;
  display: none;
}

.check-container input:checked ~ .checkmark:after {
  display: block;
}

.check-container .checkmark:after {
  left: 5px;
  top: 2px;
  width: 4px;
  height: 8px;
  border: solid white;
  border-width: 0 2px 2px 0;
  -webkit-transform: rotate(45deg);
  -ms-transform: rotate(45deg);
  transform: rotate(45deg);
}

.reset-pwd-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  color: var(--text-secondary);
  font-size: 1.1rem;
  padding: 0.5rem;
  border-radius: var(--radius-sm);
  transition: background var(--transition-fast);
}

.reset-pwd-btn:hover:not(:disabled) {
  color: #92400e;
  background-color: #fef3c7;
}

.reset-pwd-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.delete-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  color: var(--text-secondary);
  font-size: 1.1rem;
  padding: 0.5rem;
  border-radius: var(--radius-sm);
  transition: background var(--transition-fast);
}

.delete-btn:hover:not(:disabled) {
  color: var(--danger-hover);
  background-color: #fee2e2;
}

.delete-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

/* ══════════════════════════════════════════
   AdminDashboard — Mobile RWD (640px)
══════════════════════════════════════════ */
@media (max-width: 640px) {
  /* Main area */
  .admin-main {
    padding: 1rem;
    border-radius: var(--radius-md);
  }
}

/* ══════════════════════════════════════════
   AdminDashboard — Mobile RWD (480px)
══════════════════════════════════════════ */
@media (max-width: 480px) {
  .admin-main {
    padding: 0.75rem;
  }
}
</style>
