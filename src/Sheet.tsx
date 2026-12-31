import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'

type Dismiss = (done?: () => void) => void
const stack: Dismiss[] = []

export function registerDismiss(dismiss: Dismiss) {
  stack.push(dismiss)
  return () => { stack.splice(stack.indexOf(dismiss), 1) }
}

// 各种关闭入口都交给最上层。动画完成前保留原生对话框和焦点锁，避免事件落到下一层。
export function dismissSheet(done?: () => void) {
  const top = stack.at(-1)
  if (!top) return false
  top(done)
  return true
}

function offset(element: HTMLElement) {
  const transform = getComputedStyle(element).transform
  return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42
}

export function Sheet({ title, onClose, children, action, className = '' }: {
  title: string; onClose: () => void; children: ReactNode; className?: string; action?: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const drag = useRef<{ id: number; origin: number } | null>(null)
  const close = useRef(onClose)
  useLayoutEffect(() => { close.current = onClose })

  useLayoutEffect(() => {
    const element = dialog.current!
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    // 居中的宽屏弹层还要越过底部空白，不能只移动自身高度。
    const distance = () => window.innerHeight - element.offsetTop + 32
    if (!reduce) {
      element.animate([{ transform: `translateY(${distance()}px)` }, { transform: 'none' }],
        { duration: 290, easing: 'cubic-bezier(.18,.82,.25,1)' })
    }

    const dismiss: Dismiss = (done = close.current) => {
      if (element.dataset.closing) return
      drag.current = null
      const y = offset(element)
      element.dataset.closing = 'true'
      element.removeAttribute('data-dragging')
      element.style.setProperty('--shade', '0')
      element.inert = true
      if (reduce) return done()
      const exit = element.animate([
        { transform: `translateY(${y}px)` },
        { transform: `translateY(${Math.max(y, distance())}px)` },
      ], { duration: 240, easing: 'cubic-bezier(.4,0,.9,.65)', fill: 'forwards' })
      exit.id = 'sheet-exit'
      exit.onfinish = done
    }
    const unregister = registerDismiss(dismiss)
    return () => {
      unregister()
      element.getAnimations().forEach(animation => animation.cancel())
      element.close()
      document.body.style.overflow = before
    }
  }, [])

  function move(event: PointerEvent) {
    const el = dialog.current!
    if (drag.current?.id !== event.pointerId) return
    const y = Math.max(0, event.clientY - drag.current.origin)
    el.style.transform = `translateY(${y}px)`
    el.style.setProperty('--shade', String(Math.max(0, 1 - y / el.offsetHeight)))
    return y
  }

  function release(event: PointerEvent) {
    if (drag.current?.id !== event.pointerId) return
    const el = dialog.current!
    const y = event.type === 'pointerup' ? move(event)! : 0
    drag.current = null
    delete el.dataset.dragging
    // 短弹层与长列表使用不同距离。系统取消触控、丢失捕获或拉动不足时回弹。
    const threshold = Math.min(130, Math.max(60, el.offsetHeight * .22))
    if (y >= threshold) return dismissSheet()
    el.style.transform = ''
    el.style.removeProperty('--shade')
  }

  return <dialog ref={dialog} className={'sheet ' + className} aria-label={title}
    onCancel={event => { event.preventDefault(); dismissSheet() }}
    onClick={event => {
      if (event.target !== dialog.current) return
      const box = event.currentTarget.getBoundingClientRect()
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dismissSheet()
    }}>
    <div className="handle" aria-hidden="true"
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || drag.current) return
        const el = dialog.current!
        const y = offset(el)
        el.dataset.dragging = 'true'
        el.getAnimations().forEach(animation => animation.cancel())
        drag.current = { id: event.pointerId, origin: event.clientY - y }
        event.currentTarget.setPointerCapture(event.pointerId)
        move(event)
      }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}/>
    <div className="sheet-heading">
      <button className="icon glass" aria-label="关闭" onClick={() => dismissSheet()}><X size={21}/></button>
      <h2>{title}</h2>
      <div className="sheet-action">{action}</div>
    </div>
    {children}
  </dialog>
}
