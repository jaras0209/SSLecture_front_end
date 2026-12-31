<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div v-if="modelValue" class="modal-overlay" @click.self="close">
        <div
          v-dialog="close"
          class="glass-panel modal-card"
          style="max-width: 480px; width: 92%; padding: 1.75rem"
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-modal-title"
        >
          <h3 id="feedback-modal-title" aria-level="2">{{ $t('student.course.feedbackTitle') }}</h3>
          <p v-if="session" class="text-muted text-sm mt-1">
            {{ session.courseTitle }} ／ {{ tLecturerTitle(session.lecturerTitle) }}
            {{ session.lecturerName }} ／
            {{ tBookingTime(session) }}
          </p>
          <div class="form-group mt-4">
            <label class="form-label" for="student-feedback-textarea">{{
              $t('student.course.feedbackLabel')
            }}</label>
            <textarea
              id="student-feedback-textarea"
              v-model="localFeedback"
              :maxlength="MAX_LENGTH.attendeeFeedback"
              class="form-input"
              rows="5"
              :placeholder="$t('student.course.feedbackPlaceholder')"
              aria-describedby="student-feedback-count student-feedback-readers"
            ></textarea>
            <CharCount
              id="student-feedback-count"
              :length="(localFeedback ?? '').length"
              :max="MAX_LENGTH.attendeeFeedback"
            />
            <p id="student-feedback-readers" class="text-sm text-muted mt-1">
              {{
                $t(
                  recorded
                    ? 'student.course.feedbackReadersRecorded'
                    : 'student.course.feedbackReaders'
                )
              }}
            </p>
          </div>
          <div class="modal-footer mt-4">
            <button class="btn btn-outline" @click="close">{{ $t('common.cancel') }}</button>
            <button id="btn-submit-student-feedback" class="btn btn-primary" @click="submit">
              {{ $t('student.course.save') }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { MAX_LENGTH } from '@/utils/limits'
import CharCount from '@/components/shared/CharCount.vue'
import { vDialog } from '@/directives/dialog'
import { ref, watch } from 'vue'
import type { BookingSession } from '@/stores/bookings'
import { useI18nHelper } from '@/composables/useI18nHelper'

const { tBookingTime, tLecturerTitle } = useI18nHelper()

const props = defineProps<{
  modelValue: boolean
  session: BookingSession | null
  /** Pre-filled feedback text (when editing existing feedback) */
  initialFeedback?: string
  /** It is among the listening records, which parents read too */
  recorded?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submit: [feedback: string]
}>()

const localFeedback = ref(props.initialFeedback ?? '')

// Another lecture, or its reflection was saved: start from that. By lecture too, or what was typed
// about one and not saved would show up under the next one without a reflection.
watch([() => props.session?.id, () => props.initialFeedback], ([, saved]) => {
  localFeedback.value = saved ?? ''
})

function close() {
  emit('update:modelValue', false)
}

function submit() {
  emit('submit', localFeedback.value)
  close()
}
</script>

<style scoped>
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.2s ease;
}
.modal-fade-enter-active .modal-card,
.modal-fade-leave-active .modal-card {
  transition:
    transform 0.2s ease,
    opacity 0.2s ease;
}
.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}
.modal-fade-enter-from .modal-card {
  transform: translateY(12px);
  opacity: 0;
}
</style>
