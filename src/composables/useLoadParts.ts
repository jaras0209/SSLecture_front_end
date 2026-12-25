import { reactive, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/composables/useToast'
import { useRefreshOnReturn } from '@/composables/useRefreshOnReturn'
import { watchWrites } from '@/utils/api'
import { usesBackend } from '@/utils/backendMode'

/** 'ready' also in the demo, where everything is already here */
export type LoadState = 'loading' | 'ready' | 'failed'

/** `again`: a refresh in the background, while the previous answer is on screen */
type Request = (username: string, again: boolean) => Promise<{ success: boolean; message: string }>

/** A refresh is repeated at most this often when changes are being saved meanwhile */
const REFRESH_TRIES = 3

/** Several states as one: failed if any is, else loading if any is */
export function combined(states: LoadState[]): LoadState {
  if (states.includes('failed')) return 'failed'
  return states.includes('loading') ? 'loading' : 'ready'
}

/**
 * With the backend: ask the server for everything a page shows, and keep how each request went,
 * so one failing doesn't take the rest of the page along and the page can say what is missing.
 * Starts at once, and again when someone else signs in (from another tab) while the page is open;
 * refreshed in the background when the user comes back to the page (useRefreshOnReturn).
 * In the demo everything is 'ready' and nothing is asked for.
 */
export function useLoadParts<P extends string>(requests: Record<P, Request>) {
  const authStore = useAuthStore()
  const { toast } = useToast()
  const names = Object.keys(requests) as P[]

  const all = <T>(value: T) => Object.fromEntries(names.map((p) => [p, value])) as Record<P, T>
  const parts = reactive(all<LoadState>(usesBackend() ? 'loading' : 'ready')) as Record<
    P,
    LoadState
  >
  /** Parts the server has answered at least once, well or not */
  const answered = reactive(all(!usesBackend())) as Record<P, boolean>
  /** Goes up when someone else signs in: answers meant for the previous person are ignored */
  let visit = 0

  async function load(which: readonly P[]): Promise<void> {
    const me = authStore.currentUser?.username
    if (!usesBackend() || !me || which.length === 0) return
    const mine = visit
    const results = await Promise.all(
      which.map(async (part) => {
        parts[part] = 'loading'
        const result = await requests[part](me, false)
        if (mine === visit) {
          parts[part] = result.success ? 'ready' : 'failed'
          answered[part] = true
        }
        return result
      })
    )
    const failed = results.find((r) => !r.success)
    if (failed && mine === visit) toast(failed.message, 'error')
  }

  /** Ask again for what couldn't be loaded; what is on screen (and typed) stays */
  const reload = () => load(names.filter((p) => parts[p] === 'failed'))

  /**
   * Bring what is on screen up to date without it saying "loading" (that would take the lists and
   * forms away). What can't be reached stays as it was, silently: nothing the user asked for failed.
   */
  async function refresh(): Promise<void> {
    const me = authStore.currentUser?.username
    if (!me || names.some((p) => parts[p] === 'loading')) return
    const mine = visit
    for (let i = 0; i < REFRESH_TRIES; i++) {
      const undisturbed = watchWrites()
      await Promise.all(
        names.map(async (part) => {
          const result = await requests[part](me, true)
          if (mine === visit && result.success) parts[part] = 'ready'
        })
      )
      if (mine !== visit || undisturbed()) return
    }
  }
  useRefreshOnReturn(refresh)

  watch(
    () => authStore.currentUser?.username,
    () => {
      if (!usesBackend()) return
      visit++
      Object.assign(parts, all('loading'))
      Object.assign(answered, all(false))
      void load(names)
    }
  )
  void load(names)

  return { parts, answered, reload }
}
