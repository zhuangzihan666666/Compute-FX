import { defaults, isCode, type Code } from './currencies'
import { restoreCalc, type Calc } from './calculation'
import { convert, normalizeInput, usableAmount } from './money'
import { covers, isSnapshot, seeds, sourceNames, type Source, type Library } from './rates'
import { restoreWidget, type WidgetConfig } from './widget'

export interface State {
  list: Code[]
  pinned: Code[]
  widget: WidgetConfig
  base: Code
  amount: string
  calculation?: Calc
  source: Source
  library: Library
  endpoint: string
  digits: number
}

export const initial: State = {
  list: defaults, pinned: [], widget: restoreWidget(undefined, defaults),
  base: 'CNY', amount: '1000', source: 'frankfurter',
  library: seeds, endpoint: '', digits: 2,
}

export const storageKey = 'compute.fx.v1'

export function restore(raw: string | null): State {
  if (!raw) return initial
  try {
    const saved: State = JSON.parse(raw)
    const library = { ...seeds }
    for (const key of Object.keys(sourceNames) as Source[]) {
      const entry = saved.library?.[key]
      const seed = seeds[key]
      if (isSnapshot(entry) && (!seed || entry.date >= seed.date)) library[key] = entry
    }
    const list = Array.isArray(saved.list) ? [...new Set(saved.list.filter(isCode))] : []
    if (list.length < 2) return initial
    // 旧版本只保留了排序，不能把排在首位的普通货币推断为已置顶。
    const pinned = Array.isArray(saved.pinned) ? [...new Set(saved.pinned.filter(code => list.includes(code)))] : []
    const snapshot = Object.hasOwn(sourceNames, saved.source) && library[saved.source]
    const source = snapshot && covers(snapshot.rates, list) ? saved.source : initial.source
    const base = list.includes(saved.base) ? saved.base : pinned[0] ?? list[0]
    const rawAmount = typeof saved.amount === 'string' ? normalizeInput(saved.amount) : null
    const amount = usableAmount(rawAmount ?? initial.amount)
    return { library, list, pinned, widget: restoreWidget(saved.widget, list), source, base, amount,
      calculation: base === saved.base && rawAmount !== null ? restoreCalc(saved.calculation, amount) : undefined,
      endpoint: typeof saved.endpoint === 'string' ? saved.endpoint : '',
      digits: [0, 2, 4, 6].includes(saved.digits) ? saved.digits : 2 }
  } catch {
    return initial
  }
}

// list 始终保留未置顶时的顺序。主页和币种选择器使用同一显示顺序，取消置顶无需猜测原位置。
export function homeList(list: Code[], pinned: Code[]) {
  return pinned.length ? [...pinned, ...list.filter(code => !pinned.includes(code))] : list
}

export function togglePin(old: State, code: Code): State {
  if (!old.list.includes(code)) return old
  return { ...old, pinned: old.pinned.includes(code)
    ? old.pinned.filter(item => item !== code) : [code, ...old.pinned] }
}

export function changeList(old: State, visible: Code[]): State {
  const rates = old.library[old.source]!.rates
  if (visible.length < 2 || !covers(rates, visible)) return old
  const pinned = visible.filter(code => old.pinned.includes(code))
  const list = visible.filter(code => !pinned.includes(code))
  // 编辑时只重排各组，删除的货币不再占位。把仍置顶的货币放回原槽位，保留普通组的新顺序。
  old.list.filter(code => visible.includes(code)).forEach((code, index) => {
    if (pinned.includes(code)) list.splice(index, 0, code)
  })
  if (list.includes(old.base)) return { ...old, list, pinned }
  // 删除基准货币时，把首行等值金额设为新基准，不能直接复用旧币种的数值。
  const base = visible[0]
  const value = convert(old.amount, old.base, base, rates)
  const amount = value.toDecimalPlaces(12).toFixed()
  if (normalizeInput(amount) === null || (!value.isZero() && amount === '0')) {
    throw new Error('请先缩小金额范围，再移除基准货币')
  }
  return { ...old, list, pinned, base, amount, calculation: undefined }
}
