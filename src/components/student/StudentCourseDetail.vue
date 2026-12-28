<template>
  <!-- Course Notes Form Section -->
  <section class="player-section">
    <div
      v-if="selectedCourse"
      ref="panel"
      class="glass-panel sticky-panel course-detail-panel"
      tabindex="-1"
      :aria-label="selectedCourse.title"
    >
      <!-- On a phone the list is above, far up: a way back to it -->
      <button
        id="btn-back-to-courses"
        type="button"
        class="btn btn-outline btn-sm back-to-courses"
        @click="backToCourses"
      >
        <AppIcon name="arrow-up" /> {{ $t('student.backToCourses') }}
      </button>
      <h3 aria-level="2" class="panel-header">
        <AppIcon name="edit" /> {{ $t('profile.student.recordsTitle') }}
      </h3>

      <!-- Course banner -->
      <div
        class="course-banner-card mt-4"
        :style="{
          background: selectedCourse.coverColor,
          padding: '1.5rem',
          borderRadius: 'var(--radius-md)',
          color: 'white',
          boxShadow: 'var(--shadow-sm)'
        }"
      >
        <h4
          aria-level="3"
          style="color: white; font-size: 1.2rem; margin-bottom: 0.25rem; font-weight: 700"
        >
          {{ selectedCourse.title }}
        </h4>
        <!-- Fully white: the cover colours are dark enough for white (mocks/courses.ts), not for
             white let through at 85% (4.2:1 on the blue cover) -->
        <p
          v-if="selectedCourse.description"
          style="color: white; font-size: 0.9rem; margin-bottom: 0"
        >
          {{ selectedCourse.description }}
        </p>
      </div>

      <!-- ── COMPLETED STATE ── -->
      <template v-if="currentRecord?.completed">
        <!-- Session history timeline -->
        <div class="session-history mt-4">
          <h4 aria-level="3" class="section-sub-title">
            <AppIcon name="records" /> {{ $t('profile.student.recordsTitle') }}（{{
              $t('student.course.sessionCount', { n: currentRecord?.sessions.length ?? 0 })
            }}）
          </h4>
          <div class="timeline">
            <div
              v-for="(session, idx) in [...(currentRecord?.sessions ?? [])].reverse()"
              :key="session.id"
              class="timeline-item"
            >
              <div class="timeline-dot" :class="idx === 0 ? 'dot-latest' : 'dot-past'"></div>
              <div class="timeline-content glass-panel-sm">
                <!-- View mode header -->
                <div class="timeline-header">
                  <span class="timeline-count">{{
                    $t('student.course.sessionNo', {
                      n: (currentRecord?.sessions.length ?? 0) - idx
                    })
                  }}</span>
                  <div class="timeline-actions">
                    <span class="timeline-date">{{
                      tDateTime(session.listenedAt || session.createdAt)
                    }}</span>
                    <button
                      v-if="editingSessionId !== session.id"
                      class="btn-edit-session"
                      :title="$t('student.course.editTitle')"
                      :aria-label="$t('student.course.editTitle')"
                      @click="startEditSession(session)"
                    >
                      <AppIcon name="edit" />
                    </button>
                    <button
                      v-if="editingSessionId !== session.id"
                      class="btn-edit-session btn-delete-session"
                      :title="$t('student.course.deleteTitle')"
                      :aria-label="$t('student.course.deleteTitle')"
                      @click="deleteSession(session)"
                    >
                      <AppIcon name="trash" />
                    </button>
                  </div>
                </div>

                <!-- View mode body -->
                <template v-if="editingSessionId !== session.id">
                  <p class="timeline-lecturer">
                    <AppIcon name="mic" />
                    {{ tLecturerLabel(session.lecturer) || $t('student.course.noLecturerFull') }}
                  </p>
                  <p v-if="session.notes" class="timeline-notes">{{ session.notes }}</p>
                  <p v-else class="timeline-notes text-muted">
                    <em>{{ $t('student.course.noNotes') }}</em>
                  </p>
                </template>

                <!-- Edit mode (inline) -->
                <template v-else>
                  <div class="edit-session-form mt-2">
                    <div class="form-group">
                      <label for="edit-session-lecturer" class="form-label form-label-sm">{{
                        $t('student.course.editLecturer')
                      }}</label>
                      <select
                        id="edit-session-lecturer"
                        v-model="editSessionDraft.lecturer"
                        class="form-input form-input-sm"
                      >
                        <option value="">{{ $t('student.course.selectLecturer') }}</option>
                        <!-- what was saved stays selectable, even if no longer listed -->
                        <option v-if="editDraftUnlisted" :value="editSessionDraft.lecturer">
                          {{ tLecturerLabel(editSessionDraft.lecturer) }}
                        </option>
                        <option v-for="opt in lecturerOptions" :key="opt.value" :value="opt.value">
                          {{ opt.label }}
                        </option>
                      </select>
                    </div>
                    <div class="form-group">
                      <label for="edit-session-time" class="form-label form-label-sm"
                        >{{ $t('student.course.listenedTime') }}：</label
                      >
                      <input
                        id="edit-session-time"
                        v-model="editSessionDraft.listenedAt"
                        type="datetime-local"
                        :max="latestListenTime()"
                        required
                        class="form-input form-input-sm datetime-input"
                      />
                    </div>
                    <div class="form-group">
                      <label for="edit-session-notes" class="form-label form-label-sm"
                        >{{ $t('student.course.notes') }}：</label
                      >
                      <textarea
                        id="edit-session-notes"
                        v-model="editSessionDraft.notes"
                        :maxlength="MAX_LENGTH.sessionNotes"
                        class="form-input form-input-sm text-area"
                        rows="3"
                        :placeholder="$t('student.course.notesPlaceholder')"
                        aria-describedby="edit-session-notes-count"
                      ></textarea>
                      <CharCount
                        id="edit-session-notes-count"
                        :length="(editSessionDraft.notes ?? '').length"
                        :max="MAX_LENGTH.sessionNotes"
                      />
                    </div>
                    <p v-if="editError" class="alert-box error mb-2" role="alert">
                      {{ editError }}
                    </p>
                    <div class="edit-session-actions">
                      <BusyButton
                        :busy="isBusy('edit')"
                        class="btn btn-primary btn-xs"
                        @click="saveEditSession(session.id)"
                      >
                        {{ $t('student.course.save') }}
                      </BusyButton>
                      <button class="btn btn-ghost btn-xs" @click="cancelEditSession">
                        {{ $t('student.course.cancel') }}
                      </button>
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>

        <!-- Replies from the student's caretakers on these notes -->
        <div v-if="feedback.length" class="course-feedback mt-4">
          <h4 aria-level="3" class="section-sub-title">
            <AppIcon name="reply" /> {{ $t('student.course.feedbackTitle') }}
          </h4>
          <ul class="course-feedback-list">
            <li v-for="fb in feedback" :key="fb.id" class="course-feedback-item glass-panel-sm">
              <span class="course-feedback-meta"
                >{{ fb.authorName || authStore.displayNameOf(fb.author) }} ·
                {{ tDateTime(fb.createdAt) }}</span
              >
              <span v-if="fb.createdAt > repliesSeenBefore" class="course-feedback-new">{{
                $t('student.course.newReply')
              }}</span>
              <p class="course-feedback-text">{{ fb.message }}</p>
            </li>
          </ul>
        </div>

        <!-- Collapsible review panel -->
        <div class="review-section mt-4">
          <button class="btn-review-toggle" @click="showReviewPanel = !showReviewPanel">
            <AppIcon :name="showReviewPanel ? 'chevron-up' : 'plus'" />
            {{ showReviewPanel ? $t('student.course.cancel') : $t('student.course.recordSession') }}
          </button>

          <transition name="review-slide">
            <div v-if="showReviewPanel" class="review-form mt-3">
              <p v-if="draftRestored" class="draft-note" role="status">
                {{ $t('student.course.draftRestored') }}
                <button type="button" class="draft-discard" @click="discardEntry">
                  {{ $t('student.course.draftDiscard') }}
                </button>
              </p>

              <div class="form-group">
                <label class="form-label" for="review-lecturer-select">{{
                  $t('student.course.editLecturer')
                }}</label>
                <select id="review-lecturer-select" v-model="selectedLecturer" class="form-input">
                  <option value="">{{ $t('student.course.selectLecturer') }}</option>
                  <option v-for="opt in lecturerOptions" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </option>
                </select>
              </div>

              <div class="form-group">
                <label class="form-label" for="review-listened-time"
                  >{{ $t('student.course.listenedTime') }}：</label
                >
                <input
                  id="review-listened-time"
                  v-model="listenedAt"
                  type="datetime-local"
                  :max="latestListenTime()"
                  required
                  class="form-input datetime-input"
                />
              </div>

              <div class="form-group">
                <label class="form-label" for="review-notes-input"
                  >{{ $t('student.course.notes') }}：</label
                >
                <textarea
                  id="review-notes-input"
                  v-model="notesText"
                  :maxlength="MAX_LENGTH.sessionNotes"
                  class="form-input text-area"
                  :placeholder="$t('student.course.notesPlaceholder')"
                  rows="4"
                  aria-describedby="review-notes-input-count"
                ></textarea>
                <CharCount
                  id="review-notes-input-count"
                  :length="(notesText ?? '').length"
                  :max="MAX_LENGTH.sessionNotes"
                />
              </div>

              <p v-if="listenError" class="alert-box error mt-3" role="alert">{{ listenError }}</p>
              <div class="save-row mt-3">
                <BusyButton
                  :busy="isBusy('entry')"
                  class="btn btn-secondary btn-sm"
                  @click="saveNoteAndProgress"
                >
                  {{ $t('student.course.save') }}
                </BusyButton>
              </div>
            </div>
          </transition>
        </div>
      </template>

      <!-- ── FIRST TIME STATE ── -->
      <template v-else>
        <div class="notes-container mt-4">
          <p v-if="draftRestored" class="draft-note" role="status">
            {{ $t('student.course.draftRestored') }}
            <button type="button" class="draft-discard" @click="discardEntry">
              {{ $t('student.course.draftDiscard') }}
            </button>
          </p>

          <div class="form-group">
            <label class="form-label" for="lecturer-select">{{
              $t('student.course.editLecturer')
            }}</label>
            <select id="lecturer-select" v-model="selectedLecturer" class="form-input">
              <option value="">{{ $t('student.course.selectLecturer') }}</option>
              <option v-for="opt in lecturerOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="listened-time-input"
              >{{ $t('student.course.listenedTime') }}：</label
            >
            <input
              id="listened-time-input"
              v-model="listenedAt"
              type="datetime-local"
              :max="latestListenTime()"
              required
              class="form-input datetime-input"
            />
          </div>

          <label class="form-label" for="notes-input">{{ $t('student.course.notes') }}</label>
          <textarea
            id="notes-input"
            v-model="notesText"
            :maxlength="MAX_LENGTH.sessionNotes"
            class="form-input text-area"
            :placeholder="$t('student.course.notesPlaceholder')"
            rows="5"
            aria-describedby="notes-input-count"
          ></textarea>
          <CharCount
            id="notes-input-count"
            :length="(notesText ?? '').length"
            :max="MAX_LENGTH.sessionNotes"
          />

          <p v-if="listenError" class="alert-box error mt-3" role="alert">{{ listenError }}</p>
          <div class="save-row mt-4">
            <BusyButton
              :busy="isBusy('entry')"
              class="btn btn-secondary btn-sm"
              @click="saveNoteAndProgress"
            >
              {{ $t('student.course.recordSession') }}
            </BusyButton>
          </div>
        </div>
      </template>
    </div>

    <div v-else class="glass-panel sticky-panel empty-player-state text-center">
      <div class="icon-hero"><AppIcon name="book" /></div>
      <h4 aria-level="3">{{ $t('student.course.pickCourse') }}</h4>
      <p class="desc">{{ $t('profile.student.courseTitle') }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import BusyButton from '@/components/shared/BusyButton.vue'
import { useBusy } from '@/composables/useBusy'
import { MAX_LENGTH } from '@/utils/limits'
import { latestListenTime } from '@/utils/recordRules'
import CharCount from '@/components/shared/CharCount.vue'
import { ref, computed, reactive, watch, nextTick } from 'vue'
import { revealIfOffscreen, scrollMotion } from '@/utils/motion'
import { useI18n } from 'vue-i18n'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { useToast } from '@/composables/useToast'
import { usesBackend } from '@/utils/backendMode'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import type { Course, ListenSession } from '@/stores/courses'
import { noteDraftsOf, saveEditDraft, saveEntryDraft } from '@/utils/noteDrafts'
import { toLocalDateTimeInput } from '@/utils/datetime'
import { DEFAULT_CHURCH } from '@/types/auth'

// ── Props ─────────────────────────────────────────────────────────────────────

const props = defineProps<{
  selectedCourse: Course | null
}>()

// ── Stores ────────────────────────────────────────────────────────────────────

const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const { t } = useI18n()
const { toast, confirm } = useToast()
const { tDateTime, tLecturerTitle, tLecturerLabel } = useI18nHelper()

// ── Form State ────────────────────────────────────────────────────────────────

const selectedLecturer = ref('')
const notesText = ref('')
const listenedAt = ref(toLocalDateTimeInput())
/** Why the last attempt to record / edit a session wasn't saved */
const listenError = ref('')
const editError = ref('')
const showReviewPanel = ref(false)

// Inline edit state
const editingSessionId = ref<string | null>(null)
const editSessionDraft = reactive({ lecturer: '', listenedAt: '', notes: '' })

// ── Computed ──────────────────────────────────────────────────────────────────

const currentRecord = computed(() => {
  if (!props.selectedCourse) return null
  const username = authStore.currentUser?.username || ''
  return coursesStore.getStudentProgress(username, props.selectedCourse.id)
})

// ── What was typed but not sent yet (utils/noteDrafts.ts) ─────────────────────

const { isBusy, once } = useBusy()

const username = computed(() => authStore.currentUser?.username ?? '')
const courseId = computed(() => props.selectedCourse?.id ?? '')
/** Whether the page still shows what it showed when something was sent */
const stillOn = (user: string, course: string) =>
  username.value === user && courseId.value === course

/** The new-record form was filled from a draft: say so, it looks as if it had been sent */
const draftRestored = ref(false)

function clearEntry() {
  selectedLecturer.value = ''
  notesText.value = ''
  listenedAt.value = toLocalDateTimeInput()
  draftRestored.value = false
}

function discardEntry() {
  clearEntry()
  listenError.value = ''
}

// Another course (or student): start afresh, or from what was left unsent there
watch(
  [username, courseId],
  ([user, course]) => {
    clearEntry()
    showReviewPanel.value = false
    editingSessionId.value = null
    listenError.value = ''
    editError.value = ''
    if (!user || !course) return
    const { entry, edits = {} } = noteDraftsOf(user, course)
    if (entry) {
      selectedLecturer.value = entry.lecturer
      notesText.value = entry.notes
      listenedAt.value = entry.listenedAt
      showReviewPanel.value = true
      draftRestored.value = true
    }
    const edited = currentRecord.value?.sessions.find((s) => edits[s.id])
    if (edited) startEditSession(edited)
  },
  { immediate: true }
)

watch([selectedLecturer, listenedAt, notesText], ([lecturer, time, notes]) => {
  if (!courseId.value) return
  // the time alone is filled in by itself
  const typed = lecturer || notes.trim()
  saveEntryDraft(
    username.value,
    courseId.value,
    typed ? { lecturer, listenedAt: time, notes } : null
  )
})

watch(editSessionDraft, (draft) => {
  const session = currentRecord.value?.sessions.find((s) => s.id === editingSessionId.value)
  if (!session) return
  const changed =
    draft.lecturer !== session.lecturer ||
    draft.listenedAt !== session.listenedAt ||
    draft.notes !== session.notes
  saveEditDraft(username.value, courseId.value, session.id, changed ? { ...draft } : null)
})

/**
 * Replies newer than this were new when the course was opened; they keep their "new" mark
 * while the course stays open even though they now count as seen.
 */
const repliesSeenBefore = ref('')

/** Caretakers' replies to my notes on this course, newest first */
const feedback = computed(() => {
  if (!props.selectedCourse) return []
  const username = authStore.currentUser?.username || ''
  return [...coursesStore.getFeedback(username, props.selectedCourse.id)].reverse()
})

/** Opening a course (or a reply arriving while it is open) counts as seeing its replies */
watch(
  () => [props.selectedCourse?.id, feedback.value.length] as const,
  ([courseId], previous) => {
    const username = authStore.currentUser?.username
    if (!courseId || !username) return
    if (courseId !== previous?.[0]) {
      repliesSeenBefore.value = coursesStore.feedbackSeenAt(username, courseId)
    }
    // With the backend the server keeps the mark too
    if (usesBackend()) void coursesStore.markFeedbackSeenOnServer(username, courseId)
    else coursesStore.markFeedbackSeen(username, courseId)
  },
  { immediate: true }
)

const availableLecturers = computed(() => {
  if (!props.selectedCourse) return []
  const courseId = props.selectedCourse.id
  const church = authStore.currentUser?.church || DEFAULT_CHURCH
  const churchLecturers = coursesStore.getLecturersByChurch(church)
  const list = churchLecturers.filter((l) => l.courseIds.includes(courseId))
  return list.length > 0 ? list : churchLecturers
})

/**
 * The lecturer choices. A session stores the lecturer as text ("name title", the title in the
 * language it was recorded in), which the teacher's views show as written.
 */
const lecturerOptions = computed(() =>
  availableLecturers.value.map((l) => {
    const title = tLecturerTitle(l.title)
    return { value: `${l.name} ${title}`, label: `${l.name} (${title})` }
  })
)

/** The session being edited names a lecturer that isn't among the choices (e.g. recorded in the other language) */
const editDraftUnlisted = computed(
  () =>
    !!editSessionDraft.lecturer &&
    !lecturerOptions.value.some((o) => o.value === editSessionDraft.lecturer)
)

// ── Actions ───────────────────────────────────────────────────────────────────

const saveNoteAndProgress = () => once(recordListen, 'entry')

async function recordListen() {
  if (!props.selectedCourse || !authStore.currentUser) return

  const entry = {
    lecturer: selectedLecturer.value,
    listenedAt: listenedAt.value,
    notes: notesText.value
  }
  const username = authStore.currentUser.username
  const courseId = props.selectedCourse.id
  // With the backend the server keeps it (utils/backendMode.ts)
  const result = usesBackend()
    ? await coursesStore.addListenSessionOnServer(username, courseId, entry)
    : coursesStore.addListenSession(username, courseId, entry)
  // Not saved (no lecturer, no time, or a time in the future): say why, keep what was typed
  const here = stillOn(username, courseId)
  if (!result.success) {
    if (here) listenError.value = result.message
    else toast(result.message, 'error')
    return
  }
  saveEntryDraft(username, courseId, null)
  // Another course was opened meanwhile: leave what is typed there alone
  if (here) {
    listenError.value = ''
    clearEntry()
    showReviewPanel.value = false
  }
  // the form disappears as the record is added, so say so where it stays visible
  toast(t('student.course.recorded'))
}

function startEditSession(session: ListenSession) {
  editError.value = ''
  editingSessionId.value = session.id
  const from = noteDraftsOf(username.value, courseId.value).edits?.[session.id] ?? session
  editSessionDraft.lecturer = from.lecturer
  editSessionDraft.listenedAt = from.listenedAt
  editSessionDraft.notes = from.notes
}

const saveEditSession = (sessionId: string) => once(() => updateSession(sessionId), 'edit')

async function updateSession(sessionId: string) {
  if (!props.selectedCourse || !authStore.currentUser) return
  const patch = {
    lecturer: editSessionDraft.lecturer,
    listenedAt: editSessionDraft.listenedAt,
    notes: editSessionDraft.notes
  }
  const username = authStore.currentUser.username
  const courseId = props.selectedCourse.id
  const result = usesBackend()
    ? await coursesStore.updateListenSessionOnServer(username, courseId, sessionId, patch)
    : coursesStore.updateListenSession(username, courseId, sessionId, patch)
  if (result.success) saveEditDraft(username, courseId, sessionId, null)
  if (!stillOn(username, courseId) || editingSessionId.value !== sessionId) {
    if (!result.success) toast(result.message, 'error')
    return
  }
  editError.value = result.success ? '' : result.message
  if (result.success) editingSessionId.value = null
}

function cancelEditSession() {
  if (editingSessionId.value) {
    saveEditDraft(username.value, courseId.value, editingSessionId.value, null)
  }
  editingSessionId.value = null
  editError.value = ''
}

/** Recorded by mistake (e.g. on the wrong course): ask first, it can't be undone */
async function deleteSession(session: ListenSession) {
  if (!props.selectedCourse || !authStore.currentUser) return
  const { id: courseId, title } = props.selectedCourse
  const username = authStore.currentUser.username
  const only = currentRecord.value?.sessions.length === 1
  const ok = await confirm(
    t(only ? 'student.course.deleteLastConfirm' : 'student.course.deleteConfirm', {
      course: title,
      time: tDateTime(session.listenedAt || session.createdAt)
    })
  )
  if (!ok) return
  const result = usesBackend()
    ? await coursesStore.deleteListenSessionOnServer(username, courseId, session.id)
    : coursesStore.deleteListenSession(username, courseId, session.id)
  if (!result.success) return toast(result.message, 'error')
  saveEditDraft(username, courseId, session.id, null)
  toast(t('student.course.deleted'))
  // Its button is gone: keep the keyboard in the panel
  await nextTick()
  panel.value?.focus({ preventScroll: true })
}

// ── Showing the chosen course (on a phone it is below the whole list) ─────────
const panel = ref<HTMLElement | null>(null)

watch(
  () => props.selectedCourse?.id,
  async (id) => {
    if (!id) return
    await nextTick()
    revealIfOffscreen(panel.value)
  }
)

/** Back to the chosen course's card in the list */
function backToCourses() {
  const id = props.selectedCourse?.id
  const card = id ? document.querySelector<HTMLElement>(`[data-course-id="${id}"]`) : null
  card?.scrollIntoView?.({ behavior: scrollMotion(), block: 'center' })
  card?.focus({ preventScroll: true })
}
</script>

<style scoped>
.course-detail-panel:focus {
  outline: none;
}

.back-to-courses {
  display: none;
  margin-bottom: 0.75rem;
}

/* One column (the list is above): offer the way back */
@media (max-width: 900px) {
  .back-to-courses {
    display: inline-flex;
  }
}

/* [css-migration] moved from StudentDashboard.vue */
/* Sticky Player Section */
.player-section {
  position: relative;
}

/* 針對小螢幕設計精緻滾動條，確保按鈕必定能被看見 */
.sticky-panel::-webkit-scrollbar {
  width: 6px;
}

.sticky-panel::-webkit-scrollbar-track {
  background: transparent;
}

.sticky-panel::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.12);
  border-radius: 3px;
}

.sticky-panel::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 0, 0, 0.22);
}

.panel-header {
  font-size: 1.25rem;
  color: var(--text-primary);
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 0.5rem;
}

/* ── Section subtitle ── */
.section-sub-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--text-secondary);
  margin-bottom: 0.75rem;
}

/* ── Small glass panel (used in timeline items) ── */
.glass-panel-sm {
  background: rgba(255, 255, 255, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: var(--radius-sm, 8px);
  padding: 0.75rem 1rem;
  backdrop-filter: blur(6px);
}

/* ── Timeline ── */
.session-history .timeline {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-left: 1.25rem;
  border-left: 2px solid rgba(99, 102, 241, 0.2);
}

.timeline-item {
  position: relative;
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
}

.timeline-dot {
  position: absolute;
  left: -1.45rem;
  top: 0.5rem;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 2px solid white;
  flex-shrink: 0;
}

.timeline-dot.dot-latest {
  background: var(--primary, #6366f1);
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.25);
}

.timeline-dot.dot-past {
  background: var(--text-muted, #9ca3af);
}

.timeline-content {
  flex: 1;
}

.timeline-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.3rem;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.timeline-count {
  font-size: 0.8rem;
  font-weight: 700;
  background: rgba(99, 102, 241, 0.1);
  color: var(--primary, #6366f1);
  padding: 1px 8px;
  border-radius: 20px;
}

.timeline-date {
  font-size: 0.75rem;
  color: var(--text-muted, #9ca3af);
}

.timeline-lecturer {
  font-size: 0.85rem;
  font-weight: 600;
  margin: 0.2rem 0;
  color: var(--text-primary);
}

.timeline-notes {
  font-size: 0.82rem;
  color: var(--text-secondary);
  margin: 0;
  white-space: pre-wrap;
  line-height: 1.5;
}

/* ── Review toggle button ── */
.btn-review-toggle {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.7rem 1rem;
  background: rgba(99, 102, 241, 0.08);
  border: 1.5px dashed rgba(99, 102, 241, 0.4);
  border-radius: var(--radius-sm, 8px);
  color: var(--primary-hover, #1d4ed8);
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.2s,
    border-color 0.2s;
  text-align: left;
}

.btn-review-toggle:hover {
  background: rgba(99, 102, 241, 0.15);
  border-color: var(--primary, #6366f1);
}

.draft-note {
  margin: 0 0 0.75rem;
  font-size: 0.85rem;
  color: var(--text-muted);
}
.draft-discard {
  border: none;
  background: none;
  padding: 0.25rem;
  font: inherit;
  color: var(--primary);
  text-decoration: underline;
  cursor: pointer;
}

.review-form {
  background: rgba(99, 102, 241, 0.04);
  border: 1px solid rgba(99, 102, 241, 0.12);
  border-radius: var(--radius-sm, 8px);
  padding: 1rem;
}

/* \u2500\u2500 Timeline edit controls \u2500\u2500 */
.timeline-actions {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.btn-edit-session {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 0.95rem;
  padding: 6px;
  border-radius: 4px;
  color: var(--text-secondary);
  transition: background 0.15s;
  line-height: 1;
}

.btn-edit-session:hover {
  background: rgba(99, 102, 241, 0.12);
}

.btn-delete-session:hover {
  color: var(--danger-hover);
  background: #fee2e2;
}

.edit-session-form {
  border-top: 1px dashed rgba(99, 102, 241, 0.2);
  padding-top: 0.75rem;
}

.edit-session-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  margin-top: 0.5rem;
}

.course-feedback-list {
  list-style: none;
  margin: 0.5rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.course-feedback-item {
  padding: 0.65rem 0.85rem;
  border-left: 3px solid #f59e0b;
}

.course-feedback-meta {
  font-size: 0.75rem;
  font-weight: 600;
  color: #92400e;
}

.course-feedback-new {
  margin-left: 0.4rem;
  font-size: 0.7rem;
  font-weight: 700;
  color: white;
  background: #dc2626; /* white on #ef4444 is too faint for small text */
  border-radius: 999px;
  padding: 0.05rem 0.45rem;
}

.course-feedback-text {
  margin: 0.2rem 0 0;
  font-size: 0.9rem;
  white-space: pre-wrap;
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
:where(body:has(.student-dashboard)) .sticky-panel {
  position: sticky;
  top: 96px;
  max-height: calc(100vh - 130px);
  overflow-y: auto;
  padding: 2rem;
  border-radius: var(--radius-lg);
  background: white;
}

/*
 * One column (the course list is above): the panel flows with the page. Kept beside the list's
 * height it scrolled on its own inside the page, so on a phone a swipe moved the form instead of
 * the page, or the page instead of the form, and the record button sat at the bottom of a box.
 */
@media (max-width: 900px) {
  :where(body:has(.student-dashboard)) .sticky-panel {
    position: static;
    max-height: none;
    overflow-y: visible;
  }
}

:where(body:has(.student-dashboard)) .text-area {
  resize: vertical;
  border-radius: var(--radius-md);
  margin-top: 0.5rem;
}

:where(body:has(.student-dashboard)) .empty-player-state {
  padding: 4rem 2rem;
}

:where(body:has(.student-dashboard)) .empty-player-state h4 {
  font-size: 1.2rem;
  margin-bottom: 0.5rem;
}

:where(body:has(.student-dashboard)) .datetime-input {
  font-size: 0.9rem;
  padding: 0.5rem 1rem;
}

/* Extra small button variant */
:where(body:has(.student-dashboard)) .btn-xs {
  font-size: 0.78rem;
  padding: 0.25rem 0.7rem;
  border-radius: 6px;
}
</style>

<style scoped>
/* Moved from the parent view, which applied it globally */

.empty-player-state .desc {
  font-size: 0.85rem;
  color: var(--text-secondary);
}
</style>
