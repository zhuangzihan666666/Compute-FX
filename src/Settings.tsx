import { useState } from 'react'
import { Check, ChevronRight, Cloud, LayoutGrid, Link2, SlidersHorizontal } from 'lucide-react'
import { codes, currencies, matches, type Code } from './currencies'
import { sourceNames, rebase, validRate, type Snapshot, type Source } from './rates'
import type { State } from './state'
import { Flag } from './Flag'
import { CurrencyMenu } from './CurrencyMenu'
import { Sheet } from './Sheet'
import { SearchBox } from './Lists'

type Close = { close: () => void }
type SettingsProps = Close & {
  state: State
  choose: (source: Source) => void
  configure: (source: 'manual' | 'custom') => void
  setDigits: (digits: number) => void
  openWidget?: () => void
}

export function Settings({ state, choose, configure, close, setDigits, openWidget }: SettingsProps) {
  return <Sheet title="换算设置" onClose={close}>
    <div className="scroll settings">
      {openWidget && <button className="widget-entry" onClick={openWidget}>
        <LayoutGrid size={21}/>桌面小部件<span className="tail">设置与添加<ChevronRight size={16}/></span>
      </button>}
      <h3>汇率来源</h3>
      {(Object.keys(sourceNames) as Source[]).map(key => {
        const snapshot = state.library[key]
        const configurable = key === 'custom' || key === 'manual'
        const icon = key === 'manual' ? <SlidersHorizontal/> : key === 'custom' ? <Link2/> : <Cloud/>
        return <div className="source" key={key}>
          <button aria-pressed={key === state.source}
            onClick={() => !snapshot && configurable ? configure(key) : choose(key)}>
            {icon}
            <span>{sourceNames[key]}
              <small>{snapshot ? snapshot.date + (snapshot.checked ? '' : ' · 内置快照')
                : key === 'manual' ? '按币种填写并保存' : '连接自己的 HTTPS 数据源'}</small>
            </span>
            {key === state.source && <Check className="tail accent"/>}
          </button>
          {configurable && <button className="configure" aria-label={'配置' + sourceNames[key]}
            onClick={() => configure(key)}>{snapshot ? '编辑' : '配置'} <ChevronRight size={16}/></button>}
        </div>
      })}
      <h3>金额小数位数</h3>
      <div className="segments">
        {[0, 2, 4, 6].map(n => <button key={n} aria-pressed={state.digits === n}
          onClick={() => setDigits(n)}>{n} 位</button>)}
      </div>
      <p className="hint">汇率仅供参考。小额换算会自动增加显示位数。设置和汇率仅保存在本机。</p>
    </div>
  </Sheet>
}

type ManualProps = Close & { state: State; save: (value: Snapshot) => void }

export function Manual({ state, save, close }: ManualProps) {
  const saved = state.library.manual
  const [choosing, setChoosing] = useState(false)
  const [base, setBase] = useState(saved?.base ?? state.base)
  const [values, setValues] = useState<Partial<Record<Code, string>>>(() => {
    const rates = saved?.rates ?? rebase(state.library[state.source]!.rates, base)
    return Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, String(v)]))
  })
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const visible = [...new Set([...state.list, ...codes])].filter(code => code !== base && matches(code, search))
  function read() {
    const rates: Snapshot['rates'] = { [base]: 1 }
    for (const code of codes) {
      if (code === base || (!values[code] && !state.list.includes(code))) continue
      const value = Number(values[code])
      if (!validRate(value)) {
        setError('请为 ' + code + ' 填写有效的正数汇率')
        return null
      }
      rates[code] = value
    }
    setError('')
    return rates
  }
  function switchBase(next: Code) {
    const current = read()
    if (!current) return
    if (!current[next]) return setError('请先填写 ' + next + ' 的汇率')
    const rates = rebase(current, next)
    setBase(next)
    setValues(Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, String(v)])))
  }
  function submit() {
    const rates = read()
    if (!rates) return
    const now = new Date()
    save({ rates, base, date: now.toLocaleDateString('sv-SE'), checked: now.getTime() })
  }
  return <><Sheet title="手动汇率" onClose={close} className="manual"
    action={<button className="primary" onClick={submit} aria-label="保存并使用">保存</button>}>
    <div className="base-picker">1
      <button aria-label="报价基准" aria-haspopup="dialog" onClick={() => setChoosing(true)}>
        {base} {currencies[base].name}<ChevronRight size={16}/>
      </button>可兑换
    </div>
    <SearchBox value={search} onChange={setSearch}/>
    <div className="scroll">
      {visible.map(code => <label className="option" key={code}>
        <Flag code={code}/><b>{code}</b>
        <input inputMode="decimal" aria-label={code + ' 汇率'} value={values[code] ?? ''}
          placeholder="未填写" maxLength={26} onFocus={event => event.target.select()}
          onChange={e => {
            const value = e.target.value.normalize('NFKC')
            if (/^\d*\.?\d*$/.test(value)) setValues({ ...values, [code]: value })
          }}/>
      </label>)}
      {!visible.length && <p className="empty">未找到其他匹配的货币</p>}
    </div>
    {error && <p role="alert" className="error">{error}</p>}
  </Sheet>
  {choosing && <CurrencyMenu title="报价基准" list={codes} selected={base}
    choose={switchBase} close={() => setChoosing(false)}/>}</>
}

export function Custom({ endpoint, busy, error, save, close }: Close & {
  endpoint: string; busy: boolean; error: string; save: (url: string) => void
}) {
  const [url, setUrl] = useState(endpoint)
  return <Sheet title="自定义接口" onClose={close} className="custom" action={
    <button className="primary" disabled={busy || !url.trim()} onClick={() => save(url.trim())}
      aria-label="验证并使用">{busy ? '验证中' : '使用'}</button>}>
    <div className="scroll settings">
      <label className="address">汇率接口地址
        <input type="url" placeholder="https://example.com/rates" autoComplete="off"
          value={url} onChange={e => setUrl(e.target.value)} disabled={busy}/>
      </label>
      <p className="hint">使用允许跨域的 HTTPS GET 接口，需覆盖已添加的全部货币。汇率表示 1 单位基准货币可兑换的数量。</p>
      <pre>{JSON.stringify({ base: 'USD', date: '2026-12-31', rates: { CNY: 6.6658, EUR: 0.94127 } }, null, 2)}</pre>
      <p className="hint">地址会明文保存在本机，请勿填入密钥。</p>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  </Sheet>
}
