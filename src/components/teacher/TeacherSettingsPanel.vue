<template>
  <div class="dashboard-body no-print">
    <!-- Admin Church Selector -->
    <div v-if="isAdmin" class="glass-panel p-6 mb-4" style="padding: 1.75rem">
      <h4 aria-level="3" class="mb-2">
        <AppIcon name="church" /> {{ $t('teacher.settings.churchSwitchTitle') }}
      </h4>
      <select
        v-model="church"
        class="form-input select-input"
        :aria-label="$t('teacher.settings.churchSwitchTitle')"
        style="max-width: 300px"
      >
        <option v-for="c in CHURCHES" :key="c" :value="c">{{ c }}</option>
      </select>
      <p class="text-xs text-muted mt-2">{{ $t('teacher.settings.churchSwitchDesc') }}</p>
    </div>

    <!-- Section 1: Themes Management -->
    <section class="glass-panel p-6" style="padding: 1.75rem">
      <h3 aria-level="2" class="mb-4">
        <AppIcon name="list" /> {{ $t('teacher.settings.themeEditorTitle') }}
      </h3>

      <!-- Character Themes -->
      <div class="theme-manage-block mb-4 pt-4">
        <h5 aria-level="3">{{ $t('teacher.settings.characterThemesTitle') }}</h5>
        <ul class="theme-list mt-2">
          <li v-for="theme in characterThemes" :key="theme" class="theme-item">
            <span>{{ theme }}</span>
            <div class="theme-item-actions">
              <button
                class="btn btn-secondary btn-sm"
                style="padding: 0.15rem 0.5rem; font-size: 0.75rem"
                @click="handleRenameTheme('character', theme)"
              >
                {{ $t('teacher.settings.rename') }}
              </button>
              <button
                class="btn btn-danger btn-sm"
                style="padding: 0.15rem 0.5rem; font-size: 0.75rem"
                @click="handleDeleteTheme('character', theme)"
              >
                {{ $t('teacher.settings.delete') }}
              </button>
            </div>
          </li>
        </ul>
        <div class="add-theme-row mt-2 flex gap-2">
          <input
            v-model="newCharacterTheme"
            :maxlength="MAX_LENGTH.themeName"
            type="text"
            class="form-input text-xs"
            :placeholder="$t('teacher.settings.characterPlaceholder')"
            :aria-label="$t('teacher.settings.characterThemesTitle')"
            @keydown.enter.prevent="handleAddTheme('character')"
          />
          <button class="btn btn-primary btn-sm" @click="handleAddTheme('character')">
            {{ $t('teacher.settings.addTheme') }}
          </button>
        </div>
        <p v-if="addError.character" class="alert-box error mt-2" role="alert">
          {{ addError.character }}
        </p>
      </div>

      <!-- Coming of Age Themes -->
      <div class="theme-manage-block mb-4 pt-4 border-t">
        <h5 aria-level="3">{{ $t('teacher.settings.comingOfAgeThemesTitle') }}</h5>
        <ul class="theme-list mt-2">
          <li v-for="theme in comingOfAgeThemes" :key="theme" class="theme-item">
            <span>{{ theme }}</span>
            <div class="theme-item-actions">
              <button
                class="btn btn-secondary btn-sm"
                style="padding: 0.15rem 0.5rem; font-size: 0.75rem"
                @click="handleRenameTheme('comingOfAge', theme)"
              >
                {{ $t('teacher.settings.rename') }}
              </button>
              <button
                class="btn btn-danger btn-sm"
                style="padding: 0.15rem 0.5rem; font-size: 0.75rem"
                @click="handleDeleteTheme('comingOfAge', theme)"
              >
                {{ $t('teacher.settings.delete') }}
              </button>
            </div>
          </li>
        </ul>
        <div class="add-theme-row mt-2 flex gap-2">
          <input
            v-model="newComingOfAgeTheme"
            :maxlength="MAX_LENGTH.themeName"
            type="text"
            class="form-input text-xs"
            :placeholder="$t('teacher.settings.comingOfAgePlaceholder')"
            :aria-label="$t('teacher.settings.comingOfAgeThemesTitle')"
            @keydown.enter.prevent="handleAddTheme('comingOfAge')"
          />
          <button class="btn btn-primary btn-sm" @click="handleAddTheme('comingOfAge')">
            {{ $t('teacher.settings.addTheme') }}
          </button>
        </div>
        <p v-if="addError.comingOfAge" class="alert-box error mt-2" role="alert">
          {{ addError.comingOfAge }}
        </p>
      </div>
    </section>

    <!-- Section 2: Lecturers Management -->
    <section class="glass-panel p-6" style="padding: 1.75rem">
      <div class="flex justify-between align-center mb-4">
        <h3 aria-level="2" class="mb-0">
          <AppIcon name="mic" /> {{ $t('teacher.settings.lecturerDbTitle') }}
        </h3>
        <button class="btn btn-primary btn-sm" @click="emit('open-add-lecturer')">
          <AppIcon name="plus" /> {{ $t('teacher.settings.addLecturer') }}
        </button>
      </div>

      <div class="lecturers-grid mt-4">
        <div v-for="lec in filteredLecturers" :key="lec.id" class="lecturer-card glass-card">
          <div class="flex justify-between align-center">
            <div>
              <h5 aria-level="3" style="margin: 0">
                <strong>{{ lec.name }}</strong>
                <span class="badge badge-teacher ml-2">{{ tLecturerTitle(lec.title) }}</span>
              </h5>
              <div class="lec-link-tags mt-1">
                <span v-if="lec.linkedUsername" class="lec-linked-badge">
                  <AppIcon name="link" /> @{{ lec.linkedUsername }}
                </span>
                <span v-else class="lec-custom-badge">
                  {{ $t('teacher.settings.externalLecturer') }}
                </span>
              </div>
            </div>
            <div class="flex gap-2">
              <button
                class="btn btn-outline btn-sm"
                style="padding: 0.15rem 0.5rem; font-size: 0.75rem"
                @click="emit('open-edit-lecturer', lec)"
              >
                {{ $t('teacher.settings.editLecturer') }}
              </button>
              <button
                class="btn btn-danger btn-sm"
                style="padding: 0.15rem 0.5rem; font-size: 0.75rem"
                @click="handleDeleteLecturer(lec.id)"
              >
                {{ $t('teacher.settings.delete') }}
              </button>
            </div>
          </div>
          <div class="course-badges mt-2">
            <span class="text-xs text-muted block">{{
              $t('teacher.settings.assignedCourses', { n: lec.courseIds.length })
            }}</span>
            <div class="flex flex-wrap gap-1 mt-1">
              <span
                v-for="cid in lec.courseIds"
                :key="cid"
                class="badge badge-student"
                style="font-size: 0.7rem"
              >
                {{ coursesStore.courses.find((c) => c.id === cid)?.title || cid }}
              </span>
              <span v-if="lec.courseIds.length === 0" class="text-xs text-muted italic">{{
                $t('teacher.settings.noCourses')
              }}</span>
            </div>
          </div>
        </div>
        <div v-if="filteredLecturers.length === 0" class="text-center text-muted py-8 italic">
          {{ $t('teacher.settings.noLecturers') }}
        </div>
      </div>
    </section>

    <!-- Rename a theme -->
    <div v-if="renaming" class="modal-overlay" @click.self="renaming = null">
      <div
        v-dialog="() => (renaming = null)"
        class="glass-panel modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-theme-title"
      >
        <h3 id="rename-theme-title" aria-level="2">{{ $t('teacher.settings.renameTitle') }}</h3>
        <form class="mt-3" @submit.prevent="submitRename">
          <label for="rename-theme-input" class="form-label">{{
            $t('teacher.settings.renamePhraseTitle', { theme: renaming.oldName })
          }}</label>
          <input
            id="rename-theme-input"
            v-model="renaming.value"
            :maxlength="MAX_LENGTH.themeName"
            type="text"
            class="form-input"
            autofocus
          />
          <p v-if="renaming.recordCount" class="text-xs text-muted mt-2">
            {{ $t('teacher.settings.renameMovesRecords', { n: renaming.recordCount }) }}
          </p>
          <p v-if="renaming.error" class="alert-box error mt-3" role="alert">
            {{ renaming.error }}
          </p>
          <div class="modal-footer mt-4">
            <button type="button" class="btn btn-outline" @click="renaming = null">
              {{ $t('common.cancel') }}
            </button>
            <button type="submit" class="btn btn-primary">{{ $t('common.save') }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import { MAX_LENGTH } from '@/utils/limits'
import { vDialog } from '@/directives/dialog'
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CHURCHES } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import type { Lecturer } from '@/stores/courses'
import { useToast } from '@/composables/useToast'
import { usesBackend } from '@/utils/backendMode'
import { useI18nHelper } from '@/composables/useI18nHelper'

const { confirm, toast } = useToast()
const { t } = useI18n()
const { tLecturerTitle } = useI18nHelper()

defineProps<{ isAdmin: boolean }>()

/**
 * The church whose themes and lecturers are shown. An admin can switch it here; the
 * dashboard owns it, so the add/edit lecturer dialog saves to the same church.
 */
const church = defineModel<string>('church', { required: true })

const emit = defineEmits<{
  'open-add-lecturer': []
  'open-edit-lecturer': [lecturer: Lecturer]
}>()

const coursesStore = useCoursesStore()

type ThemeType = 'character' | 'comingOfAge'

const newCharacterTheme = ref('')
const newComingOfAgeTheme = ref('')

const characterThemes = computed(() => coursesStore.getThemesByChurch('character', church.value))
const comingOfAgeThemes = computed(() =>
  coursesStore.getThemesByChurch('comingOfAge', church.value)
)

const filteredLecturers = computed(() => coursesStore.getLecturersByChurch(church.value))

/** Why the last theme added to each list wasn't (e.g. it is already there) */
const addError = ref<Record<ThemeType, string>>({ character: '', comingOfAge: '' })

async function handleAddTheme(type: ThemeType) {
  const input = type === 'character' ? newCharacterTheme : newComingOfAgeTheme
  if (!input.value.trim()) return
  // With the backend the server keeps the themes (utils/backendMode.ts)
  const result = usesBackend()
    ? await coursesStore.addThemeOnServer(type, input.value, church.value)
    : coursesStore.addTheme(type, input.value, church.value)
  // Not added: say why and keep what was typed
  addError.value[type] = result.success ? '' : result.message
  if (result.success) input.value = ''
}

/** The theme being renamed in the dialog */
const renaming = ref<{
  type: ThemeType
  oldName: string
  value: string
  error: string
  recordCount: number
} | null>(null)

function handleRenameTheme(type: ThemeType, theme: string) {
  renaming.value = {
    type,
    oldName: theme,
    value: theme,
    error: '',
    recordCount: coursesStore.studentsWithThemeRecords(type, theme, church.value).length
  }
}

async function submitRename() {
  const r = renaming.value
  if (!r) return
  const result = usesBackend()
    ? await coursesStore.updateThemeOnServer(r.type, r.oldName, r.value, church.value)
    : coursesStore.updateTheme(r.type, r.oldName, r.value, church.value)
  if (!result.success) {
    r.error = result.message
    return
  }
  renaming.value = null
}

async function handleDeleteTheme(type: ThemeType, theme: string) {
  // Students' records under it stay stored but no longer show anywhere: say how many
  const n = coursesStore.studentsWithThemeRecords(type, theme, church.value).length
  const ok = await confirm(
    n > 0
      ? t('teacher.settings.deleteThemeConfirmRecords', { theme, n })
      : t('teacher.settings.deleteThemeConfirm', { theme })
  )
  if (!ok) return
  if (usesBackend()) {
    const result = await coursesStore.deleteThemeOnServer(type, theme, church.value)
    if (!result.success) toast(result.message, 'error')
    return
  }
  coursesStore.deleteTheme(type, theme, church.value)
}

async function handleDeleteLecturer(id: string) {
  const ok = await confirm(t('teacher.settings.deleteLecturerConfirm'))
  if (!ok) return
  // With the backend the server keeps the lecturers (utils/backendMode.ts)
  if (usesBackend()) {
    const result = await coursesStore.deleteLecturerOnServer(id)
    if (!result.success) toast(result.message, 'error')
    return
  }
  coursesStore.deleteLecturer(id)
}
</script>

<style scoped>
/* [css-migration] moved from TeacherDashboard.vue */
.theme-list {
  list-style: none;
  padding: 0;
  margin: 0;
  max-height: 220px;
  overflow-y: auto;
}

.theme-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 0.75rem;
  background: #f8fafc;
  border-radius: 6px;
  margin-bottom: 0.35rem;
  border: 1px solid #e2e8f0;
  font-size: 0.9rem;
}

.theme-item-actions {
  display: flex;
  gap: 0.25rem;
}

.lecturers-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 1rem;
  max-height: 500px;
  overflow-y: auto;
}

/* Lecturer card link badges */
.lec-link-tags {
  display: flex;
  gap: 0.35rem;
  flex-wrap: wrap;
}

.lec-linked-badge {
  display: inline-block;
  font-size: 0.68rem;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: 20px;
  background: rgba(16, 185, 129, 0.1);
  color: #047857;
  border: 1px solid rgba(16, 185, 129, 0.25);
}

.lec-custom-badge {
  display: inline-block;
  font-size: 0.68rem;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: 20px;
  background: rgba(245, 158, 11, 0.1);
  color: #92400e;
  border: 1px solid rgba(245, 158, 11, 0.25);
}
</style>

<style>
/*
 * Intentionally global: used by several components, element selectors / keyframes,
 * or rules whose look depends on cascade order against main.css and other global
 * styles (scoping would raise their specificity and change what wins).
 *
 * Every selector is guarded by :where(body:has(.teacher-dashboard)) so these rules only apply
 * while that page is on screen; otherwise they would keep applying to other pages
 * after the user switches account in the same tab. :where() adds no specificity.
 */
:where(body:has(.teacher-dashboard)) .lecturer-card {
  background: white;
  border-radius: var(--radius-sm);
  padding: 1.25rem;
  border: 1px solid #e2e8f0;
  box-shadow: var(--shadow-sm);
}
</style>
