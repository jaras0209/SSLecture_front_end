<template>
  <div class="demo-helper">
    <p class="demo-title">💡 {{ t('title') }}</p>
    <div class="demo-chips">
      <button v-for="role in ROLES" :key="role" type="button" class="demo-chip" @click="fill(role)">
        {{ t(`chips.${role}`) }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 登入頁的「快速測試帳號」：按一下帶入示範帳號。只在示範模式載入（LoginView 以非同步元件載入，
 * 接上後端的版本不會帶入，見 src/mocks/demoAccounts.ts）。
 */
import { useI18n } from 'vue-i18n'
import { useToast } from '@/composables/useToast'
import { DEMO_PASSWORD, demoMessages } from '@/mocks/demoAccounts'

const ROLES = ['student', 'teacher', 'admin', 'parent', 'pastor'] as const

const emit = defineEmits<{ fill: [username: string, password: string] }>()
const { t } = useI18n({ useScope: 'local', messages: demoMessages })
const { toast } = useToast()

function fill(role: (typeof ROLES)[number]) {
  emit('fill', role, DEMO_PASSWORD)
  toast(t('filled', { role }), 'success')
}
</script>

<style scoped>
.demo-helper {
  margin-top: 2rem;
  padding-top: 1rem;
  border-top: 1px dashed #e2e8f0;
  text-align: center;
}

.demo-title {
  font-size: 0.8rem;
  color: var(--text-secondary);
  font-weight: 600;
  margin-bottom: 0.5rem;
}

.demo-chips {
  display: flex;
  justify-content: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.demo-chip {
  /* <button> reset so it looks like a chip */
  border: none;
  font-family: inherit;
  line-height: inherit;
  padding: 0.25rem 0.6rem;
  background: rgba(59, 130, 246, 0.08);
  color: var(--primary);
  border-radius: var(--radius-full);
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.demo-chip:hover {
  background: var(--primary);
  color: white;
}
</style>
