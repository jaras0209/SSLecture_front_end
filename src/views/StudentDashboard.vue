<template>
  <div class="student-dashboard container">
    <!-- Header Summary Panel -->
    <header class="dashboard-header glass-panel no-print">
      <div class="user-greeting">
        <div
          class="avatar-clickable"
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
            alt="Avatar"
            class="avatar-lg"
            referrerpolicy="no-referrer"
            @error="useFallbackAvatar"
          />
          <span class="avatar-edit-hint"><AppIcon name="edit" /></span>
          <div class="role-badge-overlay">
            <AppIcon :name="roleIcon(authStore.currentUser?.role)" />
          </div>
        </div>
        <div>
          <h1 class="page-title">{{ $t('student.header.hello', { name: displayName }) }}</h1>
          <p class="motivation-text">{{ motivationText }}</p>
          <p v-if="authStore.currentUser?.previousLoginAt" class="last-login-hint">
            {{
              $t('student.header.lastLogin', {
                time: tDateTime(authStore.currentUser?.previousLoginAt)
              })
            }}
          </p>
          <div class="flex flex-wrap gap-2 mt-2">
            <span v-if="assignedTeacher" class="assigned-teacher-label"
              >{{ $t('student.header.teacher') }}<strong>{{ assignedTeacher }}</strong></span
            >
            <span
              v-if="assignedPastor"
              class="assigned-teacher-label"
              style="background: rgba(139, 92, 246, 0.08); color: var(--info)"
              >{{ $t('student.header.pastor') }}<strong>{{ assignedPastor }}</strong></span
            >
            <span
              v-if="assignedParent"
              class="assigned-teacher-label"
              style="background: rgba(59, 130, 246, 0.08); color: var(--primary)"
              >{{ $t('student.header.parent') }}<strong>{{ assignedParent }}</strong></span
            >
            <span
              v-if="caretakersKnown && !assignedTeacher && !assignedPastor && !assignedParent"
              class="no-teacher-hint"
              >{{ $t('student.header.noCaretaker') }}</span
            >
          </div>
        </div>
      </div>
      <div class="progress-summary">
        <div class="summary-card">
          <span class="summary-num">{{ completedCount }}/{{ coursesStore.courses.length }}</span>
          <span class="summary-label">{{ $t('student.header.completedCourses') }}</span>
        </div>
        <div class="summary-card">
          <span class="summary-num">{{ overallProgressPercent }}%</span>
          <span class="summary-label">{{ $t('student.header.overallProgress') }}</span>
        </div>
        <div
          class="summary-card clickable-card"
          :title="$t('common.editProfileHint')"
          role="button"
          tabindex="0"
          :aria-label="$t('common.editProfileHint')"
          @click="showProfileDialog = true"
          @keydown.enter.prevent="showProfileDialog = true"
          @keydown.space.prevent="showProfileDialog = true"
        >
          <span class="summary-num" style="font-size: 1.4rem"><AppIcon name="settings" /></span>
          <span class="summary-label">{{ $t('student.header.profileCard') }}</span>
        </div>
      </div>
    </header>

    <!-- Profile Dialog -->
    <ProfileDialog v-model="showProfileDialog" />

    <!-- Main Navigation Tab (Sermons vs Shining Project) -->
    <div class="main-tabs mb-4 no-print" role="tablist" :aria-label="$t('student.tabs.ariaLabel')">
      <button
        id="tab-sermons"
        role="tab"
        :aria-selected="activeDashboardTab === 'sermons'"
        aria-controls="tabpanel-sermons"
        :class="['main-tab-btn', { active: activeDashboardTab === 'sermons' }]"
        @click="activeDashboardTab = 'sermons'"
      >
        <AppIcon name="book" /> {{ $t('student.tabs.sermons') }}
        <template v-if="coursesWithNewReplies > 0">
          <span class="booking-badge" aria-hidden="true">{{ coursesWithNewReplies }}</span>
          <span class="sr-only">{{
            $t('student.course.coursesWithNewReplies', { n: coursesWithNewReplies })
          }}</span>
        </template>
      </button>
      <button
        id="tab-shining"
        role="tab"
        :aria-selected="activeDashboardTab === 'shining'"
        aria-controls="tabpanel-shining"
        :class="['main-tab-btn', { active: activeDashboardTab === 'shining' }]"
        @click="activeDashboardTab = 'shining'"
      >
        <AppIcon name="sparkles" /> {{ $t('student.tabs.shining') }}
      </button>
      <button
        id="tab-my-bookings"
        role="tab"
        :aria-selected="activeDashboardTab === 'bookings'"
        aria-controls="tabpanel-bookings"
        :class="['main-tab-btn', { active: activeDashboardTab === 'bookings' }]"
        @click="activeDashboardTab = 'bookings'"
      >
        <AppIcon name="calendar" /> {{ $t('student.tabs.bookings') }}
        <span v-if="upcomingBookingsCount > 0" class="booking-badge">{{
          upcomingBookingsCount
        }}</span>
      </button>
    </div>

    <!-- TAB 1: Sermons Center -->
    <div
      v-if="activeDashboardTab === 'sermons'"
      id="tabpanel-sermons"
      role="tabpanel"
      aria-labelledby="tab-sermons"
      class="dashboard-body no-print"
    >
      <!-- With the backend: not "not recorded yet" before the server has answered -->
      <LoadNotice
        v-if="sermonsState !== 'ready'"
        :state="sermonsState"
        :loading-text="$t('student.records.loading')"
        :failed-text="$t('student.records.loadFailed')"
        class="glass-panel records-notice"
        @reload="reloadRecords"
      />
      <template v-else>
        <!-- Something around the records couldn't be loaded: say what, the rest still works -->
        <LoadNotice
          v-if="missingState !== 'ready'"
          :state="missingState"
          :loading-text="$t('student.records.reloadingMissing')"
          :failed-text="$t('student.records.missing', { parts: missingNames })"
          class="glass-panel records-notice"
          @reload="reloadRecords"
        />
        <LectureNotice
          v-if="loadStates.bookings === 'ready' && authStore.currentUser"
          :students="[authStore.currentUser.username]"
          @open-bookings="openBookings"
        />
        <StudentGettingStarted
          :has-caretaker="
            !caretakersKnown || !!(assignedTeacher || assignedPastor || assignedParent)
          "
        />
        <!-- Coming to a booked lecture counts too, so wait for the bookings -->
        <StudentQuietNotice
          v-if="loadStates.bookings === 'ready'"
          :mentor="assignedTeacher || assignedPastor"
        />
        <StudentCourseGrid
          :selected-course-id="selectedCourse?.id"
          @select-course="selectedCourse = $event"
        />
        <StudentCourseDetail :selected-course="selectedCourse" />
      </template>
    </div>

    <!-- TAB 2: SS Shining Project Dashboard -->
    <!-- Wrapped: the component has two roots (its print layout is teleported), so it can't take these attributes -->
    <div
      v-else-if="activeDashboardTab === 'shining'"
      id="tabpanel-shining"
      role="tabpanel"
      aria-labelledby="tab-shining"
    >
      <!-- Not a blank form before the server has answered: saving it would clear what is there -->
      <LoadNotice
        v-if="shiningState !== 'ready'"
        :state="shiningState"
        :loading-text="$t('student.records.shiningLoading')"
        :failed-text="$t('student.records.shiningFailed')"
        class="glass-panel records-notice"
        @reload="reloadRecords"
      />
      <StudentShiningDashboard v-else />
    </div>

    <!-- TAB 3: 我的預約 -->
    <div
      v-if="activeDashboardTab === 'bookings' && loadStates.bookings !== 'ready'"
      id="tabpanel-bookings"
      role="tabpanel"
      aria-labelledby="tab-my-bookings"
    >
      <LoadNotice
        :state="loadStates.bookings"
        :loading-text="$t('student.records.bookingsLoading')"
        :failed-text="$t('student.records.bookingsFailed')"
        class="glass-panel records-notice"
        @reload="reloadRecords"
      />
    </div>
    <StudentBookingList
      v-else-if="activeDashboardTab === 'bookings'"
      id="tabpanel-bookings"
      role="tabpanel"
      aria-labelledby="tab-my-bookings"
      :records-ready="loadStates.progress === 'ready'"
      @open-feedback="openFeedbackModal"
    /><!-- end bookings tab -->

    <!-- ─── Modal: 學員填寫心得 ────────────────────────────────────── -->
    <StudentFeedbackModal
      v-model="showStudentFeedbackModal"
      :session="feedbackItem?.session ?? null"
      :initial-feedback="feedbackItem?.attendee.studentFeedback ?? ''"
      :recorded="feedbackRecorded"
      @submit="submitStudentFeedback"
    />
  </div>
</template>

<script setup lang="ts">
import AppIcon, { roleIcon } from '@/components/shared/AppIcon.vue'
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { useToast } from '@/composables/useToast'
const { toast } = useToast()
const { t } = useI18n()
const { tDateTime, tList } = useI18nHelper()
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import type { Course } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { useStudentRecords } from '@/composables/useStudentRecords'
import { useBookingRecord } from '@/composables/useBookingRecord'
import { usesBackend } from '@/utils/backendMode'
import LoadNotice from '@/components/shared/LoadNotice.vue'
import LectureNotice from '@/components/shared/LectureNotice.vue'
import StudentGettingStarted from '@/components/student/StudentGettingStarted.vue'
import StudentQuietNotice from '@/components/student/StudentQuietNotice.vue'
import type { BookingSession, BookingAttendee } from '@/stores/bookings'
import { defineAsyncComponent } from 'vue'
import type { FeedbackItem } from '@/components/student/StudentBookingList.vue'
import { greetingName } from '@/utils/account'
import { avatarSrc, useFallbackAvatar } from '@/utils/avatar'

// --- 大型子元件：改用 defineAsyncComponent 按需載入，縮短首次渲染時間 ---
const ProfileDialog = defineAsyncComponent(() => import('@/components/shared/ProfileDialog.vue'))
const StudentFeedbackModal = defineAsyncComponent(
  () => import('@/components/student/StudentFeedbackModal.vue')
)
const StudentShiningDashboard = defineAsyncComponent(
  () => import('@/components/student/StudentShiningDashboard.vue')
)
const StudentBookingList = defineAsyncComponent(
  () => import('@/components/student/StudentBookingList.vue')
)
const StudentCourseGrid = defineAsyncComponent(
  () => import('@/components/student/StudentCourseGrid.vue')
)
const StudentCourseDetail = defineAsyncComponent(
  () => import('@/components/student/StudentCourseDetail.vue')
)

const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const bookingsStore = useBookingsStore()
const { carryOver, recordsOf } = useBookingRecord()

// With the backend (utils/backendMode.ts): this student's records come from the server; each tab
// says while its own data loads, or when it can't be loaded
const {
  parts: loadStates,
  sermons: sermonsState,
  missing,
  missingState,
  shining: shiningState,
  reload: reloadRecords
} = useStudentRecords()
/** Until then "nobody cares for you yet" would be a guess */
const caretakersKnown = computed(() => loadStates.assignments === 'ready')
const missingNames = computed(() =>
  tList(missing.value.map((part) => t(`student.records.parts.${part}`)))
)

// ─── Student Booking (for tab badge only - detail handled in StudentBookingList) ────

/** Courses with caretakers' replies the student hasn't seen yet */
const coursesWithNewReplies = computed(() => {
  const me = authStore.currentUser
  return me ? coursesStore.coursesWithUnreadFeedback(me.username).length : 0
})

const upcomingBookingsCount = computed(() => {
  const me = authStore.currentUser
  if (!me) return 0
  return bookingsStore.getUpcomingSessions(me.username).length
})

// ── Student Feedback Modal (kept in parent to work with StudentBookingList event) ──

interface FeedbackItemLocal {
  session: BookingSession
  attendee: BookingAttendee
}

const showStudentFeedbackModal = ref(false)
const feedbackItem = ref<FeedbackItemLocal | null>(null)

/** The lecture is registered among the listening records: the reflection goes there too */
const feedbackRecorded = computed(
  () =>
    loadStates.progress === 'ready' &&
    !!feedbackItem.value &&
    recordsOf(feedbackItem.value).length > 0
)

function openFeedbackModal(item: FeedbackItem | FeedbackItemLocal) {
  feedbackItem.value = item as FeedbackItemLocal
  showStudentFeedbackModal.value = true
}

async function submitStudentFeedback(feedback: string) {
  const item = feedbackItem.value
  if (!item) return
  const before = item.attendee.studentFeedback
  // With the backend the server keeps it (utils/backendMode.ts)
  if (usesBackend()) {
    const result = await bookingsStore.saveStudentFeedbackOnServer(
      item.session.id,
      item.attendee.studentUsername,
      feedback
    )
    if (!result.success) {
      toast(result.message, 'error')
      return
    }
  } else {
    bookingsStore.updateAttendee(item.session.id, item.attendee.studentUsername, {
      studentFeedback: feedback
    })
  }
  // Registered among the listening records already: the reflection there changes with it
  const record = loadStates.progress === 'ready' ? await carryOver(item, before, feedback) : 'none'
  if (record === 'failed') toast(t('student.feedbackSavedRecordFailed'), 'warning', 6000)
  else toast(t(record === 'changed' ? 'student.feedbackSavedBoth' : 'student.feedbackSaved'))
}

const activeDashboardTab = ref<'sermons' | 'shining' | 'bookings'>('sermons')
const selectedCourse = ref<Course | null>(null)

/** From the notice of the next lecture; its button is gone then, so the keyboard goes to the tab */
function openBookings() {
  activeDashboardTab.value = 'bookings'
  document.getElementById('tab-my-bookings')?.focus()
}
const showProfileDialog = ref(false)

const displayName = computed(() => greetingName(authStore.currentUser))

// Motivational text based on progress percentage
const motivationText = computed(() => {
  const pct = overallProgressPercent.value
  if (pct === 0) return t('student.motivation.start')
  if (pct < 30) return t('student.motivation.low')
  if (pct < 60) return t('student.motivation.mid')
  if (pct < 100) return t('student.motivation.high')
  return t('student.motivation.done')
})

// Edit session state is now managed by StudentCourseDetail

// Caretakers by name (real name, else nickname, else username), as the student knows them
const assignedTeacher = computed(() => {
  const username = authStore.currentUser?.username || ''
  return coursesStore.getStudentCaretakerName(username, 'teacher')
})

const assignedPastor = computed(() => {
  const username = authStore.currentUser?.username || ''
  return coursesStore.getStudentCaretakerName(username, 'pastor')
})

const assignedParent = computed(() => {
  const username = authStore.currentUser?.username || ''
  return tList(authStore.parentsOf(username).map(authStore.displayNameOf))
})

const completedCount = computed(() =>
  coursesStore.getCompletedCourseCount(authStore.currentUser?.username || '')
)

const overallProgressPercent = computed(() => {
  if (coursesStore.courses.length === 0) return 0
  return Math.round((completedCount.value / coursesStore.courses.length) * 100)
})

// ── Session inline edit handlers moved to StudentCourseDetail ──
</script>

<!-- Styles for this page only; and global ones that apply while it is shown (see the file) -->
<style scoped src="./styles/StudentDashboard.css"></style>
<style src="./styles/StudentDashboard.page.css"></style>
