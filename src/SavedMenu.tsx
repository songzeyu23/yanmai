import { useRef } from 'react'
import { Ellipsis, Copy, SquarePen, Trash2 } from 'lucide-react'
import type { Tree } from './model'

export function SavedMenu({
  tree,
  rename,
  copy,
  remove,
}: {
  tree: Tree
  rename: () => void
  copy: () => void
  remove: () => void
}) {
  const menu = useRef<HTMLDivElement>(null)
  const id = 'saved-menu-' + tree.id
  const running = tree.task?.state === '编码中'
  return (
    <>
      <button
        className="icon more"
        title="更多操作"
        aria-label={tree.frame.name + ' 更多操作'}
        popoverTarget={id}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const style = menu.current!.style
          style.left = Math.max(6, rect.right - 136) + 'px'
          const above = rect.bottom + 146 > window.innerHeight
          style.top = above ? 'auto' : rect.bottom + 4 + 'px'
          style.bottom = above ? window.innerHeight - rect.top + 4 + 'px' : 'auto'
        }}
      >
        <Ellipsis />
      </button>
      <div
        id={id}
        className="saved-menu"
        ref={menu}
        popover="auto"
        onClick={() => menu.current?.hidePopover()}
      >
        <button onClick={rename}>
          <SquarePen />
          重命名
        </button>
        <button onClick={copy}>
          <Copy />
          复制
        </button>
        <button
          className="destructive"
          disabled={running}
          title={running ? '编码结束后可删除' : undefined}
          onClick={remove}
        >
          <Trash2 />
          删除
        </button>
      </div>
    </>
  )
}
