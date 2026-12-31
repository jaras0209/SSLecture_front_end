<template>
  <div class="dashboard-body bookings-body no-print">
    <section ref="panel" class="glass-panel bookings-panel">
      <div class="panel-header-row">
        <h3 aria-level="2" class="section-title">
          <AppIcon name="calendar" /> {{ $t('teacher.booking.title') }}
        </h3>
        <button id="btn-create-booking" class="btn btn-primary" @click="openCreateBooking">
          <AppIcon name="plus" /> {{ $t('teacher.booking.createBtn') }}
        </button>
      </div>

      <!-- Status Filter Tabs -->
      <FilterButtons
        v-model="bookingFilter"
        class="booking-filters"
        :options="bookingFilters"
        :label="$t('teacher.churchBookings.filterLabel')"
      />

      <!-- Bookings whose time has come, listed first -->
      <div v-if="toRecordCount || unconfirmedCount" class="due-banner mt-4" role="status">
        <p v-if="toRecordCount">{{ $t('teacher.booking.dueToRecord', { n: toRecordCount }) }}</p>
        <p v-if="unconfirmedCount">
          {{ $t('teacher.booking.dueUnconfirmed', { n: unconfirmedCount }) }}
        </p>
      </div>

      <!-- Session List -->
      <div class="booking-list mt-4">
        <div
          v-for="session in shownSessions"
          :key="session.id"
          :data-session="session.id"
          :class="['booking-card glass-card', { 'booking-due': overdueFor(session, now) }]"
        >
          <div class="booking-card-header">
            <div class="booking-card-title">
              <span :class="['booking-status-badge', `status-${session.status}`]">
                {{ bookingStatusLabel(session.status) }}
              </span>
              <span v-if="overdueFor(session, now)" class="due-tag">
                {{ $t(`booking.overdue.${overdueFor(session, now)}`) }}
              </span>
              <span v-if="session.isGroupSession" class="booking-group-badge">{{
                $t('teacher.booking.groupSession')
              }}</span>
            </div>
            <div class="booking-card-actions">
              <button
                v-if="session.status === 'pending'"
                class="btn btn-sm btn-outline"
                @click="openConfirmBooking(session)"
              >
                {{ $t('teacher.booking.confirmTime') }}
              </button>
              <button
                v-if="session.status === 'confirmed'"
                class="btn btn-sm btn-primary"
                @click="openCompleteBooking(session)"
              >
                {{ $t('teacher.booking.markComplete') }}
              </button>
              <button
                v-if="session.status === 'pending' || session.status === 'confirmed'"
                class="btn btn-sm btn-danger"
                @click="cancelBooking(session)"
              >
                {{ $t('teacher.booking.cancelBtn') }}
              </button>
            </div>
          </div>

          <div class="booking-info-row mt-2">
            <div class="booking-info-item">
              <span class="info-label">{{ $t('teacher.booking.course') }}</span>
              <span class="info-value">{{ session.courseTitle }}</span>
            </div>
            <div class="booking-info-item">
              <span class="info-label">{{ $t('teacher.booking.lecturer') }}</span>
              <span class="info-value"
                >{{ tLecturerTitle(session.lecturerTitle) }} {{ session.lecturerName }}</span
              >
            </div>
            <div class="booking-info-item">
              <span class="info-label">{{ $t('teacher.booking.time') }}</span>
              <span class="info-value">{{ tBookingTime(session) }}</span>
            </div>
            <div v-if="session.durationMinutes" class="booking-info-item">
              <span class="info-label">{{ $t('teacher.booking.duration') }}</span>
              <span class="info-value">{{
                $t('teacher.booking.minutes', { n: session.durationMinutes })
              }}</span>
            </div>
          </div>

          <div class="booking-attendees mt-2">
            <span class="info-label">{{ $t('teacher.booking.attendees') }}</span>
            <span
              v-for="att in attendeesOf(session.id).shown"
              :key="att.id"
              :class="['att-chip', `att-${att.attendanceStatus}`]"
            >
              {{ authStore.displayNameOf(att.studentUsername) }}
              <span :title="attendanceLabel(att.attendanceStatus)"
                ><AppIcon
                  :name="att.attendanceStatus"
                  :label="attendanceLabel(att.attendanceStatus)"
              /></span>
            </span>
            <span v-if="attendeesOf(session.id).hidden > 0" class="hidden-attendees-note">
              {{ $t('gender.hiddenAttendees', { n: attendeesOf(session.id).hidden }) }}
            </span>
          </div>

          <div
            v-if="
              session.prep.scriptures.length || session.prep.readingNotes || session.prep.materials
            "
            class="booking-prep mt-2"
          >
            <div
              class="prep-header"
              style="cursor: pointer; display: flex; align-items: center; gap: 0.5rem"
              role="button"
              tabindex="0"
              :aria-expanded="expandedPreps.has(session.id)"
              @click="togglePrepExpand(session.id)"
              @keydown.enter.prevent="togglePrepExpand(session.id)"
              @keydown.space.prevent="togglePrepExpand(session.id)"
            >
              <span class="prep-toggle-label">{{ $t('teacher.booking.prepTitle') }}</span>
              <AppIcon :name="expandedPreps.has(session.id) ? 'chevron-up' : 'chevron-down'" />
            </div>
            <div v-if="expandedPreps.has(session.id)" class="prep-body mt-1">
              <div v-if="session.prep.scriptures.length" class="prep-section">
                <strong>{{ $t('teacher.booking.prepScriptures') }}</strong>
                <span v-for="(s, i) in session.prep.scriptures" :key="i" class="scripture-chip">{{
                  s
                }}</span>
              </div>
              <div v-if="session.prep.readingNotes" class="prep-section mt-1">
                <strong>{{ $t('teacher.booking.prepNotes') }}</strong><LinkedText
                  :text="session.prep.readingNotes"
                />
              </div>
              <div v-if="session.prep.materials" class="prep-section mt-1">
                <strong>{{ $t('teacher.booking.prepMaterials') }}</strong><LinkedText
                  :text="session.prep.materials"
                />
              </div>
            </div>
          </div>

          <div
            v-if="session.status === 'completed' && session.teacherSessionNotes"
            class="booking-completed-notes mt-2"
          >
            <strong>{{ $t('teacher.booking.sessionNotes') }}</strong>{{
              session.teacherSessionNotes
            }}
          </div>
          <!-- What the students wrote about it; many of them start folded -->
          <details
            v-if="session.status === 'completed' && reflectionsOf(session.id).length"
            class="booking-reflections mt-2"
            :open="reflectionsOf(session.id).length <= 3"
          >
            <summary>
              {{ $t('teacher.booking.reflections', { n: reflectionsOf(session.id).length }) }}
            </summary>
            <p v-for="att in reflectionsOf(session.id)" :key="att.id">
              <strong>{{ authStore.displayNameOf(att.studentUsername) }}</strong>{{
                att.studentFeedback
              }}
            </p>
          </details>
          <div
            v-if="session.status === 'cancelled' && session.cancelReason"
            class="booking-cancel-reason mt-2"
          >
            <strong>{{ $t('teacher.booking.cancelReason') }}</strong>{{ session.cancelReason }}
          </div>
        </div>

        <div v-if="filteredBookingSessions.length === 0" class="text-center text-muted py-8">
          {{
            bookingFilter === 'all'
              ? $t('teacher.booking.emptyAll')
              : $t('teacher.booking.emptyFiltered')
          }}
        </div>
        <ShowMore
          :shown="shownSessions.length"
          :total="filteredBookingSessions.length"
          :step="BOOKINGS_PER_STEP"
          @more="showMore"
        />
      </div>
    </section>

    <TeacherBookingCreateModal v-model="showCreateBookingModal" @created="showBooking" />

    <!-- ─── Modal: Confirm Time ─── -->
    <Teleport to="body">
      <div
        v-if="showConfirmBookingModal"
        class="modal-overlay"
        @click.self="showConfirmBookingModal = false"
      >
        <div
          v-dialog="() => (showConfirmBookingModal = false)"
          class="glass-panel modal-card"
          style="max-width: 420px; width: 90%; padding: 1.5rem"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-confirm-title"
        >
          <h3 id="booking-confirm-title" aria-level="2">
            {{ $t('teacher.booking.confirmModalTitle') }}
          </h3>
          <p class="text-muted mt-2 text-sm">{{ $t('teacher.booking.confirmModalDesc') }}</p>
          <div class="form-group mt-3">
            <label for="confirm-time-input" class="form-label">{{
              $t('teacher.booking.confirmTimeLabel')
            }}</label>
            <input
              id="confirm-time-input"
              v-model="confirmForm.confirmedAt"
              type="datetime-local"
              :min="earliestConfirm"
              class="form-input"
              aria-describedby="confirm-time-hint"
            />
            <p id="confirm-time-hint" class="text-sm text-muted mt-2" aria-live="polite">
              {{
                $t(
                  confirmsPast
                    ? 'teacher.booking.confirmPastHint'
                    : 'teacher.booking.confirmHeldHint'
                )
              }}
            </p>
          </div>
          <p v-if="confirmError" class="alert-box error mt-3" role="alert">{{ confirmError }}</p>
          <div class="modal-footer mt-4">
            <button class="btn btn-outline" @click="showConfirmBookingModal = false">
              {{ $t('common.cancel') }}
            </button>
            <BusyButton
              id="btn-submit-confirm"
              :busy="isBusy('confirm')"
              class="btn btn-primary"
              @click="submitConfirmBooking"
            >
              {{ $t('teacher.booking.confirmSubmit') }}
            </BusyButton>
          </div>
        </div>
      </div>
    </Teleport>

    <TeacherBookingCompleteModal v-model="showCompleteModal" :session="completingSession" />

    <!-- ─── Modal: Cancel Booking ─── -->
    <Teleport to="body">
      <div v-if="showCancelModal" class="modal-overlay" @click.self="showCancelModal = false">
        <div
          v-dialog="() => (showCancelModal = false)"
          class="glass-panel modal-card"
          style="max-width: 440px"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-cancel-title"
        >
          <h3 id="booking-cancel-title" aria-level="2" style="margin-bottom: 0.5rem">
            {{ $t('teacher.booking.cancelModalTitle') }}
          </h3>
          <p
            v-if="cancelTargetSession"
            style="font-size: 0.875rem; color: var(--text-secondary); margin-bottom: 1.25rem"
          >
            {{ $t('teacher.booking.cancelConfirmMsg', { title: cancelTargetSession.courseTitle }) }}
          </p>
          <div class="form-group">
            <label for="booking-cancel-reason" class="form-label">{{
              $t('teacher.booking.cancelReasonLabel')
            }}</label>
            <textarea
              id="booking-cancel-reason"
              v-model="cancelReasonText"
              :maxlength="MAX_LENGTH.cancelReason"
              class="form-input"
              rows="3"
              :placeholder="$t('teacher.booking.cancelReasonPlaceholder')"
              style="resize: vertical"
              aria-describedby="booking-cancel-reason-count"
            ></textarea>
            <CharCount
              id="booking-cancel-reason-count"
              :length="(cancelReasonText ?? '').length"
              :max="MAX_LENGTH.cancelReason"
            />
          </div>
          <div class="modal-footer mt-4">
            <button class="btn btn-outline" @click="showCancelModal = false">
              {{ $t('teacher.booking.backBtn') }}
            </button>
            <BusyButton
              id="btn-confirm-cancel"
              :busy="isBusy('cancel')"
              :busy-text="$t('common.processing')"
              class="btn btn-danger"
              @click="confirmCancelBooking"
            >
              {{ $t('teacher.booking.confirmCancelBtn') }}
            </BusyButton>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import BusyButton from '@/components/shared/BusyButton.vue'
import { useBusy } from '@/composables/useBusy'
import AppIcon from '@/components/shared/AppIcon.vue'
import { usesBackend } from '@/utils/backendMode'
import { byWhatIsLeftToDo, earliestConfirmation, overdueFor } from '@/utils/bookingRules'
import FilterButtons from '@/components/shared/FilterButtons.vue'
import LinkedText from '@/components/shared/LinkedText.vue'
import ShowMore from '@/components/shared/ShowMore.vue'
import { BOOKINGS_PER_STEP, useShowMore } from '@/composables/useShowMore'
import { useNow } from '@/composables/useNow'
import { MAX_LENGTH } from '@/utils/limits'
import { scrollMotion } from '@/utils/motion'
import CharCount from '@/components/shared/CharCount.vue'
import { vDialog } from '@/directives/dialog'
import { ref, computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { useAuthStore } from '@/stores/auth'
import { useBookingsStore } from '@/stores/bookings'
import type { BookingSession, BookingStatus } from '@/stores/bookings'
import { useToast } from '@/composables/useToast'
import { useVisibleAttendees } from '@/composables/useVisibleAttendees'
import TeacherBookingCreateModal from '@/components/teacher/TeacherBookingCreateModal.vue'
import TeacherBookingCompleteModal from '@/components/teacher/TeacherBookingCompleteModal.vue'

const { toast } = useToast()
const { t } = useI18n()
const { tStatus, tBookingTime, tLecturerTitle } = useI18nHelper()

const authStore = useAuthStore()
const bookingsStore = useBookingsStore()

// ── Data ─────────────────────────────────────────────────────────────────────

const { attendeesOf } = useVisibleAttendees()

/** The reflections on a lecture, of the students this teacher may see */
const reflectionsOf = (sessionId: string) =>
  attendeesOf(sessionId).shown.filter((a) => a.studentFeedback.trim())

const now = useNow()

const myBookingSessions = computed(() => {
  const me = authStore.currentUser
  if (!me) return []
  return bookingsStore.getSessionsByTeacher(me.username).sort(byWhatIsLeftToDo(now.value))
})

/** How many bookings' time has come: attendance to record, or a time that was never agreed on */
const toRecordCount = computed(
  () => myBookingSessions.value.filter((s) => overdueFor(s, now.value) === 'toRecord').length
)
const unconfirmedCount = computed(
  () => myBookingSessions.value.filter((s) => overdueFor(s, now.value) === 'unconfirmed').length
)

// ── Filters ───────────────────────────────────────────────────────────────────

type Filter = 'all' | BookingStatus
const STATUSES: BookingStatus[] = ['pending', 'confirmed', 'completed', 'cancelled']
const bookingFilter = ref<Filter>('all')

const bookingFilters = computed(() => [
  {
    value: 'all' as Filter,
    label: t('teacher.booking.filterAll'),
    count: myBookingSessions.value.length
  },
  ...STATUSES.map((status) => ({
    value: status as Filter,
    label: t(`booking.status.${status}`),
    count: myBookingSessions.value.filter((s) => s.status === status).length
  }))
])

const filteredBookingSessions = computed<BookingSession[]>(() => {
  if (bookingFilter.value === 'all') return myBookingSessions.value
  return myBookingSessions.value.filter((s) => s.status === bookingFilter.value)
})
const {
  shown: shownSessions,
  showMore,
  showUpTo
} = useShowMore(filteredBookingSessions, [bookingFilter], BOOKINGS_PER_STEP)

// ── Create Modal ──────────────────────────────────────────────────────────────

const panel = ref<HTMLElement | null>(null)
const showCreateBookingModal = ref(false)

function openCreateBooking() {
  showCreateBookingModal.value = true
}

/** Bring a booking just made into view: it may be filtered out, or further down than is shown */
async function showBooking(sessionId: string) {
  bookingFilter.value = 'all'
  await nextTick() // the filter's change starts the list from the top again
  showUpTo(myBookingSessions.value.findIndex((s) => s.id === sessionId))
  await nextTick()
  panel.value
    ?.querySelector(`[data-session="${CSS.escape(sessionId)}"]`)
    ?.scrollIntoView?.({ behavior: scrollMotion(), block: 'center' })
}

// ── Confirm Modal ─────────────────────────────────────────────────────────────

const showConfirmBookingModal = ref(false)
const confirmingSessionId = ref('')
const confirmForm = ref({ confirmedAt: '' })
const confirmError = ref('')
const earliestConfirm = ref('')
/** The time entered has passed: the lecture was held, and is to be recorded next */
const confirmsPast = computed(() => {
  const time = confirmForm.value.confirmedAt.slice(0, 16)
  return time !== '' && time >= earliestConfirm.value && time <= now.value
})

function openConfirmBooking(session: BookingSession) {
  confirmingSessionId.value = session.id
  confirmForm.value.confirmedAt = session.proposedAt
  confirmError.value = ''
  earliestConfirm.value = earliestConfirmation(session)
  showConfirmBookingModal.value = true
}

const { isBusy, once } = useBusy()
const submitConfirmBooking = () => once(sendConfirmation, 'confirm')

async function sendConfirmation() {
  if (!confirmForm.value.confirmedAt) {
    toast(t('teacher.booking.toastEnterTime'), 'warning')
    return
  }
  // With the backend the server keeps it (utils/backendMode.ts)
  const result = usesBackend()
    ? await bookingsStore.confirmSessionOnServer(
        confirmingSessionId.value,
        confirmForm.value.confirmedAt
      )
    : bookingsStore.confirmSession(confirmingSessionId.value, confirmForm.value.confirmedAt)
  // e.g. a time before the booking was made: say so and let another time be chosen
  confirmError.value = result.success ? '' : result.message
  if (!result.success) return
  showConfirmBookingModal.value = false
  toast(t('teacher.booking.toastTimeConfirmed'))
}

// ── Complete Modal ────────────────────────────────────────────────────────────

const showCompleteModal = ref(false)
const completingSession = ref<BookingSession | null>(null)

function openCompleteBooking(session: BookingSession) {
  completingSession.value = session
  showCompleteModal.value = true
}

// ── Cancel Modal ──────────────────────────────────────────────────────────────

const showCancelModal = ref(false)
const cancelTargetSession = ref<BookingSession | null>(null)
const cancelReasonText = ref('')

function cancelBooking(session: BookingSession) {
  cancelTargetSession.value = session
  cancelReasonText.value = ''
  showCancelModal.value = true
}

const confirmCancelBooking = () => once(sendCancellation, 'cancel')

async function sendCancellation() {
  if (!cancelTargetSession.value) return
  const reason = cancelReasonText.value.trim()
  if (usesBackend()) {
    const result = await bookingsStore.cancelSessionOnServer(cancelTargetSession.value.id, reason)
    if (!result.success) {
      toast(result.message, 'error')
      return
    }
  } else {
    bookingsStore.updateSessionStatus(cancelTargetSession.value.id, 'cancelled', {
      cancelReason: reason
    })
  }
  showCancelModal.value = false
  cancelTargetSession.value = null
  toast(t('teacher.booking.toastCancelled'), 'info')
}

// ── Prep Expand ───────────────────────────────────────────────────────────────

const expandedPreps = ref<Set<string>>(new Set())
function togglePrepExpand(sessionId: string) {
  if (expandedPreps.value.has(sessionId)) {
    expandedPreps.value.delete(sessionId)
  } else {
    expandedPreps.value.add(sessionId)
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function bookingStatusLabel(status: string): string {
  return tStatus(status) || status
}

function attendanceLabel(status: string): string {
  const map: Record<string, string> = {
    invited: t('student.attendance.invited'),
    attended: t('student.attendance.attended'),
    absent: t('student.attendance.absent')
  }
  return map[status] || status
}

/** Expose pending count so parent can show badge */
defineExpose({
  pendingBookingsCount: computed(
    () => myBookingSessions.value.filter((s) => s.status === 'pending').length
  )
})
</script>

<style scoped>
/* The bookings use the whole width: the page's second column would stay empty */
.bookings-body {
  grid-template-columns: minmax(0, 1fr);
}

.booking-filters {
  margin-top: 0.75rem;
}

.hidden-attendees-note {
  font-size: 0.78rem;
  color: var(--text-muted);
  font-style: italic;
}
/* [css-migration] moved from TeacherDashboard.vue */
@media (max-width: 640px) {
  .booking-card-header {
    flex-direction: column;
    gap: 0.4rem;
    align-items: flex-start;
  }
}

.booking-card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 0.5rem;
}

/* Doubled to outweigh the card's own border below */
.booking-card.booking-due {
  border-color: rgba(245, 158, 11, 0.55);
}

.booking-card-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.booking-card-actions {
  display: flex;
  gap: 0.4rem;
}

/* Info row */
.booking-info-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.9rem;
}

.booking-info-item {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.83rem;
}

.info-label {
  color: var(--text-secondary);
  font-size: 0.78rem;
}

.info-value {
  font-weight: 600;
  color: var(--text-primary);
}

/* Attendee chips */
.booking-attendees {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.8rem;
}

/* Prep section */
.booking-prep {
  background: rgba(248, 250, 252, 0.9);
  border: 1px dashed rgba(99, 102, 241, 0.18);
  border-radius: 8px;
  padding: 0.5rem 0.75rem;
}

.prep-toggle-label {
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--primary);
}

.prep-section {
  font-size: 0.8rem;
  color: var(--text-secondary);
}

/* Completed / cancelled notes */
.booking-completed-notes {
  font-size: 0.8rem;
  color: #047857;
  background: rgba(16, 185, 129, 0.06);
  border-radius: 6px;
  padding: 0.4rem 0.75rem;
}

.booking-reflections {
  font-size: 0.8rem;
  color: var(--text-secondary);
  background: rgba(16, 185, 129, 0.05);
  border-left: 3px solid rgba(16, 185, 129, 0.3);
  border-radius: 6px;
  padding: 0.4rem 0.75rem;
}

.booking-reflections summary {
  cursor: pointer;
  font-weight: 700;
  color: #047857;
}

.booking-reflections p {
  margin: 0.3rem 0 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.booking-reflections strong {
  margin-right: 0.5rem;
  color: var(--text-primary);
}

.booking-cancel-reason {
  font-size: 0.8rem;
  color: #b91c1c;
  background: rgba(239, 68, 68, 0.06);
  border-radius: 6px;
  padding: 0.4rem 0.75rem;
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
/* [css-migration] moved from TeacherDashboard.vue */
:where(body:has(.teacher-dashboard)) .bookings-panel {
  padding: 1.5rem;
}

:where(body:has(.teacher-dashboard)) .booking-card {
  padding: 1rem 1.25rem;
  border-radius: 12px;
  background: white;
  border: 1px solid rgba(99, 102, 241, 0.1);
  transition: box-shadow 0.2s;
}

:where(body:has(.teacher-dashboard)) .booking-card:hover {
  box-shadow: 0 4px 20px rgba(99, 102, 241, 0.1);
}
</style>
