/**
 * The gradient contrast check itself (gradientContrast.ts), on small pages whose answers are known:
 * it must catch faint text, and must not complain about legible text.
 */
import { test, expect } from '@playwright/test'
import { gradientContrastProblems } from './gradientContrast'

const page = (body: string) =>
  `<!doctype html><html><body style="margin:0;background:white">${body}</body></html>`

test.describe('the gradient contrast check', () => {
  test('reports faint text on a gradient, at its worst stop', async ({ page: p }) => {
    // White on a gradient from a dark blue (fine) to a light blue (2.5:1): too faint at the light end
    await p.setContent(
      page(
        `<button style="background:linear-gradient(90deg,#1d4ed8,#60a5fa);color:white;font-size:16px">Save</button>`
      )
    )
    const problems = await gradientContrastProblems(p)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('"Save"')
  })

  test('passes legible text on a gradient', async ({ page: p }) => {
    await p.setContent(
      page(
        `<button style="background:linear-gradient(90deg,#1d4ed8,#2563eb);color:white;font-size:16px">Save</button>`
      )
    )
    expect(await gradientContrastProblems(p)).toEqual([])
  })

  test('blends a see-through layer over the gradient beneath it', async ({ page: p }) => {
    // Grey text on 75% white over a dark gradient: the blend is a mid grey, too close to the text
    await p.setContent(
      page(`<div style="background:linear-gradient(#111827,#1f2937)">
        <nav style="background:rgba(255,255,255,0.75)"><span style="color:#9ca3af">Menu</span></nav>
      </div>`)
    )
    expect(await gradientContrastProblems(p)).toHaveLength(1)
  })

  test('checks text painted with a gradient against what is behind it', async ({ page: p }) => {
    const title = (from: string, to: string) =>
      page(`<h1 style="font-size:16px;background:linear-gradient(90deg,${from},${to});
        -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent">Title</h1>`)
    await p.setContent(title('#2563eb', '#a7f3d0')) // ends in a pale green on white
    expect(await gradientContrastProblems(p)).toHaveLength(1)
    await p.setContent(title('#1d4ed8', '#047857'))
    expect(await gradientContrastProblems(p)).toEqual([])
  })

  test('leaves plain backgrounds to axe', async ({ page: p }) => {
    await p.setContent(page(`<p style="color:#eee">faint, but axe checks this one</p>`))
    expect(await gradientContrastProblems(p)).toEqual([])
  })
})
