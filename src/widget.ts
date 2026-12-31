import { isCode, type Code } from './currencies'
import { quoteLabel } from './money'
import { covers, sourceNames, type Snapshot, type Source } from './rates'

export type WidgetPair = { from: Code; to: Code }
export type WidgetConfig = { columns: 4 | 5; pairs: [WidgetPair, WidgetPair] }

export function restoreWidget(value: WidgetConfig | undefined, list: Code[]): WidgetConfig {
  if (value && (value.columns === 4 || value.columns === 5) &&
    Array.isArray(value.pairs) && value.pairs.length === 2 &&
    value.pairs.every(pair => isCode(pair?.from) && isCode(pair?.to) && pair.from !== pair.to)) {
    return value
  }
  // 升级时沿用原小部件前两组报价。主页只有两种货币时，第二组使用反向报价。
  const [first, second, third] = list
  return { columns: 4, pairs: [
    { from: second, to: first },
    third ? { from: third, to: first } : { from: first, to: second },
  ] }
}

export function widgetSnapshot(config: WidgetConfig, source: Source, snapshot: Snapshot) {
  const { rates, date, checked } = snapshot
  // 更换来源后可能缺少某一方的报价。保留用户选择，并明确标出缺失，不能混入其他来源。
  const quotes = config.pairs.map(({ from, to }) => covers(rates, [from, to])
    ? quoteLabel(from, to, rates) : from + ' → ' + to + ' 暂无汇率')
  return { label: sourceNames[source] + (checked ? '' : ' 快照'), date, quotes }
}
