<template>
  <form class="auth-form" @submit.prevent="handleRegister">
    <!-- Username -->
    <div class="form-group">
      <label class="form-label" for="reg-username">{{ $t('auth.register.username') }}</label>
      <input
        id="reg-username"
        v-model="registerForm.username"
        :maxlength="MAX_LENGTH.username"
        type="text"
        class="form-input"
        :placeholder="$t('auth.register.usernamePlaceholder')"
        autocomplete="username"
        aria-describedby="reg-username-hint"
        required
      />
      <p id="reg-username-hint" class="field-hint-inline">
        {{ $t('account.usernameHint', { min: USERNAME_MIN, max: USERNAME_MAX }) }}
      </p>
    </div>

    <!-- Email (optional) -->
    <div class="form-group">
      <label class="form-label" for="reg-email">
        {{ $t('account.email') }}
        <span class="field-hint-inline">{{ $t('account.optional') }}</span>
      </label>
      <input
        id="reg-email"
        v-model="registerForm.email"
        :maxlength="MAX_LENGTH.email"
        type="email"
        class="form-input"
        autocomplete="email"
        :placeholder="$t('account.emailPlaceholder')"
      />
    </div>

    <!-- Password -->
    <div class="form-group">
      <label class="form-label" for="reg-password">{{ $t('auth.register.password') }}</label>
      <div class="pwd-input-wrap">
        <input
          id="reg-password"
          v-model="registerForm.password"
          :maxlength="MAX_LENGTH.newPassword"
          :type="showRegPwd ? 'text' : 'password'"
          autocomplete="new-password"
          class="form-input"
          :placeholder="$t('auth.register.passwordPlaceholder')"
          required
        />
        <button
          type="button"
          class="pwd-eye-btn"
          :title="showRegPwd ? $t('common.hidePwd') : $t('common.showPwd')"
          @click="showRegPwd = !showRegPwd"
        >
          <svg
            v-if="!showRegPwd"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <svg
            v-else
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path
              d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"
            />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        </button>
      </div>
      <PasswordStrengthMeter id="reg-password-strength" :password="registerForm.password" />
    </div>

    <!-- Divider -->
    <div class="form-section-divider"></div>

    <!-- Role: locked by invite, or fixed to student -->
    <div class="form-group" role="group" aria-labelledby="reg-role-title">
      <span id="reg-role-title" class="form-label">{{ $t('auth.register.role') }}</span>
      <div v-if="validatedInvite" class="locked-field-display">
        {{ roleLabel(validatedInvite.role) }}
        <span class="locked-badge"
          ><AppIcon name="lock" /> {{ $t('auth.register.inviteLockedBadge') }}</span
        >
      </div>
      <div
        v-else-if="backend && inviteCodeInput.trim() && inviteCodeStatus !== 'invalid'"
        class="locked-field-display"
      >
        {{ $t('auth.register.roleFromInvite') }}
        <span class="locked-badge"
          ><AppIcon name="lock" /> {{ $t('auth.register.inviteLockedBadge') }}</span
        >
      </div>
      <div v-else class="locked-field-display student-only">
        {{ $t('auth.register.studentRole') }}
        <span class="locked-badge">{{ $t('auth.register.studentRoleHint') }}</span>
      </div>
    </div>

    <!-- Invite code: only teachers, pastors, parents and admins have one; students skip it -->
    <div class="form-group">
      <label class="form-label" for="reg-invite-code">
        {{ $t('auth.register.inviteCode') }}
        <span class="field-hint-inline">{{ $t('auth.register.inviteCodeHint') }}</span>
      </label>
      <div class="invite-code-wrap">
        <input
          id="reg-invite-code"
          v-model="inviteCodeInput"
          :maxlength="MAX_LENGTH.inviteCode"
          type="text"
          class="form-input"
          :placeholder="$t('common.inviteCodePlaceholder')"
          autocomplete="off"
          style="text-transform: uppercase; letter-spacing: 0.1em"
          @input="onInviteCodeInput"
        />
        <span v-if="inviteCodeStatus === 'valid'" class="invite-badge valid">{{
          $t('auth.register.inviteCodeBadgeValid')
        }}</span>
        <span v-else-if="inviteCodeStatus === 'invalid'" class="invite-badge invalid">{{
          $t('auth.register.inviteCodeBadgeInvalid')
        }}</span>
      </div>
      <!-- Validated invite info -->
      <div v-if="validatedInvite" class="invite-info-row">
        <span class="invite-tag role-tag">{{ roleLabel(validatedInvite.role) }}</span>
        <span v-if="validatedInvite.church" class="invite-tag church-tag"
          ><AppIcon name="church" /> {{ validatedInvite.church }}</span
        >
        <span class="invite-expiry">{{
          $t('auth.register.inviteExpiry', { date: tDate(validatedInvite.expiresAt) })
        }}</span>
      </div>
      <p v-if="inviteCodeStatus === 'invalid'" class="field-hint error-hint">
        {{ $t('auth.register.inviteInvalidHint') }}
      </p>
      <!-- With the backend the server checks the code when the form is sent -->
      <p
        v-if="
          backend && inviteCodeInput.trim() && !validatedInvite && inviteCodeStatus !== 'invalid'
        "
        class="field-hint"
      >
        {{ $t('auth.register.inviteCheckedOnSubmit') }}
      </p>
    </div>

    <!-- Church: locked by invite (or selectable for student without invite) -->
    <div v-if="!validatedInvite || validatedInvite.role !== 'admin'" class="form-group">
      <label class="form-label" for="reg-church">{{ $t('auth.register.church') }}</label>
      <div v-if="validatedInvite && validatedInvite.church" class="locked-field-display">
        {{ validatedInvite.church }}
        <span class="locked-badge"
          ><AppIcon name="lock" /> {{ $t('auth.register.churchLockedBadge') }}</span
        >
      </div>
      <select
        v-else
        id="reg-church"
        v-model="registerForm.church"
        class="form-input select-input"
        required
      >
        <!-- No church chosen for them: a student who doesn't look would join the wrong one -->
        <option value="" disabled>{{ $t('auth.register.churchPlaceholder') }}</option>
        <option v-for="church in CHURCHES" :key="church" :value="church">{{ church }}</option>
      </select>
    </div>

    <!-- Parent: Student Binding (only when invite is parent role) -->
    <ChildPicker v-if="effectiveRole === 'parent'" v-model="registerForm.childUsernames" />

    <BusyButton
      :busy="isBusy()"
      :busy-text="$t('common.processing')"
      type="submit"
      class="btn btn-secondary w-full"
    >
      {{ $t('auth.register.submit') }}
    </BusyButton>
  </form>
</template>

<script setup lang="ts">
import BusyButton from '@/components/shared/BusyButton.vue'
import { useBusy } from '@/composables/useBusy'
import AppIcon from '@/components/shared/AppIcon.vue'
import { MAX_LENGTH } from '@/utils/limits'
import { ref, reactive, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore, CHURCHES } from '@/stores/auth'
import type { UserRole, InviteCode } from '@/stores/auth'
import { useToast } from '@/composables/useToast'
import ChildPicker from '@/components/auth/ChildPicker.vue'
import { afterLoginRoute } from '@/router/homeRoute'
import { USERNAME_MIN, USERNAME_MAX, childUsernamesFrom } from '@/utils/account'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { isStrongEnough } from '@/composables/usePasswordStrength'
import PasswordStrengthMeter from '@/components/shared/PasswordStrengthMeter.vue'
import type { Church } from '@/types/auth'
import { usesBackend } from '@/utils/backendMode'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const { toast } = useToast()
const { t } = useI18n()

const showRegPwd = ref(false)

// ── Invite Code State ─────────────────────────────────────────────────────────
const inviteCodeInput = ref('')
const inviteCodeStatus = ref<'idle' | 'valid' | 'invalid'>('idle')
const validatedInvite = ref<InviteCode | null>(null)

/** Registering with SSLecture_backend (utils/backendMode.ts): the server checks invite codes */
const backend = usesBackend()

/** The code the latest preview asked about (an older answer arriving late is ignored) */
let previewing = ''

/** Ask the server what a complete code gives (role and church) */
async function previewWithBackend(code: string) {
  previewing = code
  const result = await authStore.previewInviteCode(code)
  if (previewing !== code) return
  if (result.success && result.invite) {
    const invite = result.invite
    inviteCodeStatus.value = 'valid'
    validatedInvite.value = {
      code,
      role: invite.role,
      church: invite.church ?? undefined,
      createdBy: '',
      createdAt: '',
      expiresAt: invite.expiresAt
    }
  } else if (result.message === t('api.codes.INVALID_INVITE_CODE')) {
    inviteCodeStatus.value = 'invalid'
  } else {
    // Can't tell now (e.g. too many tries, no connection): the server checks it on register
    inviteCodeStatus.value = 'idle'
    if (result.message) toast(result.message, 'error')
  }
}

function onInviteCodeInput() {
  const code = inviteCodeInput.value.trim().toUpperCase()
  // Only validate when code looks complete (e.g. SS-TCH-XXXX = 11 chars)
  if (!code || code.length < 8) {
    inviteCodeStatus.value = 'idle'
    validatedInvite.value = null
    previewing = ''
    return
  }
  if (backend) {
    validatedInvite.value = null
    void previewWithBackend(code)
    return
  }
  const result = authStore.validateInviteCode(code)
  if (result) {
    inviteCodeStatus.value = 'valid'
    validatedInvite.value = result
  } else {
    inviteCodeStatus.value = 'invalid'
    validatedInvite.value = null
  }
}

const registerForm = reactive({
  username: '',
  email: '',
  password: '',
  role: 'student' as UserRole,
  church: '' as Church | '',
  childUsernames: [] as string[]
})

// The role that will actually be used during registration
const effectiveRole = computed<UserRole>(() =>
  validatedInvite.value ? validatedInvite.value.role : 'student'
)

// The church that will be used (invite-specified, or form-selected)
const effectiveChurch = computed(() => validatedInvite.value?.church || registerForm.church)

/** 角色標籤（i18n 版） */
const { tRole: roleLabel, tDate } = useI18nHelper()

/**
 * Register with the backend. With an invite code the server sets the role and church (and says if
 * the code is wrong); a parent's children are checked and bound by the server.
 */
async function registerWithBackend() {
  const inviteCode = inviteCodeInput.value.trim().toUpperCase()
  if (!inviteCode && !registerForm.church) {
    toast(t('auth.validation.selectChurch'), 'error')
    return
  }
  // The code couldn't be checked when it was typed (too many tries, no connection): ask again, so
  // a parent code shows the children's fields before anything is sent
  if (inviteCode && !validatedInvite.value) {
    await previewWithBackend(inviteCode)
    // read again: the preview may have set it
    const checked = validatedInvite.value as InviteCode | null
    if (checked?.role === 'parent') {
      toast(t('auth.validation.parentBindStudent'), 'error')
      return
    }
  }
  const parent = validatedInvite.value?.role === 'parent'
  const children = childUsernamesFrom(registerForm.childUsernames)
  if (parent && children.length === 0) {
    toast(t('auth.validation.parentBindStudent'), 'error')
    return
  }
  const result = await authStore.signUp({
    username: registerForm.username,
    password: registerForm.password,
    church: registerForm.church,
    email: registerForm.email,
    inviteCode,
    childUsernames: parent ? children : undefined
  })
  if (!result.success) {
    toast(result.message, 'error')
    return
  }
  toast(result.message, 'success')
  const role = authStore.currentUser?.role ?? 'student'
  const back = afterLoginRoute(route.query.redirect, role, router)
  await leave(back)
}

/** Leave the message up for a moment; until the page changes the button stays busy */
async function leave(to?: Awaited<Parameters<typeof router.push>[0]>) {
  await new Promise((resolve) => setTimeout(resolve, 500))
  await router.push(to ?? '/')
}

const { isBusy, once } = useBusy()
const handleRegister = () => once(register)

function register() {
  if (!registerForm.username || !registerForm.password) {
    toast(t('auth.validation.fillAll'), 'error')
    return
  }
  if (!isStrongEnough(registerForm.password)) {
    toast(t('auth.passwordRules.tooWeak'), 'error')
    return
  }
  if (backend) return registerWithBackend()
  const role = effectiveRole.value
  const church = effectiveChurch.value
  if (role !== 'admin' && !church) {
    toast(t('auth.validation.selectChurch'), 'error')
    return
  }
  const result = authStore.register(
    registerForm.username,
    registerForm.password,
    role,
    role !== 'admin' ? church : undefined,
    role === 'parent' ? registerForm.childUsernames : undefined,
    registerForm.email
  )
  if (result.success) {
    if (validatedInvite.value && authStore.currentUser) {
      // The username as stored (trimmed, lower-case), not as typed
      authStore.consumeInviteCode(validatedInvite.value.code, authStore.currentUser.username)
    }
    toast(result.message, 'success')
    const back = afterLoginRoute(route.query.redirect, role, router)
    return leave(back)
  } else {
    toast(result.message, 'error')
  }
}
</script>

<style scoped src="./auth-shared.css"></style>

<style scoped>
/* Alert */
.alert-box {
  padding: 0.75rem 1rem;
  border-radius: var(--radius-sm);
  font-size: 0.85rem;
  font-weight: 600;
  margin-bottom: 1.25rem;
  text-align: center;
}

.alert-box.error {
  background-color: #fee2e2;
  color: #991b1b;
}

/* Church select dropdown */
.select-input {
  appearance: none;
  background-image: url("data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23475569' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 1rem center;
  background-size: 1.2em;
  padding-right: 2.5rem;
}

.field-hint {
  font-size: 0.78rem;
  color: #b45309;
  margin-top: 0.35rem;
  font-weight: 600;
}

/* Invite Code UI */
.invite-code-wrap {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.invite-code-wrap .form-input {
  flex: 1;
}

/* The code is typed in capitals; the example in the placeholder keeps its own case */
.invite-code-wrap .form-input::placeholder {
  text-transform: none;
  letter-spacing: normal;
}

.invite-badge {
  flex-shrink: 0;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 0.2rem 0.6rem;
  border-radius: var(--radius-sm);
  white-space: nowrap;
}

.invite-badge.valid {
  background: rgba(5, 150, 105, 0.12);
  color: #047857;
  border: 1px solid rgba(5, 150, 105, 0.3);
}

.invite-badge.invalid {
  background: rgba(239, 68, 68, 0.1);
  color: #b91c1c;
  border: 1px solid rgba(239, 68, 68, 0.25);
}

.invite-info-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.5rem;
  flex-wrap: wrap;
}

.invite-tag {
  font-size: 0.78rem;
  font-weight: 700;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
}

.invite-tag.role-tag {
  background: linear-gradient(135deg, var(--primary), var(--secondary));
  color: white;
}

.invite-tag.church-tag {
  background: rgba(99, 102, 241, 0.12);
  color: var(--primary);
  border: 1px solid rgba(99, 102, 241, 0.3);
}

.invite-expiry {
  font-size: 0.75rem;
  color: var(--text-muted);
  font-weight: 500;
}

.locked-field-display {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 0.875rem;
  border-radius: var(--radius-sm);
  background: rgba(99, 102, 241, 0.06);
  border: 1px solid rgba(99, 102, 241, 0.2);
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text-primary);
}

.locked-field-display.student-only {
  background: rgba(107, 114, 128, 0.06);
  border-color: rgba(107, 114, 128, 0.2);
}

.locked-badge {
  margin-left: auto;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-muted);
  background: rgba(107, 114, 128, 0.1);
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
}

.form-section-divider {
  height: 1px;
  background: rgba(99, 102, 241, 0.12);
  margin: 0.25rem 0;
}

.field-hint-inline {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-muted);
  margin-left: 0.25rem;
}

.error-hint {
  color: var(--danger, #dc2626);
  font-size: 0.8rem;
  margin-top: 0.35rem;
}
</style>
