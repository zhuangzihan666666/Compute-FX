import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Sheet({ title, onClose, children, action, className = '' }: {
  title: string; onClose: () => void; children: ReactNode; className?: string; action?: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const start = useRef<number | undefined>(undefined)
  useEffect(() => {
    const element = dialog.current!
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = before
    }
  }, [])

  return <dialog ref={dialog} className={'sheet ' + className} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => {
      if (event.target !== dialog.current) return
      const box = event.currentTarget.getBoundingClientRect()
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) onClose()
    }}>
    <div className="handle" aria-hidden="true"
      onPointerDown={event => {
        start.current = event.clientY
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerUp={event => {
        if (start.current !== undefined && event.clientY - start.current > 42) onClose()
        start.current = undefined
      }}/>
    <div className="sheet-heading">
      <button className="icon glass" aria-label="关闭" onClick={onClose}><X size={21}/></button>
      <h2>{title}</h2>
      <div className="sheet-action">{action}</div>
    </div>
    {children}
  </dialog>
}
