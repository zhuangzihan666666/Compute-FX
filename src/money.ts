import Decimal from 'decimal.js'
import type { Code } from './currencies'

// 金额以十进制运算，保留足够的中间精度。只有渲染或将计算器结果写回时才舍入。
export const D = Decimal.clone({ precision: 48, rounding: Decimal.ROUND_HALF_UP })
export type Rates = Partial<Record<Code, number>>

export function convert(amount: string, from: Code, to: Code, rates: Rates) {
  const value = new D(amount)
  if (from === to) return value
  if (!rates[from] || !rates[to]) throw new Error('当前来源缺少所需汇率')
  return value.times(rates[to]).div(rates[from])
}

export function normalizeInput(raw: string) {
  let clean = raw.normalize('NFKC').trim().replace(/−/g, '-')
  // 接受粘贴的千分位和部分地区数字键盘的十进制逗号，避免把 12,50 误算成 1250。
  if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(clean)) clean = clean.replaceAll(',', '')
  else if (/^-?\d*,\d*$/.test(clean)) clean = clean.replace(',', '.')
  if (!/^-?\d{0,18}(\.\d{0,12})?$/.test(clean)) return null
  return clean.startsWith('-.') ? '-0' + clean.slice(1) : clean.startsWith('.') ? '0' + clean : clean
}

export function usableAmount(raw: string) {
  return !raw || raw === '-' ? '0' : new D(raw).toFixed()
}

export function displayAmount(value: Decimal, places: number, editingBase = false) {
  // 小额换算至少保留首两位有效数字，防止非零金额被显示成 0.00。
  const tiny = !value.isZero() && value.toDecimalPlaces(places).isZero() ? 1 - value.e : 0
  const digits = Math.max(places, tiny, editingBase ? value.dp() : 0)
  const [integer, fraction] = value.toFixed(digits).split('.')
  const grouped = integer.replace(/\B(?=(?:\d{3})+$)/g, ',')
  return fraction ? grouped + '.' + fraction : grouped
}

export function quoteLabel(code: Code, base: Code, rates: Rates) {
  const rate = convert('1', code, base, rates)
  return `1 ${code} ≈ ${rate.toSignificantDigits(5).toFixed()} ${base}`
}

export function feeEstimate(amount: string, from: Code, to: Code, rates: Rates,
  percent: string, fixed: string, mode: 'card' | 'exchange') {
  // 空费用按零处理，空本金和未输入完整的小数不能当成一笔真实交易。
  function read(raw: string, name: string) {
    const value = normalizeInput(raw)
    if (!value || value === '.' || value.startsWith('-')) throw new Error(name + '需为非负数字')
    return new D(value)
  }
  const principal = read(amount, '金额')
  if (principal.isZero()) throw new Error('请输入大于零的金额')
  const rate = read(percent || '0', '费率')
  const flat = read(fixed || '0', '固定费用')
  // 固定费用以结算币种计价。用未舍入的换算额计费，避免小额交易先取整后丢失费用。
  const gross = convert(principal.toFixed(), from, to, rates)
  const fee = gross.times(rate).div(100).plus(flat)
  const total = mode === 'card' ? gross.plus(fee) : gross.minus(fee)
  if (total.isNegative()) throw new Error('手续费超过换算金额，请调整费用')
  return { gross, fee, total }
}
