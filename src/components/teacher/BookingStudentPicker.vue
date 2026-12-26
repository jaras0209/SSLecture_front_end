<template>
  <div>
    <input
      v-if="students.length > 0"
      id="booking-student-search"
      v-model="query"
      type="search"
      class="form-input student-search"
      :maxlength="MAX_LENGTH.search"
      :aria-label="$t('a11y.searchStudents')"
      :placeholder="$t('teacher.booking.searchStudents')"
    />
    <div class="attendee-selector">
      <label v-for="s in found" :key="s.username" class="attendee-check-item">
        <input v-model="chosen" type="checkbox" :value="s.username" />
        <span>{{ nameOf(s.username) }}</span>
        <span class="att-username-hint">@{{ s.username }}</span>
      </label>
      <p v-if="found.length === 0" class="picker-empty">
        {{
          students.length === 0
            ? $t('teacher.booking.noStudents')
            : $t('teacher.studentList.noMatch')
        }}
      </p>
    </div>

    <!-- Those chosen stay in view while the search or the box's scrolling hides them -->
    <div v-if="students.length > 0" class="chosen-students">
      <span ref="count" class="chosen-count" role="status" tabindex="-1">{{
        $t('teacher.booking.chosenStudents', { n: chosen.length })
      }}</span>
      <button
        v-for="username in chosen"
        :key="username"
        type="button"
        class="chosen-student"
        :aria-label="$t('teacher.booking.removeStudent', { name: nameOf(username) })"
        @click="remove(username)"
      >
        {{ nameOf(username) }} <AppIcon name="close" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
/** Who a booking is for: search a long list, tick several, and see who is ticked */
import AppIcon from '@/components/shared/AppIcon.vue'
import { computed, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { matchesPerson } from '@/utils/findPeople'
import { MAX_LENGTH } from '@/utils/limits'

interface Student {
  username: string
  displayName?: string
  realName?: string
}

const props = defineProps<{ students: Student[] }>()
const chosen = defineModel<string[]>({ required: true })

const nameOf = useAuthStore().displayNameOf
const query = ref('')
const found = computed(() =>
  props.students.filter((s) => matchesPerson(query.value, s.username, s))
)

const count = ref<HTMLElement | null>(null)
function remove(username: string) {
  chosen.value = chosen.value.filter((u) => u !== username)
  // The pressed button goes away: keep a keyboard user here
  count.value?.focus({ preventScroll: true })
}
</script>

<style scoped>
.student-search {
  margin-bottom: 0.5rem;
}

.attendee-selector {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  max-height: 200px;
  overflow-y: auto;
  border: 1px solid rgba(99, 102, 241, 0.12);
  border-radius: 8px;
  padding: 0.75rem;
  background: rgba(248, 250, 252, 0.8);
}

.attendee-check-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.83rem;
  cursor: pointer;
}

.picker-empty {
  margin: 0;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.chosen-students {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.5rem;
}

.chosen-count {
  font-size: 0.83rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.chosen-student {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.3rem 0.7rem;
  border: 1px solid rgba(99, 102, 241, 0.25);
  border-radius: var(--radius-full);
  background: rgba(59, 130, 246, 0.08);
  color: var(--text-primary);
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
}
</style>
