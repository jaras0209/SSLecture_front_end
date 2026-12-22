<template>
  <div class="form-group" role="group" aria-labelledby="child-picker-title">
    <span id="child-picker-title" class="form-label">{{ $t('auth.register.bindChildren') }}</span>
    <p id="child-picker-hint" class="child-hint">{{ $t('auth.register.childUsernameHint') }}</p>
    <div v-for="(_, i) in entries" :key="i" class="child-row">
      <input
        :id="`reg-child-${i}`"
        v-model="entries[i]"
        type="text"
        class="form-input"
        :aria-label="$t('auth.register.childUsernameLabel', { n: i + 1 })"
        aria-describedby="child-picker-hint"
        :placeholder="$t('auth.register.childUsernamePlaceholder')"
        :maxlength="USERNAME_MAX"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
      />
      <button
        v-if="entries.length > 1"
        type="button"
        class="btn-remove-child"
        :aria-label="$t('auth.register.removeChild', { n: i + 1 })"
        @click="entries.splice(i, 1)"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <button
      v-if="entries.length < MAX_CHILDREN"
      id="btn-add-child"
      type="button"
      class="btn btn-outline btn-sm mt-2"
      @click="entries.push('')"
    >
      ＋ {{ $t('auth.register.addChild') }}
    </button>
  </div>
</template>

<script setup lang="ts">
/**
 * 家長填寫要綁定的孩子的帳號（不列出教會的學員，避免拿到邀請碼的人看到其他孩子的帳號）。
 * 是否為同教會的學員由送出時檢查：示範模式在 auth store（childrenError()），接上後端時由伺服器。
 * 用於帳號密碼註冊（RegisterForm）與社群登入的首次資料填寫（OnboardingView）。
 */
import AppIcon from '@/components/shared/AppIcon.vue'
import { MAX_CHILDREN, USERNAME_MAX } from '@/utils/account'

/** What has been typed, one entry per child (blank ones are ignored on submit) */
const entries = defineModel<string[]>({ required: true })
if (entries.value.length === 0) entries.value.push('')
</script>

<style scoped>
.child-hint {
  font-size: 0.8rem;
  color: var(--text-secondary);
  margin: 0.25rem 0 0.5rem;
}

.child-row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin-bottom: 0.5rem;
}

.btn-remove-child {
  flex-shrink: 0;
  min-width: 44px;
  min-height: 44px;
  border: 1px solid #e2e8f0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}

.btn-remove-child:hover {
  background: rgba(239, 68, 68, 0.08);
  color: #b91c1c;
}
</style>
