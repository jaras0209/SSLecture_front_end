import { describe, it, expect, afterEach, vi } from 'vitest'
import { prefersReducedMotion, revealIfOffscreen, scrollMotion } from '@/utils/motion'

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
      el.scrollIntoView = vi.fn()
      return el
    }

    afterEach(() => {
      document.body.innerHTML = ''
    })

    it('leaves alone what is already in the upper part of the screen', () => {
      systemReducesMotion(false)
      const el = placedAt(100)
      expect(revealIfOffscreen(el)).toBe(false)
      expect(el.scrollIntoView).not.toHaveBeenCalled()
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
      expect(el.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
      expect(document.activeElement).toBe(el)
    })

    it('does nothing without an element', () => {
      expect(revealIfOffscreen(null)).toBe(false)
      expect(revealIfOffscreen(undefined)).toBe(false)
    })
  })
})
