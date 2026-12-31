import { useLayoutEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { currencies, matches, type Code } from './currencies'
import { Flag } from './Flag'
import { SearchBox } from './Lists'
import { dismissSheet, registerDismiss, Sheet } from './Sheet'

export function CurrencyPopover({ anchor, list, selected, choose, close }: {
  anchor: HTMLButtonElement; list: Code[]; selected: Code; choose: (code: Code) => void; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const onClose = useRef(close)
  useLayoutEffect(() => { onClose.current = close })

  useLayoutEffect(() => {
    const menu = dialog.current!
    menu.showModal()
    // 跟随按钮定位，横屏或窗口变小时让列表在剩余空间内滚动。
    const position = () => {
      const rect = anchor.getBoundingClientRect()
      const top = rect.bottom + 3
      menu.style.left = Math.max(8, rect.left - 8) + 'px'
      menu.style.top = top + 'px'
      menu.style.setProperty('--available', Math.max(0, innerHeight - top - 8) + 'px')
    }
    position()
    // 快速连点时计算器可能仍在入场，动画完成后校正菜单位置。
    anchor.closest('.sheet')?.getAnimations().forEach(animation => {
      animation.finished.then(() => { if (menu.open) position() }, () => {})
    })
    window.addEventListener('resize', position)
    // 与底层计算器共享返回栈，系统返回键只收起菜单。
    const unregister = registerDismiss((done = onClose.current) => done())
    return () => {
      unregister()
      window.removeEventListener('resize', position)
      menu.close()
    }
  }, [anchor])

  return <dialog ref={dialog} className="currency-popover" aria-label="填入币种"
    onCancel={e => { e.preventDefault(); dismissSheet() }}
    onClick={e => { if (e.target === e.currentTarget) dismissSheet() }}>
    {/* 直接沿用主页顺序，当前币种只打勾，不置顶。 */}
    {list.map(code => <button key={code} aria-label={code + ' ' + currencies[code].name}
      aria-pressed={selected === code} onClick={() => { choose(code); dismissSheet() }}>
      <Flag code={code}/><b>{code}</b>
      {selected === code && <Check size={18}/>}
    </button>)}
  </dialog>
}

export function CurrencyMenu({ title, list, selected, choose, close }: {
  title: string; list: Code[]; selected: Code; choose: (code: Code) => void; close: () => void
}) {
  const [search, setSearch] = useState('')
  const visible = list.filter(code => matches(code, search))
  return <Sheet title={title} className="currency-menu" onClose={close}>
    {list.length > 8 && <SearchBox value={search} onChange={setSearch}/>}
    <div className="scroll">
      {visible.map(code => <button key={code} className="option" aria-pressed={selected === code}
        onClick={() => { choose(code); dismissSheet() }}>
        <Flag code={code}/><b>{code}</b><span>{currencies[code].name}</span>
        {selected === code && <Check className="tail" size={20}/>}
      </button>)}
      {!visible.length && <p className="empty">没有找到匹配的货币</p>}
    </div>
  </Sheet>
}
