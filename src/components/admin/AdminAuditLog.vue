<template>
  <section v-if="backend" class="admin-section glass-panel mt-6" aria-labelledby="audit-log-title">
    <div class="section-header">
      <h3 id="audit-log-title" aria-level="2">
        <AppIcon name="history" /> {{ $t('admin.auditLog.title') }}
      </h3>
      <p class="section-desc">{{ $t('admin.auditLog.desc') }}</p>
    </div>

    <form class="audit-filters" @submit.prevent="search">
      <div class="form-group">
        <label for="audit-action" class="form-label">{{ $t('admin.auditLog.fieldAction') }}</label>
        <select id="audit-action" v-model="action" class="form-input select-input">
          <option value="">{{ $t('admin.auditLog.allActions') }}</option>
          <option v-for="a in ACTIONS" :key="a" :value="a">
            {{ $t(`admin.auditLog.actions.${a}`) }}
          </option>
        </select>
      </div>
      <div class="form-group">
        <label for="audit-username" class="form-label">{{
          $t('admin.auditLog.fieldUsername')
        }}</label>
        <input
          id="audit-username"
          v-model="username"
          type="text"
          class="form-input"
          :maxlength="USERNAME_MAX"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
        />
      </div>
      <button id="btn-audit-search" type="submit" class="btn btn-primary">
        {{ $t('admin.auditLog.search') }}
      </button>
    </form>

    <p v-if="state === 'loading' && entries.length === 0" class="audit-note" role="status">
      {{ $t('admin.auditLog.loading') }}
    </p>
    <p v-else-if="state === 'failed'" class="audit-note failed" role="alert">
      {{ failure }}
    </p>
    <p v-else-if="entries.length === 0" class="audit-note">{{ $t('admin.auditLog.empty') }}</p>

    <div
      v-if="entries.length > 0"
      class="table-container"
      tabindex="0"
      role="region"
      :aria-label="$t('a11y.tableScroll', { title: $t('admin.auditLog.title') })"
    >
      <table class="admin-table stack-on-phone">
        <caption class="sr-only">
          {{
            $t('admin.auditLog.title')
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">{{ $t('admin.auditLog.colTime') }}</th>
            <th scope="col">{{ $t('admin.auditLog.colActor') }}</th>
            <th scope="col">{{ $t('admin.auditLog.colAction') }}</th>
            <th scope="col">{{ $t('admin.auditLog.colTarget') }}</th>
            <th scope="col">{{ $t('admin.auditLog.colDetail') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in entries" :key="e.id">
            <td class="audit-time">{{ tDateTime(e.createdAt) }}</td>
            <td :data-label="$t('admin.auditLog.colActor')">{{ e.actor }}</td>
            <td :data-label="$t('admin.auditLog.colAction')">{{ actionLabel(e.action) }}</td>
            <td :data-label="$t('admin.auditLog.colTarget')">{{ e.target ?? '—' }}</td>
            <td :data-label="$t('admin.auditLog.colDetail')">{{ describe(e) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="entries.length < total" class="audit-more">
      <button
        id="btn-audit-more"
        type="button"
        class="btn btn-outline btn-sm"
        :disabled="state === 'loading'"
        @click="loadMore"
      >
        {{ $t('admin.auditLog.more', { shown: entries.length, total }) }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 管理操作紀錄（接上後端時；GET /admin/audit-log）：改角色、重設密碼、停用帳號、邀請碼、頁面限制、家長綁定，
 * 誰在什麼時候對誰做了什麼。可依操作、帳號（執行者或受影響的帳號）篩選，新的在前，一次載入 50 筆。
 * 示範模式沒有這些紀錄，不顯示。
 */
import AppIcon from '@/components/shared/AppIcon.vue'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { AUDIT_ACTIONS, fetchAuditLog, type AuditEntry } from '@/stores/parts/adminBackend'
import { usesBackend } from '@/utils/backendMode'
import { ApiError } from '@/utils/api'
import { USERNAME_MAX } from '@/utils/account'

const PAGE_SIZE = 50
const ACTIONS = AUDIT_ACTIONS

const backend = usesBackend()
const { t, te } = useI18n()
const { tDateTime, tRole } = useI18nHelper()

const action = ref('')
const username = ref('')
const entries = ref<AuditEntry[]>([])
const total = ref(0)
const page = ref(1)
const state = ref<'idle' | 'loading' | 'failed'>('idle')
const failure = ref('')
/** The filters of the list shown (more pages keep them) */
let shown = { action: '', username: '' }

async function load(next: number) {
  state.value = 'loading'
  try {
    const result = await fetchAuditLog({ ...shown, page: next, pageSize: PAGE_SIZE })
    entries.value = next === 1 ? result.items : [...entries.value, ...result.items]
    total.value = result.total
    page.value = next
    state.value = 'idle'
  } catch (err) {
    if (!(err instanceof ApiError)) throw err
    failure.value = err.message
    state.value = 'failed'
  }
}

function search() {
  shown = { action: action.value, username: username.value.trim() }
  return load(1)
}

function loadMore() {
  return load(page.value + 1)
}

function actionLabel(code: string): string {
  const key = `admin.auditLog.actions.${code}`
  return te(key) ? t(key) : code
}

/** A role, gender or other value as the page shows it */
function value(field: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return t('admin.auditLog.none')
  if (field === 'role') return tRole(String(v))
  if (field === 'gender') return t(`gender.${v}`)
  return String(v)
}

/** What was done, in words */
function describe(e: AuditEntry): string {
  const d = e.detail ?? {}
  switch (e.action) {
    case 'user_create':
      return t('admin.auditLog.detail.userCreate', {
        role: value('role', d.role),
        church: value('church', d.church)
      })
    case 'user_update':
      return Object.entries(d)
        .map(([field, change]) =>
          field === 'password'
            ? t('admin.auditLog.detail.password')
            : t('admin.auditLog.detail.changed', {
                field: te(`admin.auditLog.fields.${field}`)
                  ? t(`admin.auditLog.fields.${field}`)
                  : field,
                from: value(field, (change as unknown[])[0]),
                to: value(field, (change as unknown[])[1])
              })
        )
        .join('；')
    case 'user_delete':
      return t('admin.auditLog.detail.userDelete', { role: value('role', d.role) })
    case 'invite_create':
      return t('admin.auditLog.detail.inviteCreate', {
        code: String(d.code),
        role: value('role', d.role),
        church: value('church', d.church)
      })
    case 'invite_revoke':
      return t('admin.auditLog.detail.inviteRevoke', { code: String(d.code) })
    case 'page_restriction':
      return t(
        d.restricted ? 'admin.auditLog.detail.pageClosed' : 'admin.auditLog.detail.pageOpened',
        {
          page: String(d.page)
        }
      )
    case 'parent_bind':
      return t('admin.auditLog.detail.parentBind', { student: String(d.student) })
    case 'parent_unbind':
      return t('admin.auditLog.detail.parentUnbind', { student: String(d.student) })
    default:
      return JSON.stringify(d)
  }
}

onMounted(() => {
  if (backend) void search()
})
</script>

<style scoped src="./admin-shared.css"></style>

<style scoped>
.audit-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-end;
  margin: 1rem 0;
}

.audit-filters .form-group {
  margin: 0;
  min-width: 12rem;
}

.audit-note {
  color: var(--text-secondary);
  margin: 0.5rem 0;
}

.audit-note.failed {
  color: #b91c1c;
}

.audit-time {
  white-space: nowrap;
}

.audit-more {
  display: flex;
  justify-content: center;
  margin-top: 0.75rem;
}
</style>
