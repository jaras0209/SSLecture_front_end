<template>
  <div class="dashboard-body bookings-body no-print">
    <section class="glass-panel student-bookings-panel">
      <div class="panel-header-row">
        <h3 aria-level="2" class="section-title">
          <AppIcon name="calendar" /> {{ $t('student.course.bookingsTitle') }}
        </h3>
      </div>

      <!-- Upcoming -->
      <div class="booking-section mt-4">
        <h4 aria-level="3" class="booking-section-title">
          {{ $t('student.course.upcomingTitle') }}
        </h4>
        <div class="booking-list">
          <div
            v-for="item in studentUpcomingSessions"
            :key="item.session.id"
            class="student-booking-card glass-card"
          >
            <div class="sbc-header">
              <div class="sbc-status-row">
                <span :class="['booking-status-badge', `status-${item.session.status}`]">
                  {{ bookingStatusLabel(item.session.status) }}
                </span>
                <span v-if="item.session.isGroupSession" class="booking-group-badge">{{
                  $t('student.course.groupSession')
                }}</span>
              </div>
            </div>

            <div class="sbc-info mt-2">
              <div class="sbc-info-item">
                <span class="sbc-label">{{ $t('student.course.course') }}</span>
                <span class="sbc-value">{{ item.session.courseTitle }}</span>
              </div>
              <div class="sbc-info-item">
                <span class="sbc-label">{{ $t('student.course.lecturer') }}</span>
                <span class="sbc-value"
                  >{{ tLecturerTitle(item.session.lecturerTitle) }}
                  {{ item.session.lecturerName }}</span
                >
              </div>
              <div class="sbc-info-item">
                <span class="sbc-label">{{ $t('student.course.time') }}</span>
                <span class="sbc-value">{{ tBookingTime(item.session) }}</span>
              </div>
              <div v-if="item.session.durationMinutes" class="sbc-info-item">
                <span class="sbc-label">{{ $t('student.course.duration') }}</span>
                <span class="sbc-value">{{
                  $t('student.course.minutes', { n: item.session.durationMinutes })
                }}</span>
              </div>
            </div>

            <!-- Prep content (if any) -->
            <div
              v-if="
                item.session.prep.scriptures.length ||
                item.session.prep.readingNotes ||
                item.session.prep.materials
              "
              class="sbc-prep mt-3"
            >
              <div class="sbc-prep-title">{{ $t('student.course.prepTitle') }}</div>
              <div v-if="item.session.prep.scriptures.length" class="sbc-prep-row">
                <strong>{{ $t('student.course.scriptures') }}：</strong>
                <span
                  v-for="(s, i) in item.session.prep.scriptures"
                  :key="i"
                  class="scripture-chip"
                  >{{ s }}</span
                >
              </div>
              <div v-if="item.session.prep.readingNotes" class="sbc-prep-row">
                <strong>{{ $t('student.course.readingNotes') }}：</strong
                ><LinkedText :text="item.session.prep.readingNotes" />
              </div>
              <div v-if="item.session.prep.materials" class="sbc-prep-row">
                <strong>{{ $t('student.course.materials') }}：</strong
                ><LinkedText :text="item.session.prep.materials" />
              </div>
            </div>
          </div>

          <div v-if="studentUpcomingSessions.length === 0" class="empty-booking-hint">
            {{ $t('student.course.noUpcoming') }}
          </div>
        </div>
      </div>

      <!-- History -->
      <div class="booking-section mt-5">
        <h4 aria-level="3" class="booking-section-title">
          {{ $t('student.course.pastTitle') }}
        </h4>
        <FilterButtons
          v-if="notWritten.length > 0"
          v-model="pastFilter"
          :options="pastFilters"
          :label="$t('student.attendance.filterLabel')"
          class="past-filters"
        />
        <div class="booking-list">
          <div
            v-for="item in shownPast"
            :key="item.session.id"
            class="student-booking-card glass-card"
            :class="{ 'card-completed': item.session.status === 'completed' }"
          >
            <div class="sbc-header">
              <div class="sbc-status-row">
                <span :class="['booking-status-badge', `status-${item.session.status}`]">
                  {{ bookingStatusLabel(item.session.status) }}
                </span>
                <span
                  v-if="item.session.status !== 'cancelled'"
                  :class="['att-chip', `att-${item.attendee.attendanceStatus}`]"
                >
                  {{
                    item.attendee.attendanceStatus === 'attended'
                      ? $t('student.attendance.attended')
                      : item.attendee.attendanceStatus === 'absent'
                        ? $t('student.attendance.absent')
                        : $t('student.attendance.invited')
                  }}
                </span>
              </div>
              <div class="sbc-actions">
                <button
                  v-if="item.session.status === 'completed' && !item.attendee.studentFeedback"
                  :id="`btn-feedback-${item.session.id}`"
                  class="btn btn-sm btn-outline"
                  @click="emit('open-feedback', item)"
                >
                  <AppIcon name="edit" /> {{ $t('student.attendance.writeFeedback') }}
                </button>
                <button
                  v-else-if="item.session.status === 'completed' && item.attendee.studentFeedback"
                  class="btn btn-sm btn-ghost"
                  @click="emit('open-feedback', item)"
                >
                  {{ $t('student.attendance.viewFeedback') }}
                </button>
                <template v-if="canRecord(item)">
                  <span v-if="isRecorded(item)" class="sbc-recorded">
                    <AppIcon name="check" /> {{ $t('student.attendance.recorded') }}
                  </span>
                  <BusyButton
                    v-else
                    :id="`btn-record-${item.session.id}`"
                    :busy="isBusy(item.session.id)"
                    class="btn btn-sm btn-primary"
                    @click="record(item)"
                  >
                    <AppIcon name="book" /> {{ $t('student.attendance.record') }}
                  </BusyButton>
                </template>
              </div>
            </div>

            <div class="sbc-info mt-2">
              <div class="sbc-info-item">
                <span class="sbc-label">{{ $t('student.course.course') }}</span>
                <span class="sbc-value">{{ item.session.courseTitle }}</span>
              </div>
              <div class="sbc-info-item">
                <span class="sbc-label">{{ $t('student.course.lecturer') }}</span>
                <span class="sbc-value"
                  >{{ tLecturerTitle(item.session.lecturerTitle) }}
                  {{ item.session.lecturerName }}</span
                >
              </div>
              <div class="sbc-info-item">
                <span class="sbc-label">{{ $t('student.course.time') }}</span>
                <span class="sbc-value">{{ tBookingTime(item.session) }}</span>
              </div>
            </div>

            <p
              v-if="item.session.status === 'cancelled' && item.session.cancelReason"
              class="sbc-cancel-reason mt-2"
            >
              {{
                $t('teacher.drawer.bookings.cancelReason', { reason: item.session.cancelReason })
              }}
            </p>

            <!-- Teacher feedback (if any) -->
            <div v-if="item.attendee.teacherFeedback" class="sbc-teacher-feedback mt-2">
              <strong>{{ $t('student.attendance.teacherFeedback') }}：</strong
              >{{ item.attendee.teacherFeedback }}
            </div>

            <!-- My reflection -->
            <div v-if="item.attendee.studentFeedback" class="sbc-my-feedback mt-2">
              <strong>{{ $t('student.attendance.myFeedback') }}：</strong
              >{{ item.attendee.studentFeedback }}
            </div>
          </div>

          <div v-if="studentPastSessions.length === 0" class="empty-booking-hint">
            {{ $t('student.course.noPast') }}
          </div>
        </div>
        <ShowMore
          :shown="shownPast.length"
          :total="listedPast.length"
          :step="BOOKINGS_PER_STEP"
          @more="showMore"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import FilterButtons from '@/components/shared/FilterButtons.vue'
import LinkedText from '@/components/shared/LinkedText.vue'
import ShowMore from '@/components/shared/ShowMore.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { BOOKINGS_PER_STEP, useShowMore } from '@/composables/useShowMore'
import { useAuthStore } from '@/stores/auth'
import { useBookingsStore } from '@/stores/bookings'
import { useCoursesStore } from '@/stores/courses'
import { useBookingRecord } from '@/composables/useBookingRecord'
import { useBusy } from '@/composables/useBusy'
import { useToast } from '@/composables/useToast'
import { usesBackend } from '@/utils/backendMode'
import BusyButton from '@/components/shared/BusyButton.vue'
import type { BookingSession, BookingAttendee } from '@/stores/bookings'

export interface FeedbackItem {
  session: BookingSession
  attendee: BookingAttendee
}

const props = defineProps<{
  /** The listening records are here: before that nothing can be said to be missing from them */
  recordsReady: boolean
}>()

const emit = defineEmits<{
  'open-feedback': [item: FeedbackItem]
}>()

const authStore = useAuthStore()
const bookingsStore = useBookingsStore()
const coursesStore = useCoursesStore()
const { toast, confirm } = useToast()
const { isBusy, once } = useBusy()
const { listenedAt, recordsOf } = useBookingRecord()
const { t } = useI18n()
const { tBookingTime, tLecturerTitle } = useI18nHelper()

// ── Session Lists ─────────────────────────────────────────────────────────────

const studentUpcomingSessions = computed(() => {
  const me = authStore.currentUser
  if (!me) return []
  return bookingsStore.getUpcomingSessions(me.username)
})

const studentPastSessions = computed(() => {
  const me = authStore.currentUser
  if (!me) return []
  return bookingsStore.getPastSessions(me.username)
})
/** Lectures the student went to and hasn't written about (one they missed isn't asked for) */
const notWritten = computed(() =>
  studentPastSessions.value.filter(
    ({ session, attendee }) =>
      session.status === 'completed' &&
      attendee.attendanceStatus !== 'absent' &&
      !attendee.studentFeedback
  )
)
// Older ones wait behind "show more": these can be listed alone
const pastFilter = ref<'all' | 'not-written'>('all')
const pastFilters = computed(() => [
  {
    value: 'all' as const,
    label: t('student.attendance.filterAll'),
    count: studentPastSessions.value.length
  },
  {
    value: 'not-written' as const,
    label: t('student.attendance.filterNotWritten'),
    count: notWritten.value.length
  }
])
// The last one written: back to all of them
watch(
  () => notWritten.value.length,
  (left) => {
    if (left === 0) pastFilter.value = 'all'
  }
)
const listedPast = computed(() =>
  pastFilter.value === 'not-written' ? notWritten.value : studentPastSessions.value
)
// Latest first; the upcoming ones are all shown, being what the student prepares for
const { shown: shownPast, showMore } = useShowMore(listedPast, [pastFilter], BOOKINGS_PER_STEP)

// ── A lecture the student came to, among their listening records ───────────────
// Without this they would type the same course, lecturer, time and reflection once more there

const canRecord = ({ session, attendee }: FeedbackItem) =>
  props.recordsReady &&
  session.status === 'completed' &&
  attendee.attendanceStatus === 'attended' &&
  coursesStore.courses.some((c) => c.id === session.courseId)

const isRecorded = (item: FeedbackItem) => recordsOf(item).length > 0

async function record(item: FeedbackItem) {
  const { session, attendee } = item
  const lecturer = `${session.lecturerName} ${tLecturerTitle(session.lecturerTitle)}`.trim()
  const details = { course: session.courseTitle, lecturer, time: tBookingTime(session) }
  const question = attendee.studentFeedback
    ? t('student.attendance.recordConfirm', details)
    : t('student.attendance.recordConfirmNoNotes', details)
  if (!(await confirm(question, { danger: false }))) return
  await once(async () => {
    const entry = { lecturer, listenedAt: listenedAt(item), notes: attendee.studentFeedback }
    const { studentUsername } = attendee
    // With the backend the server keeps it (utils/backendMode.ts)
    const result = usesBackend()
      ? await coursesStore.addListenSessionOnServer(studentUsername, session.courseId, entry)
      : coursesStore.addListenSession(studentUsername, session.courseId, entry)
    if (result.success) toast(t('student.attendance.recorded'))
    else toast(result.message, 'error')
  }, session.id)
}

// ── Display Helpers ───────────────────────────────────────────────────────────

function bookingStatusLabel(status: string): string {
  return t(`booking.status.${status}`) || status
}
</script>

<style scoped>
/* The bookings use the whole width: the page's second column would stay empty */
.bookings-body {
  grid-template-columns: minmax(0, 1fr);
}

/* [css-migration] moved from StudentDashboard.vue */
@media (max-width: 480px) {
  .sbc-prep-row {
    font-size: 0.8rem;
  }
}

.booking-section {
  margin-bottom: 1rem;
}

.booking-section-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--text-secondary);
  margin-bottom: 0.75rem;
  padding-bottom: 0.4rem;
  border-bottom: 1px solid rgba(99, 102, 241, 0.1);
}

.past-filters {
  margin-bottom: 0.75rem;
}

.student-booking-card.card-completed {
  border-color: rgba(16, 185, 129, 0.2);
}

.sbc-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.sbc-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.sbc-recorded {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.sbc-status-row {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}

.sbc-info {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.9rem;
}

.sbc-info-item {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.82rem;
}

.sbc-label {
  color: var(--text-secondary);
  font-size: 0.76rem;
}

.sbc-value {
  font-weight: 600;
  color: var(--text-primary);
}

/* Prep box */
.sbc-prep {
  background: rgba(99, 102, 241, 0.04);
  border: 1px dashed rgba(99, 102, 241, 0.18);
  border-radius: 8px;
  padding: 0.6rem 0.85rem;
}

.sbc-prep-title {
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--primary);
  margin-bottom: 0.4rem;
}

.sbc-prep-row {
  font-size: 0.8rem;
  color: var(--text-secondary);
  margin-bottom: 0.2rem;
}

/* Feedback boxes */
.sbc-teacher-feedback {
  font-size: 0.8rem;
  color: #2563eb;
  background: rgba(37, 99, 235, 0.05);
  border-radius: 6px;
  padding: 0.4rem 0.75rem;
  border-left: 3px solid rgba(37, 99, 235, 0.3);
}

.sbc-cancel-reason {
  margin-bottom: 0;
  font-size: 0.8rem;
  color: #b91c1c;
  background: rgba(239, 68, 68, 0.06);
  border-radius: 6px;
  padding: 0.4rem 0.75rem;
}

.sbc-my-feedback {
  font-size: 0.8rem;
  color: #047857;
  background: rgba(16, 185, 129, 0.05);
  border-radius: 6px;
  padding: 0.4rem 0.75rem;
  border-left: 3px solid rgba(16, 185, 129, 0.3);
}

.empty-booking-hint {
  text-align: center;
  color: var(--text-secondary);
  font-size: 0.85rem;
  padding: 2rem 0;
  font-style: italic;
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
@media (max-width: 480px) {
  /* Booking panel styles */
  :where(body:has(.student-dashboard)) .student-bookings-panel {
    padding: 0.75rem !important;
  }
}

:where(body:has(.student-dashboard)) .student-bookings-panel {
  padding: 1.5rem;
}

:where(body:has(.student-dashboard)) .student-booking-card {
  padding: 1rem 1.25rem;
  border-radius: 12px;
  background: white;
  border: 1px solid rgba(99, 102, 241, 0.1);
  transition: box-shadow 0.2s;
}

:where(body:has(.student-dashboard)) .student-booking-card:hover {
  box-shadow: 0 4px 16px rgba(99, 102, 241, 0.1);
}
</style>
