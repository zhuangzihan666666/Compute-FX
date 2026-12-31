import { describe, expect, it } from 'vitest'
import { convert, D, displayAmount, feeEstimate, normalizeInput, usableAmount } from '../src/money'
import { changeList, initial, restore } from '../src/state'
import { pressKey, solve, startCalc } from '../src/calculation'

describe('十进制换算', () => {
  it('基准汇率不为一时直接做交叉换算', () => {
    expect(convert('123.45', 'CNY', 'EUR', { CNY: 7, EUR: 0.91 }).toFixed()).toBe('16.0485')
    expect(convert('0', 'USD', 'JPY', { USD: 1, JPY: 134 }).isZero()).toBe(true)
    expect(() => convert('1', 'EUR', 'USD', { USD: 1 })).toThrow('缺少')
  })

  it('整数组千分位、小数不分组，舍入不丢失用户输入和微小值', () => {
    expect(displayAmount(new D('1000'), 2)).toBe('1,000.00')
    expect(displayAmount(new D('-1234567.123456'), 4)).toBe('-1,234,567.1235')
    expect(displayAmount(new D('1.005'), 2)).toBe('1.01')
    expect(displayAmount(new D('1.005'), 2, true)).toBe('1.005')
    expect(displayAmount(new D('0.000012'), 2)).toBe('0.000012')
    expect(displayAmount(new D('0'), 0)).toBe('0')
    expect(displayAmount(new D('3.9'), 0)).toBe('4')
    expect(displayAmount(new D('0.1'), 2)).toBe('0.10')
  })

  it('输入允许编辑中的小数和负号，拒绝格式错误与超长金额', () => {
    expect(normalizeInput('１，２３４.５０')).toBe('1234.50')
    expect(normalizeInput('12,50')).toBe('12.50')
    expect(normalizeInput('0,002')).toBe('0.002')
    expect(normalizeInput('1,2,3')).toBeNull()
    expect(normalizeInput('-.5')).toBe('-0.5')
    expect(usableAmount('-')).toBe('0')
    expect(usableAmount('0.')).toBe('0')
    for (const invalid of ['1e10', '1.2.3', '1'.repeat(19), '0.' + '9'.repeat(13)]) {
      expect(normalizeInput(invalid)).toBeNull()
    }
  })

  it('移除基准转交等值金额，排序不改变输入，至少保留两个币种', () => {
    const state = { ...initial, base: 'USD' as const, amount: '100' }
    expect(changeList(state, ['USD'])).toBe(state)
    expect(changeList(state, ['EUR', 'USD'])).toMatchObject({ amount: '100', base: 'USD' })
    expect(changeList(state, ['CNY', 'JPY'])).toMatchObject({ base: 'CNY', amount: '666.58' })
  })

  it('损坏的本地记录不会阻断启动，重复及未知币种会被过滤', () => {
    expect(restore('{')).toBe(initial)
    expect(restore(JSON.stringify({ list: ['CNY', 'CNY', 'JPY', 'BTC'], amount: '-12.00',
      source: 'custom', base: 'BAD', digits: 300 }))).toMatchObject({
      list: ['CNY', 'JPY'], amount: '-12', base: 'CNY', digits: 2, source: 'frankfurter',
    })
  })
})

describe('手续费', () => {
  const rates = { USD: 1, CNY: 7.2 }
  it('按未舍入的目标金额计费，刷卡加收、换汇扣除，固定费用不参与换算', () => {
    const card = feeEstimate('100', 'USD', 'CNY', rates, '1.5', '2', 'card')
    expect(card.gross.toFixed()).toBe('720')
    expect(card.fee.toFixed()).toBe('12.8')
    expect(card.total.toFixed()).toBe('732.8')
    expect(feeEstimate('100', 'USD', 'CNY', rates, '1.5', '2', 'exchange').total.toFixed()).toBe('707.2')
    expect(feeEstimate('0.001', 'USD', 'CNY', rates, '2', '', 'card').total.toFixed()).toBe('0.007344')
    expect(feeEstimate('100', 'USD', 'CNY', rates, '', '', 'card').total.toFixed()).toBe('720')
  })
  it('拒绝负数、无效费用和超额扣费', () => {
    for (const [amount, percent, fixed] of [['', '', ''], ['0', '', ''], ['-2', '', ''],
      ['1', '-1', ''], ['1', '1e2', ''], ['1', '', '-1'], ['1', '1', '7.2']]) {
      expect(() => feeEstimate(amount, 'USD', 'CNY', rates, percent, fixed, 'exchange')).toThrow()
    }
  })
})

describe('计算器', () => {
  it('只恢复与当前金额对应的合法算式，异常记录不影响用户设置', () => {
    const state = { ...initial, amount: '20', digits: 4 }
    const calculation = { text: '10+10', replace: false, last: '' }
    expect(restore(JSON.stringify({ ...state, calculation })).calculation).toEqual(calculation)
    for (const text of ['10+20', '10÷0', '10+', '1'.repeat(101)]) {
      const restored = restore(JSON.stringify({ ...state, calculation: { ...calculation, text } }))
      expect(restored.calculation).toBeUndefined()
      expect(restored).toMatchObject({ digits: 4, amount: '20' })
    }
  })

  it('先乘除后加减，连续除法从左到右，负数与小数运算准确', () => {
    expect(solve('0.1+0.2')).toBe('0.3')
    expect(solve('-2+2×3−12÷3÷2')).toBe('2')
    expect(solve('1÷3')).toBe('0.333333333333')
  })

  it('除零、未完成算式与溢出不能回填', () => {
    expect(() => solve('12÷0.00')).toThrow('除数')
    expect(() => solve('12×')).toThrow('补全')
    expect(() => solve('100000000000000000×10')).toThrow('18 位')
    expect(() => solve('1÷100000000000000')).toThrow('精度')
  })

  it('输入覆盖初值、运算符修正、清空、等号续算、退格', () => {
    const calculate = (...keys: string[]) => keys.reduce(pressKey, startCalc('42'))
    expect(calculate('×', '2', '=', '+', '3', '=').text).toBe('87')
    expect(calculate('5', '.', '.', '5', '+', '×', '2', '=').text).toBe('11')
    expect(calculate('AC', '−', '8', '9', '⌫', '=').text).toBe('-8')
    expect(calculate('7', '=', '1').text).toBe('1')
  })
})
