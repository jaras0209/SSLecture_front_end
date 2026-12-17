/**
 * Text contrast where axe can't tell: on a gradient (the active tab, primary buttons) or on a
 * see-through layer above one (the navbar over the page's gradient). axe leaves these as
 * "incomplete", so they were never checked. This works out the colours behind each such text from
 * its own and its ancestors' backgrounds (blending the see-through ones over what is beneath),
 * takes every colour stop of a gradient, and checks the text against the worst of them, with
 * axe's thresholds: 4.5:1, or 3:1 for large text (24px, or 18.66px bold).
 *
 * Text painted with a gradient itself (background-clip: text, as the login page's title) is checked
 * at each of its colour stops.
 *
 * An approximation: it follows the DOM, not what is painted (something positioned over other
 * content is measured against its own ancestors), and ignores opacity and filters.
 */
import type { Page } from '@playwright/test'

/** The texts on a gradient (or see-through layer over one) that are too faint, readably */
export function gradientContrastProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type RGBA = [number, number, number, number]
    const parse = (s: string): RGBA[] =>
      [...s.matchAll(/rgba?\(([^)]+)\)/g)].map((m) => {
        const [r, g, b, a = '1'] = m[1].split(/[\s,/]+/).filter(Boolean)
        return [Number(r), Number(g), Number(b), Number(a)]
      })
    /** `top` painted over the opaque `under` */
    const over = (top: RGBA, under: RGBA): RGBA => {
      const a = top[3]
      return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1) as RGBA
    }
    const luminance = ([r, g, b]: RGBA) => {
      const lin = (c: number) => {
        const v = c / 255
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
    }
    const ratio = (x: RGBA, y: RGBA) => {
      const [a, b] = [luminance(x), luminance(y)].sort((p, q) => q - p)
      return (a + 0.05) / (b + 0.05)
    }

    /** The colours that can be behind `el`, and whether a gradient is among the layers */
    function backgrounds(el: Element): { colors: RGBA[]; gradient: boolean } | null {
      const layers: RGBA[][] = [] // top first
      let gradient = false
      for (let node: Element | null = el; node; node = node.parentElement) {
        const cs = getComputedStyle(node)
        const image = cs.backgroundImage
        if (image && image !== 'none') {
          if (!/gradient/.test(image)) return null // a picture: can't tell
          gradient = true
          const stops = parse(image)
          layers.push(stops)
          if (stops.every((c) => c[3] === 1)) break
        }
        const color = parse(cs.backgroundColor)[0]
        if (color && color[3] > 0) {
          layers.push([color])
          if (color[3] === 1) break
        }
      }
      // Paint from the bottom up, starting from the white of the page
      let colors: RGBA[] = [[255, 255, 255, 1]]
      for (const layer of layers.reverse()) {
        colors = layer.flatMap((top) => colors.map((under) => over(top, under)))
      }
      return { colors, gradient }
    }

    const problems: string[] = []
    const seen = new Set<Element>()
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const el = text.parentElement
      if (!el || seen.has(el) || !text.textContent?.trim()) continue
      seen.add(el)
      const cs = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      if (cs.visibility === 'hidden' || box.width <= 1 || box.height <= 1) continue
      if (cs.clip !== 'auto' && cs.position === 'absolute') continue // screen-reader text
      if (el.closest('[aria-hidden="true"], [hidden]')) continue
      // Text painted with a gradient (background-clip: text): its colours are the gradient's,
      // and what is behind it is its parent's background
      const clipped =
        cs.backgroundClip === 'text' || cs.getPropertyValue('-webkit-background-clip') === 'text'
      const behind = backgrounds(clipped ? el.parentElement! : el)
      if (!behind || (!behind.gradient && !clipped)) continue // axe checks the rest
      const fgs = clipped ? parse(cs.backgroundImage) : [parse(cs.color)[0]]
      const size = parseFloat(cs.fontSize)
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700)
      const needed = large ? 3 : 4.5
      const worst = Math.min(
        ...fgs.flatMap((fg) => behind.colors.map((bg) => ratio(over(fg, bg), bg)))
      )
      if (worst < needed) {
        const what = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${
          el.classList.length ? '.' + [...el.classList].join('.') : ''
        }`
        problems.push(
          `${what} "${text.textContent.trim().slice(0, 30)}": ${worst.toFixed(2)}:1 (needs ${needed}:1)`
        )
      }
    }
    return problems
  })
}
