import { describe, it, expect } from 'vitest'
import { globSync, readFileSync } from 'node:fs'
import { mount } from '@vue/test-utils'
import AppIcon, { roleIcon } from '@/components/shared/AppIcon.vue'

/** Pictographs, dingbats (✦ ✓ ✕) and triangles; arrows in a sentence ("A → B") are text */
const EMOJI =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}\u{25A0}-\u{25FF}]/u

/** The signature sheet keeps the ✦ and ✓ of the paper form it reproduces */
const isPaperForm = (path: string, line: string) =>
  path.endsWith('StudentShiningPrint.vue') || line.includes('"printSig')

describe('AppIcon', () => {
  it('is hidden from screen readers beside its text, and named when it stands alone', () => {
    const beside = mount(AppIcon, { props: { name: 'calendar' } })
    expect(beside.element.tagName.toLowerCase()).toBe('svg')
    expect(beside.attributes('aria-hidden')).toBe('true')
    expect(beside.attributes('role')).toBeUndefined()

    const alone = mount(AppIcon, { props: { name: 'done', label: '已完成' } })
    expect(alone.attributes('aria-hidden')).toBeUndefined()
    expect(alone.attributes('role')).toBe('img')
    expect(alone.attributes('aria-label')).toBe('已完成')
  })

  it('has an icon for every role, and a plain person for an unknown one', () => {
    expect(['student', 'teacher', 'pastor', 'parent', 'admin'].map(roleIcon)).toEqual([
      'student',
      'teacher',
      'pastor',
      'parent',
      'admin'
    ])
    expect(roleIcon(undefined)).toBe('user')
    expect(roleIcon('constructor')).toBe('user')
  })

  // An emoji looks different on every phone and ignores the page's colours
  it('is what pages use: no emoji in templates or translations', () => {
    // Read from disk: import.meta.glob would make coverage count every file as loaded
    const files = Object.fromEntries(
      globSync(['src/**/*.vue', 'src/i18n/locales/*.json']).map((file) => [
        file,
        readFileSync(file, 'utf8')
      ])
    )
    expect(Object.keys(files).length).toBeGreaterThan(40)
    const found = Object.entries(files).flatMap(([path, source]) =>
      (path.endsWith('.vue') ? source.split(/\n<script/)[0] : source)
        .split('\n')
        .filter((line) => EMOJI.test(line) && !isPaperForm(path, line))
        .map((line) => `${path}: ${line.trim()}`)
    )
    expect(found).toEqual([])
  })
})
