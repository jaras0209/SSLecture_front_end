import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { keepInPlace, prefersReducedMotion, revealIfOffscreen, scrollMotion } from '@/utils/motion'

function systemReducesMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' }))
  )
}

describe('motion', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('glides when the system has no preference', () => {
    systemReducesMotion(false)
    expect(prefersReducedMotion()).toBe(false)
    expect(scrollMotion()).toBe('smooth')
  })

  it('jumps straight there when the user asked to reduce motion', () => {
    systemReducesMotion(true)
    expect(prefersReducedMotion()).toBe(true)
    expect(scrollMotion()).toBe('auto')
  })

  it('glides where the browser cannot tell', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(prefersReducedMotion()).toBe(false)
    expect(scrollMotion()).toBe('smooth')
  })

  describe('revealIfOffscreen', () => {
    /** An element whose top is `top` px from the top of the window (jsdom's is 768px tall) */
    function placedAt(top: number) {
      const el = document.createElement('section')
      el.tabIndex = -1
      document.body.appendChild(el)
      el.getBoundingClientRect = () => ({ top, bottom: top + 300 }) as DOMRect
      return el
    }

    /** A sticky navbar covering the top `height` px of the window */
    function navbar(height: number) {
      const nav = document.createElement('nav')
      nav.className = 'navbar'
      nav.getBoundingClientRect = () => ({ top: 0, bottom: height }) as DOMRect
      document.body.appendChild(nav)
    }

    let scrollTo: ReturnType<typeof vi.fn>
    beforeEach(() => {
      scrollTo = vi.fn()
      vi.stubGlobal('scrollTo', scrollTo)
      vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1000)
    })

    afterEach(() => {
      document.body.innerHTML = ''
      vi.restoreAllMocks()
    })

    it('leaves alone what is already in the upper part of the screen', () => {
      systemReducesMotion(false)
      navbar(90)
      const el = placedAt(100)
      expect(revealIfOffscreen(el)).toBe(false)
      expect(scrollTo).not.toHaveBeenCalled()
      expect(document.activeElement).not.toBe(el)
    })

    it.each([
      ['far below', 5000],
      ['near the bottom', 700],
      ['above', -900]
    ])('brings it up and moves focus to it when it is %s', (_where, top) => {
      systemReducesMotion(true)
      const el = placedAt(top)
      expect(revealIfOffscreen(el)).toBe(true)
      expect(scrollTo).toHaveBeenCalledWith({ top: Math.max(0, 1000 + top - 12), behavior: 'auto' })
      expect(document.activeElement).toBe(el)
    })

    it('puts its top just below the navbar, not under it', () => {
      systemReducesMotion(false)
      navbar(95)
      // Its top is on screen but behind the navbar: that is not visible
      const el = placedAt(40)
      expect(revealIfOffscreen(el)).toBe(true)
      expect(scrollTo).toHaveBeenCalledWith({ top: 1000 + 40 - 95 - 12, behavior: 'smooth' })
    })

    it('leaves alone a pinned panel on screen, even partly under a taller navbar', () => {
      navbar(120)
      const el = placedAt(96)
      el.style.position = 'sticky'
      expect(revealIfOffscreen(el)).toBe(false)
      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('does nothing without an element', () => {
      expect(revealIfOffscreen(null)).toBe(false)
      expect(revealIfOffscreen(undefined)).toBe(false)
    })
  })

  describe('keepInPlace', () => {
    /** A row that `change` moves from `before` to `after` */
    async function move(before: number, after: number) {
      const scrollBy = vi.fn()
      vi.stubGlobal('scrollBy', scrollBy)
      const row = document.createElement('tr')
      let top = before
      row.getBoundingClientRect = () => ({ top }) as DOMRect
      await keepInPlace(
        () => row,
        () => (top = after)
      )
      return scrollBy
    }

    it('scrolls by as much as the row moved', async () => {
      expect(await move(300, 420)).toHaveBeenCalledWith({ top: 120, behavior: 'instant' })
    })

    it('leaves the page as it is when the row did not move, or is not there', async () => {
      expect(await move(300, 300)).not.toHaveBeenCalled()
      const change = vi.fn()
      await keepInPlace(() => undefined, change)
      expect(change).toHaveBeenCalledOnce()
    })
  })
})
