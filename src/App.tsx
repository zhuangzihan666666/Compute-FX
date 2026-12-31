import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Calculator as CalculatorIcon, ChevronDown, LayoutGrid, Pencil, Pin, Plus, ReceiptText, RotateCw, Settings as Gear } from 'lucide-react'
import { currencies, type Code } from './currencies'
import { dismissSheet } from './Sheet'
import { Flag } from './Flag'
import { Calculator } from './Calculator'
import { Fees, Shortcuts } from './CurrencyActions'
import { WidgetEditor } from './WidgetEditor'
import { widgetSnapshot, type WidgetConfig } from './widget'
import { usePullRefresh, useShortcuts } from './homeGestures'
import { Manager, Picker } from './Lists'
import { Custom, Manual, Settings } from './Settings'
import { convert, displayAmount, normalizeInput, quoteLabel, usableAmount } from './money'
import { covers, download, sourceNames, type Remote, type Source } from './rates'
import { changeList, homeList, initial, restore, storageKey, togglePin, type State } from './state'

type Panel = 'picker' | 'manager' | 'calculator' | 'settings' | 'manual' | 'custom' | 'quick' | 'fees'

declare global {
  interface Window {
    ComputeAndroid?: {
      updateWidget: (data: string) => void
      requestPinWidget?: (columns: 4 | 5) => boolean
      tick: () => void
    }
  }
}

function initialState() {
  try { return restore(localStorage.getItem(storageKey)) }
  catch { return initial }
}

// 某些 WebView 弹出键盘后只缩小视口，不会避开固定工具栏。
// 根据当前可视范围只滚动被遮挡的部分，避免用户输入时列表反复跳动。
function revealInput() {
  const row = document.activeElement?.closest('.currency')
  if (!row) return
  const rect = row.getBoundingClientRect()
  const viewport = window.visualViewport
  const offset = viewport?.offsetTop ?? 0
  const actions = document.querySelector('.actions')!.getBoundingClientRect()
  const bottom = Math.min(actions.top, offset + (viewport?.height ?? window.innerHeight)) - 10
  const top = offset + 68
  if (rect.bottom > bottom) window.scrollBy(0, rect.bottom - bottom)
  else if (rect.top < top) window.scrollBy(0, rect.top - top)
}

function CurrencyRow({ state, code, change, warn, open }: {
  open: () => void
  state: State; code: Code; change: (amount: string) => void; warn: (text: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const rates = state.library[state.source]!.rates
  const isBase = code === state.base
  const value = convert(state.amount, state.base, code, rates)
  const shown = draft ?? displayAmount(value, state.digits, isBase)
  const money = currencies[code]
  const gestures = useShortcuts(open)

  return <label className={'currency' + (isBase ? ' base' : '')} {...gestures}>
    <Flag code={code}/>
    {state.pinned.includes(code) && <span className="pin-mark" aria-label="已置顶"><Pin size={12} fill="currentColor"/></span>}
    <span className="identity">
      <b>{code}</b>
      <span>{money.name}</span>
    </span>
    <span className="conversion">
      <span className="value-line" data-size={shown.length > 13 ? 'long' : shown.length > 9 ? 'medium' : 'short'}>
        <span className="symbol" dir="ltr">{money.symbol}</span>
        <span className="field">
          <span aria-hidden="true">{shown || '0'}</span>
          <input aria-label={code + ' 金额'} type="text" inputMode="decimal" autoComplete="off"
            spellCheck={false} enterKeyHint="done" placeholder="0" value={shown}
            onFocus={event => {
              const element = event.currentTarget
              // 聚焦只选中当前显示金额，直到第一次实际输入才更换基准，避免来回切换累积误差。
              setDraft(isBase ? state.amount : shown.replaceAll(',', ''))
              requestAnimationFrame(() => {
                if (document.activeElement === element) {
                  element.select()
                  revealInput()
                }
              })
            }}
            onChange={event => {
              const next = normalizeInput(event.target.value)
              if (next === null) return warn('请输入数字，最多 18 位整数、12 位小数')
              setDraft(next)
              change(usableAmount(next))
            }}
            onBlur={() => setDraft(null)}
            onKeyDown={event => {
              if (event.key === 'Enter') event.currentTarget.blur()
              if (event.shiftKey && event.key === 'F10') { event.preventDefault(); open() }
            }}
          />
        </span>
      </span>
      {isBase ? <span className="base-badge"><Pencil size={13}/>基准货币</span> :
        <span className="quote">{quoteLabel(code, state.base, rates)}</span>}
    </span>
  </label>
}

const HOUR = 60 * 60 * 1000

export default function App() {
  const [stored, setState] = useState(initialState)
  // 展示层统一按主页排序，本地存储和编辑合并始终使用未置顶的原始列表。
  const list = useMemo(() => homeList(stored.list, stored.pinned), [stored.list, stored.pinned])
  const state = { ...stored, list }
  const [panel, setPanel] = useState<Panel | null>(null)
  const [widgetOpen, setWidgetOpen] = useState(false)
  const [selected, setSelected] = useState<Code>(initial.base)
  const [toast, setToast] = useState('')
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [offline, setOffline] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const request = useRef<AbortController | null>(null)
  const { source, base, library, endpoint } = state
  const current = library[source]!
  const lastWidget = useRef('')
  const syncWidget = useCallback((config: WidgetConfig) => {
    // 仅发送单位汇率和来源日期。调整主页顺序、编辑金额和切换尺寸都不需要重绘桌面。
    if (!window.ComputeAndroid) return
    const data = JSON.stringify(widgetSnapshot(config, source, current))
    if (data === lastWidget.current) return
    window.ComputeAndroid.updateWidget(data)
    lastWidget.current = data
  }, [source, current])
  useEffect(() => syncWidget(stored.widget), [stored.widget, syncWidget])
  const configuring = panel === 'manual' || panel === 'custom'
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const syncBar = () => setCompact(window.scrollY > 54)
    const resize = () => requestAnimationFrame(revealInput)
    syncBar()
    window.addEventListener('scroll', syncBar, { passive: true })
    window.addEventListener('resize', resize)
    window.visualViewport?.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('scroll', syncBar)
      window.removeEventListener('resize', resize)
      window.visualViewport?.removeEventListener('resize', resize)
    }
  }, [])

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(stored)); setStorageError(false) }
    catch { setStorageError(true) }
  }, [stored])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 2600)
    return () => clearTimeout(id)
  }, [toast])

  const refresh = useCallback(async (key: Remote, url: string, mode: 'auto' | 'click' | 'setup') => {
    // 新请求或切换来源会取消旧请求。迟到的结果不能覆盖手动编辑或新来源的数据。
    request.current?.abort()
    const ctrl = new AbortController()
    request.current = ctrl
    setBusy(true)
    setFailure('')
    try {
      const fresh = await download(key, url, ctrl.signal)
      if (ctrl.signal.aborted) return
      if (!covers(fresh.rates, list)) {
        throw new Error('接口缺少 ' + list.filter(code => !fresh.rates[code]).join('、') + ' 汇率')
      }
      const update = () => setState(prev => ({ ...prev, source: key,
        endpoint: key === 'custom' ? url : prev.endpoint,
        library: { ...prev.library, [key]: fresh } }))
      // 取消退出动画期间收到的验证结果不能覆盖原来源，只在确认关闭完成后启用新接口。
      if (mode === 'setup') {
        dismissSheet(() => {
          update()
          setOffline(false)
          setPanel(null)
          setToast('已保存并启用接口')
        })
        return
      }
      update()
      setOffline(false)
      if (mode === 'click') setToast('已获取最新报价')
    } catch (err) {
      if (ctrl.signal.aborted) return
      if (mode === 'setup') setFailure((err as Error).message)
      else {
        setOffline(true)
        if (mode === 'click') setToast('更新失败，继续使用已存汇率')
      }
    } finally {
      if (request.current === ctrl) {
        request.current = null
        setBusy(false)
      }
    }
  }, [list])

  useEffect(() => {
    function sync() {
      if (source !== 'manual' && document.visibilityState !== 'hidden' &&
          Date.now() - current.checked >= HOUR && !request.current && !configuring) {
        void refresh(source, endpoint, 'auto')
      }
    }
    sync()
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [source, endpoint, current.checked, refresh, configuring])

  function cancelRequest() {
    request.current?.abort()
    request.current = null
    setBusy(false)
    setFailure('')
  }

  function close() {
    if (panel === 'custom') cancelRequest()
    setPanel(panel === 'manual' || panel === 'custom' ? 'settings' : null)
  }

  useEffect(() => {
    const w = window as Window & { dismissPanel?: () => boolean }
    w.dismissPanel = () => dismissSheet()
    return () => { delete w.dismissPanel }
  }, [])

  function choose(key: Source) {
    const snapshot = library[key]
    cancelRequest()
    if (!snapshot || !covers(snapshot.rates, list)) {
      setPanel(key === 'manual' ? 'manual' : 'custom')
      return
    }
    setOffline(false)
    setState(old => ({ ...old, source: key }))
    dismissSheet(() => setPanel(null))
  }

  function saveList(codes: Code[]) {
    const next = changeList(stored, codes)
    // 列表更新后，尚未返回的接口响应可能缺少刚添加的币种，需用新列表重新验证。
    cancelRequest()
    setState(next)
    dismissSheet(() => setPanel(null))
  }

  const dateText = current.date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) =>
    (String(new Date().getFullYear()) === y ? '' : y + '年') + Number(m) + '月' + Number(d) + '日')
  const status = source === 'manual' ? '保存' : !current.checked ? '快照' : offline ? '缓存' : '更新'

  const { main, distance, ready } = usePullRefresh(!panel && !widgetOpen && !busy && source !== 'manual', () => {
    if (source === 'manual' || request.current) return
    if (window.ComputeAndroid) window.ComputeAndroid.tick()
    else navigator.vibrate?.(12)
    void refresh(source, endpoint, 'click')
  })

  function shortcuts(code: Code) {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    setSelected(code)
    setPanel('quick')
  }

  return <main className="app" ref={main}>
    <div className={'pull' + (distance ? ' pulling' : '') + (ready ? ' ready' : '')}
      style={{ height: Math.min(64, distance * .55) }} aria-hidden={!distance}>
      <RotateCw size={16} style={{ transform: 'rotate(' + Math.min(360, distance * 4.5) + 'deg)' }}/>
      {ready ? '松开刷新' : '下拉刷新'}
    </div>
    <header className={compact ? 'compact' : ''}>
      <div className="topbar">
        <h1>汇率换算</h1>
        <div className="tools glass">
          <button className="manage" onClick={() => setPanel('manager')}>编辑</button>
          <button className="settings-btn" aria-label="手续费计算" title="手续费计算"
            onClick={() => { setSelected(base); setPanel('fees') }}><ReceiptText size={21}/></button>
          <button className="settings-btn" aria-label="设置" onClick={() => setPanel('settings')}>
            <Gear size={22}/>
          </button>
        </div>
      </div>
    </header>
    <div className="meta">
      <button className="provider" onClick={() => setPanel('settings')} aria-label="选择汇率来源">
        <span className={'dot' + (offline ? ' stale' : '')}/>
        {sourceNames[source]}<ChevronDown size={15}/>
      </button>
      <span className="timestamp">{dateText} {status}</span>
      {source !== 'manual' && <button className="refresh" aria-label="更新汇率" disabled={busy}
        onClick={() => void refresh(source, endpoint, 'click')}>
        <RotateCw size={18} className={busy ? 'spinning' : ''}/>
      </button>}
    </div>
    {storageError && <p role="alert" className="error">本机存储不可用，本次修改将在关闭后丢失。</p>}
    <section className="currencies" aria-label="货币换算">
      {list.map(code => <CurrencyRow key={code} code={code} state={state} warn={setToast} open={() => shortcuts(code)}
        change={amount => setState(old => ({ ...old, base: code, amount, calculation: undefined }))}/>)}
    </section>
    {window.ComputeAndroid && <button className="widget-link" onClick={() => setWidgetOpen(true)}>
      <LayoutGrid size={18}/>添加桌面小部件
    </button>}
    <footer>
      <div className="actions">
        <button className="secondary glass" onClick={() => setPanel('picker')}><Plus/>添加货币</button>
        <button className="primary" onClick={() => setPanel('calculator')}><CalculatorIcon/>计算器</button>
      </div>
    </footer>
    {toast && <div className="toast" role="status">{toast}</div>}
    {panel === 'quick' && <Shortcuts state={state} code={selected} close={close} notify={setToast}
      fees={() => setPanel('fees')}
      pin={() => dismissSheet(() => {
        const removing = state.pinned.includes(selected)
        setState(old => togglePin(old, selected))
        setPanel(null)
        if (!removing) window.scrollTo(0, 0)
        setToast(selected + (removing ? ' 已取消置顶' : ' 已置顶'))
      })}/>}
    {panel === 'fees' && <Fees state={state} target={selected === base ? list.find(c => c !== base)! : selected} close={close}/>}
    {panel === 'picker' && <Picker list={list} rates={current.rates} save={saveList} close={close}/>}
    {panel === 'manager' && <Manager list={list} pinned={state.pinned} save={saveList} close={close}/>}
    {panel === 'calculator' && <Calculator amount={state.amount} base={base} list={list}
      saved={state.calculation} close={close}
      apply={(code, amount, calculation) => {
        setState(old => ({ ...old, base: code, amount, calculation }))
        dismissSheet()
      }}/>}
    {panel === 'settings' && <Settings state={state} close={close} choose={choose}
      openWidget={window.ComputeAndroid ? () => setWidgetOpen(true) : undefined}
      configure={key => { cancelRequest(); setPanel(key) }}
      setDigits={digits => setState(old => ({ ...old, digits }))}/>}
    {panel === 'manual' && <Manual state={state} close={close}
      save={snapshot => {
        cancelRequest()
        setState(old => ({ ...old, source: 'manual', library: { ...old.library, manual: snapshot } }))
        setOffline(false)
        dismissSheet(() => setPanel(null))
      }}/>}
    {panel === 'custom' && <Custom endpoint={endpoint} error={failure} busy={busy} close={close}
      save={url => void refresh('custom', url, 'setup')}/>}
    {widgetOpen && <WidgetEditor state={state} close={() => setWidgetOpen(false)}
      save={widget => {
        syncWidget(widget)
        setState(old => ({ ...old, widget }))
      }}/>}
  </main>
}
