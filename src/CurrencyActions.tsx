import { useState } from 'react'
import { Pin, PinOff, ChevronRight, Copy, CopyPlus, ReceiptText } from 'lucide-react'
import type { Code } from './currencies'
import type { State } from './state'
import { convert, displayAmount, feeEstimate, quoteLabel } from './money'
import { availableCurrencies } from './rates'
import { Flag } from './Flag'
import { CurrencyMenu } from './CurrencyMenu'
import { dismissSheet, Sheet } from './Sheet'

export function Shortcuts({ state, code, close, pin, fees, notify }: {
  state: State; code: Code; close: () => void; pin: () => void; fees: () => void; notify: (msg: string) => void
}) {
  const { base, amount, digits, list } = state
  const pinned = state.pinned.includes(code)
  const { rates } = state.library[state.source]!
  const shown = (currency: Code) =>
    displayAmount(convert(amount, base, currency, rates), digits, currency === base)
  // 长按基准行时一次复制全部目标，其他行只复制对应的一组换算。
  const targets = code === base ? list.filter(c => c !== base) : [code]
  const result = targets.map(c => shown(base) + ' ' + base + ' ≈ ' + shown(c) + ' ' + c).join('\n')
  const [manual, setManual] = useState('')

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      // 部分 WebView 和非 HTTPS 页面禁用剪贴板，保留可选中文本供系统复制。
      setManual(value)
      return
    }
    dismissSheet(() => { close(); notify('已复制到剪贴板') })
  }

  return <Sheet title={code + ' 快捷操作'} onClose={close}>
    <div className="scroll quick">
      <button className="option" onClick={() => copy(shown(code).replaceAll(',', ''))}>
        <Copy/>复制金额<span className="tail">{shown(code)}</span>
      </button>
      <button className="option" onClick={() => copy(result)}>
        <CopyPlus/>复制换算结果<span className="tail">{code === base ? targets.length + ' 项' : base + ' → ' + code}</span>
      </button>
      <button className="option" onClick={pin}>
        {pinned ? <><PinOff/>取消置顶</> : <><Pin/>置顶货币</>}
      </button>
      <button className="option" onClick={() => dismissSheet(fees)}><ReceiptText/>手续费计算</button>
      {manual && <label className="manual-copy">无法自动复制，请选择下方文本复制
        <textarea readOnly value={manual} onFocus={event => event.target.select()}/>
      </label>}
    </div>
  </Sheet>
}

export function Fees({ state, target, close }: { state: State; target: Code; close: () => void }) {
  const { base, list, digits } = state
  const { rates } = state.library[state.source]!
  const [mode, setMode] = useState<'card' | 'exchange'>('card')
  const [from, setFrom] = useState(base)
  const [to, setTo] = useState(target)
  const [choosing, setChoosing] = useState<'from' | 'to' | null>(null)
  const [amount, setAmount] = useState(state.amount)
  const [percent, setPercent] = useState('')
  const [fixed, setFixed] = useState('')
  const paying = mode === 'card'
  const labels = { from: paying ? '消费币种' : '换出币种', to: paying ? '扣款币种' : '到账币种' }
  let quote = from === to ? '同币种结算，无需换汇' : '暂无汇率'
  let estimate
  let error
  try {
    // 只切换消费币种时保留原数字和费用。同币种直接按原金额计费，不依赖外汇报价。
    if (from !== to) quote = quoteLabel(from, to, rates)
    estimate = feeEstimate(amount, from, to, rates, percent, fixed, mode)
  } catch (err) { error = (err as Error).message }

  function field(name: string, unit: string, value: string, change: (value: string) => void, selectable = false) {
    return <div className="fee-line">
      <label htmlFor={'fee-' + name}>{name}</label>
      <input id={'fee-' + name} inputMode="decimal" placeholder="0" value={value}
        onChange={event => change(event.target.value)} onFocus={event => event.target.select()}/>
      {selectable ? <button className="fee-currency" onClick={() => setChoosing('from')}
        aria-label={labels.from} aria-haspopup="dialog">
        <Flag code={from}/>{from}<ChevronRight size={17}/>
      </button> : <span>{unit}</span>}
    </div>
  }

  return <><Sheet title="手续费计算" onClose={close} className="fees">
    <div className="scroll settings">
      <div className="segments">
        <button aria-pressed={paying} onClick={() => setMode('card')}>刷卡支付</button>
        <button aria-pressed={!paying} onClick={() => setMode('exchange')}>换汇到账</button>
      </div>
      <div className="fee-group">
        {field(paying ? '消费金额' : '换出金额', from, amount, setAmount, true)}
        <button className="fee-line" onClick={() => setChoosing('to')} aria-label={labels.to} aria-haspopup="dialog">
          {labels.to}<span className="fee-currency"><Flag code={to}/>{to}<ChevronRight size={17}/></span>
        </button>
        {field('费率', '%', percent, setPercent)}
        {field('固定费用', to, fixed, setFixed)}
      </div>
      <p className="hint">{quote} · {paying ? '另加手续费' : '扣除手续费后到账'}</p>
      {estimate ? <div className="fee-group" aria-live="polite">
        <div className="fee-line">{from === to ? '原始金额' : '换算金额'}<span>{displayAmount(estimate.gross, digits)} {to}</span></div>
        <div className="fee-line">手续费<span>{displayAmount(estimate.fee, digits)} {to}</span></div>
        <div className="fee-line total">{paying ? '预计支付' : '预计到账'}<span>{displayAmount(estimate.total, digits)} {to}</span></div>
      </div> : <p className="error" role="alert">{error}</p>}
    </div>
  </Sheet>
  {choosing && <CurrencyMenu title={labels[choosing]} list={availableCurrencies(list, rates)}
    selected={choosing === 'from' ? from : to}
    choose={code => {
      if (choosing === 'from') return setFrom(code)
      // 切换结算币种时，原固定费用的单位已失效，百分比和原币金额仍然适用。
      if (code !== to) setFixed('')
      setTo(code)
    }} close={() => setChoosing(null)}/>}
  </>
}
