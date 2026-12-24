<template>
  <div class="dashboard-body settings-body no-print">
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

    <!-- Lecturers -->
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
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import { computed } from 'vue'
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
 * The church whose lecturers are shown. An admin can switch it here; the
 * dashboard owns it, so the add/edit lecturer dialog saves to the same church.
 */
const church = defineModel<string>('church', { required: true })

const emit = defineEmits<{
  'open-add-lecturer': []
  'open-edit-lecturer': [lecturer: Lecturer]
}>()

const coursesStore = useCoursesStore()

const filteredLecturers = computed(() => coursesStore.getLecturersByChurch(church.value))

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
/* One section: the dashboard's two columns would leave half the page empty */
.settings-body {
  grid-template-columns: minmax(0, 1fr);
}

/* [css-migration] moved from TeacherDashboard.vue */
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
