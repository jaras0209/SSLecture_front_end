<template>
  <section class="admin-sidebar glass-panel">
    <h3 aria-level="2"><AppIcon name="user-add" /> {{ $t('admin.createUser.title') }}</h3>
    <p class="section-desc mb-4">{{ $t('admin.createUser.desc') }}</p>

    <form class="create-form" @submit.prevent="createUser">
      <div class="form-group">
        <label class="form-label" for="new-username">{{ $t('admin.createUser.username') }}</label>
        <input
          id="new-username"
          v-model="newUser.username"
          :maxlength="MAX_LENGTH.username"
          type="text"
          autocomplete="off"
          class="form-input"
          :placeholder="$t('admin.createUser.usernamePlaceholder')"
          required
        />
      </div>
      <div class="form-group">
        <label class="form-label" for="new-email">
          {{ $t('account.email') }}
          <span class="text-xs text-muted">{{ $t('account.optional') }}</span>
        </label>
        <input
          id="new-email"
          v-model="newUser.email"
          :maxlength="MAX_LENGTH.email"
          type="email"
          autocomplete="off"
          class="form-input"
          :placeholder="$t('account.emailPlaceholder')"
        />
      </div>
      <div class="form-group">
        <label class="form-label" for="new-password">{{ $t('admin.createUser.password') }}</label>
        <input
          id="new-password"
          v-model="newUser.password"
          :maxlength="MAX_LENGTH.newPassword"
          type="password"
          autocomplete="new-password"
          class="form-input"
          :placeholder="$t('admin.createUser.passwordPlaceholder')"
          aria-describedby="new-password-note"
          required
        />
        <p id="new-password-note" class="text-xs text-muted mt-1">
          {{ $t('admin.createUser.firstPasswordNote') }}
        </p>
      </div>
      <div class="form-group">
        <label class="form-label" for="new-role">{{ $t('admin.createUser.role') }}</label>
        <select id="new-role" v-model="newUser.role" class="form-input select-input">
          <option value="student">{{ $t('admin.roles.student') }}</option>
          <option value="teacher">{{ $t('admin.roles.teacher') }}</option>
          <option value="parent">{{ $t('admin.roles.parent') }}</option>
          <option value="pastor">{{ $t('admin.roles.pastor') }}</option>
          <option value="admin">{{ $t('admin.roles.admin') }}</option>
        </select>
      </div>

      <div v-if="newUser.role !== 'admin'" class="form-group">
        <label class="form-label" for="new-church">{{ $t('admin.createUser.church') }}</label>
        <select id="new-church" v-model="newUser.church" class="form-input select-input">
          <option v-for="church in CHURCHES" :key="church" :value="church">{{ church }}</option>
        </select>
      </div>

      <BusyButton
        :busy="isBusy()"
        :busy-text="$t('common.processing')"
        type="submit"
        class="btn btn-secondary btn-block mt-4"
      >
        {{ $t('admin.createUser.submit') }}
      </BusyButton>
    </form>

    <div v-if="alertMsg" :class="['alert-box mt-4', alertType]">
      {{ alertMsg }}
    </div>
  </section>
</template>

<script setup lang="ts">
import BusyButton from '@/components/shared/BusyButton.vue'
import { useBusy } from '@/composables/useBusy'
import AppIcon from '@/components/shared/AppIcon.vue'
import { usesBackend } from '@/utils/backendMode'
import { MAX_LENGTH } from '@/utils/limits'
import { ref, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore, CHURCHES } from '@/stores/auth'
import type { UserRole } from '@/stores/auth'
import { DEFAULT_CHURCH } from '@/types/auth'

const { t } = useI18n()
const authStore = useAuthStore()

const newUser = reactive({
  username: '',
  email: '',
  password: '',
  role: 'student' as UserRole,
  church: DEFAULT_CHURCH
})

const alertMsg = ref('')
const alertType = ref<'success' | 'error'>('success')

function showAlert(msg: string, type: 'success' | 'error' = 'success') {
  alertMsg.value = msg
  alertType.value = type
  setTimeout(() => {
    alertMsg.value = ''
  }, 4000)
}

const { isBusy, once } = useBusy()
const createUser = () => once(sendUser)

async function sendUser() {
  if (!newUser.username || !newUser.password) {
    showAlert(t('auth.validation.fillAll'), 'error')
    return
  }
  // The person replaces this first password when they first sign in. With the backend
  // (utils/backendMode.ts) the account is made on the server
  const result = usesBackend()
    ? await authStore.adminCreateAccount({ ...newUser })
    : authStore.createAccount(newUser)
  if (!result.success) {
    showAlert(result.message, 'error')
    return
  }

  showAlert(t('admin.createUser.successMsg', { username: result.username }), 'success')
  newUser.username = ''
  newUser.email = ''
  newUser.password = ''
  newUser.role = 'student'
  newUser.church = DEFAULT_CHURCH
}
</script>

<style scoped src="./admin-shared.css"></style>

<style scoped>
.admin-sidebar {
  background: white;
  padding: 2rem;
  border-radius: var(--radius-lg);
  align-self: start;
}

.btn-block {
  width: 100%;
}

/* Above the table (AdminDashboard.vue) and wide: the fields side by side, to stay short */
@media (min-width: 641px) and (max-width: 1200px) {
  .create-form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: 0 1.25rem;
    align-items: start;
  }

  .create-form .btn-block {
    /* The last column, beside the last field when there is room */
    grid-column: -2 / -1;
    align-self: end;
    margin-bottom: 1.25rem;
  }
}

/* Alert styles */
.alert-box {
  padding: 0.6rem 1rem;
  border-radius: var(--radius-sm);
  font-size: 0.8rem;
  font-weight: 600;
  text-align: center;
}

.alert-box.success {
  background-color: #d1fae5;
  color: #065f46;
}

.alert-box.error {
  background-color: #fee2e2;
  color: #991b1b;
}

/* ══════════════════════════════════════════
   AdminDashboard — Mobile RWD (640px)
══════════════════════════════════════════ */
@media (max-width: 640px) {
  /* Sidebar compact */
  .admin-sidebar {
    padding: 1rem;
    border-radius: var(--radius-md);
  }
}

/* ══════════════════════════════════════════
   AdminDashboard — Mobile RWD (480px)
══════════════════════════════════════════ */
@media (max-width: 480px) {
  .admin-sidebar {
    padding: 0.75rem;
  }
}
</style>
