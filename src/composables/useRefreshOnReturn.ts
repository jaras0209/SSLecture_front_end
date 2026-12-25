import { onBeforeUnmount, onMounted } from 'vue'
import { usesBackend } from '@/utils/backendMode'
import { sessionExpired } from '@/utils/session'

/** Coming back sooner than this after the last time changes nothing */
export const REFRESH_AFTER_MS = 2 * 60 * 1000

/**
 * With the backend: call `refresh` when the user comes back to a page that has been open for a
 * while (another tab or window, a phone that was put away), so a teacher who keeps the page open
 * sees new notes, and a student new replies, without reloading. Nothing is asked for while they
 * are away. In the demo the other tabs' changes arrive by themselves (utils/storage.ts).
 */
export function useRefreshOnReturn(refresh: () => unknown): void {
  if (!usesBackend()) return
  let last = Date.now()

  function onReturn() {
    if (document.visibilityState !== 'visible' || Date.now() - last < REFRESH_AFTER_MS) return
    // Away for too long: useSessionTimeout is signing them out
    if (sessionExpired()) return
    last = Date.now()
    void refresh()
  }

  // Both: going back to another window of a page that stayed visible gives only a focus event
  onMounted(() => {
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onReturn)
    window.removeEventListener('focus', onReturn)
  })
}
