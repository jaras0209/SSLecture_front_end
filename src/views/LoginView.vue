<template>
  <div class="login-wrapper">
    <div class="glass-panel login-card">
      <div class="login-lang-row">
        <LanguageSwitcher />
      </div>
      <div class="brand-header text-center">
        <span class="logo-orb"><AppIcon name="sparkles" /></span>
        <h1 class="brand-title">Shining Star</h1>
        <p class="brand-tagline">{{ $t('auth.tagline') }}</p>
      </div>

      <!-- Signed out after being idle too long (utils/session.ts) -->
      <p v-if="signedOutNote" class="alert-box info signed-out-note" role="status">
        <AppIcon name="lock" /> {{ signedOutNote }}
      </p>

      <!-- Social sign-in that failed sends people back here with ?error= -->
      <p v-if="signInError" class="alert-box error login-error" role="alert">
        <AppIcon name="warning" /> {{ signInError }}
      </p>

      <!-- Tab Buttons -->
      <div class="auth-tabs">
        <button
          :class="['tab-btn', { active: activeTab === 'login' }]"
          @click="activeTab = 'login'"
        >
          {{ $t('auth.tabs.login') }}
        </button>
        <button
          :class="['tab-btn', { active: activeTab === 'register' }]"
          @click="activeTab = 'register'"
        >
          {{ $t('auth.tabs.register') }}
        </button>
      </div>

      <!-- Login / Register forms (KeepAlive keeps each form's input across tab switches) -->
      <KeepAlive>
        <LoginForm
          v-if="activeTab === 'login'"
          v-model:username="loginForm.username"
          v-model:password="loginForm.password"
          @forgot-password="showForgotModal = true"
        />
        <RegisterForm v-else />
      </KeepAlive>

      <SocialLoginButtons v-if="socialLoginEnabled()" />

      <!-- Quick demo accounts: only in the demo (left out of the backend build) -->
      <DemoAccounts v-if="DemoAccounts" @fill="fillDemo" />
    </div>

    <ForgotPasswordModal v-model="showForgotModal" />
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import { ref, reactive, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import LanguageSwitcher from '@/components/shared/LanguageSwitcher.vue'
import LoginForm from '@/components/auth/LoginForm.vue'
import RegisterForm from '@/components/auth/RegisterForm.vue'
import SocialLoginButtons from '@/components/auth/SocialLoginButtons.vue'
import ForgotPasswordModal from '@/components/auth/ForgotPasswordModal.vue'
import { takeSignOutReason } from '@/utils/session'
import { socialLoginEnabled } from '@/utils/socialLogin'

const { t } = useI18n()

// 示範站的快速測試帳號。以建置時固定的條件載入，其他版本不會帶入它與示範帳號（utils/backendMode.ts）
const DemoAccounts =
  import.meta.env.VITE_DEMO_MODE === 'true'
    ? defineAsyncComponent(() => import('@/components/auth/DemoAccounts.vue'))
    : null

const route = useRoute()
const router = useRouter()

/**
 * Why the last sign-in failed (from LoginCallback's ?error=). Read once, then dropped from
 * the address so a reload or a shared link doesn't show it again; ?redirect= is kept.
 */
const signInError = ref(route.query.error ? t('auth.login.socialFailed') : '')
if (route.query.error) {
  const { error: _error, ...rest } = route.query
  void router.replace({ query: rest })
}

/** Why this tab was signed out, if it wasn't by choice (said once) */
const signOutReason = takeSignOutReason()
const signedOutNote =
  signOutReason === 'idle'
    ? t('auth.login.signedOutIdle')
    : signOutReason === 'restored'
      ? t('auth.login.signedOutRestored')
      : signOutReason === 'expired'
        ? t('auth.login.signedOutExpired')
        : ''

const activeTab = ref<'login' | 'register'>('login')
const showForgotModal = ref(false)

// Owned here (not in LoginForm) so the demo chips below can fill it from either tab
const loginForm = reactive({
  username: '',
  password: ''
})

function fillDemo(username: string, password: string) {
  loginForm.username = username
  loginForm.password = password
}
</script>

<style scoped>
.login-error {
  margin-bottom: 1rem;
}

.login-wrapper {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100vh - 80px);
  padding: 2rem;
}

.login-card {
  max-width: 480px;
  width: 100%;
  padding: 2.5rem;
  border-radius: var(--radius-lg);
  background: rgba(255, 255, 255, 0.9);
}

.login-lang-row {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 0.5rem;
}

.brand-header {
  margin-bottom: 2rem;
}

.logo-orb {
  color: var(--warning);
  font-size: 2.5rem;
  display: inline-block;
  margin-bottom: 0.5rem;
  animation: spin-pulse 3s 2 linear; /* twice, then still */
}

.logo-orb .app-icon {
  fill: currentColor;
}

.brand-title {
  font-size: 2.4rem;
  background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  margin-bottom: 0.25rem;
}

.brand-tagline {
  color: var(--text-secondary);
  font-size: 0.95rem;
  font-weight: 500;
}

/* Tabs */
.auth-tabs {
  display: flex;
  background: #f1f5f9;
  padding: 0.25rem;
  border-radius: var(--radius-full);
  margin-bottom: 1.5rem;
}

.tab-btn {
  flex: 1;
  padding: 0.6rem;
  border: none;
  background: transparent;
  font-family: var(--font-family);
  font-weight: 600;
  color: var(--text-secondary);
  border-radius: var(--radius-full);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.tab-btn.active {
  background: white;
  color: var(--primary);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}

@keyframes spin-pulse {
  0% {
    transform: rotate(0deg) scale(1);
  }
  50% {
    transform: rotate(180deg) scale(1.1);
  }
  100% {
    transform: rotate(360deg) scale(1);
  }
}
</style>
