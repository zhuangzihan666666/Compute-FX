// 仅收录两家数据源共同支持的法币。前两位是国旗资源所用的地区代码。
export const currencies = {
  CNY: { name: '人民币', symbol: '¥' },
  USD: { name: '美元', symbol: '$' },
  EUR: { name: '欧元', symbol: '€' },
  JPY: { name: '日元', symbol: '¥' },
  HKD: { name: '港元', symbol: 'HK$' },
  GBP: { name: '英镑', symbol: '£' },
  AUD: { name: '澳元', symbol: 'A$' },
  CAD: { name: '加元', symbol: 'C$' },
  KRW: { name: '韩元', symbol: '₩' },
  SGD: { name: '新加坡元', symbol: 'S$' },
  TWD: { name: '新台币', symbol: 'NT$' },
  MOP: { name: '澳门元', symbol: 'MOP$' },
  THB: { name: '泰铢', symbol: '฿' },
  MYR: { name: '马来西亚林吉特', symbol: 'RM' },
  VND: { name: '越南盾', symbol: '₫' },
  IDR: { name: '印尼盾', symbol: 'Rp' },
  PHP: { name: '菲律宾比索', symbol: '₱' },
  INR: { name: '印度卢比', symbol: '₹' },
  NZD: { name: '新西兰元', symbol: 'NZ$' },
  CHF: { name: '瑞士法郎', symbol: 'Fr' },
  AED: { name: '阿联酋迪拉姆', symbol: 'د.إ' },
  SAR: { name: '沙特里亚尔', symbol: '﷼' },
  QAR: { name: '卡塔尔里亚尔', symbol: 'QR' },
  TRY: { name: '土耳其里拉', symbol: '₺' },
  RUB: { name: '俄罗斯卢布', symbol: '₽' },
  BRL: { name: '巴西雷亚尔', symbol: 'R$' },
  MXN: { name: '墨西哥比索', symbol: 'Mex$' },
  ZAR: { name: '南非兰特', symbol: 'R' },
  SEK: { name: '瑞典克朗', symbol: 'kr' },
  DKK: { name: '丹麦克朗', symbol: 'kr' },
  NOK: { name: '挪威克朗', symbol: 'kr' },
  PLN: { name: '波兰兹罗提', symbol: 'zł' },
  CZK: { name: '捷克克朗', symbol: 'Kč' },
  HUF: { name: '匈牙利福林', symbol: 'Ft' },
  RON: { name: '罗马尼亚列伊', symbol: 'lei' },
  ISK: { name: '冰岛克朗', symbol: 'kr' },
  ILS: { name: '以色列新谢克尔', symbol: '₪' },
  EGP: { name: '埃及镑', symbol: 'E£' },
  KWD: { name: '科威特第纳尔', symbol: 'KD' },
  BHD: { name: '巴林第纳尔', symbol: 'BD' },
  OMR: { name: '阿曼里亚尔', symbol: 'OMR' },
  NPR: { name: '尼泊尔卢比', symbol: 'रु' },
  LKR: { name: '斯里兰卡卢比', symbol: 'Rs' },
  PKR: { name: '巴基斯坦卢比', symbol: 'Rs' },
  BDT: { name: '孟加拉塔卡', symbol: '৳' },
  KHR: { name: '柬埔寨瑞尔', symbol: '៛' },
  LAK: { name: '老挝基普', symbol: '₭' },
  MMK: { name: '缅甸元', symbol: 'K' },
  KZT: { name: '哈萨克斯坦坚戈', symbol: '₸' },
  MNT: { name: '蒙古图格里克', symbol: '₮' },
  ARS: { name: '阿根廷比索', symbol: 'AR$' },
  CLP: { name: '智利比索', symbol: 'CL$' },
  COP: { name: '哥伦比亚比索', symbol: 'COL$' },
  PEN: { name: '秘鲁索尔', symbol: 'S/' },
  MAD: { name: '摩洛哥迪拉姆', symbol: 'DH' },
  UAH: { name: '乌克兰格里夫纳', symbol: '₴' },
  GEL: { name: '格鲁吉亚拉里', symbol: '₾' },
  RSD: { name: '塞尔维亚第纳尔', symbol: 'din' },
  JOD: { name: '约旦第纳尔', symbol: 'JD' },
} as const

export type Code = keyof typeof currencies
export const codes = Object.keys(currencies) as Code[]
export const defaults: Code[] = ['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP']
export const isCode = (value: unknown): value is Code =>
  typeof value === 'string' && Object.hasOwn(currencies, value)

export function matches(code: Code, search: string) {
  const keyword = search.trim().toUpperCase()
  return code.includes(keyword) || currencies[code].name.includes(keyword)
    || (code === 'HKD' && '港币香港'.includes(keyword))
    || (code === 'CNY' && 'RMB中国'.includes(keyword))
}
