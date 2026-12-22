import { useLayoutEffect, useRef, useState } from 'react'

export function Divider({ side }: { side: 'left' | 'right' }) {
  const left = side === 'left'
  const label = left ? '项目栏宽度' : '复核栏宽度'
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; width: number } | null>(null)
  const [width, report] = useState(0)
  const key = 'interview-manuscript-final-panel-' + side
  function panel() {
    const el = ref.current!
    return (left ? el.previousElementSibling : el.nextElementSibling) as HTMLElement
  }
  function resize(px: number) {
    const el = panel()
    el.style.width = Math.round(Math.max(0, px)) + 'px'
    el.style.width = el.offsetWidth + 'px'
  }
  function remember() {
    try {
      localStorage.setItem(key, panel().style.width)
    } catch {
      /* Session-only resizing */
    }
  }
  useLayoutEffect(() => {
    const el = panel()
    try {
      el.style.width = localStorage.getItem(key) ?? ''
    } catch {
      /* Use the responsive default */
    }
    const observer = new ResizeObserver(() => report(el.offsetWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [key])
  function reset() {
    panel().style.removeProperty('width')
    remember()
  }
  return (
    <div
      ref={ref}
      className="divider"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={left ? 260 : 320}
      aria-valuemax={left ? 520 : 680}
      aria-valuetext={width + ' 像素'}
      tabIndex={0}
      title={'拖动调整' + label + '，双击恢复默认'}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        drag.current = { x: e.clientX, width: panel().offsetWidth }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const from = drag.current
        if (from) resize(from.width + (e.clientX - from.x) * (left ? 1 : -1))
      }}
      onLostPointerCapture={() => {
        drag.current = null
        remember()
      }}
      onDoubleClick={reset}
      onKeyDown={(e) => {
        if (e.key === 'Enter') reset()
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          resize(panel().offsetWidth + ((e.key === 'ArrowRight') === left ? 16 : -16))
          remember()
        }
      }}
    />
  )
}
