import { describe, expect, it } from 'vitest'
import { codes } from '../src/currencies'
import { checkUrl, covers, isSnapshot, parseRates, rebase, seeds } from '../src/rates'

describe('汇率来源', () => {
  it('两个离线快照覆盖当前所有法币', () => {
    expect(codes).toHaveLength(59)
    for (const entry of Object.values(seeds)) {
      expect(isSnapshot(entry)).toBe(true)
      expect(covers(entry.rates, codes)).toBe(true)
    }
  })

  it('Frankfurter 取最早有效日期，只保留法币，缺失时拒绝整表更新', () => {
    const rows = codes.map(quote => ({ quote, rate: seeds.frankfurter.rates[quote], base: 'USD', date: '2026-12-30' }))
    rows[0].date = '2026-12-29'
    const result = parseRates('frankfurter', [...rows, { quote: 'BTC', rate: 1, date: '2025-01-01', base: 'USD' }])
    expect(result.date).toBe('2026-12-29')
    expect(result.rates).toEqual(seeds.frankfurter.rates)
    expect(() => parseRates('frankfurter', rows.slice(1))).toThrow('不完整')
  })

  it('Currency API 兼容小写代码', () => {
    const usd = Object.fromEntries(codes.map(code => [code.toLowerCase(), seeds.currency.rates[code]]))
    const result = parseRates('currency', { usd, date: '2026-12-30' })
    expect(result.rates).toEqual(seeds.currency.rates)
  })

  it('自定义接口支持非美元基准，检查日期、非正汇率及基准', () => {
    const data = { base: 'CNY', date: '2026-01-01', rates: { USD: .125, JPY: 20, BTC: 10 } }
    expect(parseRates('custom', data).rates).toEqual({ CNY: 1, USD: .125, JPY: 20 })
    expect(rebase(parseRates('custom', data).rates, 'USD')).toEqual({ CNY: 8, USD: 1, JPY: 160 })
    expect(() => parseRates('custom', { ...data, date: '2026-02-31' })).toThrow('日期')
    expect(() => parseRates('custom', { ...data, rates: { USD: -1 } })).toThrow('汇率')
    expect(() => parseRates('custom', { ...data, rates: { EUR: 5, CNY: 7 } })).toThrow('基准')
  })

  it('地址只接受 HTTPS，不在 URL 中嵌入账户信息', () => {
    expect(checkUrl('https://example.com/fx')).toBe('https://example.com/fx')
    for (const bad of ['http://example.com', 'https://user:pass@example.com', 'bad url']) {
      expect(() => checkUrl(bad)).toThrow('HTTPS')
    }
  })
})
