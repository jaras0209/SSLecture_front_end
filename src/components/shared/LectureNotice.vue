<template>
  <!-- On the first page of a student, and of a parent about their children -->
  <section
    v-if="cancelled.length || next.length"
    class="lecture-notice glass-panel"
    :aria-label="$t('lectureNotice.label')"
  >
    <ul>
      <li
        v-for="{ session, attendee } in cancelled"
        :key="attendee.id"
        class="lecture-notice-item is-cancelled"
        :data-session="session.id"
      >
        <div>
          <p class="lecture-notice-title">
            <AppIcon name="warning" />
            {{
              named
                ? $t('lectureNotice.cancelledOf', { name: nameOf(attendee) })
                : $t('lectureNotice.cancelled')
            }}
          </p>
          <p>
            {{ about(session) }}
            <span class="lecture-notice-time">{{ tBookingTime(session) }}</span>
          </p>
          <p v-if="session.cancelReason">
            {{ $t('teacher.drawer.bookings.cancelReason', { reason: session.cancelReason }) }}
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" @click="dismiss(attendee.id)">
          {{ $t('lectureNotice.dismiss') }}
        </button>
      </li>
      <li
        v-for="{ session, attendee } in next"
        :key="attendee.id"
        class="lecture-notice-item"
        :data-session="session.id"
      >
        <div>
          <p class="lecture-notice-title">
            <AppIcon name="calendar" />
            {{
              named
                ? $t('lectureNotice.nextOf', { name: nameOf(attendee), day: dayOf(session) })
                : $t('lectureNotice.next', { day: dayOf(session) })
            }}
          </p>
          <p>
            {{ about(session) }}
            <span class="lecture-notice-time">{{ tBookingTime(session) }}</span>
          </p>
          <p v-if="session.status === 'pending'">{{ $t('lectureNotice.pending') }}</p>
          <p v-if="!named && hasPrep(session)">{{ $t('lectureNotice.prep') }}</p>
        </div>
        <button
          v-if="!named"
          type="button"
          class="btn btn-secondary btn-sm"
          @click="emit('open-bookings')"
        >
          {{ $t('lectureNotice.open') }}
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
/**
 * Each student's next booked lecture, and those cancelled that they would otherwise still turn up
 * for: until the time has passed, or they say they have seen it.
 */
import { computed, ref } from 'vue'
import AppIcon from '@/components/shared/AppIcon.vue'
import { useAuthStore } from '@/stores/auth'
import { useBookingsStore, type BookingAttendee, type BookingSession } from '@/stores/bookings'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { useNow } from '@/composables/useNow'
import { bookingStart } from '@/utils/bookingRules'

const props = defineProps<{
  students: string[]
  /** Say whose lecture it is (a parent's page); without it "you" are the student */
  named?: boolean
}>()
const emit = defineEmits<{ 'open-bookings': [] }>()

const authStore = useAuthStore()
const bookingsStore = useBookingsStore()
const { tBookingTime, tDaysUntil, tLecturerTitle } = useI18nHelper()
const now = useNow()

/** Remembered on this device only: losing it just shows the notice again */
const storageKey = computed(
  () => `superstart_cancelled_seen:${authStore.currentUser?.username ?? ''}`
)

function readSeen(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey.value) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

const seen = ref(readSeen())

const isToCome = (session: BookingSession) => bookingStart(session).slice(0, 16) >= now.value

const cancelled = computed(() =>
  props.students
    .flatMap((student) => bookingsStore.getSessionsForStudent(student))
    .filter(
      ({ session, attendee }) =>
        session.status === 'cancelled' && isToCome(session) && !seen.value.includes(attendee.id)
    )
    .sort((a, b) => bookingStart(a.session).localeCompare(bookingStart(b.session)))
)

const next = computed(() =>
  props.students.flatMap((student) =>
    bookingsStore
      .getUpcomingSessions(student)
      .filter(({ session }) => isToCome(session))
      .slice(0, 1)
  )
)

function dismiss(attendeeId: string) {
  // Only those still among the bookings: the list doesn't grow for ever
  seen.value = [...seen.value.filter((id) => bookingsStore.attendeesDb[id]), attendeeId]
  try {
    localStorage.setItem(storageKey.value, JSON.stringify(seen.value))
  } catch {
    /* storage refused: it will just show again next time */
  }
}

const nameOf = (attendee: BookingAttendee) => authStore.displayNameOf(attendee.studentUsername)
const dayOf = (session: BookingSession) => tDaysUntil(bookingStart(session), now.value)
const about = (session: BookingSession) =>
  `${session.courseTitle} ／ ${tLecturerTitle(session.lecturerTitle)} ${session.lecturerName} ／`
const hasPrep = ({ prep }: BookingSession) =>
  prep.scriptures.length > 0 || !!prep.readingNotes || !!prep.materials
</script>

<style scoped>
.lecture-notice {
  /* Across both columns of the page */
  grid-column: 1 / -1;
  /* The pages give panels a padding on phones: here the coloured bars reach the edges */
  padding: 0 !important;
  overflow: hidden;
}

.lecture-notice ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.lecture-notice-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem 1rem;
  padding: 0.9rem 1.5rem;
  border-left: 4px solid var(--primary);
  line-height: 1.6;
  color: var(--text-secondary);
}

.lecture-notice-item.is-cancelled {
  border-left-color: #dc2626;
  background: #fef2f2;
}

.lecture-notice-item + .lecture-notice-item {
  border-top: 1px solid #e2e8f0;
}

.lecture-notice-item p {
  margin: 0;
  overflow-wrap: anywhere;
}

.lecture-notice-item .btn {
  flex-shrink: 0;
}

.lecture-notice-title {
  font-weight: 700;
  color: var(--text-primary);
}

/* On a phone the time goes to the next line as a whole */
.lecture-notice-time {
  display: inline-block;
}

.is-cancelled .lecture-notice-title {
  color: #b91c1c;
}

@media (max-width: 480px) {
  .lecture-notice-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.9rem 1rem;
  }
}
</style>
