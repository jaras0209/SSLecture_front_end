<template>
  <div class="admin-dashboard container">
    <!-- Header banner -->
    <header class="dashboard-header glass-panel">
      <div class="admin-header-user-row">
        <div
          class="admin-avatar-wrap"
          :title="$t('common.editProfileHint')"
          role="button"
          tabindex="0"
          :aria-label="$t('common.editProfileHint')"
          @click="showProfileDialog = true"
          @keydown.enter.prevent="showProfileDialog = true"
          @keydown.space.prevent="showProfileDialog = true"
        >
          <img
            :src="avatarSrc(authStore.currentUser?.avatarUrl)"
            alt="avatar"
            class="admin-avatar-sm"
            referrerpolicy="no-referrer"
            @error="useFallbackAvatar"
          />
          <span class="admin-role-badge"><AppIcon name="admin" /></span>
        </div>
        <div>
          <h1 class="page-title">{{ $t('admin.header.title') }}</h1>
          <p>{{ $t('admin.header.desc', { name: adminDisplayName }) }}</p>
          <p
            v-if="authStore.currentUser?.previousLoginAt"
            style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px"
          >
            {{
              $t('admin.header.lastLogin', {
                time: tDateTime(authStore.currentUser?.previousLoginAt)
              })
            }}
          </p>
        </div>
      </div>
    </header>

    <!-- Remind to back up: the data lives only in this browser (utils/backup.ts) -->
    <div v-if="backupReminder" class="backup-reminder glass-panel" role="status">
      <p><AppIcon name="backup" /> {{ backupReminder }}</p>
      <div class="backup-reminder-actions">
        <button type="button" class="btn btn-primary btn-sm" @click="goToBackup">
          {{ $t('admin.backup.remind.goto') }}
        </button>
        <button type="button" class="btn btn-outline btn-sm" @click="remindLater">
          {{ $t('admin.backup.remind.later') }}
        </button>
      </div>
    </div>

    <!-- Profile Dialog -->
    <ProfileDialog v-model="showProfileDialog" />

    <div class="dashboard-body">
      <AdminCreateUserPanel />
      <LoadNotice
        v-if="users !== 'ready'"
        :state="users"
        :loading-text="$t('admin.load.loading', { part: $t('admin.userList.title') })"
        :failed-text="$t('admin.load.failed', { part: $t('admin.userList.title') })"
        class="glass-panel section-notice"
        @reload="reload"
      />
      <AdminUserTable v-else />
    </div>

    <!-- Counts the accounts: the notice above speaks for it too -->
    <AdminChurchOverview v-if="users === 'ready'" />
    <LoadNotice
      v-if="parts.bookings !== 'ready'"
      :state="parts.bookings"
      :loading-text="$t('admin.load.loading', { part: $t('teacher.churchBookings.title') })"
      :failed-text="$t('admin.load.failed', { part: $t('teacher.churchBookings.title') })"
      class="glass-panel section-notice"
      @reload="reload"
    />
    <ChurchBookings v-else />
    <LoadNotice
      v-if="parts.stats !== 'ready'"
      :state="parts.stats"
      :loading-text="$t('admin.load.loading', { part: $t('admin.statsOverview.title') })"
      :failed-text="$t('admin.load.failed', { part: $t('admin.statsOverview.title') })"
      class="glass-panel section-notice"
      @reload="reload"
    />
    <AdminTeachingStats v-else />
    <LoadNotice
      v-if="parts.inviteCodes !== 'ready'"
      :state="parts.inviteCodes"
      :loading-text="$t('admin.load.loading', { part: $t('admin.inviteCode.title') })"
      :failed-text="$t('admin.load.failed', { part: $t('admin.inviteCode.title') })"
      class="glass-panel section-notice"
      @reload="reload"
    />
    <AdminInviteCodes v-else />
    <AdminDataBackup @restored="reloadWithRestoredData" @exported="checkBackup" />
    <!-- With the backend: who did what (changed roles, reset passwords, …) -->
    <AdminAuditLog />
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import { ref, computed, defineAsyncComponent } from 'vue'
import { useI18n } from 'vue-i18n'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import AdminCreateUserPanel from '@/components/admin/AdminCreateUserPanel.vue'
import AdminUserTable from '@/components/admin/AdminUserTable.vue'
import AdminChurchOverview from '@/components/admin/AdminChurchOverview.vue'
import AdminTeachingStats from '@/components/admin/AdminTeachingStats.vue'
import AdminInviteCodes from '@/components/admin/AdminInviteCodes.vue'
import AdminDataBackup from '@/components/admin/AdminDataBackup.vue'
import { backupOverdue, lastBackupAt } from '@/utils/backup'
import ChurchBookings from '@/components/shared/ChurchBookings.vue'
import { greetingName } from '@/utils/account'
import { avatarSrc, useFallbackAvatar } from '@/utils/avatar'
import { scrollMotion } from '@/utils/motion'
import { combined, useLoadParts } from '@/composables/useLoadParts'
import LoadNotice from '@/components/shared/LoadNotice.vue'
import { useBookingsStore } from '@/stores/bookings'

const { t } = useI18n()
const { tDateTime } = useI18nHelper()

// 大型 Dialog 元件：按需載入
const AdminAuditLog = defineAsyncComponent(() => import('@/components/admin/AdminAuditLog.vue'))
const ProfileDialog = defineAsyncComponent(() => import('@/components/shared/ProfileDialog.vue'))

const authStore = useAuthStore()

// With the backend: the server's accounts, invite codes, … (utils/backendMode.ts). Each section
// waits for its own: an empty list, or an unticked restriction, may not be true before that
const coursesStore = useCoursesStore()
const bookingsStore = useBookingsStore()
const { parts, reload } = useLoadParts({
  accounts: () => authStore.loadAccounts(),
  restrictions: () => coursesStore.loadRestrictions(),
  inviteCodes: () => authStore.loadInviteCodes(),
  bookings: () => bookingsStore.loadBookings(),
  stats: () => coursesStore.loadTeachingStats()
})
/** The user table also shows (and flips) who may not open which page */
const users = computed(() => combined([parts.accounts, parts.restrictions]))

const showProfileDialog = ref(false)

const adminDisplayName = computed(() => greetingName(authStore.currentUser))

// ── Backup reminder ──
/** "Remind me later" lasts until the browser closes */
const REMIND_LATER_KEY = 'superstart_backup_remind_later'
const DAY = 24 * 60 * 60 * 1000

const backupDue = ref(false)
function checkBackup() {
  let later = false
  try {
    later = sessionStorage.getItem(REMIND_LATER_KEY) === '1'
  } catch {
    /* no sessionStorage: remind */
  }
  backupDue.value = !later && backupOverdue()
}
checkBackup()

const backupReminder = computed(() => {
  if (!backupDue.value) return ''
  const last = lastBackupAt()
  return last === null
    ? t('admin.backup.remind.never')
    : t('admin.backup.remind.stale', { days: Math.floor((Date.now() - last) / DAY) })
})

function remindLater() {
  try {
    sessionStorage.setItem(REMIND_LATER_KEY, '1')
  } catch {
    /* it just shows again next time */
  }
  backupDue.value = false
}

/** Bring the backup section into view, with the keyboard focus on the export button */
function goToBackup() {
  const button = document.getElementById('btn-export-backup')
  button?.scrollIntoView({ behavior: scrollMotion(), block: 'center' })
  button?.focus({ preventScroll: true })
}

/** After a restore the stores still hold the old data in memory: start the app afresh */
function reloadWithRestoredData() {
  window.location.reload()
}
</script>

<style scoped>
/* In the place of a section whose data isn't here */
.section-notice {
  align-self: start;
  margin-top: 1rem;
  padding: 1.5rem 1rem;
  text-align: center;
}
.dashboard-body > .section-notice {
  margin-top: 0;
}

.backup-reminder {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
  margin-bottom: 1.5rem;
  padding: 1rem 1.25rem;
  border-left: 4px solid #f59e0b;
}

.backup-reminder p {
  margin: 0;
  flex: 1 1 18rem;
  font-weight: 600;
  color: #92400e;
}

.backup-reminder-actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.dashboard-header {
  padding: 2rem;
  margin-bottom: 2rem;
}

.admin-header-user-row {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.admin-avatar-wrap {
  position: relative;
  cursor: pointer;
  flex-shrink: 0;
}
.admin-avatar-sm {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: 2px solid rgba(99, 102, 241, 0.3);
  object-fit: cover;
  transition: opacity 0.2s;
}
.admin-avatar-wrap:hover .admin-avatar-sm {
  opacity: 0.8;
}
.admin-role-badge {
  color: var(--primary);
  position: absolute;
  bottom: -3px;
  right: -3px;
  background: white;
  border-radius: 50%;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.dashboard-body {
  display: grid;
  /* minmax(0, …): let columns shrink below their tables' width (the tables scroll in
     their own wrappers) instead of widening the page. The form needs no more than 20rem;
     the table needs the rest for its last columns, in English most of all */
  grid-template-columns: minmax(0, 20rem) minmax(0, 1fr);
  gap: 2rem;
}

/* Narrower than this the table beside the form would lose its last columns (its own scroll) */
@media (max-width: 1200px) {
  .dashboard-body {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* ══════════════════════════════════════════
   AdminDashboard — Mobile RWD (640px)
══════════════════════════════════════════ */
@media (max-width: 640px) {
  /* Dashboard body: single column */
  .dashboard-body {
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
  }

  /* Glass panels */
  .glass-panel {
    padding: 1rem !important;
  }
}
</style>
