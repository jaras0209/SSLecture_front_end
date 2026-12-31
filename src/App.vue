<template>
  <div id="app-container">
    <!-- Stays at the top while scrolling: the navbar, and a warning that must stay in view -->
    <div class="app-top">
      <!-- Navigation Navbar (Only visible when logged in) -->
      <nav v-if="authStore.isAuthenticated" class="navbar">
        <div class="navbar-top-row">
          <router-link to="/" class="navbar-brand">
            <span class="navbar-logo-dot"></span>
            <span>Shining Star</span>
          </router-link>

          <!-- Hamburger Button (mobile only) -->
          <button
            class="hamburger-btn"
            :aria-label="mobileMenuOpen ? $t('nav.closeMenu') : $t('nav.openMenu')"
            :aria-expanded="mobileMenuOpen"
            aria-controls="navbar-collapse"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <span class="hamburger-line" :class="{ open: mobileMenuOpen }"></span>
            <span class="hamburger-line" :class="{ open: mobileMenuOpen }"></span>
            <span class="hamburger-line" :class="{ open: mobileMenuOpen }"></span>
          </button>
        </div>

        <!-- Collapsible menu -->
        <div id="navbar-collapse" class="navbar-collapse" :class="{ 'is-open': mobileMenuOpen }">
          <!-- No page links while an admin-set password must be replaced first -->
          <ul v-if="!mustChangePassword" class="navbar-menu">
            <!-- Student Link (hidden if restricted) -->
            <li v-if="canAccess('/student')">
              <router-link to="/student" class="navbar-link" @click="mobileMenuOpen = false"
                ><AppIcon name="student" /> {{ $t('nav.studentLink') }}</router-link
              >
            </li>
            <!-- Teacher Link (hidden if restricted) -->
            <li v-if="canAccess('/teacher')">
              <router-link to="/teacher" class="navbar-link" @click="mobileMenuOpen = false"
                ><AppIcon name="teacher" /> {{ $t('nav.teacherLink') }}</router-link
              >
            </li>
            <!-- Admin Link -->
            <li v-if="canAccess('/admin')">
              <router-link to="/admin" class="navbar-link" @click="mobileMenuOpen = false"
                ><AppIcon name="settings" /> {{ $t('nav.adminLink') }}</router-link
              >
            </li>
          </ul>

          <!-- User controls -->
          <div class="user-control-panel">
            <div class="user-meta-info">
              <img
                :src="avatarSrc(authStore.currentUser?.avatarUrl)"
                class="avatar-nav"
                alt="Avatar"
                referrerpolicy="no-referrer"
                @error="useFallbackAvatar"
              />
              <div class="user-labels">
                <span class="username-nav">{{ authStore.currentUser?.username }}</span>
                <span :class="['badge', getBadgeClass(authStore.currentUser?.role)]">
                  {{ getRoleLabel(authStore.currentUser?.role) }}
                </span>
                <span v-if="authStore.currentUser?.church" class="badge badge-church">
                  <AppIcon name="church" /> {{ authStore.currentUser.church }}
                </span>
              </div>
            </div>
            <!-- Language Switcher -->
            <LanguageSwitcher />
            <!-- Google / LINE accounts have no password to change; the forced-change page is its own form -->
            <button
              v-if="hasPassword && !mustChangePassword"
              class="btn btn-outline btn-sm action-btn"
              @click="showPasswordModal = true"
            >
              <AppIcon name="lock" /> {{ $t('nav.changePassword') }}
            </button>
            <button class="btn btn-outline btn-sm action-btn logout-btn" @click="handleLogout">
              {{ $t('nav.logout') }} <AppIcon name="logout" />
            </button>
          </div>
        </div>
      </nav>

      <!-- About to be signed out for being idle (utils/session.ts) -->
      <div v-if="minutesLeft !== null" class="session-warning no-print" role="alert">
        <p>{{ $t('session.expiringSoon', { n: minutesLeft }) }}</p>
        <button type="button" class="btn btn-primary btn-sm" @click="stayActive">
          {{ $t('session.stay') }}
        </button>
      </div>

      <!-- Part of the app couldn't be downloaded, most likely because the site was updated -->
      <div v-if="appUpdateNeeded" class="update-notice no-print" role="alert">
        <p>
          <strong>{{ $t('appUpdate.title') }}</strong>
          {{ $t('appUpdate.body') }}
        </p>
        <button type="button" class="btn btn-primary btn-sm" @click="reloadApp">
          {{ $t('appUpdate.reload') }}
        </button>
      </div>

      <!-- The browser refused to save: say so, rather than let the change vanish on reload -->
      <div v-if="storageWriteFailed" class="storage-warning no-print" role="alert">
        <p>
          <strong>{{ $t('storage.writeFailedTitle') }}</strong>
          {{ $t('storage.writeFailedBody') }}
        </p>
        <button type="button" class="btn btn-outline btn-sm" @click="storageWriteFailed = false">
          {{ $t('storage.dismiss') }}
        </button>
      </div>
    </div>

    <!-- Password Change Modal -->
    <div v-if="showPasswordModal" class="modal-overlay" @click.self="closePasswordModal">
      <div
        v-dialog="closePasswordModal"
        class="glass-panel modal-card"
        role="dialog"
        aria-modal="true"
        :aria-label="$t('passwordModal.title')"
      >
        <div class="modal-header">
          <h3 aria-level="2">{{ $t('passwordModal.title') }}</h3>
          <button class="close-btn" :aria-label="$t('common.close')" @click="closePasswordModal">
            &times;
          </button>
        </div>
        <PasswordChangeForm
          v-slot="{ busy }"
          id-prefix="pwd"
          class="mt-4"
          @changed="onPasswordChanged"
        >
          <div class="modal-actions mt-4 flex gap-2">
            <button type="button" class="btn btn-outline w-full" @click="closePasswordModal">
              {{ $t('passwordModal.cancelBtn') }}
            </button>
            <BusyButton :busy="busy" type="submit" class="btn btn-primary w-full">
              {{ $t('passwordModal.submitBtn') }}
            </BusyButton>
          </div>
        </PasswordChangeForm>
      </div>
    </div>

    <!-- Main router view with transition -->
    <main class="main-content">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>
    <!-- Global Toast Notifications & Confirm Dialog -->
    <AppToast />
  </div>
</template>

<script setup lang="ts">
import BusyButton from '@/components/shared/BusyButton.vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import { vDialog } from '@/directives/dialog'
import { ref, watch, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useI18n } from 'vue-i18n'
import AppToast from '@/components/shared/AppToast.vue'
import PasswordChangeForm from '@/components/shared/PasswordChangeForm.vue'
import LanguageSwitcher from '@/components/shared/LanguageSwitcher.vue'
import { avatarSrc, useFallbackAvatar } from '@/utils/avatar'
import { homeRouteFor } from '@/router/homeRoute'
import { storageWriteFailed } from '@/utils/storage'
import { appUpdateNeeded, reloadApp } from '@/utils/appUpdate'
import { useSessionTimeout } from '@/composables/useSessionTimeout'
import { onSessionExpired } from '@/utils/api'
import { usesBackend } from '@/utils/backendMode'
import { noteSignOutReason } from '@/utils/session'
import { clearNoteDrafts } from '@/utils/noteDrafts'
import { usePageTitle } from '@/composables/usePageTitle'

const router = useRouter()
const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const { t } = useI18n()

// Sign out after 2 hours idle (30 days when remembered); see utils/session.ts
const { minutesLeft, stayActive } = useSessionTimeout()

// Each page gets its own browser title, in the current language
usePageTitle()

const mobileMenuOpen = ref(false)
const showPasswordModal = ref(false)

let closeTimer: ReturnType<typeof setTimeout> | undefined

function closePasswordModal() {
  clearTimeout(closeTimer)
  showPasswordModal.value = false
}

/** Leave the success message up for a moment, then close */
function onPasswordChanged() {
  closeTimer = setTimeout(closePasswordModal, 1000)
}

/** Whether the signed-in account must replace an admin-set password before anything else */
const mustChangePassword = computed(() => !!authStore.currentUser?.mustChangePassword)

/** Whether the signed-in account has a password (Google / LINE accounts don't) */
const hasPassword = computed(() => {
  const me = authStore.currentUser
  if (!me || me.loginMethod !== 'credentials') return false
  // The demo keeps passwords in the browser; with the backend the account's sign-in method says
  return usesBackend() || !!authStore.usersDb[me.username]?.passwordHash
})

/**
 * Whether to show a navbar link: the route's own role list (the router is the one place that
 * says who may open a page) and the admin's page restrictions for this user
 */
function canAccess(path: string): boolean {
  const me = authStore.currentUser
  if (!me) return false
  if (coursesStore.isPageRestricted(me.username, path)) return false
  const roles = router.resolve(path).meta.roles as string[] | undefined
  return !roles || roles.includes(me.role)
}

// The phone menu closes whenever the page changes (a link, signing out, another tab)
watch(
  () => router.currentRoute.value.fullPath,
  () => (mobileMenuOpen.value = false)
)

function handleLogout() {
  clearNoteDrafts()
  void authStore.signOut()
  router.push('/login')
}

// With the backend: the sign-in ended on the server (expired, or the account was changed or
// disabled) → sign out here too, and the login page says why
onSessionExpired(() => {
  if (!authStore.isAuthenticated) return
  noteSignOutReason('expired')
  authStore.logout()
  void router.replace('/login')
})
// The account may have changed elsewhere since this device signed in (role, profile, the pages an
// admin closed): a page closed since then is left at once; one opened since opens on the next visit
void Promise.all([authStore.refreshCurrentUser(), router.isReady()]).then(() => {
  const me = authStore.currentUser
  const path = router.currentRoute.value.path
  if (me && coursesStore.isPageRestricted(me.username, path)) void router.replace('/unauthorized')
})

// Another tab signed in or out (the session lives in localStorage): follow it
watch(
  () => authStore.sessionChangedElsewhere,
  () => {
    const user = authStore.currentUser
    if (user) {
      router.replace(homeRouteFor(user.role))
    } else if (router.currentRoute.value.matched.some((r) => r.meta.requiresAuth)) {
      router.replace({ name: 'Login' })
    }
  }
)

function getBadgeClass(role?: string) {
  if (role === 'admin') return 'badge-admin'
  if (role === 'teacher' || role === 'pastor') return 'badge-teacher'
  return 'badge-student'
}

function getRoleLabel(role?: string) {
  return t(`roleLabel.${role || 'student'}`)
}
</script>

<style scoped>
.app-top {
  position: sticky;
  top: 0;
  z-index: 100;
}

.session-warning,
.update-notice,
.storage-warning {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  width: calc(100% - 2rem);
  max-width: 1100px;
  margin: 0.5rem auto 0;
  padding: 0.85rem 1.1rem;
  box-shadow: var(--shadow-sm);
  border-radius: var(--radius-sm);
  background: #fef3c7;
  border: 1px solid #f59e0b;
  color: #78350f;
  font-size: 0.9rem;
}

.session-warning,
.update-notice {
  background: #e0f2fe;
  border-color: #38bdf8;
  color: #075985;
}

.session-warning p,
.update-notice p,
.storage-warning p {
  margin: 0;
  flex: 1 1 20rem;
}

.main-content {
  min-height: calc(100vh - 80px);
}

.user-control-panel {
  display: flex;
  align-items: center;
  gap: 1.25rem;
}

.user-meta-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.avatar-nav {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-full);
  background: white;
  border: 2px solid #e2e8f0;
}

.user-labels {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.2;
}

.username-nav {
  font-weight: 700;
  font-size: 0.85rem;
  color: var(--text-primary);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 1rem;
}

@media (max-width: 1099px) {
  .navbar {
    padding: 0.5rem 1rem;
  }

  /* The name on the left, the menu button in the right corner */
  .navbar-top-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
  }

  .hamburger-btn {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 5px;
    padding: 6px;
    background: none;
    border: none;
    cursor: pointer;
    width: 36px;
    height: 36px;
  }

  .hamburger-line {
    display: block;
    width: 22px;
    height: 2px;
    background: var(--text-primary);
    border-radius: 2px;
    transition: all 0.25s ease;
    transform-origin: center;
  }

  .hamburger-line.open:nth-child(1) {
    transform: rotate(45deg) translate(5px, 5px);
  }
  .hamburger-line.open:nth-child(2) {
    opacity: 0;
    transform: scaleX(0);
  }
  .hamburger-line.open:nth-child(3) {
    transform: rotate(-45deg) translate(5px, -5px);
  }

  .navbar-collapse {
    display: none;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.75rem 1rem 1rem;
    border-top: 1px solid rgba(0, 0, 0, 0.06);
    background: rgba(255, 255, 255, 0.98);
  }

  .navbar-collapse.is-open {
    display: flex;
  }

  .user-control-panel {
    flex-wrap: wrap;
    gap: 0.5rem;
    padding-top: 0.5rem;
    border-top: 1px solid #f1f5f9;
    width: 100%;
  }

  .user-meta-info {
    flex: 1;
  }
}

/* Tablets also use the hamburger menu (the full navbar doesn't fit); let the open
   menu span the navbar's width so the user controls stay on one line */
@media (min-width: 641px) and (max-width: 1099px) {
  .navbar-collapse {
    align-self: stretch;
  }

  .user-meta-info {
    flex: 0 0 auto;
  }

  .action-btn {
    white-space: nowrap;
  }
}

/* Desktop: hide hamburger, restore horizontal layout with centered menu */
@media (min-width: 1100px) {
  .hamburger-btn {
    display: none;
  }

  .navbar-top-row {
    /* Left column: logo */
    justify-self: start;
    flex: unset;
  }

  /* Collapse holds center (nav menu) + right (user controls) */
  /* We split it using display: contents so grid sees children directly */
  .navbar-collapse {
    display: contents !important;
  }

  /* Right column: user controls */
  .user-control-panel {
    justify-self: end;
    flex-wrap: nowrap;
    width: auto;
    padding-top: 0;
    border-top: none;
    gap: 1rem;
  }

  .user-meta-info {
    flex: 0 0 auto;
  }
}
</style>
