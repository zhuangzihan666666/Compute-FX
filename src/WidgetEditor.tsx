import { useState } from 'react'
import { ArrowLeftRight, ChevronDown, Plus } from 'lucide-react'
import { CurrencyMenu } from './CurrencyMenu'
import { Flag } from './Flag'
import { dismissSheet, Sheet } from './Sheet'
import { availableCurrencies } from './rates'
import type { State } from './state'
import { widgetSnapshot, type WidgetConfig, type WidgetPair } from './widget'

type Position = { index: 0 | 1; side: keyof WidgetPair }

function title({ index, side }: Position) {
  return (index === 0 ? '第一组' : '第二组') + (side === 'from' ? '原币种' : '目标币种')
}

export function WidgetEditor({ state, save, close }: {
  state: State; save: (config: WidgetConfig) => void; close: () => void
}) {
  const [draft, setDraft] = useState(state.widget)
  const [choosing, setChoosing] = useState<Position | null>(null)
  const [manual, setManual] = useState(false)
  const snapshot = state.library[state.source]!
  const { label, date, quotes } = widgetSnapshot(draft, state.source, snapshot)

  function changePair(index: 0 | 1, pair: WidgetPair) {
    const pairs: WidgetConfig['pairs'] = [...draft.pairs]
    pairs[index] = pair
    setDraft({ ...draft, pairs })
  }

  function currency(index: 0 | 1, side: keyof WidgetPair) {
    const code = draft.pairs[index][side]
    return <button aria-label={title({ index, side })} aria-haspopup="dialog"
      onClick={() => setChoosing({ index, side })}>
      <Flag code={code}/>{code}<ChevronDown size={16}/>
    </button>
  }

  function add() {
    // 保存两组币种后再请求桌面确认，保证系统预览与应用内预览相同。
    save(draft)
    if (window.ComputeAndroid?.requestPinWidget?.(draft.columns)) dismissSheet()
    else setManual(true)
  }

  return <><Sheet title="桌面小部件" className="widget-editor" onClose={close}
    action={<button className="primary" onClick={() => dismissSheet(() => { save(draft); close() })}>保存</button>}>
    <div className="scroll settings">
      <div className="widget-preview" data-columns={draft.columns} aria-label="小部件预览">
        <strong>常用汇率</strong>
        {quotes.map((quote, index) => <div key={index}>{quote}</div>)}
        <small>{label} · {date}</small>
      </div>
      <div className="segments" aria-label="小部件尺寸">
        {([4, 5] as const).map(n => <button key={n} aria-pressed={draft.columns === n}
          onClick={() => setDraft({ ...draft, columns: n })}>2 行 × {n} 列</button>)}
      </div>
      <h3>显示币种</h3>
      <div className="pairs">
        {([0, 1] as const).map(index => {
          const { from, to } = draft.pairs[index]
          return <div key={index} className="widget-pair">
            {currency(index, 'from')}
            <button className="swap" aria-label={index === 0 ? '对调第一组' : '对调第二组'}
              onClick={() => changePair(index, { from: to, to: from })}><ArrowLeftRight size={19}/></button>
            {currency(index, 'to')}
          </div>
        })}
      </div>
      <p className="hint">保存会更新桌面上所有小部件的币种。尺寸仅用于新添加的小部件。</p>
      {manual && <p role="alert" className="hint">当前桌面无法直接添加。请长按桌面空白处，进入「小部件」或「小组件」，找到「汇率换算」，选择 2 行 × {draft.columns} 列。</p>}
      <button className="primary" onClick={add}><Plus size={21}/>添加到桌面</button>
    </div>
  </Sheet>
  {choosing && <CurrencyMenu title={title(choosing)} selected={draft.pairs[choosing.index][choosing.side]}
    list={availableCurrencies(state.list, snapshot.rates)}
    choose={code => {
      const { index, side } = choosing
      const pair = draft.pairs[index]
      // 选中另一端的币种等同于对调，避免产生没有参考意义的同币种报价。
      const other = side === 'from' ? 'to' : 'from'
      changePair(index, pair[other] === code ? { from: pair.to, to: pair.from } : { ...pair, [side]: code })
    }} close={() => setChoosing(null)}/>}
  </>
}
