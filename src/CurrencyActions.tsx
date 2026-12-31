import { useState } from 'react'
import { ArrowUpToLine, ChevronRight, Copy, CopyPlus, ReceiptText } from 'lucide-react'
import type { Code } from './currencies'
import type { State } from './state'
import { convert, displayAmount, feeEstimate, quoteLabel } from './money'
import { Flag } from './Flag'
import { CurrencyMenu } from './CurrencyMenu'
import { dismissSheet, Sheet } from './Sheet'

export function Shortcuts({ state, code, close, pin, fees, notify }: {
  state: State; code: Code; close: () => void; pin: () => void; fees: () => void; notify: (msg: string) => void
}) {
  const { base, amount, digits, list } = state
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
      <button className="option" disabled={list[0] === code} onClick={pin}>
        <ArrowUpToLine/>{list[0] === code ? '已在顶部' : '置顶货币'}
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
  const [to, setTo] = useState(target)
  const [choosing, setChoosing] = useState(false)
  const [amount, setAmount] = useState(state.amount)
  const [percent, setPercent] = useState('')
  const [fixed, setFixed] = useState('')
  const paying = mode === 'card'
  const currencyLabel = paying ? '扣款币种' : '到账币种'
  let estimate
  let error
  try {
    estimate = feeEstimate(amount, base, to, rates, percent, fixed, mode)
  } catch (err) { error = (err as Error).message }

  function field(name: string, unit: string, value: string, change: (value: string) => void) {
    return <label className="fee-line">{name}
      <input inputMode="decimal" placeholder="0" aria-label={name} value={value}
        onChange={event => change(event.target.value)} onFocus={event => event.target.select()}/>
      <span>{unit}</span>
    </label>
  }

  return <><Sheet title="手续费计算" onClose={close} className="fees">
    <div className="scroll settings">
      <div className="segments">
        <button aria-pressed={paying} onClick={() => setMode('card')}>刷卡支付</button>
        <button aria-pressed={!paying} onClick={() => setMode('exchange')}>换汇到账</button>
      </div>
      <div className="fee-group">
        {field(paying ? '消费金额' : '换出金额', base, amount, setAmount)}
        <button className="fee-line" onClick={() => setChoosing(true)} aria-label={currencyLabel} aria-haspopup="dialog">
          {currencyLabel}<span className="tail"><Flag code={to}/>{to}<ChevronRight size={17}/></span>
        </button>
        {field('费率', '%', percent, setPercent)}
        {field('固定费用', to, fixed, setFixed)}
      </div>
      <p className="hint">{quoteLabel(base, to, rates)} · {paying ? '手续费在换算金额上加收' : '手续费从换算金额中扣除'}</p>
      {estimate ? <div className="fee-group" aria-live="polite">
        <div className="fee-line">换算金额<span>{displayAmount(estimate.gross, digits)} {to}</span></div>
        <div className="fee-line">手续费<span>{displayAmount(estimate.fee, digits)} {to}</span></div>
        <div className="fee-line total">{paying ? '预计支付' : '预计到账'}<span>{displayAmount(estimate.total, digits)} {to}</span></div>
      </div> : <p className="error" role="alert">{error}</p>}
    </div>
  </Sheet>
  {choosing && <CurrencyMenu title={currencyLabel} list={list.filter(c => c !== base)} selected={to}
    choose={code => {
      // 切换结算币种时，原固定费用的单位已失效，百分比和原币金额仍然适用。
      if (code !== to) setFixed('')
      setTo(code)
    }} close={() => setChoosing(false)}/>}
  </>
}
