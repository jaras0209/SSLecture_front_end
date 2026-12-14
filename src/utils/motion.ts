/**
 * @file src/utils/motion.ts
 * @description Respect the system's "reduce motion" setting in scripted motion (the matching
 * CSS rule in main.css covers animations and transitions).
 */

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
 * Bring `el` into view and give it the keyboard focus, when it is off screen. On a phone the
 * course detail and the student's details sit below long lists (on wider screens they are beside
 * them): without this, choosing a course or a student seems to do nothing. Returns whether it
 * moved anything. The element should have tabindex="-1" (and a scroll-margin-top for the navbar).
 */
export function revealIfOffscreen(el: HTMLElement | null | undefined): boolean {
  if (!el || typeof window === 'undefined') return false
  const { top, bottom } = el.getBoundingClientRect()
  // Mostly visible already (its top is on screen): leave the page where it is
  if (top >= 0 && top < window.innerHeight * 0.75 && bottom > 0) return false
  el.scrollIntoView?.({ behavior: scrollMotion(), block: 'start' })
  el.focus({ preventScroll: true })
  return true
}
