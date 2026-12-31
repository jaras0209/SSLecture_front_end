<template>
  <!-- Student Detail Drawer -->
  <section
    v-if="student"
    ref="drawer"
    class="student-details-drawer glass-panel"
    tabindex="-1"
    :aria-label="student.realName || student.username"
  >
    <div class="drawer-header">
      <div class="student-profile">
        <img
          :src="avatarSrc(student.avatarUrl)"
          class="avatar-md"
          alt="Avatar"
          referrerpolicy="no-referrer"
          @error="useFallbackAvatar"
        />
        <div>
          <h4 aria-level="2">
            {{ student.realName || student.username }}
            <span v-if="student.realName" class="student-id-tag-sm">@{{ student.username }}</span>
          </h4>
          <p>{{ $t('teacher.studentList.progress') }}：{{ student.totalProgressPercent }}%</p>
          <p v-if="student.lastActive" class="last-active">
            {{
              $t('teacher.studentList.lastUpdate', {
                when: `${tDate(student.lastActive)} · ${tDaysAgo(Date.parse(student.lastActive))}`
              })
            }}
          </p>
        </div>
      </div>
      <button class="close-btn" @click="emit('close')">×</button>
    </div>

    <!-- Tab switches inside drawer -->
    <div class="drawer-tabs mt-4">
      <button class="drawer-tab-btn" @click="emit('open-notes', student)">
        <AppIcon name="records" /> {{ $t('teacher.drawer.openNotesBtn') }}
        <span v-if="awaitingOf(student)" class="badge badge-awaiting">
          <span aria-hidden="true">{{ awaitingOf(student) }}</span>
          <span class="sr-only">{{
            $t('teacher.studentList.awaitingReply', { n: awaitingOf(student) })
          }}</span>
        </span>
      </button>
      <button
        :class="['drawer-tab-btn', { active: activeDrawerTab === 'shining' }]"
        @click="activeDrawerTab = 'shining'"
      >
        <AppIcon name="sparkles" /> {{ $t('teacher.drawer.shiningAuditBtn') }}
      </button>
      <button
        id="drawer-tab-bookings"
        :class="['drawer-tab-btn', { active: activeDrawerTab === 'bookings' }]"
        @click="activeDrawerTab = 'bookings'"
      >
        <AppIcon name="calendar" /> {{ $t('teacher.drawer.bookings.tab') }}
      </button>
    </div>

    <div class="drawer-body mt-2">
      <!-- Shining Audit Panel -->
      <div v-if="activeDrawerTab === 'shining'" class="shining-audit-panel">
        <div class="flex justify-between align-center mb-4">
          <h5 aria-level="3" class="section-title">
            <AppIcon name="sparkles" /> {{ $t('teacher.drawer.shiningAuditBtn') }}
          </h5>
          <button class="btn btn-primary btn-sm" @click="triggerPrint(student.username)">
            <AppIcon name="print" /> {{ $t('teacher.drawer.printBtn') }}
          </button>
        </div>

        <!-- Read Only Basic Info -->
        <div class="basic-info-readonly-card mb-4">
          <h6 aria-level="4">
            <AppIcon name="id-card" /> {{ $t('teacher.studentList.studentInfo') }}
          </h6>
          <div class="readonly-grid mt-2">
            <div>
              <span>{{ $t('teacher.drawer.fieldName') }}：</span
              ><strong>{{
                getShining(student.username).name || $t('teacher.drawer.notFilled')
              }}</strong>
            </div>
            <div>
              <span>{{ $t('teacher.drawer.fieldBirthday') }}：</span
              ><strong>{{
                getShining(student.username).birthday || $t('teacher.drawer.notFilled')
              }}</strong>
            </div>
            <div>
              <span>{{ $t('teacher.drawer.fieldChurch') }}：</span
              ><strong>{{
                getShining(student.username).church || $t('teacher.drawer.notFilled')
              }}</strong>
            </div>
            <div>
              <span>{{ $t('teacher.drawer.fieldGrade') }}：</span
              ><strong>{{
                getShining(student.username).schoolGrade || $t('teacher.drawer.notFilled')
              }}</strong>
            </div>
          </div>
        </div>

        <!-- Read Only Checklist Statuses -->
        <div class="checklists-readonly-container mb-4">
          <h6 aria-level="4">
            <AppIcon name="star" /> {{ $t('teacher.studentList.faithChallenge') }}
          </h6>
          <div class="checklist-grid mt-2">
            <div v-for="stage in SHINING_FORM" :key="stage.stage" class="checklist-ro-column">
              <div class="checklist-ro-title">{{ $t(`shiningForm.stage${stage.stage}`) }}</div>
              <div
                v-for="section in sectionsOf(stage)"
                :key="section.id"
                class="checklist-ro-section"
              >
                <div class="checklist-ro-subtitle">
                  {{ $t(`shiningForm.sections.${section.id}`) }}
                </div>
                <template v-for="group in section.groups" :key="group.title ?? ''">
                  <div v-if="group.title" class="checklist-ro-group">
                    {{ $t(`shiningForm.groups.${group.title}`) }}
                  </div>
                  <div :class="['checklist-ro-list', { inline: hasShortItems(section) }]">
                    <div
                      v-for="item in group.items"
                      :key="item"
                      :class="['ro-check-row', { active: isChecked(section.category, item) }]"
                    >
                      <AppIcon v-bind="tick(isChecked(section.category, item))" />
                      <span class="text-ro">{{
                        item === 'courses30'
                          ? $t('teacher.studentList.completedCourses', {
                              count: student.completedCount
                            })
                          : itemLabel(section.category, item)
                      }}</span>
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Bookings (read-only), e.g. for a parent following their child -->
      <div v-else-if="activeDrawerTab === 'bookings'" class="bookings-panel">
        <h5 aria-level="3" class="section-title mb-2">
          <AppIcon name="calendar" /> {{ $t('teacher.drawer.bookings.title') }}
        </h5>
        <StudentBookingsSummary :username="student.username" />
      </div>
    </div>
  </section>

  <!-- Empty state when no student selected -->
  <section v-else class="student-details-drawer empty-drawer glass-panel text-center no-print">
    <template v-if="authStore.currentUser?.role === 'parent'">
      <div class="icon-hero"><AppIcon name="book" /></div>
      <h4 aria-level="2">{{ $t('teacher.drawer.emptyTitleParent') }}</h4>
      <p>{{ $t('teacher.drawer.emptyDescParent') }}</p>
    </template>
    <template v-else>
      <div class="icon-hero"><AppIcon name="records" /></div>
      <h4 aria-level="2">{{ $t('teacher.drawer.emptyTitle') }}</h4>
      <p>{{ $t('teacher.drawer.emptyDesc') }}</p>
    </template>
  </section>

  <!-- HIGH-FIDELITY PRINT LAYOUT (Hidden on screen) -->
  <StudentShiningPrint v-if="student" :username="student.username" />
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import { ref, watch, nextTick } from 'vue'
import { revealIfOffscreen } from '@/utils/motion'
import { useI18n } from 'vue-i18n'
const { t } = useI18n()
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import type { StudentProgressSummary } from './TeacherStudentList.vue'
import { useAwaitingReply } from '@/composables/useAwaitingReply'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { useShiningProject } from '@/composables/useShiningProject'
import { SHINING_FORM, hasShortItems, sectionsOf } from '@/utils/shiningForm'
import { avatarSrc, useFallbackAvatar } from '@/utils/avatar'
import StudentBookingsSummary from '@/components/shared/StudentBookingsSummary.vue'
import StudentShiningPrint from '@/components/student/StudentShiningPrint.vue'

// ── Props & Emits ─────────────────────────────────────────────────────────────

const props = defineProps<{
  student: StudentProgressSummary | null
}>()

const emit = defineEmits<{
  close: []
  'open-notes': [student: StudentProgressSummary]
}>()

// ── Stores ────────────────────────────────────────────────────────────────────

const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const { awaitingOf } = useAwaitingReply()
const { tDate, tDaysAgo } = useI18nHelper()

// ── Drawer State ──────────────────────────────────────────────────────────────

const activeDrawerTab = ref<'notes' | 'shining' | 'bookings'>('shining')

// ── Checklist labels ──────────────────────────────────────────────────────────

const { isChecked, itemLabel } = useShiningProject(() => props.student?.username)

/** The tick (or empty circle) beside a faith indicator */
const tick = (done: boolean) => ({
  name: done ? ('done' as const) : ('not-done' as const),
  label: t(done ? 'teacher.drawer.completed' : 'teacher.drawer.notCompleted')
})

// ── Another student starts on the default tab ─────────────────────────────────

watch(
  () => props.student?.username,
  (username) => {
    if (username) activeDrawerTab.value = 'shining'
  },
  { immediate: true }
)

// ── Helpers ───────────────────────────────────────────────────────────────────

function getShining(username: string) {
  return coursesStore.getShiningProject(username)
}

function triggerPrint(_username: string) {
  window.print()
}

// On a phone the details are below the whole list: bring them into view when a student is chosen
const drawer = ref<HTMLElement | null>(null)
watch(
  () => props.student?.username,
  async (username) => {
    if (!username) return
    await nextTick()
    revealIfOffscreen(drawer.value)
  }
)
</script>

<style scoped>
/* [css-migration] moved from TeacherDashboard.vue */
/* Drawer Tabs Selector Styles */
.drawer-tabs {
  display: flex;
  background: #f1f5f9;
  padding: 0.25rem;
  border-radius: var(--radius-sm);
  gap: 0.25rem;
}

.drawer-tab-btn {
  flex: 1;
  padding: 0.5rem;
  border: none;
  background: transparent;
  font-family: var(--font-family);
  font-weight: 700;
  font-size: 0.85rem;
  border-radius: var(--radius-sm);
  cursor: pointer;
  color: var(--text-secondary);
  transition: all var(--transition-fast);
}

.drawer-tab-btn.active {
  background: white;
  color: var(--secondary-hover);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
}

.drawer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 1rem;
}

.student-profile {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.drawer-body {
  max-height: 520px;
  overflow-y: auto;
  padding-right: 0.5rem;
}

/* SHINING AUDIT VIEW STYLES */
.basic-info-readonly-card {
  background-color: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: var(--radius-sm);
  padding: 1rem;
}

.readonly-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.checklist-grid {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.checklist-ro-column {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: var(--radius-sm);
  padding: 0.75rem;
}

.checklist-ro-title {
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--secondary-hover);
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 0.25rem;
  margin-bottom: 0.5rem;
}

.checklist-ro-section + .checklist-ro-section {
  margin-top: 0.75rem;
}

.checklist-ro-subtitle {
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--text-secondary);
  margin-bottom: 0.35rem;
}

.checklist-ro-group {
  font-size: 0.75rem;
  color: var(--text-secondary);
  margin: 0.35rem 0;
}

.checklist-ro-list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

/* Bible books and names: as many beside each other as fit */
.checklist-ro-list.inline {
  flex-flow: row wrap;
  column-gap: 1rem;
}

.ro-check-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8rem;
  color: var(--text-muted);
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
/* Drawer Section */
:where(body:has(.teacher-dashboard)) .student-details-drawer {
  background: white;
  padding: 2rem;
  border-radius: var(--radius-lg);
  align-self: start;
}

/* Pinned only beside the roster (TeacherDashboard.page.css): below it, choosing a student has to
   bring the details into view (revealIfOffscreen leaves pinned ones where they are) */
@media (min-width: 1100px) {
  :where(body:has(.teacher-dashboard)) .student-details-drawer {
    position: sticky;
    top: 96px;
  }
}

:where(body:has(.teacher-dashboard)) .empty-drawer {
  padding: 4rem 2rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

:where(body:has(.teacher-dashboard)) .empty-drawer h4 {
  font-size: 1.15rem;
  margin-bottom: 0.5rem;
}

:where(body:has(.teacher-dashboard)) .empty-drawer p {
  font-size: 0.85rem;
  color: var(--text-secondary);
  max-width: 280px;
}

:where(body:has(.teacher-dashboard)) .basic-info-readonly-card h6 {
  font-size: 0.9rem;
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 0.25rem;
  margin-bottom: 0.5rem;
  color: var(--text-primary);
}

:where(body:has(.teacher-dashboard)) .checklists-readonly-container h6 {
  font-size: 0.9rem;
  color: var(--text-primary);
}
</style>

<style scoped>
/* Moved from the parent view, which applied it globally */

.ro-check-row.active {
  color: var(--text-primary);
  font-weight: 600;
}

.ro-check-row.active .app-icon {
  color: var(--secondary);
}

.ro-check-row .text-ro {
  line-height: 1.2;
}
</style>
