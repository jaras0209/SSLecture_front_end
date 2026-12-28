/**
 * @file src/utils/motion.ts
 * @description Respect the system's "reduce motion" setting in scripted motion (the matching
 * CSS rule in main.css covers animations and transitions).
 */

import { nextTick } from 'vue'

/** Whether the user asked their system to reduce motion */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
}

/** Smooth scrolling, unless the user asked to reduce motion: then jump straight there */
export function scrollMotion(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}

/**
 * Make a change that moves the rows of a list, and scroll by as much, so that the row the user is
 * at stays where it was. `find` looks the row up before and after.
 */
export async function keepInPlace(
  find: () => HTMLElement | undefined,
  change: () => void
): Promise<void> {
  const before = find()?.getBoundingClientRect().top
  change()
  await nextTick()
  const after = find()?.getBoundingClientRect().top
  if (before === undefined || after === undefined || after === before) return
  window.scrollBy({ top: after - before, behavior: 'instant' })
}

/** Room left above an element brought into view, below the navbar */
const REVEAL_GAP = 12

/**
 * How far down the window the sticky navbar reaches (0 without one). Measured rather than fixed:
 * its height changes with the screen width and with what it shows.
 */
function navbarBottom(): number {
  const nav = document.querySelector('.navbar')
  return nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0
}

/**
 * Bring `el` into view and give it the keyboard focus, when it is off screen. On a phone the
 * course detail and the student's details sit below long lists (on wider screens they are beside
 * them): without this, choosing a course or a student seems to do nothing. Its top lands just
 * below the sticky navbar, not under it. Returns whether it moved anything. The element should
 * have tabindex="-1".
 */
export function revealIfOffscreen(el: HTMLElement | null | undefined): boolean {
  if (!el || typeof window === 'undefined') return false
  const covered = navbarBottom()
  const { top, bottom } = el.getBoundingClientRect()
  // Mostly visible already (its top is on screen, not under the navbar): leave the page as it is
  if (top >= covered && top < window.innerHeight * 0.75 && bottom > 0) return false
  // Pinned on screen (position: sticky, as beside the list on wide screens): scrolling the page
  // would not move it, only the list. It is pinned just below the navbar, but a taller navbar
  // (larger text) must not turn every choice into a jump
  if (getComputedStyle(el).position === 'sticky' && top >= 0 && top < window.innerHeight) {
    return false
  }
  window.scrollTo({
    top: Math.max(0, window.scrollY + top - covered - REVEAL_GAP),
    behavior: scrollMotion()
  })
  el.focus({ preventScroll: true })
  return true
}
