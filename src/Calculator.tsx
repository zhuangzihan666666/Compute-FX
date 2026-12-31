import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Delete, Equal, Minus, Plus, Divide, X } from 'lucide-react'
import { hasOperator, operators, pressKey, solve, startCalc, type Calc } from './calculation'
import { Flag } from './Flag'
import { CurrencyPopover } from './CurrencyMenu'
import { Sheet } from './Sheet'
import type { Code } from './currencies'

const keypad = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', '=']
const icons: Record<string, React.ReactNode> = {
  '⌫': <Delete />, '÷': <Divide />, '×': <X />, '−': <Minus />, '+': <Plus />, '=': <Equal />,
}
const keyboard: Record<string, string> = {
  '/': '÷', '*': '×', '-': '−', Enter: '=', Backspace: '⌫', Delete: 'AC',
}

export function Calculator({ base, amount, list, saved, apply, close }: {
  base: Code; amount: string; list: Code[]; saved?: Calc
  apply: (code: Code, amount: string, calculation: Calc) => void; close: () => void
}) {
  const [calc, setCalc] = useState(() => saved ?? startCalc(amount))
  // 选择币种只改变填入目标。算式保持原样，关闭弹层时也不改动主页。
  const [choosing, setChoosing] = useState(false)
  const [target, setTarget] = useState(base)
  const [error, setError] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const output = useRef<HTMLDivElement>(null)

  let preview = calc.last
  if (hasOperator(calc.text) && !operators.includes(calc.text.slice(-1))) {
    try { preview = '= ' + solve(calc.text) }
    catch (err) { preview = (err as Error).message }
  }

  function input(key: string) {
    try {
      setError('')
      // 填入只求出主页需要的金额，保留当前算式、预览和后续输入方式。只有等号会折叠算式。
      if (key === 'apply') apply(target, solve(calc.text), calc)
      else setCalc(pressKey(calc, key))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  useEffect(() => {
    output.current!.scrollLeft = output.current!.scrollWidth
    function onKey(event: KeyboardEvent) {
      if (choosing || output.current?.closest('[data-closing]') || event.metaKey || event.ctrlKey || event.altKey) return
      const key = keyboard[event.key] || event.key
      if (![...keypad, ...operators, '⌫', 'AC'].includes(key)) return
      event.preventDefault()
      input(key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const button = (key: string) => <button key={key}
    aria-label={key === '⌫' ? '退格' : key} onClick={() => input(key)}
    className={key === '=' ? 'equals' : key === '⌫' ? 'erase' : ''}>
    {icons[key] || key}
  </button>

  return <><Sheet title="计算器" className="calculator" onClose={close}
    action={<button className="primary" onClick={() => input('apply')}>填入 {target}</button>}>
    <div className="calc-toolbar">
      <button ref={trigger} aria-expanded={choosing} className="target-picker" aria-label="填入币种" aria-haspopup="dialog" onClick={() => setChoosing(true)}>
        <Flag code={target}/>{target}<ChevronDown size={15}/>
      </button>
      <button className="clear" onClick={() => input('AC')}>清空</button>
    </div>
    <div className="screen">
      <div ref={output} aria-label="算式" className={calc.text.length > 12 ? 'long' : ''}>
        {calc.text.replace(/^-/, '−').replace(/([÷×−+])/g, ' $1 ').trim()}
      </div>
      <output aria-live="polite" className={error ? 'error' : ''}>{error || preview}</output>
    </div>
    <div className="keyboard">
      <div className="numbers">{keypad.map(button)}</div>
      <div className="operators">{['⌫', ...operators].map(button)}</div>
    </div>
  </Sheet>
  {choosing && <CurrencyPopover anchor={trigger.current!} list={list} selected={target}
    choose={setTarget} close={() => setChoosing(false)}/>}</>
}
