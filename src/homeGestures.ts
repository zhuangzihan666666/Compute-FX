import { useEffect, useRef, useState, type PointerEvent, type MouseEvent, type TouchEvent as ReactTouchEvent } from 'react'

export function useShortcuts(open: () => void) {
  const hold = useRef<{ id: number; x: number; y: number; timer: number } | null>(null)
  const opened = useRef(false)
  function cancel() {
    if (hold.current) window.clearTimeout(hold.current.timer)
    hold.current = null
  }
  useEffect(() => cancel, [])
  function show() {
    cancel()
    opened.current = true
    open()
  }
  // 已在编辑的输入框保留系统长按选词和粘贴菜单。
  const editing = (target: EventTarget) => target instanceof HTMLInputElement && target === document.activeElement
  return {
    onPointerDown(event: PointerEvent) {
      cancel()
      opened.current = false
      if (!event.isPrimary || event.button !== 0 || editing(event.target)) return
      hold.current = { id: event.pointerId, x: event.clientX, y: event.clientY,
        timer: window.setTimeout(show, 450) }
    },
    onPointerMove(event: PointerEvent) {
      const start = hold.current
      if (start && (event.pointerId !== start.id ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9)) cancel()
    },
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onPointerUp: cancel,
    onTouchEnd(event: ReactTouchEvent) {
      // 弹层已覆盖原触点，阻止松手合成点击，否则可能点中遮罩或菜单项。
      if (opened.current && event.cancelable) event.preventDefault()
    },
    onContextMenu(event: MouseEvent) {
      if (editing(event.target)) return
      event.preventDefault()
      show()
    },
  }
}

const threshold = 80

export function usePullRefresh(enabled: boolean, refresh: () => void) {
  const main = useRef<HTMLElement>(null)
  const [distance, setDistance] = useState(0)
  const latest = useRef(refresh)
  useEffect(() => { latest.current = refresh })

  useEffect(() => {
    const el = main.current!
    if (!enabled) return
    let origin: Touch | undefined
    let pulled = 0
    function cancel() {
      origin = undefined
      pulled = 0
      setDistance(0)
    }
    function start(e: TouchEvent) {
      cancel()
      if (window.scrollY > 0 || e.touches.length !== 1 ||
        (e.target as Element).closest('button, dialog, input:focus')) return
      origin = e.touches[0]
    }
    function move(e: TouchEvent) {
      if (!origin) return
      if (window.scrollY > 0 || e.touches.length !== 1) return cancel()
      const dy = e.touches[0].clientY - origin.clientY
      const dx = e.touches[0].clientX - origin.clientX
      // 只在页顶向下拖动时接管触控，普通上滑、横滑、双指缩放交还浏览器。
      if (!pulled && Math.hypot(dx, dy) < 6) return
      if (!pulled && (dy <= 0 || dy <= Math.abs(dx))) return cancel()
      if (e.cancelable) e.preventDefault()
      pulled = Math.max(0, dy)
      setDistance(pulled)
    }
    function end() {
      const trigger = pulled >= threshold
      cancel()
      if (trigger) latest.current()
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', cancel)
    return () => {
      cancel()
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', cancel)
    }
  }, [enabled])
  return { main, distance, ready: distance >= threshold }
}
