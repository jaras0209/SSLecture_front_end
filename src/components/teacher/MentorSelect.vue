<template>
  <select
    :value="current"
    class="form-input mentor-select"
    :class="{ 'mentor-mismatch': mismatch(current) }"
    :title="mismatch(current) ? $t('gender.mismatchMark') : undefined"
    :aria-label="$t('a11y.caretakerFor', { student: studentName, role: $t('roleLabel.teacher') })"
    :disabled="isBusy()"
    @change="(e) => choose(e.target as HTMLSelectElement)"
  >
    <option value="">{{ $t('teacher.pastor.noAssigned') }}</option>
    <option v-for="mentor in options" :key="mentor" :value="mentor">
      {{ mentorLabel(mentor) }}{{ mismatch(mentor) ? $t('gender.mismatchOption') : '' }}
    </option>
    <!-- Why there is nobody to choose -->
    <option v-if="options.length === 0" value="-" disabled>
      {{
        $t(
          authStore.usersDb[student]?.gender
            ? 'teacher.pastor.noMentorFits'
            : 'teacher.pastor.studentGenderFirst'
        )
      }}
    </option>
  </select>
</template>

<script setup lang="ts">
/**
 * A pastor chooses a student's mentor teacher, or none: in the roster and on the church
 * overview's pairing board. Saved as soon as it is chosen.
 */
import { computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useBusy } from '@/composables/useBusy'
import { useToast } from '@/composables/useToast'
import { usesBackend } from '@/utils/backendMode'
import { canMentor } from '@/utils/scope'

const props = defineProps<{ student: string }>()
/** Another mentor was chosen, and is about to be saved */
const emit = defineEmits<{ assigning: [] }>()

const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const { toast } = useToast()
const { t } = useI18n()
const { isBusy, once } = useBusy()

const nameOf = (username: string) => authStore.usersDb[username]?.realName || username
const studentName = computed(() => nameOf(props.student))
const current = computed(() => coursesStore.getStudentCaretaker(props.student, 'teacher'))

/**
 * The teachers who may see the student (same church and gender, both set). The current mentor
 * stays listed even if they no longer qualify, so the pastor sees the assignment and can
 * change it.
 */
const options = computed(() =>
  Object.keys(authStore.usersDb).filter((u) => u === current.value || fits(u))
)

function fits(username: string): boolean {
  const db = authStore.usersDb
  // a teacher without a church sees every church's students, but isn't one of this church's
  return db[username].church === db[props.student]?.church && canMentor(username, props.student, db)
}

/** A mentor who can't act on the assignment (gender differs or isn't set) */
function mismatch(mentor: string): boolean {
  return !!mentor && !canMentor(mentor, props.student, authStore.usersDb)
}

/** e.g. "王老師「Amy」" */
function mentorLabel(username: string): string {
  const nickname = authStore.usersDb[username]?.displayName
  return `${nameOf(username)}${nickname ? `「${nickname}」` : ''}`
}

async function choose(select: HTMLSelectElement) {
  await once(() => assign(select))
  // Disabled while the server saved it, which took the keyboard focus away
  await nextTick()
  if (document.activeElement === document.body) select.focus({ preventScroll: true })
}

async function assign(select: HTMLSelectElement) {
  const mentor = select.value
  emit('assigning')
  if (usesBackend()) {
    const result = await coursesStore.setCaretakerOnServer(props.student, 'teacher', mentor)
    if (!result.success) {
      select.value = current.value // not the one that wasn't saved
      return toast(result.message, 'error')
    }
  } else if (mentor) {
    coursesStore.assignStudentCaretaker(props.student, 'teacher', mentor)
  } else {
    coursesStore.removeStudentCaretaker(props.student, 'teacher')
  }
  const names = { student: studentName.value, mentor: nameOf(mentor) }
  toast(t(mentor ? 'teacher.pastor.mentorSet' : 'teacher.pastor.mentorRemoved', names))
}
</script>

<style scoped>
.mentor-mismatch {
  border-color: #b45309;
  background: #fffbeb;
  color: #92400e;
}
</style>
