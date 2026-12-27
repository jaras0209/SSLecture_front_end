import { onScopeDispose, readonly, ref } from 'vue'
import { nowLocal } from '@/utils/bookingRules'

/**
 * The current local time ("2026-11-20T19:30"), which moves on by itself: a booking's time comes
 * while the page stays open, without anything else changing.
 */
export function useNow() {
  const now = ref(nowLocal())
  const timer = setInterval(() => (now.value = nowLocal()), 60_000)
  onScopeDispose(() => clearInterval(timer))
  return readonly(now)
}
