/**
 * @file src/utils/links.ts
 * @description Find the web addresses in a text people typed, so that they can be opened.
 */

export interface TextPart {
  text: string
  /** The address to open; only http(s), so typed text can never run anything */
  href?: string
}

/**
 * An address ends at a space, a quote or the first non-ASCII character: in Chinese the sentence
 * often goes on without a space, and browsers copy addresses with such characters encoded.
 */
const ADDRESS = /https?:\/\/[^\s<>"'`\u0080-\uffff]+/gi

/** Punctuation right after an address belongs to the sentence, e.g. "(see https://a.example/b)." */
function withoutTail(address: string): string {
  let end = address.replace(/[.,;:!?\]]+$/, '')
  if (end.endsWith(')') && !end.includes('(')) end = withoutTail(end.slice(0, -1))
  return end
}

/** The text cut into plain parts and addresses, in order; joined together it is the text again */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = []
  let from = 0
  for (const match of text.matchAll(ADDRESS)) {
    const address = withoutTail(match[0])
    if (!URL.canParse(address)) continue
    if (match.index > from) parts.push({ text: text.slice(from, match.index) })
    parts.push({ text: address, href: address })
    from = match.index + address.length
  }
  if (from < text.length) parts.push({ text: text.slice(from) })
  return parts
}
