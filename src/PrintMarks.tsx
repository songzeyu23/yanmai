import { memo } from 'react'

// Keep short Chinese words intact without inserting extra characters into copied text.
const chin =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh-Hans', { granularity: 'word' })
    : null
export const Phrase = memo(function Phrase({ text }: { text: string }) {
  if (!chin || text.length <= 5 || text.length > 240) return <>{text}</>
  const parts = Array.from(chin.segment(text), (token) => token.segment)
  // Avoid a line beginning with a single orphaned character followed by punctuation.
  for (let i = 2; i < parts.length; i++) {
    if (
      /^[，、。；！？：]/u.test(parts[i]) &&
      /^[\p{Script=Han}]$/u.test(parts[i - 1]) &&
      /^[\p{Script=Han}]{1,3}$/u.test(parts[i - 2])
    ) {
      parts[i - 2] += parts[i - 1]
      parts[i - 1] = ''
    }
  }
  return (
    <>
      {parts.map((segment, index) =>
        /^[\p{Script=Han}]{2,4}$/u.test(segment) ? (
          <span key={index} className="han-word">
            {segment}
          </span>
        ) : (
          segment
        ),
      )}
    </>
  )
})

export function Chapter({ index }: { index: number }) {
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
  return (
    <span aria-hidden="true" className="chapter">
      {roman[index - 1] ?? index}
    </span>
  )
}

export function QuoteMark() {
  return (
    <svg className="quote" viewBox="0 0 30 24" aria-hidden="true" fill="currentColor">
      <path d="M13 2C8 5 6 9 6 12c5-2 8 1 7 5-1 6-12 6-12-3C1 9 5 4 12 1Zm15 0c-5 3-7 7-7 10 5-2 8 1 7 5-1 6-12 6-12-3 0-5 4-10 11-13Z" />
    </svg>
  )
}
