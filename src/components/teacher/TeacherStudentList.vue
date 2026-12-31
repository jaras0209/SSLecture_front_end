<template>
  <!-- Search & Student List -->
  <section class="students-list-panel glass-panel">
    <div class="panel-header-row">
      <div v-if="authStore.currentUser?.role !== 'parent'" class="tab-selectors">
        <button
          v-if="authStore.currentUser?.role === 'teacher'"
          :class="['tab-btn', { active: currentTab === 'my-students' }]"
          @click="currentTab = 'my-students'"
        >
          {{ $t('teacher.studentList.myStudents', { n: myStudentsCount }) }}
        </button>
        <button
          :class="['tab-btn', { active: currentTab === 'all-students' }]"
          @click="currentTab = 'all-students'"
        >
          {{ $t('teacher.studentList.allStudents') }}
        </button>
      </div>
      <div v-else class="tab-selectors-parent-title">
        <h3
          aria-level="2"
          style="
            margin: 0;
            font-size: 1.1rem;
            display: flex;
            align-items: center;
            gap: 0.5rem;
            color: var(--primary);
          "
        >
          <AppIcon name="users" /> {{ $t('teacher.studentList.childrenTitle') }}
        </h3>
      </div>
      <input
        v-if="authStore.currentUser?.role !== 'parent'"
        v-model="searchQuery"
        :maxlength="MAX_LENGTH.search"
        type="text"
        class="form-input search-input"
        :aria-label="$t('a11y.searchStudents')"
        :placeholder="$t('teacher.studentList.searchPlaceholder')"
      />
    </div>

    <FilterButtons
      v-if="!isParent && tabStudents.length > 0"
      v-model="filter"
      :options="filters"
      :label="$t('teacher.studentList.filterLabel')"
      class="student-filters"
    />

    <!-- A teacher with nobody in their care yet: how students get there (outside the table, which
         is wider than a phone screen) -->
    <div v-if="noneInMyCare" class="empty-mine mt-4">
      <p class="empty-mine-title">{{ $t('teacher.studentList.emptyMineTitle') }}</p>
      <p>
        {{
          $t('teacher.studentList.emptyMineHow', {
            list: $t('teacher.studentList.allStudents'),
            manage: $t('teacher.studentList.manage')
          })
        }}
      </p>
      <button
        type="button"
        class="btn btn-primary btn-sm"
        data-testid="show-all-students"
        @click="currentTab = 'all-students'"
      >
        {{ $t('teacher.studentList.emptyMineButton') }}
      </button>
    </div>
    <div
      v-else
      class="table-container mt-4"
      tabindex="0"
      role="region"
      :aria-label="$t('a11y.tableScroll', { title: tableCaption })"
    >
      <table class="students-table stack-on-phone">
        <caption class="sr-only">
          {{
            tableCaption
          }}
        </caption>
        <thead>
          <tr>
            <th>
              {{ $t(isParent ? 'teacher.studentList.colChild' : 'teacher.studentList.colName') }}
            </th>
            <!-- Every row is the parent's own child, so who looks after them tells nothing -->
            <th v-if="!isParent">{{ statusLabel }}</th>
            <th>{{ $t('teacher.studentList.colCompleted') }}</th>
            <th>{{ $t('teacher.studentList.colProgress') }}</th>
            <th>
              {{
                $t(isParent ? 'teacher.studentList.colDetails' : 'teacher.studentList.colActions')
              }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="student in shownStudents"
            :key="student.username"
            :data-student="student.username"
          >
            <td>
              <div class="student-cell">
                <img
                  :src="avatarSrc(student.avatarUrl)"
                  class="avatar-sm"
                  alt="Avatar"
                  referrerpolicy="no-referrer"
                  @error="useFallbackAvatar"
                />
                <div class="student-name-col">
                  <span class="student-name">{{ student.realName || student.username }}</span>
                  <span v-if="student.realName" class="student-id-tag"
                    >@{{ student.username }}</span
                  >
                  <span v-if="awaiting.get(student.username)" class="badge badge-awaiting">
                    {{
                      $t('teacher.studentList.awaitingReply', { n: awaiting.get(student.username) })
                    }}
                  </span>
                  <template v-if="!isParent">
                    <span v-if="quiet.get(student.username)" class="badge badge-quiet">
                      {{ $t('teacher.studentList.quietFor', { n: quiet.get(student.username) }) }}
                    </span>
                    <span v-else-if="student.lastActive" class="last-active">
                      {{
                        $t('teacher.studentList.lastUpdate', {
                          when: tDaysAgo(Date.parse(student.lastActive), Date.parse(now))
                        })
                      }}
                    </span>
                  </template>
                </div>
              </div>
            </td>
            <td v-if="!isParent" :data-label="statusLabel">
              <span
                v-if="!isPastor || coursesStore.getStudentCaretaker(student.username, 'pastor')"
                class="badge badge-status"
                :class="getCaretakerBadgeClass(student.username)"
              >
                {{ getCaretakerStatusText(student.username) }}
              </span>
              <!-- A pastor assigns the mentor right here -->
              <MentorSelect
                v-if="isPastor"
                :student="student.username"
                @assigning="justAssigned.add(student.username)"
              />
            </td>
            <td :data-label="$t('teacher.studentList.colCompleted')">
              <span class="badge badge-student">
                {{ student.completedCount }} / {{ coursesStore.courses.length }}
              </span>
            </td>
            <td :data-label="$t('teacher.studentList.colProgress')">
              <div class="table-progress">
                <span class="percent-label">{{ student.totalProgressPercent }}%</span>
                <div class="progress-bar-container table-bar">
                  <div
                    class="progress-bar-fill"
                    :style="{ width: student.totalProgressPercent + '%' }"
                  ></div>
                </div>
              </div>
            </td>
            <td>
              <div class="action-buttons">
                <button class="btn btn-secondary btn-sm" @click="emit('view-student', student)">
                  <AppIcon name="view" /> {{ $t('teacher.studentList.viewProgress') }}
                </button>

                <template v-if="authStore.currentUser?.role !== 'parent'">
                  <button
                    v-if="
                      isStudentManaged(student.username) &&
                      authStore.currentUser?.role === 'teacher'
                    "
                    class="btn btn-danger btn-sm"
                    @click="emit('unmanage-student', student.username)"
                  >
                    <AppIcon name="user-remove" /> {{ $t('teacher.studentList.unmanage') }}
                  </button>
                  <button
                    v-else-if="
                      authStore.currentUser?.role === 'teacher' &&
                      !coursesStore.getStudentCaretaker(student.username, 'teacher')
                    "
                    class="btn btn-primary btn-sm"
                    @click="emit('manage-student', student.username)"
                  >
                    <AppIcon name="user-add" /> {{ $t('teacher.studentList.manage') }}
                  </button>
                </template>
              </div>
            </td>
          </tr>
          <tr v-if="filteredStudents.length === 0">
            <td :colspan="isParent ? 4 : 5" class="text-center empty-row">
              <LoadNotice
                v-if="rosterState && !rosterReady"
                :state="rosterState"
                @reload="emit('reload-roster')"
              />
              <template v-else>{{ $t(emptyText) }}</template>
            </td>
          </tr>
        </tbody>
      </table>
      <ShowMore :shown="shownStudents.length" :total="filteredStudents.length" @more="showMore" />
    </div>
  </section>
</template>

<script setup lang="ts">
import AppIcon from '@/components/shared/AppIcon.vue'
import LoadNotice from '@/components/shared/LoadNotice.vue'
import FilterButtons from '@/components/shared/FilterButtons.vue'
import MentorSelect from '@/components/teacher/MentorSelect.vue'
import ShowMore from '@/components/shared/ShowMore.vue'
import type { LoadState } from '@/composables/useLoadParts'
import { MAX_LENGTH } from '@/utils/limits'
import { matchesPerson } from '@/utils/findPeople'
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { isCaretakerRole } from '@/types/courses'
import { useStudentList } from '@/composables/useStudentList'
import { useAwaitingReply } from '@/composables/useAwaitingReply'
import { useShowMore } from '@/composables/useShowMore'
import { useI18nHelper } from '@/composables/useI18nHelper'
import { useNow } from '@/composables/useNow'
import { quietDays } from '@/utils/activity'

// ── Types ─────────────────────────────────────────────────────────────────────

// StudentProgressSummary is now defined in @/types/student to avoid
// circular dependencies with composables that import from this file.
import type { StudentProgressSummary } from '@/types/student'
import { avatarSrc, useFallbackAvatar } from '@/utils/avatar'
export type { StudentProgressSummary } from '@/types/student'

// ── Emits ─────────────────────────────────────────────────────────────────────

/** With the backend: whether the roster has come from the server (TeacherDashboard) */
const props = defineProps<{ rosterState?: LoadState }>()
/** Not a half-loaded roster: everyone would look uncared for, or at 0% */
const rosterReady = computed(() => (props.rosterState ?? 'ready') === 'ready')

const emit = defineEmits<{
  'reload-roster': []
  'view-student': [student: StudentProgressSummary]
  'manage-student': [username: string]
  'unmanage-student': [username: string]
}>()

// ── Stores ────────────────────────────────────────────────────────────────────

const authStore = useAuthStore()
const coursesStore = useCoursesStore()
const { t } = useI18n()
const { tDaysAgo } = useI18nHelper()

const isParent = computed(() => authStore.currentUser?.role === 'parent')
const isPastor = computed(() => authStore.currentUser?.role === 'pastor')
/** The second column: who looks after the student; a pastor chooses the mentor there */
const statusLabel = computed(() =>
  t(isPastor.value ? 'teacher.pastor.colTeacher' : 'teacher.studentList.colStatus')
)
const tableCaption = computed(() =>
  t(isParent.value ? 'teacher.studentList.childrenCaption' : 'teacher.studentList.tableCaption')
)

// ── State ─────────────────────────────────────────────────────────────────────

const currentTab = ref<'my-students' | 'all-students'>('my-students')
const searchQuery = ref('')

// ── Watch role changes ────────────────────────────────────────────────────────

watch(
  () => authStore.currentUser?.role,
  (role) => {
    if (role === 'parent') {
      currentTab.value = 'my-students'
    } else if (role === 'pastor' || role === 'admin') {
      currentTab.value = 'all-students'
    }
  },
  { immediate: true }
)

// ── Students Data (via shared composable) ─────────────────────────────────────

const { studentsList } = useStudentList()
const { awaitingOf } = useAwaitingReply()
/**
 * Notes waiting for a reply, by username: counted when the notes or replies change, not again for
 * every letter typed in the search (it goes through all the notes of the whole church)
 */
const awaiting = computed(() => new Map(studentsList.value.map((s) => [s.username, awaitingOf(s)])))
/** Students who haven't recorded a lecture for a while: for how many days, by username */
const now = useNow()
const today = computed(() => now.value.slice(0, 10))
const quiet = computed(
  () =>
    new Map(
      studentsList.value.map((s) => [
        s.username,
        quietDays(s, coursesStore.courses.length, `${today.value}T00:00`)
      ])
    )
)
const isAwaiting = (s: StudentProgressSummary) => !!awaiting.value.get(s.username)
const myStudentsCount = computed(() => {
  const currentUserRole = authStore.currentUser?.role
  const currentUsername = authStore.currentUser?.username
  return studentsList.value.filter((s) => {
    if (
      currentUserRole === 'teacher' ||
      currentUserRole === 'pastor' ||
      currentUserRole === 'parent'
    ) {
      return coursesStore.isStudentCaredBy(s.username, currentUserRole, currentUsername ?? '')
    }
    return false
  }).length
})

/** The students of the chosen tab */
const tabStudents = computed(() => {
  if (!rosterReady.value) return []
  let list = studentsList.value
  const currentUserRole = authStore.currentUser?.role
  const currentUsername = authStore.currentUser?.username

  if (currentUserRole !== 'parent' && currentTab.value === 'my-students') {
    list = list.filter((student) => {
      if (currentUserRole === 'teacher' || currentUserRole === 'pastor') {
        return (
          coursesStore.getStudentCaretaker(student.username, currentUserRole) === currentUsername
        )
      }
      return true
    })
  }

  return list
})
const foundStudents = computed(() =>
  tabStudents.value.filter((student) =>
    matchesPerson(searchQuery.value, student.username, authStore.usersDb[student.username])
  )
)

// Who needs something: the filter buttons, with how many of the students found each would show
type StudentFilter = 'all' | 'awaiting' | 'quiet' | 'unassigned' | 'not-started'
const filter = ref<StudentFilter>('all')

const FILTERS: Record<StudentFilter, (student: StudentProgressSummary) => boolean> = {
  all: () => true,
  awaiting: isAwaiting,
  quiet: (s) => !!quiet.value.get(s.username),
  // for a pastor too: mentors are what they assign
  unassigned: (s) => !coursesStore.getStudentCaretaker(s.username, 'teacher'),
  'not-started': (s) => s.records.every((r) => r.sessions.length === 0 && !r.completed)
}
const filters = computed(() => {
  const offered: { value: StudentFilter; label: string }[] = [
    { value: 'all', label: t('teacher.studentList.filterAll') }
  ]
  // "0 to answer" may not be true while the replies aren't here
  if (coursesStore.feedbackOverviewReady) {
    offered.push({ value: 'awaiting', label: t('teacher.studentList.filterAwaiting') })
  }
  offered.push({ value: 'quiet', label: t('teacher.studentList.filterQuiet') })
  // everyone in "my students" has a mentor
  if (currentTab.value === 'all-students') {
    offered.push({ value: 'unassigned', label: t('teacher.studentList.filterUnassigned') })
  }
  offered.push({ value: 'not-started', label: t('teacher.studentList.filterNotStarted') })
  return offered.map((f) => ({
    ...f,
    count: foundStudents.value.filter(FILTERS[f.value]).length
  }))
})
// The chosen button is gone (another tab): show everyone, not an unexplained selection
watch(filters, (offered) => {
  if (!offered.some((f) => f.value === filter.value)) filter.value = 'all'
})

/**
 * Students given a mentor while "unassigned" is chosen stay in the list until another filter,
 * search or tab: the rows don't jump while the pastor goes down them, and a slip can be undone.
 */
const justAssigned = ref(new Set<string>())
watch([currentTab, searchQuery, filter], () => justAssigned.value.clear())

const filteredStudents = computed(() =>
  // Students whose notes wait for a reply come first; otherwise the order stays. Among those not
  // heard of for a while, the longest first.
  foundStudents.value
    .filter(
      (s) =>
        FILTERS[filter.value](s) ||
        (filter.value === 'unassigned' && justAssigned.value.has(s.username))
    )
    .sort((a, b) =>
      filter.value === 'quiet'
        ? (quiet.value.get(b.username) ?? 0) - (quiet.value.get(a.username) ?? 0)
        : Number(isAwaiting(b)) - Number(isAwaiting(a))
    )
)
const { shown: shownStudents, showMore } = useShowMore(filteredStudents, [
  currentTab,
  searchQuery,
  filter
])
const emptyText = computed(() => {
  if (isParent.value) return 'teacher.studentList.noChildren'
  return tabStudents.value.length > 0
    ? 'teacher.studentList.noMatch'
    : 'teacher.studentList.emptyList'
})

/** A teacher looking at "my students" with none yet, while the church has students they can see */
const noneInMyCare = computed(
  () =>
    authStore.currentUser?.role === 'teacher' &&
    currentTab.value === 'my-students' &&
    !searchQuery.value.trim() &&
    rosterReady.value &&
    tabStudents.value.length === 0 &&
    studentsList.value.length > 0
)

// ── Helper Functions ──────────────────────────────────────────────────────────

function isStudentManaged(studentUsername: string): boolean {
  if (!authStore.currentUser) return false
  const role = authStore.currentUser.role
  if (role === 'teacher' || role === 'pastor' || role === 'parent') {
    return coursesStore.isStudentCaredBy(studentUsername, role, authStore.currentUser.username)
  }
  return false
}

/** Who looks after the student; others by name (coursesStore.getStudentCaretakerName) */
function getCaretakerStatusText(studentUsername: string): string {
  const role = authStore.currentUser?.role
  const caredByMe = isStudentManaged(studentUsername)
  if (role === 'teacher' && caredByMe) return t('teacher.studentList.youManage')
  if (role === 'pastor') {
    // Shown only for students with a pastor of their own; the mentor has a select
    if (caredByMe) return t('teacher.studentList.youPastor')
    const pastor = coursesStore.getStudentCaretakerName(studentUsername, 'pastor')
    return t('teacher.studentList.pastoredBy', { name: pastor })
  }
  const mentor = coursesStore.getStudentCaretakerName(studentUsername, 'teacher')
  if (mentor) return t('teacher.studentList.managedBy', { name: mentor })
  return t(role === 'teacher' ? 'teacher.studentList.noManager' : 'teacher.studentList.noAssigned')
}

function getCaretakerBadgeClass(studentUsername: string): string {
  const role = authStore.currentUser?.role
  if (!isCaretakerRole(role)) return 'badge-student'
  if (coursesStore.isStudentCaredBy(studentUsername, role, authStore.currentUser?.username ?? ''))
    return 'badge-teacher'
  const others =
    role === 'parent'
      ? authStore.parentsOf(studentUsername).length > 0
      : !!(
          coursesStore.getStudentCaretaker(studentUsername, role) ||
          coursesStore.getStudentCaretaker(studentUsername, 'teacher')
        )
  return others ? 'badge-admin' : 'badge-student'
}
</script>

<style scoped>
/* What fits depends on the panel: the whole width, or beside a student's details */
.students-list-panel {
  container: roster / inline-size;
}

/* Room around the tabs and search box; the table keeps the full width (narrow beside the drawer) */
@media (min-width: 641px) {
  .panel-header-row {
    padding: 1rem 1rem 0.25rem;
  }

  .students-table th,
  .students-table td {
    padding-inline: 0.6rem;
  }

  .students-table th:first-child,
  .students-table td:first-child {
    padding-left: 1rem;
  }
}

/* A Chinese name isn't broken in the middle */
.students-table .student-name {
  word-break: keep-all;
}

/* As much of the mentor's name as fits beside the drawer */
.students-table .mentor-select {
  min-width: 6.5rem;
  padding: 0.5rem 0.4rem;
  border-radius: var(--radius-sm);
  font-size: 0.875rem;
}

@media (min-width: 641px) {
  .students-table .mentor-select {
    max-width: 15rem;
  }
}

@container roster (min-width: 640px) {
  .students-table .mentor-select {
    min-width: 8.75rem;
  }
}

.students-table .badge-status + .mentor-select {
  margin-top: 0.35rem;
}

/* The buttons line up with the tabs above them */
.student-filters {
  padding: 0.5rem 1rem 0;
}

@media (max-width: 640px) {
  .student-filters {
    padding-inline: 0;
  }
}

/* "1 / 30" or 「無指派人員」 on one line; the longer English may wrap */
.students-table td > .badge {
  white-space: nowrap;
}

.students-table td > .badge-status:lang(en) {
  white-space: normal;
  border-radius: 0.85rem;
}

.empty-mine {
  display: grid;
  justify-items: center;
  gap: 0.5rem;
  max-width: 32rem;
  margin-inline: auto;
  padding: 1.25rem 0.5rem;
  text-align: center;
  line-height: 1.6;
  color: var(--text-secondary);
}

.empty-mine p {
  margin: 0;
}

.empty-mine-title {
  font-weight: 700;
  color: var(--text-primary);
}
/* The English text may wrap, or the table no longer fits beside the drawer */
.student-name-col .badge {
  margin-top: 0.2rem;
}

.badge-awaiting:lang(en),
.badge-quiet:lang(en) {
  flex-shrink: 1;
  white-space: normal;
}

.table-progress {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.percent-label {
  font-weight: 700;
  color: var(--text-secondary);
  font-size: 0.8rem;
  min-width: 32px;
}

.table-bar {
  flex-grow: 1;
  max-width: 120px;
}

/* Beside the details (not as cards on a phone) the bar is only a stub: the number says it */
@media (min-width: 641px) {
  @container roster (max-width: 760px) {
    .table-bar {
      display: none;
    }

    .students-table th:not(:first-child),
    .students-table td:not(:first-child) {
      padding-inline: 0.4rem;
    }
  }
}

.action-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.action-buttons .btn {
  white-space: nowrap;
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
:where(body:has(.teacher-dashboard)) .tab-selectors {
  display: flex;
  background: rgba(255, 255, 255, 0.5);
  padding: 0.2rem;
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: var(--radius-full);
}

/* This component is async-loaded, so its CSS is injected after the dashboard's
   @media print rule. Re-declare the print hide here to keep it winning. */
@media print {
  :where(body:has(.teacher-dashboard)) .tab-selectors {
    display: none !important;
  }
}

:where(body:has(.teacher-dashboard)) .search-input {
  max-width: 250px;
  padding: 0.5rem 1rem;
  border-radius: var(--radius-full);
}

@media (max-width: 640px) {
  /* Tab selectors (inner tabs) also scrollable */
  :where(body:has(.teacher-dashboard)) .tab-selectors {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    flex-wrap: nowrap;
  }

  /* Search input */
  :where(body:has(.teacher-dashboard)) .search-input {
    max-width: 100%;
    width: 100%;
  }
}
</style>
