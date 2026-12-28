<template>
  <Teleport to="body">
    <div v-if="modelValue" class="modal-overlay" @click.self="close()">
      <div
        v-dialog="() => close()"
        class="glass-panel modal-card booking-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-create-title"
      >
        <h3 id="booking-create-title" aria-level="2">
          {{ $t('teacher.booking.createModalTitle') }}
        </h3>
        <div class="form-grid mt-4">
          <div class="form-group">
            <label for="booking-course-select" class="form-label">{{
              $t('teacher.booking.fieldCourse')
            }}</label>
            <select
              id="booking-course-select"
              v-model="form.courseId"
              class="form-input"
              @change="onCourseChange"
            >
              <option value="">{{ $t('teacher.booking.selectCourse') }}</option>
              <option v-for="c in coursesStore.courses" :key="c.id" :value="c.id">
                {{ c.title }}
              </option>
            </select>
          </div>
          <div class="form-group">
            <label for="booking-lecturer-select" class="form-label">{{
              $t('teacher.booking.fieldLecturer')
            }}</label>
            <select id="booking-lecturer-select" v-model="form.lecturerId" class="form-input">
              <option value="">{{ $t('teacher.booking.selectLecturer') }}</option>
              <option v-for="l in availableLecturers" :key="l.id" :value="l.id">
                {{ tLecturerTitle(l.title) }} {{ l.name }}
              </option>
            </select>
          </div>
          <div class="form-group">
            <label for="booking-time" class="form-label">{{
              $t('teacher.booking.fieldTime')
            }}</label>
            <input
              id="booking-time"
              v-model="form.proposedAt"
              type="datetime-local"
              :min="nowLocal()"
              class="form-input"
            />
          </div>
          <div class="form-group">
            <label for="booking-duration" class="form-label">{{
              $t('teacher.booking.fieldDuration')
            }}</label>
            <select id="booking-duration" v-model="form.durationMinutes" class="form-input">
              <option v-for="n in [60, 90, 120]" :key="n" :value="n">
                {{ $t('teacher.booking.minutes', { n }) }}
              </option>
            </select>
          </div>
        </div>

        <div class="form-group mt-3" role="group" aria-labelledby="booking-students-title">
          <span id="booking-students-title" class="form-label">{{
            $t('teacher.booking.fieldStudents')
          }}</span>
          <BookingStudentPicker v-model="form.studentUsernames" :students="myStudentsList" />
        </div>

        <div class="form-group mt-3" role="group" aria-labelledby="booking-prep-title">
          <span id="booking-prep-title" class="form-label">{{
            $t('teacher.booking.fieldPrep')
          }}</span>
          <div class="mb-2">
            <div v-for="(_, i) in form.prep.scriptures" :key="i" class="flex gap-2 mb-1">
              <input
                v-model="form.prep.scriptures[i]"
                :maxlength="MAX_LENGTH.scripture"
                class="form-input flex-1"
                :aria-label="$t('teacher.booking.prepScriptureN', { n: i + 1 })"
                :placeholder="$t('common.scripturePlaceholder')"
              />
              <button class="btn btn-sm btn-danger" @click="form.prep.scriptures.splice(i, 1)">
                <AppIcon name="close" />
              </button>
            </div>
            <button
              id="btn-add-scripture"
              class="btn btn-sm btn-outline mt-1"
              @click="form.prep.scriptures.push('')"
            >
              {{ $t('teacher.booking.addScripture') }}
            </button>
          </div>
          <textarea
            id="booking-prep-notes"
            v-model="form.prep.readingNotes"
            :maxlength="MAX_LENGTH.readingNotes"
            class="form-input"
            rows="2"
            :aria-label="$t('teacher.booking.prepNotesLabel')"
            :placeholder="$t('teacher.booking.prepReadingPlaceholder')"
            aria-describedby="booking-prep-notes-count"
          ></textarea>
          <CharCount
            id="booking-prep-notes-count"
            :length="(form.prep.readingNotes ?? '').length"
            :max="MAX_LENGTH.readingNotes"
          />
          <input
            id="booking-prep-materials"
            v-model="form.prep.materials"
            :maxlength="MAX_LENGTH.materials"
            class="form-input mt-2"
            :aria-label="$t('teacher.booking.prepMaterialsLabel')"
            :placeholder="$t('teacher.booking.prepMaterialsPlaceholder')"
          />
        </div>

        <p v-if="submitError" class="alert-box error mt-3" role="alert">{{ submitError }}</p>
        <div class="modal-footer mt-4">
          <button class="btn btn-outline" @click="close()">
            {{ $t('common.cancel') }}
          </button>
          <BusyButton
            id="btn-submit-booking"
            :busy="isBusy()"
            class="btn btn-primary"
            @click="submit"
          >
            {{ $t('teacher.booking.createSubmit') }}
          </BusyButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import BusyButton from '@/components/shared/BusyButton.vue'
import { useBusy } from '@/composables/useBusy'
import AppIcon from '@/components/shared/AppIcon.vue'
import { usesBackend } from '@/utils/backendMode'
import { MAX_LENGTH } from '@/utils/limits'
import { nowLocal } from '@/utils/bookingRules'
import BookingStudentPicker from '@/components/teacher/BookingStudentPicker.vue'
import CharCount from '@/components/shared/CharCount.vue'
/**
 * 建立預約：選課程、講師、時間、學員與預習內容。只列出教師看得到的學員
 * 與同教會、可教這門課的講師。
 */
import { vDialog } from '@/directives/dialog'
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { useToast } from '@/composables/useToast'
import { useVisibleAttendees } from '@/composables/useVisibleAttendees'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBookingsStore } from '@/stores/bookings'
import { visibleStudents } from '@/utils/scope'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [open: boolean]; created: [sessionId: string] }>()

const { t } = useI18n()
const { tLecturerTitle } = useI18nHelper()
const { toast } = useToast()
const { viewer } = useVisibleAttendees()
const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const bookingsStore = useBookingsStore()

const myChurch = computed(() => authStore.currentUser?.church || '')

const emptyForm = () => ({
  courseId: '',
  lecturerId: '',
  proposedAt: '',
  durationMinutes: 90,
  studentUsernames: [] as string[],
  prep: { scriptures: [] as string[], readingNotes: '', materials: '' }
})
const form = ref(emptyForm())
/** Why the booking couldn't be made (e.g. a time already past); the form stays as typed */
const submitError = ref('')

// A fresh form each time it opens
watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      form.value = emptyForm()
      submitError.value = ''
    }
  }
)

/** Everyone the teacher may book for; those in their own care, the likely ones, first */
const myStudentsList = computed(() => {
  if (!viewer.value)
    return [] as Array<{ username: string; displayName?: string; realName?: string }>
  const { username: me } = viewer.value
  const mine = (student: string) => coursesStore.getStudentCaretaker(student, 'teacher') === me
  return visibleStudents(viewer.value, authStore.usersDb)
    .map((username) => ({ username, ...authStore.usersDb[username] }))
    .sort((a, b) => Number(mine(b.username)) - Number(mine(a.username)))
})

/** Lecturers of this church, and of the chosen course once one is chosen */
const availableLecturers = computed(() => {
  const courseId = form.value.courseId
  return coursesStore.lecturers.filter(
    (l) => l.church === myChurch.value && (!courseId || l.courseIds.includes(courseId))
  )
})

function onCourseChange() {
  form.value.lecturerId = ''
}

function close() {
  emit('update:modelValue', false)
}

const { isBusy, once } = useBusy()
const submit = () => once(propose)

async function propose() {
  const f = form.value
  if (!f.courseId || !f.lecturerId || !f.proposedAt) {
    toast(t('teacher.booking.toastSelectCourse'), 'warning')
    return
  }
  if (f.studentUsernames.length === 0) {
    toast(t('teacher.booking.toastSelectStudents'), 'warning')
    return
  }
  const course = coursesStore.courses.find((c) => c.id === f.courseId)
  const lecturer = coursesStore.lecturers.find((l) => l.id === f.lecturerId)
  if (!course || !lecturer) return

  const cleanScriptures = f.prep.scriptures.filter((s) => s.trim() !== '')
  const booking = {
    courseId: f.courseId,
    courseTitle: course.title,
    lecturerId: f.lecturerId,
    lecturerName: lecturer.name,
    lecturerTitle: lecturer.title,
    teacherUsername: authStore.currentUser!.username,
    proposedAt: f.proposedAt,
    durationMinutes: f.durationMinutes,
    prep: { ...f.prep, scriptures: cleanScriptures },
    studentUsernames: f.studentUsernames,
    church: myChurch.value
  }
  // With the backend the server keeps it (utils/backendMode.ts)
  const result = usesBackend()
    ? await bookingsStore.proposeSessionOnServer(booking)
    : bookingsStore.proposeSession(booking)
  submitError.value = result.success ? '' : result.message
  if (!result.success) return
  close()
  if (result.session) emit('created', result.session.id)
  toast(t('teacher.booking.toastCreated'))
}
</script>

<style>
/* Global, as it was in the booking panel (see the note there); only while that page is shown */
:where(body:has(.teacher-dashboard)) .booking-modal-card {
  max-width: 640px;
  width: 92%;
  max-height: 90vh;
  overflow-y: auto;
  padding: 2rem;
}

:where(body:has(.teacher-dashboard)) .attendee-check-item input[type='checkbox'] {
  accent-color: var(--primary);
  width: 15px;
  height: 15px;
}
</style>
