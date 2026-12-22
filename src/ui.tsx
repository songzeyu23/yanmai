import { useEffect, useRef, type ReactNode } from 'react'
import { X, LoaderCircle } from 'lucide-react'
export function Dialog({
  title,
  sub,
  children,
  foot,
  close,
  wide = '',
  first = false,
}: {
  title: string
  sub?: string
  children: ReactNode
  foot?: ReactNode
  close?: () => void
  wide?: string
  first?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide + (first ? ' first' : '')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
    >
      <div className="modalhead">
        <div>
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {close && (
          <button className="icon" title="关闭" onClick={close}>
            <X />
          </button>
        )}
      </div>
      <div className="modalbody">{children}</div>
      {foot && <footer>{foot}</footer>}
    </dialog>
  )
}
export function Confirm({
  title,
  body,
  ok,
  cancel = '取消',
  yes,
  no,
  danger = false,
}: {
  title: string
  body: ReactNode
  ok: string
  cancel?: string
  yes: () => void
  no: () => void
  danger?: boolean
}) {
  return (
    <Dialog
      title={title}
      close={no}
      foot={
        <>
          <button onClick={no}>{cancel}</button>
          <button className={danger ? 'danger' : 'primary'} onClick={yes}>
            {ok}
          </button>
        </>
      }
    >
      <div className="message">{body}</div>
    </Dialog>
  )
}
export function Loading() {
  return <LoaderCircle className="spin" />
}
export type Close = { close: () => void }
