/**
 * Spacing classes (mt-2, mb-3, py-4 ...) used in the pages must have a rule. About eighty were
 * used without one: they did nothing, so fields and buttons sat right against each other.
 */
import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

const mainCss = readFileSync('src/assets/styles/main.css', 'utf8')

const pages = import.meta.glob<string>('../**/*.vue', {
  query: '?raw',
  import: 'default',
  eager: true
})

/** Every spacing class in a template, with the file it is in */
const used = Object.entries(pages).flatMap(([file, source]) =>
  [...source.replace(/<style[\s\S]*/, '').matchAll(/(?<![\w-])[mp][tblrxy]?-\d+(?![\w-])/g)].map(
    ([name]) => ({ file, name })
  )
)

describe('spacing classes', () => {
  it('finds the classes the pages use', () => {
    expect(used.length).toBeGreaterThan(50)
  })

  it('are all defined in main.css', () => {
    const missing = used.filter(({ name }) => !mainCss.includes(`.${name} {`))
    expect(missing).toEqual([])
  })
})
