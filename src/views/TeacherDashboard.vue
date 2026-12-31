<template>
  <div class="teacher-dashboard container">
    <!-- Header panel with statistics -->
    <header class="dashboard-header glass-panel no-print">
      <div class="header-intro">
        <div class="header-user-row">
          <div
            class="teacher-avatar-wrap"
            :title="$t('common.editProfileHint')"
            role="button"
            tabindex="0"
            :aria-label="$t('common.editProfileHint')"
            @click="showProfileDialog = true"
            @keydown.enter.prevent="showProfileDialog = true"
            @keydown.space.prevent="showProfileDialog = true"
          >
            <img
              :src="avatarSrc(authStore.currentUser?.avatarUrl)"
              alt="avatar"
              class="teacher-avatar-sm"
              referrerpolicy="no-referrer"
              @error="useFallbackAvatar"
            />
            <span class="teacher-role-badge"
              ><AppIcon :name="roleIcon(authStore.currentUser?.role)"
            /></span>
          </div>
          <div>
            <h1 v-if="authStore.currentUser?.role === 'pastor'" class="page-title">
              {{ $t('teacher.header.pastorTitle') }}
            </h1>
            <h1 v-else-if="authStore.currentUser?.role === 'admin'" class="page-title">
              {{ $t('teacher.header.adminTitle') }}
            </h1>
            <h1 v-else-if="isParent" class="page-title">
              {{ $t('teacher.header.parentTitle') }}
            </h1>
            <h1 v-else class="page-title">{{ $t('teacher.header.teacherTitle') }}</h1>
            <p>
              {{
                $t(isParent ? 'teacher.header.parentWelcome' : 'teacher.header.welcome', {
                  name: teacherDisplayName
                })
              }}
            </p>
            <p v-if="authStore.currentUser?.previousLoginAt" class="last-login-hint-sm">
              {{
                $t('teacher.header.lastLogin', {
                  time: tDateTime(authStore.currentUser?.previousLoginAt)
                })
              }}
            </p>
          </div>
        </div>
      </div>
      <!-- A parent sees only their children, so "all" and "mine" would be the same number -->
      <div v-if="isParent" class="stats-grid">
        <div class="stat-box">
          <span class="stat-val">{{ count(studentsList.length) }}</span>
          <span class="stat-lbl">{{ $t('teacher.header.myChildren') }}</span>
        </div>
        <div class="stat-box">
          <span class="stat-val">{{ count(childrenCompleted) }}</span>
          <span class="stat-lbl">{{ $t('teacher.header.childCompleted') }}</span>
        </div>
        <div class="stat-box">
          <span class="stat-val">{{ count(totalNotesSubmitted) }}</span>
          <span class="stat-lbl">{{ $t('teacher.header.childNotes') }}</span>
        </div>
      </div>
      <div v-else class="stats-grid">
        <div class="stat-box">
          <span class="stat-val">{{ count(studentsList.length) }}</span>
          <span class="stat-lbl">{{ $t('teacher.header.totalStudents') }}</span>
        </div>
        <!-- Pastors and admins look after everyone, not students of their own -->
        <div v-if="authStore.currentUser?.role === 'teacher'" class="stat-box">
          <span class="stat-val">{{ count(myStudentsCount) }}</span>
          <span class="stat-lbl">{{ $t('teacher.header.myStudents') }}</span>
        </div>
        <!-- A number to act on: it opens the list of those students -->
        <button
          v-else
          type="button"
          class="stat-box stat-button"
          :disabled="rosterState !== 'ready' || quietCount === 0"
          @click="showQuiet"
        >
          <span class="stat-val">{{ count(quietCount) }}</span>
          <span class="stat-lbl">{{ $t('teacher.studentList.filterQuiet') }}</span>
        </button>
        <div class="stat-box">
          <span class="stat-val">{{ count(totalNotesSubmitted) }}</span>
          <span class="stat-lbl">{{ $t('teacher.header.notesSubmitted') }}</span>
        </div>
      </div>
    </header>

    <!-- A teacher sees only students of their gender; without one set they see none -->
    <p v-if="teacherGenderUnset" class="gender-unset-banner no-print" role="status">
      <AppIcon name="warning" /> {{ $t('gender.teacherUnsetNotice') }}
    </p>

    <!-- Profile Dialog -->
    <ProfileDialog v-model="showProfileDialog" />

    <!-- Main Tab Switcher for settings tab -->
    <div v-if="authStore.currentUser?.role !== 'parent'" class="main-tabs mb-4 no-print">
      <button
        :class="['main-tab-btn', { active: activeMainTab === 'care' }]"
        @click="activeMainTab = 'care'"
      >
        <span v-if="authStore.currentUser?.role === 'pastor'"
          ><AppIcon name="users" /> {{ $t('teacher.tabs.carePastor') }}</span
        >
        <span v-else-if="authStore.currentUser?.role === 'admin'"
          ><AppIcon name="users" /> {{ $t('teacher.tabs.careAdmin') }}</span
        >
        <span v-else><AppIcon name="users" /> {{ $t('teacher.tabs.careTeacher') }}</span>
      </button>
      <!-- Pastor-only: Church Overview Tab -->
      <button
        v-if="authStore.currentUser?.role === 'pastor'"
        :class="['main-tab-btn', { active: activeMainTab === 'pastor-overview' }]"
        @click="activeMainTab = 'pastor-overview'"
      >
        <AppIcon name="church" /> {{ $t('teacher.tabs.pastorOverview') }}
      </button>
      <button
        :class="['main-tab-btn', { active: activeMainTab === 'settings' }]"
        @click="activeMainTab = 'settings'"
      >
        <AppIcon name="settings" /> {{ $t('teacher.tabs.settings') }}
      </button>
      <!-- Booking Tab: teacher + admin -->
      <button
        v-if="authStore.currentUser?.role === 'teacher' || authStore.currentUser?.role === 'admin'"
        id="tab-bookings"
        :class="['main-tab-btn', { active: activeMainTab === 'bookings' }]"
        @click="activeMainTab = 'bookings'"
      >
        <AppIcon name="calendar" /> {{ $t('teacher.tabs.bookings') }}
        <template v-if="bookingsToHandle > 0">
          <span class="tab-badge" aria-hidden="true">{{ bookingsToHandle }}</span>
          <span class="sr-only">{{ $t('teacher.booking.tabBadge', { n: bookingsToHandle }) }}</span>
        </template>
      </button>
      <!-- Lecture Tab: a teacher or pastor linked to a lecturer record -->
      <button
        v-if="isLecturer"
        id="tab-lectures"
        :class="['main-tab-btn', { active: activeMainTab === 'lectures' }]"
        @click="activeMainTab = 'lectures'"
      >
        <AppIcon name="mic" /> {{ $t('teacher.tabs.lectures') }}
        <template v-if="awaitingAttendance.length > 0">
          <span class="tab-badge" aria-hidden="true">{{ awaitingAttendance.length }}</span>
          <span class="sr-only">{{
            $t('teacher.lecture.tabBadge', { n: awaitingAttendance.length })
          }}</span>
        </template>
      </button>
    </div>

    <!-- With the backend: what couldn't be loaded, as an empty list below may not be true -->
    <LoadNotice
      v-if="missingState !== 'ready'"
      :state="missingState"
      :loading-text="$t('teacher.roster.loadingParts', { parts: missingNames })"
      :failed-text="$t('teacher.roster.missing', { parts: missingNames })"
      class="glass-panel missing-notice no-print"
      @reload="reloadRoster"
    />

    <!-- Tab 1: Care & Progress Dashboard -->
    <!-- The roster has the whole width until a student's details are open beside it -->
    <div
      v-if="activeMainTab === 'care'"
      class="dashboard-body care-body no-print"
      :class="{ 'details-open': selectedStudent }"
    >
      <!-- New parent bindings to check (with the backend) -->
      <RecentParentBindings />
      <LectureNotice v-if="isParent" :students="studentsList.map((s) => s.username)" named />
      <TeacherStudentList
        ref="studentList"
        :roster-state="rosterState"
        @reload-roster="reloadRoster"
        @view-student="showDetails"
        @manage-student="manageStudent"
        @unmanage-student="unmanageStudent"
      />
      <TeacherStudentDrawer
        :student="selectedStudent"
        @close="showDetails(null)"
        @open-notes="openNotesDialog"
      />
    </div>

    <!-- Tab: Pastor Church Overview -->
    <div v-if="activeMainTab === 'pastor-overview'">
      <TeacherPastorOverview :roster-state="rosterState" @reload-roster="reloadRoster" />
    </div>

    <!-- Tab 2: Settings Console -->
    <div v-if="activeMainTab === 'settings' && authStore.currentUser?.role !== 'parent'">
      <TeacherSettingsPanel
        :is-admin="authStore.currentUser?.role === 'admin'"
        :church="currentContextChurch"
        @update:church="(c: string) => (adminSettingsChurch = c)"
        @open-add-lecturer="openAddLecturer"
        @open-edit-lecturer="openEditLecturer"
      />
    </div>

    <!-- Tab: Bookings Management -->
    <div
      v-if="
        activeMainTab === 'bookings' &&
        (authStore.currentUser?.role === 'teacher' || authStore.currentUser?.role === 'admin')
      "
    >
      <TeacherBookingPanel />
    </div>

    <!-- Tab: My Lectures -->
    <div v-if="activeMainTab === 'lectures' && isLecturer">
      <TeacherLectureSchedule />
    </div>

    <TeacherLecturerModal
      v-model="showLecturerModal"
      :lecturer="editingLecturer"
      :church="currentContextChurch"
    />

    <!-- Stats Report (Phase B component) -->
    <LoadNotice
      v-if="
        activeMainTab === 'settings' &&
        authStore.currentUser?.role === 'teacher' &&
        statsState !== 'ready'
      "
      :state="statsState"
      :loading-text="$t('teacher.stats.loading')"
      :failed-text="$t('teacher.stats.loadFailed')"
      class="glass-panel mt-4"
      style="text-align: center"
      @reload="reloadRoster"
    />
    <TeacherStatsReport
      v-else-if="
        activeMainTab === 'settings' &&
        (authStore.currentUser?.role === 'teacher' || authStore.currentUser?.role === 'admin')
      "
    />

    <!-- Notes Dialog (using extracted TeacherNotesDialog component) -->
    <TeacherNotesDialog
      v-model="showNotesDialog"
      :student="notesDialogStudent"
      :total-courses="coursesStore.courses.length"
      :can-send-feedback="authStore.currentUser?.role !== 'parent'"
    />
  </div>
</template>

<script setup lang="ts">
import AppIcon, { roleIcon } from '@/components/shared/AppIcon.vue'
import { ref, computed, nextTick, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { useStudentList } from '@/composables/useStudentList'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import ProfileDialog from '@/components/shared/ProfileDialog.vue'
import TeacherLecturerModal from '@/components/teacher/TeacherLecturerModal.vue'
import { defineAsyncComponent } from 'vue'
import type { StudentProgressSummary } from '@/components/teacher/TeacherStudentList.vue'

// --- 大型子元件：改用 defineAsyncComponent 按需載入，縮減首次渲染負擔 ---
const TeacherNotesDialog = defineAsyncComponent(
  () => import('@/components/teacher/TeacherNotesDialog.vue')
)
const TeacherPastorOverview = defineAsyncComponent(
  () => import('@/components/teacher/TeacherPastorOverview.vue')
)
const TeacherSettingsPanel = defineAsyncComponent(
  () => import('@/components/teacher/TeacherSettingsPanel.vue')
)
const TeacherStatsReport = defineAsyncComponent(
  () => import('@/components/teacher/TeacherStatsReport.vue')
)
const TeacherBookingPanel = defineAsyncComponent(
  () => import('@/components/teacher/TeacherBookingPanel.vue')
)
const TeacherLectureSchedule = defineAsyncComponent(
  () => import('@/components/teacher/TeacherLectureSchedule.vue')
)
const RecentParentBindings = defineAsyncComponent(
  () => import('@/components/teacher/RecentParentBindings.vue')
)
const TeacherStudentList = defineAsyncComponent(
  () => import('@/components/teacher/TeacherStudentList.vue')
)
const TeacherStudentDrawer = defineAsyncComponent(
  () => import('@/components/teacher/TeacherStudentDrawer.vue')
)
import type { Lecturer } from '@/stores/courses'
import type { BookingSession } from '@/stores/bookings'
import { DEFAULT_CHURCH } from '@/types/auth'
import { avatarSrc, useFallbackAvatar } from '@/utils/avatar'
import { canLecture, lecturerIdsOf } from '@/utils/scope'
import { greetingName } from '@/utils/account'
import { keepInPlace, revealIfOffscreen } from '@/utils/motion'
import { notesCount } from '@/utils/listenNotes'
import { useMyLectures } from '@/composables/useMyLectures'
import { useNow } from '@/composables/useNow'
import { overdueFor } from '@/utils/bookingRules'
import { usesBackend } from '@/utils/backendMode'
import { useCareRoster } from '@/composables/useCareRoster'
import LectureNotice from '@/components/shared/LectureNotice.vue'
import LoadNotice from '@/components/shared/LoadNotice.vue'
import { useToast } from '@/composables/useToast'

const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const { toast, confirm } = useToast()

const bookingsStore = useBookingsStore()
const { t } = useI18n()
const { tDateTime, tList } = useI18nHelper()
const { studentsList } = useStudentList()

const showProfileDialog = ref(false)

const teacherDisplayName = computed(() => greetingName(authStore.currentUser))

/** The student as the roster has them now (new notes after a refresh), not as they were chosen */
const upToDate = (chosen: StudentProgressSummary | null) =>
  studentsList.value.find((s) => s.username === chosen?.username) ?? chosen
const chosenStudent = ref<StudentProgressSummary | null>(null)
const selectedStudent = computed(() => upToDate(chosenStudent.value))

// Main tab inside dashboard: 'care', 'settings', 'pastor-overview', 'bookings' or 'lectures'
const activeMainTab = ref<'care' | 'settings' | 'pastor-overview' | 'bookings' | 'lectures'>('care')

// With the backend (utils/backendMode.ts): the accounts and caretakers this person may see
// come from the server; the lists say while they load, or that they couldn't
const {
  roster: rosterState,
  stats: statsState,
  missing,
  missingState,
  reload: reloadRoster
} = useCareRoster(
  computed(() => activeMainTab.value === 'care' || activeMainTab.value === 'pastor-overview')
)
/** Not "0 notes" while the roster isn't here */
const count = (n: number) => (rosterState.value === 'ready' ? n : '–')
const missingNames = computed(() =>
  tList(missing.value.map((part) => t(`teacher.roster.parts.${part}`)))
)

/** Lectures that are over with attendance left to record, for the tab badge */
const { awaitingAttendance } = useMyLectures()

/** A teacher or pastor account linked to a lecturer record gives lectures */
const isLecturer = computed(() => {
  const me = authStore.currentUser
  return (
    !!me && canLecture(me.role) && lecturerIdsOf(me.username, coursesStore.lecturers).length > 0
  )
})

// Booking pending count for tab badge (computed directly from store to avoid component ref)
const now = useNow()
/** Bookings that wait for the teacher: a time to agree on, or attendance to record */
const bookingsToHandle = computed(() => {
  const me = authStore.currentUser
  if (!me) return 0
  return bookingsStore
    .getSessionsByTeacher(me.username)
    .filter((s: BookingSession) => s.status === 'pending' || overdueFor(s, now.value)).length
})

// Lecturer modal (form state lives in TeacherLecturerModal)
const showLecturerModal = ref(false)
const editingLecturer = ref<Lecturer | null>(null)

// Notes Dialog state
const showNotesDialog = ref(false)
const notesChosenStudent = ref<StudentProgressSummary | null>(null)
const notesDialogStudent = computed(() => upToDate(notesChosenStudent.value))

// The church an admin manages in the Settings tab (its lecturers); the lecturer
// dialog saves to the same church
const adminSettingsChurch = ref<string>(DEFAULT_CHURCH)
const currentContextChurch = computed(() => {
  return authStore.currentUser?.role === 'admin'
    ? adminSettingsChurch.value
    : authStore.currentUser?.church || DEFAULT_CHURCH
})

// Watch role changes - reset main tab when role changes
watch(
  () => authStore.currentUser?.role,
  (role) => {
    if (role === 'parent' || role === 'pastor' || role === 'admin') {
      activeMainTab.value = 'care'
    }
  },
  { immediate: true }
)

// Actions
async function manageStudent(studentUsername: string) {
  if (authStore.currentUser) {
    const role = authStore.currentUser.role
    if (role === 'teacher' || role === 'pastor') {
      if (usesBackend()) {
        const result = await coursesStore.setCaretakerOnServer(
          studentUsername,
          role,
          authStore.currentUser.username
        )
        if (!result.success) toast(result.message, 'error')
        return
      }
      coursesStore.assignStudentCaretaker(studentUsername, role, authStore.currentUser.username)
    }
  }
}

async function unmanageStudent(studentUsername: string) {
  const role = authStore.currentUser?.role
  if (role !== 'teacher' && role !== 'pastor') return
  const student = authStore.usersDb[studentUsername]?.realName || studentUsername
  // Right beside "view progress": don't let a slip take the student out of their care
  if (!(await confirm(t('teacher.studentList.unmanageConfirm', { student })))) return
  if (usesBackend()) {
    const result = await coursesStore.setCaretakerOnServer(studentUsername, role, '')
    if (!result.success) return toast(result.message, 'error')
  } else {
    coursesStore.removeStudentCaretaker(studentUsername, role)
  }
  toast(t('teacher.studentList.unmanaged', { student }))
}

// Lecturer Actions

function openAddLecturer() {
  editingLecturer.value = null
  showLecturerModal.value = true
}

function openEditLecturer(lec: Lecturer) {
  editingLecturer.value = lec
  showLecturerModal.value = true
}

// Generate the students progress summary list from databases

const teacherGenderUnset = computed(() => {
  const me = authStore.currentUser
  return me?.role === 'teacher' && !authStore.usersDb[me.username]?.gender
})

const myStudentsCount = computed(() => {
  const me = authStore.currentUser
  if (!me) return 0
  return studentsList.value.filter((s) =>
    coursesStore.isStudentCaredBy(s.username, 'teacher', me.username)
  ).length
})

const quietCount = computed(() => studentsList.value.filter((s) => s.quietDays > 0).length)

const studentList = useTemplateRef<{ showQuiet: () => void; $el: HTMLElement }>('studentList')

async function showQuiet() {
  // Details left open would stay beside a list they may not be in
  chosenStudent.value = null
  activeMainTab.value = 'care'
  await nextTick()
  studentList.value?.showQuiet()
  await nextTick()
  // On a phone the roster is below the header and the tabs
  revealIfOffscreen(studentList.value?.$el)
}

const isParent = computed(() => authStore.currentUser?.role === 'parent')

/** Lectures the parent's children have finished, all together */
const childrenCompleted = computed(() =>
  studentsList.value.reduce((sum, s) => sum + s.completedCount, 0)
)

const totalNotesSubmitted = computed(() => {
  let count = 0
  studentsList.value.forEach((s) => {
    s.records.forEach((r) => {
      count += notesCount(r)
    })
  })
  return count
})

function openNotesDialog(student: StudentProgressSummary) {
  notesChosenStudent.value = student
  showNotesDialog.value = true
}

/**
 * Open a student's details beside the roster, or close them (null). The roster gets narrower or
 * wider with it, and so its rows taller or lower: the student's own row stays where it was.
 */
function showDetails(student: StudentProgressSummary | null) {
  const username = (student ?? chosenStudent.value)?.username
  const row = () =>
    [...document.querySelectorAll<HTMLElement>('.students-table tr')].find(
      (tr) => tr.dataset.student === username
    )
  void keepInPlace(row, () => {
    chosenStudent.value = student
  })
}

// Note: getShining, isStudentManaged, getCaretakerStatusText, getCaretakerBadgeClass,
// triggerPrint and phase labels
// have been moved to TeacherStudentList.vue and TeacherStudentDrawer.vue
</script>

<!-- Styles for this page only; and global ones that apply while it is shown (see the file) -->
<style scoped src="./styles/TeacherDashboard.css"></style>
<style src="./styles/TeacherDashboard.page.css"></style>
