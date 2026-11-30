import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import { useToast } from '@/composables/useToast'
import { usesBackend } from '@/utils/backendMode'

/** 'ready' also in the demo, where everything is already here */
export type CareLoadState = 'loading' | 'ready' | 'failed'

/**
 * With the backend: load the accounts and caretakers this person may see (GET /users,
 * GET /assignments) for the teacher, pastor and parent pages, and say how it went. In the demo
 * the state is 'ready' at once.
 */
export function useCareRoster() {
  const authStore = useAuthStore()
  const coursesStore = useCoursesStore()
  const { toast } = useToast()
  const state = ref<CareLoadState>(usesBackend() ? 'loading' : 'ready')

  async function reload(): Promise<void> {
    if (!usesBackend()) return
    state.value = 'loading'
    const results = await Promise.all([
      authStore.loadVisibleAccounts(),
      coursesStore.loadAssignments()
    ])
    const failed = results.find((r) => !r.success)
    state.value = failed ? 'failed' : 'ready'
    if (failed) toast(failed.message, 'error')
  }

  return { state, reload }
}
