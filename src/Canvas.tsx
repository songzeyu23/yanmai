import { useLayoutEffect, useRef, useState } from 'react'
import { Minus, Plus, Maximize, ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
import { createPortal } from 'react-dom'
import { Chapter, Phrase } from './PrintMarks'
import { flatten, depth, type Branch } from './model.ts'

type Box = { x: number; y: number; node: Branch; parent?: Box; ordinal: number }

// The reading pane uses the same curves as the full tree.
function routes(boxes: Box[], w: number, h: number, trail: string[]) {
  const paths = ['', '']
  for (const { parent, x, y, node } of boxes) {
    if (!parent) continue
    const sx = parent.x + w,
      sy = parent.y + h / 2,
      ty = y + h / 2
    const reach = (x - sx) * 0.47
    const d = `M${sx} ${sy} C${sx + reach} ${sy} ${x - reach} ${ty} ${x} ${ty}`
    paths[trail.includes(node.id) ? 1 : 0] += d
  }
  return paths
}
export function Canvas({
  roots,
  compact = false,
  initialDepth,
  locate = false,
  target,
  toolbar,
}: {
  roots: Branch[]
  compact?: boolean
  initialDepth?: number
  locate?: boolean
  target?: string
  toolbar?: HTMLDivElement | null
}) {
  const rows = flatten(roots)
  const full = !compact && !locate
  const [fold, setFold] = useState<string[]>(() => {
    const limit = initialDepth ?? (rows.length > 18 && !locate ? (compact ? 2 : 1) : Infinity)
    return rows
      .filter((r) => r.path.length === limit && r.node.children.length)
      .map((r) => r.node.id)
  })
  const [zoom, setZoom] = useState<number>()
  const outer = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const drag = useRef<{ x: number; y: number }>(null)
  const [hovered, trace] = useState<string>()
  const highlight =
    rows.find((r) => r.node.id === (locate ? target : hovered))?.path.map((n) => n.id) ?? []
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([{ contentRect: r }]) => setSize({ w: r.width, h: r.height }))
    ro.observe(outer.current!)
    return () => ro.disconnect()
  }, [])
  const boxes: Box[] = []
  const columns = Math.max(1, (locate && highlight.length) || depth(rows))
  const tight = locate && size.w < columns * 200
  // Fit by tightening the spaces before shrinking Chinese glyphs.
  const cell = rows.some((r) => r.node.name.length > 6) ? 180 : 156
  const gap = compact
    ? 29
    : locate
      ? tight
        ? 24
        : 64
      : Math.min(260, Math.max(56, (size.w * 0.86 - columns * cell) / Math.max(1, columns - 1)))
  const pad = compact || locate ? 8 : 16
  const available = (size.w - pad * 2 - 12 - (columns - 1) * gap) / columns
  const w = compact ? 90 : locate ? Math.max(83, Math.min(142, Math.floor(available))) : cell
  const h = locate ? 27 : compact ? 32 : 44
  const dx = w + gap
  const dy = compact
    ? 44
    : locate
      ? Math.max(29, Math.min(43, Math.floor((size.h - 2 * pad - h) / 4)))
      : Math.max(45, Math.min(61, Math.round((size.h - 42) / 10.6)))
  let cursor = 0
  function lay(nodes: Branch[], d = 0, parent?: Box) {
    return nodes.map((node, i) => {
      const box: Box = { node, x: d * dx, y: 0, parent, ordinal: i + 1 }
      boxes.push(box)
      if (
        !fold.includes(node.id) &&
        node.children.length &&
        (!locate || !target || highlight.includes(node.id))
      ) {
        const local = locate && target && node.children.length > 3
        const idx = node.children.findIndex((c) => highlight.includes(c.id))
        const from = Math.max(0, Math.min(idx - 1, node.children.length - 3))
        const kids: Box[] = lay(
          local ? node.children.slice(from, from + 3) : node.children,
          d + 1,
          box,
        )
        box.y = (kids[0].y + kids[kids.length - 1].y) / 2
        const middle = kids[Math.floor(kids.length / 2)]
        if (Math.abs(middle.y - box.y) < dy / 3) box.y = middle.y
        cursor += dy * (locate ? 0 : compact ? 0.27 : 0.65)
      } else {
        box.y = cursor
        cursor += dy
      }
      return box
    })
  }
  lay(locate && target ? roots.filter((n) => highlight.includes(n.id)) : roots)
  // Centre the printed words, excluding unused label space on the final column.
  const end = Math.max(...boxes.map((b) => b.x), 0)
  const shortLeaves =
    full &&
    end > 0 &&
    boxes.every((b) => b.x !== end || (b.node.children.length === 0 && b.node.name.length <= 5))
  const compactLeafWidth = Math.min(
    160,
    Math.max(90, ...boxes.filter((b) => b.x === end).map((b) => b.node.name.length * 15 + 26)),
  )
  const finalWidth = compact ? compactLeafWidth : shortLeaves ? 118 : w
  const width = end + finalWidth + 12,
    height = Math.max(...boxes.map((b) => b.y), 0) + h
  const reserved = compact ? 38 : 0
  const fit = Math.max(
    rows.length <= 13 ? (compact ? 0.55 : 0.62) : compact ? 0.75 : 0.78,
    Math.min(1, (size.w - 2 * pad) / width, (size.h - 2 * pad - reserved) / height),
  )
  const scale = zoom ?? (locate ? Math.max(0.93, fit) : fit)
  const left = Math.max(pad, (size.w - width * scale) / 2),
    top = Math.max(pad, (size.h - height * scale - reserved) / 2)
  useLayoutEffect(() => {
    const el = outer.current!,
      b = boxes.find((b) => b.node.id === target)
    el.scrollTo({
      left: b ? left + (b.x + w) * scale - size.w + 26 : (el.scrollWidth - size.w) / 2,
      top: b ? top + ((boxes[0].y + b.y + h) / 2) * scale - size.h / 2 : 0,
    })
  }, [target, scale, size.w, size.h, roots])
  const all = fold.length > 0
  const tools = (
    <div className="zoom">
      <button title="缩小" onClick={() => setZoom(Math.max(0.3, scale - 0.1))}>
        <Minus />
      </button>
      <button title="重置为 100%" onClick={() => setZoom(1)}>
        {Math.round(scale * 100)}%
      </button>
      <button title="放大" onClick={() => setZoom(Math.min(2, scale + 0.1))}>
        <Plus />
      </button>
      <i />
      <button
        title="适应窗口"
        onClick={() => {
          setZoom(
            Math.max(
              0.15,
              Math.min(1, (size.w - 2 * pad) / width, (size.h - 2 * pad - reserved) / height),
            ),
          )
          outer.current?.scrollTo(0, 0)
        }}
      >
        <Maximize />
      </button>
      {depth(rows) > 1 && (
        <button
          title={all ? '全部展开' : '折叠至首层'}
          onClick={() => {
            setFold(all ? [] : roots.map((b) => b.id))
            setZoom(undefined)
          }}
        >
          {all ? <ChevronsUpDown /> : <ChevronsDownUp />}
        </button>
      )}
    </div>
  )
  return (
    <div className={'canvas' + (compact ? ' compact' : '') + (locate ? ' locate' : '')}>
      {full && (
        <div className="registration" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      <div
        className="pan"
        ref={outer}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return
          const el = e.currentTarget
          drag.current = { x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop }
          el.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (drag.current)
            e.currentTarget.scrollTo(drag.current.x - e.clientX, drag.current.y - e.clientY)
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <div
          style={{
            width: left * 2 + width * scale,
            height: top * 2 + height * scale + reserved,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left,
              top,
              width,
              height,
              transform: 'scale(' + scale + ')',
              transformOrigin: 'top left',
            }}
          >
            <svg className="branches" aria-hidden="true" width={width} height={height}>
              {routes(boxes, w, h, highlight).map(
                (d, i) =>
                  d && (
                    <path
                      key={i}
                      d={d}
                      fill="none"
                      className={i ? 'lit' : undefined}
                      vectorEffect="non-scaling-stroke"
                    />
                  ),
              )}
            </svg>
            {boxes.map(({ x, y, node, parent, ordinal }) => (
              <div
                key={node.id}
                className={
                  'node' +
                  (!parent ? ' rootnode' : node.children.length ? ' branch-node' : ' leaf-node') +
                  (highlight.includes(node.id) ? ' lit' : '') +
                  (node.id === target ? ' target' : '') +
                  (full && node.name.length > 5 ? ' long-label' : '')
                }
                onPointerEnter={
                  locate
                    ? undefined
                    : (event) => {
                        if (event.pointerType === 'mouse' && !event.buttons) trace(node.id)
                      }
                }
                onPointerLeave={locate ? undefined : () => trace(undefined)}
                onFocus={locate ? undefined : () => trace(node.id)}
                onBlur={locate ? undefined : () => trace(undefined)}
                style={{ left: x, top: y, width: x === end ? finalWidth : w, height: h }}
                title={node.name}
              >
                {parent && <span className="port inlet" aria-hidden="true" />}
                {locate &&
                  node.children.length > 0 &&
                  highlight.includes(node.id) &&
                  node.id !== target && <span className="port outlet" aria-hidden="true" />}
                {full && parent && node.children.length > 0 && <Chapter index={ordinal} />}
                <span className="ellipsis">{full ? <Phrase text={node.name} /> : node.name}</span>
                {!locate && node.children.length > 0 && (
                  <button
                    aria-expanded={!fold.includes(node.id)}
                    title={(fold.includes(node.id) ? '展开' : '折叠') + node.name}
                    onClick={() =>
                      setFold((all) =>
                        all.includes(node.id)
                          ? all.filter((k) => k !== node.id)
                          : [...all, node.id],
                      )
                    }
                  >
                    {fold.includes(node.id) ? <Plus /> : <Minus />}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      {!locate && (toolbar ? createPortal(tools, toolbar) : compact ? tools : null)}
    </div>
  )
}
