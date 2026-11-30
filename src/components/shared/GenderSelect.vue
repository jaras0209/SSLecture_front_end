<template>
  <select
    :value="authStore.usersDb[username]?.gender ?? ''"
    class="form-input text-sm gender-select"
    :class="{ unset: !authStore.usersDb[username]?.gender }"
    :aria-label="$t('gender.genderFor', { name })"
    @change="onChange"
  >
    <option value="">{{ $t('gender.unset') }}</option>
    <option value="male">{{ $t('gender.male') }}</option>
    <option value="female">{{ $t('gender.female') }}</option>
  </select>
</template>

<script setup lang="ts">
/**
 * 設定教師或學員的性別（牧者總覽、SS 中央的成員清單共用）。
 * 直接寫入 auth store；只接受教師與學員帳號。
 */
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import type { Gender } from '@/types/auth'
import { usesBackend } from '@/utils/backendMode'
import { useToast } from '@/composables/useToast'
import { useI18n } from 'vue-i18n'

const props = defineProps<{ username: string }>()

const authStore = useAuthStore()
const { toast } = useToast()
const { t } = useI18n()
const name = computed(() => authStore.usersDb[props.username]?.realName || props.username)

async function onChange(e: Event) {
  const value = (e.target as HTMLSelectElement).value
  // With the backend the server sets it: an admin through /admin/users, a pastor through
  // PUT /users/:username/gender, which also says when a mentor can no longer see a student
  if (usesBackend() && authStore.currentUser?.role === 'admin') {
    const result = await authStore.adminUpdateAccount(props.username, {
      gender: value as Gender | ''
    })
    if (!result.success) toast(result.message, 'error')
    return
  }
  if (usesBackend()) {
    const result = await authStore.setGenderOnServer(
      props.username,
      (value || undefined) as Gender | undefined
    )
    if (!result.success) toast(result.message, 'error')
    else if (result.mentorMismatch) toast(t('care.mentorMismatchAfterGender'), 'info', 6000)
    return
  }
  authStore.setGender(props.username, (value || undefined) as Gender | undefined)
}
</script>

<style scoped>
.gender-select {
  min-width: 7.5rem;
}
.gender-select.unset {
  color: #92400e;
}
</style>
