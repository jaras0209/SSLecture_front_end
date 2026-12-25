import { onBeforeUnmount, onMounted } from 'vue'
import { usesBackend } from '@/utils/backendMode'
import { sessionExpired } from '@/utils/session'

/** Coming back sooner than this after the last time changes nothing */
export const REFRESH_AFTER_MS = 2 * 60 * 1000
/** How often a page that stays on screen is refreshed */
export const REFRESH_EVERY_MS = 5 * 60 * 1000
/** ... but not within this long of a click, key or scroll: a list may re-order under the pointer */
export const QUIET_MS = 30 * 1000
const CHECK_EVERY_MS = 15 * 1000
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const

/**
 * With the backend: call `refresh` when the user comes back to a page that has been open for a
 * while (another tab or window, a phone that was put away), and every few minutes while it stays
 * on screen, so a teacher who keeps the page open sees new notes, and a student new replies,
 * without reloading. Nothing is asked for while the page is hidden. It doesn't count as activity:
 * an unattended page still signs out (useSessionTimeout). In the demo the other tabs' changes
 * arrive by themselves (utils/storage.ts).
 */
export function useAutoRefresh(refresh: () => unknown): void {
  if (!usesBackend()) return
  let last = Date.now()
  let lastActivity = 0

  function refreshIfOlderThan(age: number) {
    if (document.visibilityState !== 'visible' || Date.now() - last < age) return
    // Away for too long: useSessionTimeout is signing them out
    if (sessionExpired()) return
    last = Date.now()
    void refresh()
  }
  const onReturn = () => refreshIfOlderThan(REFRESH_AFTER_MS)
  const onActivity = () => (lastActivity = Date.now())
  function onTick() {
    if (Date.now() - lastActivity >= QUIET_MS) refreshIfOlderThan(REFRESH_EVERY_MS)
  }

  let timer: ReturnType<typeof setInterval> | undefined
  // Both: going back to another window of a page that stayed visible gives only a focus event
  onMounted(() => {
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    for (const name of ACTIVITY_EVENTS) {
      window.addEventListener(name, onActivity, { passive: true, capture: true })
    }
    timer = setInterval(onTick, CHECK_EVERY_MS)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onReturn)
    window.removeEventListener('focus', onReturn)
    for (const name of ACTIVITY_EVENTS) {
      window.removeEventListener(name, onActivity, { capture: true })
    }
    clearInterval(timer)
  })
}
