<template>
  <!-- Shining Dashboard Body -->
  <div class="shining-dashboard-body no-print">
    <!-- Toolbar with export -->
    <div class="shining-toolbar mb-4">
      <h3 aria-level="2"><AppIcon name="sparkles" /> {{ $t('student.shining.pageTitle') }}</h3>
      <button class="btn btn-primary btn-sm" @click="triggerPrint">
        <AppIcon name="print" /> {{ $t('student.shining.exportBtn') }}
      </button>
    </div>

    <!-- The only save button on the page is for the student's details: say the ticks need none -->
    <p class="table-sub-lbl mb-4">{{ $t('student.shining.autoSaveHint') }}</p>

    <div class="shining-grid">
      <!-- The two stages, laid out as on the paper form (utils/shiningForm.ts) -->
      <section
        v-for="{ stage, rows } in SHINING_FORM"
        :key="stage"
        class="shining-stage"
        :aria-labelledby="`shining-stage-${stage}`"
      >
        <h4
          :id="`shining-stage-${stage}`"
          aria-level="3"
          :class="['shining-stage-title', `stage-${stage}`]"
        >
          {{ $t(`shiningForm.stage${stage}`) }}
        </h4>
        <div
          v-for="(columns, r) in rows"
          :key="r"
          :class="['shining-row-cols', { three: columns.length === 3 }]"
        >
          <div v-for="(blocks, c) in columns" :key="c" class="shining-col">
            <template v-for="block in blocks" :key="block === 'info' ? 'info' : block.id">
              <!-- Basic Info Form -->
              <div v-if="block === 'info'" class="glass-panel shining-card-basic">
                <h4 aria-level="4" class="shining-card-title">
                  <AppIcon name="id-card" /> {{ $t('student.shining.basicInfoTitle') }}
                </h4>
                <div class="basic-info-fields mt-4">
                  <div class="form-group-inline">
                    <label for="shining-name" class="info-lbl">{{
                      $t('student.shining.fieldName')
                    }}</label>
                    <input
                      id="shining-name"
                      v-model="basicInfo.name"
                      :maxlength="MAX_LENGTH.shiningName"
                      type="text"
                      class="form-input-clean"
                      :placeholder="$t('student.shining.fieldNamePlaceholder')"
                    />
                  </div>
                  <div class="form-group-inline">
                    <label for="shining-birthday" class="info-lbl">{{
                      $t('student.shining.fieldBirthday')
                    }}</label>
                    <input
                      id="shining-birthday"
                      v-model="basicInfo.birthday"
                      type="date"
                      :min="EARLIEST_BIRTHDAY"
                      :max="today()"
                      class="form-input-clean"
                    />
                  </div>
                  <div class="form-group-inline">
                    <label for="shining-church" class="info-lbl">{{
                      $t('student.shining.fieldChurch')
                    }}</label>
                    <input
                      id="shining-church"
                      v-model="basicInfo.church"
                      :maxlength="MAX_LENGTH.shiningChurch"
                      type="text"
                      class="form-input-clean"
                      :placeholder="$t('student.shining.fieldChurchPlaceholder')"
                    />
                  </div>
                  <div class="form-group-inline">
                    <label for="shining-school" class="info-lbl">{{
                      $t('student.shining.fieldSchool')
                    }}</label>
                    <input
                      id="shining-school"
                      v-model="basicInfo.schoolGrade"
                      :maxlength="MAX_LENGTH.schoolGrade"
                      type="text"
                      class="form-input-clean"
                      :placeholder="$t('student.shining.fieldSchoolPlaceholder')"
                    />
                  </div>
                  <div class="text-right mt-2">
                    <button class="btn btn-secondary btn-sm" @click="saveBasicInfo">
                      {{ $t('student.shining.saveBasicBtn') }}
                    </button>
                    <span v-if="basicSaveMsg" class="save-alert-msg">{{ basicSaveMsg }}</span>
                  </div>
                  <p v-if="basicSaveError" class="alert-box error mt-2" role="alert">
                    {{ basicSaveError }}
                  </p>
                </div>
              </div>
              <StudentShiningSection v-else :section="block" @toggle="toggleCheck" />
            </template>
          </div>
        </div>
      </section>

      <!-- Special Lectures Tables -->
      <div class="shining-row-cols-tables mt-4">
        <!-- Character Lectures Table -->
        <div class="glass-panel table-card">
          <div class="table-card-header">
            <h4 aria-level="3" class="shining-card-title">
              <AppIcon name="book" /> {{ $t('student.shining.characterTitle') }}
            </h4>
            <p class="table-sub-lbl">{{ $t('student.shining.characterSubtitle') }}</p>
          </div>
          <table class="shining-lecture-table mt-4">
            <thead>
              <tr>
                <th style="width: 40%">{{ $t('student.shining.colTheme') }}</th>
                <th style="width: 30%">{{ $t('student.shining.colLecturer') }}</th>
                <th style="width: 30%">{{ $t('student.shining.colDate') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(theme, index) in characterThemes" :key="index">
                <td class="theme-title-cell">{{ theme }}</td>
                <!-- Nothing recorded yet: say so once, across both columns -->
                <td
                  v-if="
                    !shiningProject.characterLectures[theme]?.speaker &&
                    !shiningProject.characterLectures[theme]?.date
                  "
                  colspan="2"
                >
                  <span class="empty-input-cell">{{ $t('student.shining.pendingTeacher') }}</span>
                </td>
                <template v-else>
                  <td>
                    <span v-if="shiningProject.characterLectures[theme]?.speaker">
                      {{ shiningProject.characterLectures[theme].speaker }}
                    </span>
                    <span v-else class="empty-input-cell">—</span>
                  </td>
                  <td>
                    <span v-if="shiningProject.characterLectures[theme]?.date">
                      {{ shiningProject.characterLectures[theme].date }}
                    </span>
                    <span v-else class="empty-input-cell">—</span>
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Coming of Age Lectures Table -->
        <div class="glass-panel table-card">
          <div class="table-card-header">
            <h4 aria-level="3" class="shining-card-title">
              <AppIcon name="graduation" /> {{ $t('student.shining.comingOfAgeTitle') }}
            </h4>
            <p class="table-sub-lbl">{{ $t('student.shining.comingOfAgeSubtitle') }}</p>
          </div>
          <table class="shining-lecture-table mt-4">
            <thead>
              <tr>
                <th style="width: 40%">{{ $t('student.shining.colTheme') }}</th>
                <th style="width: 30%">{{ $t('student.shining.colLecturer') }}</th>
                <th style="width: 30%">{{ $t('student.shining.colDate') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(theme, index) in comingOfAgeThemes" :key="index">
                <td class="theme-title-cell">{{ theme }}</td>
                <!-- Nothing recorded yet: say so once, across both columns -->
                <td
                  v-if="
                    !shiningProject.comingOfAgeTopics[theme]?.speaker &&
                    !shiningProject.comingOfAgeTopics[theme]?.date
                  "
                  colspan="2"
                >
                  <span class="empty-input-cell">{{ $t('student.shining.pendingTeacher') }}</span>
                </td>
                <template v-else>
                  <td>
                    <span v-if="shiningProject.comingOfAgeTopics[theme]?.speaker">
                      {{ shiningProject.comingOfAgeTopics[theme].speaker }}
                    </span>
                    <span v-else class="empty-input-cell">—</span>
                  </td>
                  <td>
                    <span v-if="shiningProject.comingOfAgeTopics[theme]?.date">
                      {{ shiningProject.comingOfAgeTopics[theme].date }}
                    </span>
                    <span v-else class="empty-input-cell">—</span>
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Signature boxes preview in UI -->
      <div class="glass-panel signatures-card mt-4">
        <h4 aria-level="3" class="shining-card-title">
          <AppIcon name="signature" /> {{ $t('student.shining.signaturesTitle') }}
        </h4>
        <div class="signature-box-preview-container mt-4">
          <div class="sig-box-preview">
            <span class="sig-title-p">{{ $t('student.shining.sigPastor') }}</span>
            <div class="sig-circle-p">{{ $t('student.shining.sigSpace') }}</div>
          </div>
          <div class="sig-box-preview">
            <span class="sig-title-p">{{ $t('student.shining.sigAdmin') }}</span>
            <div class="sig-circle-p">{{ $t('student.shining.sigSpace') }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <StudentShiningPrint />
</template>
<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import { usesBackend } from '@/utils/backendMode'
import { MAX_LENGTH } from '@/utils/limits'
import { today, EARLIEST_BIRTHDAY } from '@/utils/recordRules'
import { ref, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useToast } from '@/composables/useToast'
import { SHINING_FORM, type ShiningCategory, type ShiningItem } from '@/utils/shiningForm'
import { useShiningProject } from '@/composables/useShiningProject'
import StudentShiningSection from '@/components/student/StudentShiningSection.vue'
import StudentShiningPrint from '@/components/student/StudentShiningPrint.vue'

const { t } = useI18n()
const { toast } = useToast()
const authStore = useAuthStore()
const coursesStore = useCoursesStore()

// ── Shining Project Data ──────────────────────────────────────────────────────

const { shiningProject, characterThemes, comingOfAgeThemes } = useShiningProject()

const basicInfo = reactive({
  name: '',
  birthday: '',
  church: '',
  schoolGrade: ''
})

const basicSaveMsg = ref('')
const basicSaveError = ref('')

// Load the form only when the user changes — not whenever the project object does.
// For a new student getShiningProject() returns an unsaved blank template until the
// first write; watching the object would reset unsaved form input at that moment.
watch(
  () => authStore.currentUser?.username,
  () => {
    const proj = shiningProject.value
    basicInfo.name = proj.name || ''
    basicInfo.birthday = proj.birthday || ''
    basicInfo.church = proj.church || ''
    basicInfo.schoolGrade = proj.schoolGrade || ''
  },
  { immediate: true }
)

// ── Actions ───────────────────────────────────────────────────────────────────

async function saveBasicInfo() {
  const username = authStore.currentUser?.username || ''
  // With the backend the server keeps it (utils/backendMode.ts)
  const result = usesBackend()
    ? await coursesStore.updateShiningBasicInfoOnServer(username, { ...basicInfo })
    : coursesStore.updateShiningBasicInfo(username, basicInfo)
  // Not saved (e.g. a birthday in the future): say why, keep what was typed
  basicSaveError.value = result.success ? '' : result.message
  if (!result.success) return
  basicSaveMsg.value = t('student.shining.saveMsgSuccess')
  setTimeout(() => {
    basicSaveMsg.value = ''
  }, 3000)
}

async function toggleCheck(category: ShiningCategory, key: ShiningItem) {
  const username = authStore.currentUser?.username || ''
  const checklist = shiningProject.value[category] as Record<string, boolean>
  const currentValue = checklist[key]
  if (usesBackend()) {
    const result = await coursesStore.updateShiningChecklistOnServer(
      username,
      category,
      key,
      !currentValue
    )
    if (!result.success) toast(result.message, 'error')
    return
  }
  coursesStore.updateShiningChecklist(username, category, key, !currentValue)
}

function triggerPrint() {
  window.print()
}
</script>

<style scoped>
.shining-grid {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.shining-row-cols {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.5rem;
}

.shining-row-cols.three {
  grid-template-columns: repeat(3, 1fr);
}

@media (max-width: 768px) {
  .shining-row-cols,
  .shining-row-cols.three {
    grid-template-columns: 1fr;
  }
}

.shining-stage,
.shining-col {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  min-width: 0;
}

/* The last card of each column reaches the bottom of the row */
.shining-col > :last-child {
  flex-grow: 1;
}

/* The ribbon naming the stage: green and blue, as on the paper form */
.shining-stage-title {
  align-self: center;
  padding: 0.4rem 2.5rem;
  border-radius: var(--radius-sm);
  font-size: 1.15rem;
  letter-spacing: 0.15em;
  color: white;
}

.shining-stage-title.stage-1 {
  background: #15803d;
}

.shining-stage-title.stage-2 {
  background: #1d4ed8;
}

.form-group-inline {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.85rem;
}

.info-lbl {
  font-weight: 700;
  min-width: 90px;
  color: var(--text-secondary);
}

.form-input-clean {
  flex-grow: 1;
  border: none;
  border-bottom: 2px dashed #e2e8f0;
  padding: 0.35rem 0.5rem;
  font-family: var(--font-family);
  font-size: 0.95rem;
  color: var(--text-primary);
  background: transparent;
  outline: none;
  transition: border-color var(--transition-fast);
}

.form-input-clean:focus {
  border-bottom-color: var(--warning);
}

.save-alert-msg {
  font-size: 0.8rem;
  color: var(--secondary-hover);
  font-weight: 700;
  margin-left: 0.5rem;
}

.text-right {
  text-align: right;
}

/* Tables styling */
.shining-row-cols-tables {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.5rem;
}

@media (max-width: 900px) {
  .shining-row-cols-tables {
    grid-template-columns: 1fr;
  }
}

.table-sub-lbl {
  font-size: 0.75rem;
  color: var(--text-muted);
  font-weight: 600;
  margin-top: 0.25rem;
}

.shining-lecture-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

/* Phones: the theme gets most of the row, so "品格力 - 自律" doesn't break mid-word. The widths
   are set on the headings themselves (for the print layout), hence !important */
@media (max-width: 640px) {
  .shining-lecture-table th:first-child {
    width: 55% !important;
  }

  .shining-lecture-table th:not(:first-child) {
    width: 22.5% !important;
  }
}

.theme-title-cell {
  font-weight: 700;
  color: var(--text-primary);
}

.empty-input-cell {
  color: var(--text-muted);
  font-style: italic;
  font-size: 0.8rem;
}

.signature-box-preview-container {
  display: flex;
  justify-content: space-around;
  gap: 1rem;
  flex-wrap: wrap;
}

.sig-box-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  min-width: 100px;
}

.sig-title-p {
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--text-secondary);
}

.sig-circle-p {
  width: 72px;
  height: 72px;
  border: 2px dashed var(--text-muted);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  color: var(--text-muted);
}

@media (max-width: 480px) {
  /* Shining panel */
  .shining-dashboard-body {
    padding: 0.5rem;
  }

  .shining-row-cols {
    grid-template-columns: 1fr !important;
  }

  /* Form inline */
  .form-group-inline {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.25rem;
  }

  .info-lbl {
    min-width: unset;
    font-size: 0.8rem;
  }
}
</style>

<style>
/*
 * Intentionally global: used by several components, element selectors / keyframes,
 * or rules whose look depends on cascade order against main.css and other global
 * styles (scoping would raise their specificity and change what wins).
 *
 * Every selector is guarded by :where(body:has(.student-dashboard)) so these rules only apply
 * while that page is on screen; otherwise they would keep applying to other pages
 * after the user switches account in the same tab. :where() adds no specificity.
 */
/* [css-migration] moved from StudentDashboard.vue */
/* SHINING PROJECT DASHBOARD STYLE */
:where(body:has(.student-dashboard)) .shining-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
}

/* This component is async-loaded, so its CSS is injected after the dashboard's
   @media print rule. Re-declare the print hide here to keep it winning. */
@media print {
  :where(body:has(.student-dashboard)) .shining-toolbar {
    display: none !important;
  }
}

/* Shared with StudentShiningSection.vue */
:where(body:has(.student-dashboard)) .shining-card-title {
  font-size: 1.2rem;
  border-bottom: 3px solid var(--warning);
  padding-bottom: 0.5rem;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

/* Basic Info card */
:where(body:has(.student-dashboard)) .shining-card-basic {
  background: white;
  padding: 1.5rem;
  border-radius: var(--radius-md);
}

/* Checklists styling */
:where(body:has(.student-dashboard)) .checklist-card {
  background: white;
  padding: 1.5rem;
  border-radius: var(--radius-md);
}

:where(body:has(.student-dashboard)) .check-box-wrapper input {
  opacity: 0;
  width: 0;
  height: 0;
}

:where(body:has(.student-dashboard)) .special-progress-row {
  background-color: #eff6ff;
  padding: 0.5rem 0.75rem;
  border-radius: var(--radius-sm);
  border-left: 4px solid var(--primary);
}

:where(body:has(.student-dashboard)) .check-label-text-progress span {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--text-primary);
}

:where(body:has(.student-dashboard)) .table-card {
  background: white;
  padding: 1.5rem;
  border-radius: var(--radius-md);
}

:where(body:has(.student-dashboard)) .shining-lecture-table th {
  background-color: #f8fafc;
  padding: 0.6rem 0.85rem;
  font-weight: 700;
  color: var(--text-secondary);
  border-bottom: 2px solid #e2e8f0;
  font-size: 0.85rem;
}

:where(body:has(.student-dashboard)) .shining-lecture-table td {
  padding: 0.75rem 0.85rem;
  border-bottom: 1px solid #f1f5f9;
  font-size: 0.9rem;
}

/* Signature section */
:where(body:has(.student-dashboard)) .signatures-card {
  background: white;
  padding: 1.5rem;
  border-radius: var(--radius-md);
  margin-bottom: 1rem;
}
</style>
