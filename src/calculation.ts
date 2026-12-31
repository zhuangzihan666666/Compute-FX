import { D, normalizeInput } from './money'

export const operators = ['÷', '×', '−', '+']
export const hasOperator = (text: string) => /[÷×−+]/.test(text)
const endOperator = /[÷×−+]$/
const maxLength = 100

export function solve(expression: string): string {
  if (!/^-?\d+(?:\.\d*)?(?:[÷×−+]\d+(?:\.\d*)?)*$/.test(expression)) {
    throw new Error('请补全算式')
  }
  const parts = expression.split(/([÷×−+])/)
  let total = new D(0)
  let term = new D(parts[0])
  // 先折叠连续的乘除法，遇到加减才结算上一项。算式不交给脚本引擎执行。
  for (let i = 1; i < parts.length; i += 2) {
    const operand = new D(parts[i + 1])
    switch (parts[i]) {
      case '×': term = term.times(operand); break
      case '÷':
        if (operand.isZero()) throw new Error('除数不能为零')
        term = term.div(operand)
        break
      default:
        total = total.plus(term)
        term = parts[i] === '−' ? operand.neg() : operand
    }
  }
  const value = total.plus(term)
  const result = value.toDecimalPlaces(12).toFixed()
  if (normalizeInput(result) === null) throw new Error('结果超出 18 位整数')
  if (!value.isZero() && result === '0') throw new Error('结果小于可输入精度')
  return result
}

export type Calc = { text: string; replace: boolean; last: string }

export function startCalc(amount: string): Calc {
  return { text: amount, replace: true, last: '' }
}

// 旧版本没有保存计算器。记录损坏或与主页金额不一致时，只丢弃算式，不影响汇率和币种设置。
export function restoreCalc(saved: Calc | undefined, amount: string): Calc | undefined {
  if (!saved || typeof saved.text !== 'string' || saved.text.length > maxLength ||
      typeof saved.last !== 'string' || saved.last.length > maxLength || typeof saved.replace !== 'boolean') return
  try {
    if (solve(saved.text) !== amount || (saved.last && solve(saved.last) !== amount)) return
    return { text: saved.text, last: saved.last, replace: saved.replace }
  } catch {
    return
  }
}

export function pressKey(state: Calc, key: string): Calc {
  const prev = state.text
  if (key === 'AC') return startCalc('0')
  if (key === '⌫') return { text: prev.slice(0, -1) || '0', replace: false, last: '' }
  if (key === '=') return { ...startCalc(solve(prev)), last: hasOperator(prev) ? prev : state.last }
  if (prev.length >= maxLength && !state.replace) throw new Error('请先计算当前算式')
  if (operators.includes(key)) {
    if (prev === '-') return state
    if (prev === '0' && key === '−') return { text: '-', replace: false, last: '' }
    // 连续点运算符代表修正上一个符号，例如 8 + × 2 视作 8 × 2。
    return { text: prev.replace(endOperator, '') + key, replace: false, last: '' }
  }
  if (!/^[0-9.]$/.test(key)) return state
  let text = state.replace ? '' : prev
  const part = text.split(/[÷×−+]/).at(-1)!.replace('-', '')
  if (key === '.' && part.includes('.')) return state
  if (normalizeInput(part + key) === null) throw new Error('最多输入 18 位整数和 12 位小数')
  if (key === '.' && !part) text += '0'
  if (text.length >= maxLength) throw new Error('请先计算当前算式')
  if (key !== '.' && part === '0') text = text.slice(0, -1)
  return { text: text + key, replace: false, last: '' }
}
