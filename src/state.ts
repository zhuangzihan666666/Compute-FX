import { defaults, isCode, type Code } from './currencies'
import { restoreCalc, type Calc } from './calculation'
import { convert, normalizeInput, usableAmount } from './money'
import { covers, isSnapshot, seeds, sourceNames, type Source, type Library } from './rates'

export interface State {
  list: Code[]
  base: Code
  amount: string
  calculation?: Calc
  source: Source
  library: Library
  endpoint: string
  digits: number
}

export const initial: State = {
  list: defaults, base: 'CNY', amount: '1000', source: 'frankfurter',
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
    const snapshot = Object.hasOwn(sourceNames, saved.source) && library[saved.source]
    const source = snapshot && covers(snapshot.rates, list) ? saved.source : initial.source
    const base = list.includes(saved.base) ? saved.base : list[0]
    const rawAmount = typeof saved.amount === 'string' ? normalizeInput(saved.amount) : null
    const amount = usableAmount(rawAmount ?? initial.amount)
    return { library, list, source, base, amount,
      calculation: base === saved.base && rawAmount !== null ? restoreCalc(saved.calculation, amount) : undefined,
      endpoint: typeof saved.endpoint === 'string' ? saved.endpoint : '',
      digits: [0, 2, 4, 6].includes(saved.digits) ? saved.digits : 2 }
  } catch {
    return initial
  }
}

export function changeList(old: State, list: Code[]): State {
  const rates = old.library[old.source]!.rates
  if (list.length < 2 || !covers(rates, list)) return old
  if (list.includes(old.base)) return { ...old, list }
  // 删除基准货币时，把首行等值金额设为新基准，不能直接复用旧币种的数值。
  const value = convert(old.amount, old.base, list[0], rates)
  const amount = value.toDecimalPlaces(12).toFixed()
  if (normalizeInput(amount) === null || (!value.isZero() && amount === '0')) {
    throw new Error('请先缩小金额范围，再移除基准货币')
  }
  return { ...old, list, base: list[0], amount, calculation: undefined }
}
