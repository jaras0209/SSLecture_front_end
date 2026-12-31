import { describe, it, expect } from 'vitest'
import { splitLinks } from '@/utils/links'

const links = (text: string) => splitLinks(text).flatMap((p) => p.href ?? [])

describe('splitLinks', () => {
  it('leaves a text without addresses as it is', () => {
    expect(splitLinks('先讀創世記第一章')).toEqual([{ text: '先讀創世記第一章' }])
    expect(splitLinks('')).toEqual([])
  })

  it('cuts out every address and keeps the rest of the text', () => {
    const text = '影片 https://a.example/v?id=1&t=2 ，講義 http://b.example/講義'
    expect(links(text)).toEqual(['https://a.example/v?id=1&t=2', 'http://b.example/'])
    expect(
      splitLinks(text)
        .map((p) => p.text)
        .join('')
    ).toBe(text)
  })

  it.each([
    ['見 https://a.example/b。', 'https://a.example/b'],
    ['見https://a.example/b請先看', 'https://a.example/b'],
    ['(see https://a.example/b).', 'https://a.example/b'],
    ['https://a.example/b_(c)', 'https://a.example/b_(c)'],
    ['"https://a.example/b"', 'https://a.example/b']
  ])('ends the address in %s where the sentence goes on', (text, address) => {
    expect(links(text)).toEqual([address])
  })

  it('makes nothing but http(s) a link', () => {
    expect(
      links('javascript:alert(1) data:text/html,x ftp://a.example https:// www.a.example')
    ).toEqual([])
  })
})
