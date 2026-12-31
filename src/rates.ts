import { codes, isCode, type Code } from './currencies'
import { convert, type Rates } from './money'
import primary from './seed.json'
import secondary from './seed-currency-api.json'

export const sourceNames = {
  frankfurter: 'Frankfurter',
  currency: 'Currency API',
  manual: '手动汇率',
  custom: '自定义接口',
}
export type Source = keyof typeof sourceNames
export type Remote = Exclude<Source, 'manual'>
export type Snapshot = {
  rates: Rates
  date: string
  checked: number
  base: Code
}
export type Library = Record<'frankfurter' | 'currency', Snapshot> &
  Partial<Record<'manual' | 'custom', Snapshot>>

export const seeds: Library = {
  frankfurter: { ...primary, checked: 0, base: 'USD' },
  currency: { ...secondary, checked: 0, base: 'USD' },
}

const endpoints = {
  frankfurter: ['https://api.frankfurter.dev/v2/rates?base=USD'],
  currency: [
    'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json',
    'https://latest.currency-api.pages.dev/v1/currencies/usd.min.json',
  ],
}

export function validRate(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1e12 && v >= 1e-12
}

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(value)
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === value
}

export function covers(rates: Rates, required: Code[]) {
  return required.every(code => validRate(rates[code]))
}

// 先列出主页常用币种，再列出当前来源有报价的其他货币。无需为了试算或小部件修改主页列表。
export function availableCurrencies(list: Code[], rates: Rates) {
  return [...new Set([...list, ...codes])].filter(code => validRate(rates[code]))
}

export function isSnapshot(v: unknown): v is Snapshot {
  if (!v || typeof v !== 'object') return false
  const { rates, date, base, checked } = v as Snapshot
  return !!rates && isCode(base) && rates[base] === 1 && validDate(date)
    && Number.isFinite(checked) && checked >= 0 && Object.keys(rates).length >= 2
    && Object.entries(rates).every(([k, n]) => isCode(k) && validRate(n))
}

export function parseRates(source: Remote, data: unknown): Snapshot {
  if (!data || typeof data !== 'object') throw new Error('汇率数据格式有误')
  const body = data as Record<string, unknown>
  const rates: Rates = {}
  let date = body.date
  let base: Code = 'USD'
  if (source === 'frankfurter') {
    if (!Array.isArray(data)) throw new Error('汇率数据格式有误')
    const dates: string[] = []
    for (const row of data) {
      if (row?.base !== 'USD' || !isCode(row.quote)) continue
      if (validRate(row.rate) && validDate(row.date)) {
        rates[row.quote as Code] = row.rate
        dates.push(row.date)
      }
    }
    // 不同地区可能因节假日休市。显示最早报价日期，避免误报整表为最新。
    date = dates.sort()[0]
  } else {
    const currencyApi = source === 'currency'
    const values = (currencyApi ? body.usd : body.rates) as Record<string, unknown>
    if (!currencyApi) {
      if (!isCode(body.base)) throw new Error('接口需返回支持的基准货币代码 base')
      base = body.base
    }
    if (!values || typeof values !== 'object') throw new Error('接口缺少汇率表')
    // 只取白名单中的法币。忽略贵金属、数字货币和其他非换算字段。
    for (const code of codes) {
      const n = values[currencyApi ? code.toLowerCase() : code]
      if (n === undefined) continue
      if (!validRate(n)) throw new Error(`${code} 汇率无效`)
      rates[code] = n
    }
  }
  if (rates[base] !== undefined && rates[base] !== 1) throw new Error('基准汇率必须是 1')
  rates[base] = 1
  if (!validDate(date)) throw new Error('汇率日期无效，请使用 YYYY-MM-DD')
  if (Object.keys(rates).length < 2 || (source !== 'custom' && !covers(rates, codes))) {
    throw new Error('返回的汇率不完整，已保留原汇率')
  }
  return { date, rates, base, checked: Date.now() }
}

export function checkUrl(raw: string) {
  let url: URL
  try { url = new URL(raw) }
  catch { throw new Error('请填写有效的 HTTPS 地址') }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
    throw new Error('请填写有效的 HTTPS 地址')
  }
  return url.href
}

export async function download(source: Remote, endpoint: string, signal: AbortSignal) {
  const urls = source === 'custom' ? [checkUrl(endpoint)] : endpoints[source]
  for (const url of urls) {
    const controller = new AbortController()
    const stop = () => controller.abort()
    signal.addEventListener('abort', stop, { once: true })
    const timer = setTimeout(stop, 8000)
    try {
      const res = await fetch(url, { signal: controller.signal, credentials: 'omit',
        cache: 'no-store', referrerPolicy: 'no-referrer', redirect: 'error' })
      if (!res.ok) throw new Error(`请求失败（${res.status}）`)
      return parseRates(source, await res.json())
    } catch (err) {
      if (signal.aborted) throw err
      if (url !== urls.at(-1)) continue
      if (err instanceof SyntaxError) throw new Error('接口未返回有效的 JSON')
      if (err instanceof TypeError || controller.signal.aborted) throw new Error('无法连接，请检查网络或接口跨域设置')
      throw err
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
    }
  }
  throw new Error('没有可用的汇率地址')
}

export function rebase(rates: Rates, base: Code) {
  const result: Rates = {}
  for (const code of codes) {
    if (rates[code]) result[code] = convert('1', base, code, rates).toSignificantDigits(12).toNumber()
  }
  return result
}
