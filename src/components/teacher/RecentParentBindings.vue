<template>
  <section
    v-if="bindings.length > 0"
    class="recent-bindings glass-panel"
    aria-labelledby="recent-bindings-title"
  >
    <h2 id="recent-bindings-title" class="recent-bindings-title">
      <AppIcon name="link" /> {{ $t('teacher.recentBindings.title') }}
    </h2>
    <p class="recent-bindings-intro">
      {{
        role === 'teacher'
          ? $t('teacher.recentBindings.introTeacher', { days: RECENT_DAYS })
          : $t('teacher.recentBindings.introPastor', { days: RECENT_DAYS })
      }}
    </p>
    <ul id="recent-bindings-list" class="recent-bindings-list">
      <li v-for="b in shown" :key="`${b.parentUsername}/${b.studentUsername}`">
        {{
          $t('teacher.recentBindings.item', {
            parent:
              b.parentName === b.parentUsername
                ? b.parentUsername
                : `${b.parentName}（${b.parentUsername}）`,
            student: studentLabel(b.studentUsername),
            date: tDateTime(b.boundAt)
          })
        }}
      </li>
    </ul>
    <button
      v-if="bindings.length > SHOWN_AT_FIRST"
      type="button"
      class="recent-bindings-more"
      aria-controls="recent-bindings-list"
      :aria-expanded="showAll"
      @click="showAll = !showAll"
    >
      {{
        showAll
          ? $t('teacher.recentBindings.showLess')
          : $t('teacher.recentBindings.showAll', { n: bindings.length })
      }}
    </button>
  </section>
</template>

<script setup lang="ts">
/**
 * 最近新綁定的家長（接上後端時；GET /parent-bindings/recent）。家長以邀請碼註冊時自己填寫孩子的帳號，綁定立即生效：
 * 這裡讓輔導教師（自己輔導的學員）與牧者（負責的教會）在 14 天內看到，確認是不是本人的家長；不是的話由牧者解除綁定。
 * 沒有新的綁定、或載入失敗時不顯示（只是提醒，不影響其他功能）。
 */
import AppIcon from '@/components/shared/AppIcon.vue'
import { computed, onMounted, ref } from 'vue'
import { useRefreshOnReturn } from '@/composables/useRefreshOnReturn'
import { useAuthStore } from '@/stores/auth'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { fetchRecentBindings, type RecentBinding } from '@/stores/parts/careBackend'
import { usesBackend } from '@/utils/backendMode'
import { ApiError } from '@/utils/api'

/** How long a new binding is shown (the server's RECENT_BINDING_DAYS) */
const RECENT_DAYS = 14

const authStore = useAuthStore()
const { tDateTime } = useI18nHelper()
const role = computed(() => authStore.currentUser?.role)
const bindings = ref<RecentBinding[]>([])

/** Newest first; a long list (many parents joining at once) would push the roster out of sight */
const SHOWN_AT_FIRST = 5
const showAll = ref(false)
const shown = computed(() =>
  showAll.value ? bindings.value : bindings.value.slice(0, SHOWN_AT_FIRST)
)

/** The student's name as the roster shows it, with the username */
function studentLabel(username: string): string {
  const name = authStore.usersDb[username]?.displayName
  return name && name !== username ? `${name}（${username}）` : username
}

async function load() {
  const r = role.value
  if (!usesBackend() || (r !== 'teacher' && r !== 'pastor' && r !== 'admin')) return
  try {
    bindings.value = await fetchRecentBindings()
  } catch (err) {
    // Only a reminder: without it the page works as before
    if (!(err instanceof ApiError)) throw err
  }
}
onMounted(load)
useRefreshOnReturn(load)
</script>

<style scoped>
.recent-bindings {
  /* Above the roster and the student's details, not beside them (the page's two columns) */
  grid-column: 1 / -1;
  padding: 1rem 1.25rem;
  border-left: 4px solid #f59e0b;
}

.recent-bindings-title {
  font-size: 1rem;
  margin: 0 0 0.35rem;
}

.recent-bindings-intro {
  margin: 0 0 0.5rem;
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.recent-bindings-list {
  margin: 0;
  padding-left: 1.25rem;
  font-size: 0.9rem;
}

.recent-bindings-list li + li {
  margin-top: 0.25rem;
}

.recent-bindings-more {
  margin-top: 0.5rem;
  padding: 0.25rem 0;
  border: none;
  background: none;
  font: inherit;
  font-size: 0.85rem;
  color: var(--primary);
  text-decoration: underline;
  cursor: pointer;
}
</style>
