/**
 * Shared classes used in the pages (spacing: mt-2, mb-3, py-4 ...; text: text-sm, text-muted ...;
 * a dialog's modal-footer) must have a rule in main.css. Over a hundred were used without one and
 * did nothing: fields and buttons sat right against each other, and hints stood out like the text
 * they explain.
 */
import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

const mainCss = readFileSync('src/assets/styles/main.css', 'utf8')

const pages = import.meta.glob<string>('../**/*.vue', {
  query: '?raw',
  import: 'default',
  eager: true
})

/** Every utility class in a template, with the file it is in */
const used = Object.entries(pages).flatMap(([file, source]) =>
  [
    ...source
      .replace(/<style[\s\S]*/, '')
      .matchAll(
        /(?<![\w-])(?:[mp][tblrxy]?-\d+|text-(?:xs|sm|muted|center|right)|modal-footer)(?![\w-])/g
      )
  ].map(([name]) => ({ file, name }))
)

describe('utility classes', () => {
  it('finds the classes the pages use', () => {
    expect(used.length).toBeGreaterThan(50)
  })

  it('are all defined in main.css', () => {
    const missing = used.filter(({ name }) => !mainCss.includes(`.${name} {`))
    expect(missing).toEqual([])
  })
})
