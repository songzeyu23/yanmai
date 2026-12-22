import type { Doc } from './model'

const speaker = /^[ \t]*(飞行员|受访者|访谈员|采访者|访谈者|问|答|Q|A|P\d+)[ \t]*[：:][ \t]*/gim
const pairs: Record<string, string> = { '“': '”', '‘': '’', '「': '」', '『': '』', '"': '"' }

// Keep offsets in the original document, including whitespace between sentences.
export function answers(doc: Doc) {
  const hits = [...doc.text.matchAll(speaker)]
  return hits.flatMap((m, turn) => {
    if (/^(访谈员|采访者|访谈者|问|Q)$/i.test(m[1])) return []
    const base = m.index + m[0].length
    const raw = doc.text.slice(base, hits[turn + 1]?.index ?? doc.text.length)
    const units = []
    const stack: string[] = []
    let from = 0
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i]
      if (stack.at(-1) === c) stack.pop()
      else if (pairs[c] && raw.includes(pairs[c], i + 1)) stack.push(pairs[c])
      if (i + 1 < raw.length && (stack.length || !/[。！？!?\n]/.test(c) || /[。！？!?]/.test(raw[i + 1]))) continue
      const part = raw.slice(from, i + 1)
      const quote = part.trim()
      const start = base + from + part.indexOf(quote)
      if (quote) units.push({ turn, quote, start, end: start + quote.length, doc: doc.id })
      from = i + 1
    }
    return units
  })
}

export function evidence(doc: Doc, lines: ReturnType<typeof answers>, first: number, last: number) {
  const a = lines[first - 1], b = lines[last - 1]
  if (!a || !b || last < first || a.turn !== b.turn) throw Error('引文范围无效。')
  return { doc: doc.id, start: a.start, end: b.end, quote: doc.text.slice(a.start, b.end) }
}
