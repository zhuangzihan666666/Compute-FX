import { expect, test, type Page } from '@playwright/test'
import seed from '../src/seed.json' with { type: 'json' }

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, route => route.fulfill({ status: 503, body: 'offline' }))
  await page.goto('/')
  await expect(page.getByLabel('CNY 金额')).toHaveValue('1,000.00')
  await expect(button(page, '更新汇率')).toBeEnabled()
})

test('双指张开和捏合时页面保持原始比例', async ({ page }) => {
  const session = await page.context().newCDPSession(page)
  // 发送真实触点序列，让浏览器按页面的手势策略处理缩放。
  for (const outward of [true, false]) {
    for (let i = 0; i <= 10; i++) {
      const radius = 30 + (outward ? i : 10 - i) * 12
      await session.send('Input.dispatchTouchEvent', {
        type: i === 0 ? 'touchStart' : 'touchMove',
        touchPoints: [195 - radius, 195 + radius].map((x, id) => ({ x, y: 360, id })),
      })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1)
  }
})

test('输入任一行即时换算，切换焦点不丢精度，重开后保留金额', async ({ page }) => {
  const usd = page.getByLabel('USD 金额')
  await usd.fill('250.125')
  await expect(page.getByLabel('CNY 金额')).toHaveValue('1,667.28')
  await expect(page.locator('.base b')).toHaveText('USD')
  await usd.press('Enter')
  await page.getByLabel('JPY 金额').focus()
  await page.getByLabel('JPY 金额').blur()
  await page.reload()
  await expect(usd).toHaveValue('250.125')
  await expect(page.locator('.base b')).toHaveText('USD')
  await page.getByLabel('EUR 金额').fill('')
  await expect(usd).toHaveValue('0.00')
})

test('末行编辑时为键盘和固定操作栏让出空间', async ({ page }) => {
  const input = page.getByLabel('GBP 金额')
  await input.tap()
  await page.setViewportSize({ width: 390, height: 460 })
  await expect.poll(async () => {
    const field = await input.boundingBox()
    const actions = await page.locator('.actions').boundingBox()
    return field!.y + field!.height < actions!.y && field!.y > 58
  }).toBe(true)
})

test('长按复制纯数字或带币种的结果，置顶持久化且不改变基准', async ({ page, context }) => {
  // 只检查写入内容，避免测试覆盖开发机的系统剪贴板。
  await page.evaluate(() => {
    navigator.clipboard.writeText = async value => { sessionStorage.copied = value }
  })
  await page.getByLabel('USD 金额').fill('250.125')
  await page.getByLabel('USD 金额').press('Enter')
  const client = await context.newCDPSession(page)
  const pos = (await page.locator('.currency .identity').first().boundingBox())!
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pos.x + 12, y: pos.y + 12 }] })
  await expect(page.getByRole('dialog', { name: 'CNY 快捷操作' })).toBeVisible()
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await client.detach()
  await page.getByRole('button', { name: /^复制金额/ }).tap()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => sessionStorage.copied)).toBe('1667.28')
  await page.locator('.currency .identity').first().click({ button: 'right' })
  await page.getByRole('button', { name: /^复制换算结果/ }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => sessionStorage.copied)).toBe('250.125 USD ≈ 1,667.28 CNY')
  await page.getByLabel('EUR 金额').press('Shift+F10')
  await button(page, '置顶货币').click()
  await expect(page.locator('.currency b').first()).toHaveText('EUR')
  await page.reload()
  await expect(page.locator('.currency b').first()).toHaveText('EUR')
  await expect(page.locator('.base b')).toHaveText('USD')
  await expect(page.getByLabel('USD 金额')).toHaveValue('250.125')
  await expect(page.locator('.pin-mark')).toHaveCount(1)
  await page.locator('.currency .identity').first().click({ delay: 560 })
  await button(page, '取消置顶').click()
  await expect(page.locator('.currency b')).toHaveText(['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP'])
  await page.reload()
  await expect(page.locator('.pin-mark')).toHaveCount(0)
  await expect(page.getByLabel('USD 金额')).toHaveValue('250.125')
})

test('剪贴板不可用时可手动复制全部结果，快捷操作可直接选择手续费结算币种', async ({ page }) => {
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('拒绝') } })
  await page.locator('.currency .identity').first().click({ button: 'right' })
  await page.getByRole('button', { name: /^复制换算结果/ }).click()
  const results = (await page.locator('textarea').inputValue()).split('\n')
  expect(results).toHaveLength(5)
  expect(results[0]).toMatch(/^1,000.00 CNY ≈ .+ USD$/)
  await button(page, '关闭').tap()
  await page.getByLabel('JPY 金额').press('Shift+F10')
  await page.getByRole('dialog').getByRole('button', { name: '手续费计算' }).tap()
  await expect(button(page, '扣款币种')).toContainText('JPY')
})

test('手续费实时切换支付和到账，嵌套菜单保留输入且不修改主页', async ({ page }, info) => {
  await page.getByLabel('USD 金额').fill('100')
  await button(page, '手续费计算').tap()
  await page.getByLabel('费率', { exact: true }).fill('1.5')
  await page.getByLabel('固定费用').fill('2')
  await expect(page.locator('.total')).toContainText('678.58 CNY')
  await page.screenshot({ path: info.outputPath('fees.png') })
  await button(page, '换汇到账').tap()
  await expect(page.locator('.total')).toContainText('654.58 CNY')
  await button(page, '到账币种').tap()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('固定费用')).toHaveValue('2')
  await button(page, '到账币种').tap()
  await page.getByRole('button', { name: /EUR/ }).tap()
  await expect(page.getByLabel('固定费用')).toHaveValue('')
  await expect(page.getByLabel('费率', { exact: true })).toHaveValue('1.5')
  await page.getByLabel('固定费用').fill('1000')
  await expect(page.getByRole('alert')).toContainText('超过')
  await page.getByLabel('换出金额').fill('2000')
  await expect(page.locator('.total')).toContainText('EUR')
  await button(page, '关闭').tap()
  await expect(page.getByLabel('USD 金额')).toHaveValue('100.00')
})

test('消费和扣款币种独立切换，允许同币种，切换消费币种保留所有输入', async ({ page }) => {
  await button(page, '手续费计算').tap()
  await page.getByLabel('消费金额').fill('200')
  await page.getByLabel('费率', { exact: true }).fill('1.5')
  await page.getByLabel('固定费用').fill('2')
  await button(page, '消费币种').tap()
  await page.getByRole('button', { name: /USD 美元/ }).tap()
  await expect(button(page, '消费币种')).toContainText('USD')
  await expect(page.getByLabel('消费金额')).toHaveValue('200')
  await expect(page.locator('.total')).toContainText('205.00 USD')
  await expect(page.getByLabel('固定费用')).toHaveValue('2')
  await button(page, '消费币种').tap()
  await page.getByPlaceholder('搜索货币名称或代码').fill('CAD')
  await page.getByRole('button', { name: /CAD/ }).tap()
  await button(page, '扣款币种').tap()
  await page.getByRole('button', { name: /CAD/ }).tap()
  await expect(page.getByLabel('固定费用')).toHaveValue('')
  await expect(page.locator('.total')).toContainText('203.00 CAD')
  await button(page, '换汇到账').tap()
  await expect(page.locator('.total')).toContainText('197.00 CAD')
  await button(page, '换出币种').tap()
  await page.keyboard.press('Escape')
  await expect(button(page, '换出币种')).toContainText('CAD')
  await button(page, '关闭').tap()
  await expect(page.getByLabel('CNY 金额')).toHaveValue('1,000.00')
  await expect(page.locator('.currency b')).not.toContainText(['CAD'])
})

test('只有页顶有效下拉在松手时刷新一次并反馈，桌面仅收到单位汇率', async ({ page }) => {
  await page.evaluate(() => {
    window.ComputeAndroid = {
      tick: () => sessionStorage.ticks = String(Number(sessionStorage.ticks || 0) + 1),
      updateWidget: data => sessionStorage.widget = data,
    }
  })
  let requests = 0
  await page.route(/frankfurter/, route => {
    requests++
    return route.fulfill({ json: Object.entries({ ...seed.rates, CNY: 8 }).map(([quote, rate]) =>
      ({ base: 'USD', quote, rate, date: seed.date })) })
  })
  const client = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x = 110, y = 216) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] })
  for (const [x, y] of [[110, 266], [290, 315]]) {
    await touch('touchStart')
    await touch('touchMove', x, y)
    await touch('touchEnd')
  }
  await touch('touchStart')
  await touch('touchMove', 110, 365)
  await touch('touchCancel')
  await touch('touchStart')
  await touch('touchMove', 110, 350)
  await expect(page.locator('.pull')).toHaveText('松开刷新')
  expect(requests).toBe(0)
  await touch('touchEnd')
  await expect(page.getByLabel('USD 金额')).toHaveValue('125.00')
  expect(requests).toBe(1)
  expect(await page.evaluate(() => sessionStorage.ticks)).toBe('1')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const widget = await page.evaluate(() => JSON.parse(sessionStorage.widget))
  expect(widget).toEqual({ label: 'Frankfurter', date: seed.date, quotes: [
    '1 USD ≈ 8 CNY', expect.stringMatching(/^1 EUR /),
  ] })
  await page.getByLabel('USD 金额').fill('300')
  await page.getByLabel('USD 金额').press('Enter')
  expect(await page.evaluate(() => JSON.parse(sessionStorage.widget))).toEqual(widget)
  await button(page, '设置').tap()
  await button(page, '配置手动汇率').tap()
  await button(page, '保存并使用').tap()
  await expect(page.locator('.provider')).toHaveText('手动汇率')
  await touch('touchStart')
  await touch('touchMove', 110, 360)
  await touch('touchEnd')
  expect(requests).toBe(1)
  expect(await page.evaluate(() => sessionStorage.ticks)).toBe('1')
  expect(await page.evaluate(() => JSON.parse(sessionStorage.widget).label)).toBe('手动汇率')
  await client.detach()
})

test('触屏横滑不启动排序，斜拖只沿纵轴移动并按目标行落位', async ({ page }) => {
  await button(page, '编辑').tap()
  const handle = button(page, '拖动排序 CNY')
  const start = (await handle.boundingBox())!
  const end = (await button(page, '拖动排序 EUR').boundingBox())!
  const x = Math.round(start.x + start.width / 2)
  const y = Math.round(start.y + start.height / 2)
  const client = await page.context().newCDPSession(page)
  // 在松手前检查坐标，防止拖动时左右漂移、松手后又复位的情况漏测。
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0, dy = 0) =>
    client.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy }],
    })
  await touch('touchStart')
  await touch('touchMove', -100)
  await expect(page.locator('.sort.moving')).toHaveCount(0)
  await touch('touchEnd')
  await expect(page.locator('.sort b').first()).toHaveText('CNY')

  await touch('touchStart')
  await touch('touchMove', -20, 12)
  const movement = Math.round(end.y - start.y)
  await touch('touchMove', -110, movement)
  await expect(page.locator('.sort.moving')).toHaveCount(1)
  // 触点按整像素移动，行高可能包含半像素，比较实际发送的位移。
  await expect.poll(async () => (await handle.boundingBox())!.y - start.y).toBe(movement)
  expect((await handle.boundingBox())!.x).toBe(start.x)
  await touch('touchEnd')
  await client.detach()
  await expect(page.locator('.sort b')).toHaveText(['USD', 'EUR', 'CNY', 'JPY', 'HKD', 'GBP'])
})

test('多选和搜索、拖动、删除及持久化', async ({ page }, info) => {
  await button(page, '添加货币').click()
  const search = page.getByPlaceholder('搜索货币名称或代码')
  await page.screenshot({ path: info.outputPath('picker.png') })
  await search.fill('加元')
  await page.getByRole('button', { name: /CAD/ }).click()
  await search.fill('krw')
  await page.getByRole('button', { name: /KRW/ }).click()
  await button(page, '添加 2').click()
  await expect(page.locator('.currency')).toHaveCount(8)
  await button(page, '编辑').click()
  await page.screenshot({ path: info.outputPath('manager.png') })
  const grip = await button(page, '拖动排序 CNY').boundingBox()
  const target = await button(page, '拖动排序 EUR').boundingBox()
  const x = grip!.x + 20
  await page.mouse.move(x, grip!.y + 20)
  await page.mouse.down()
  await page.mouse.move(x, target!.y + 26, { steps: 15 })
  await page.mouse.up()
  await expect(page.locator('.sort b').first()).toHaveText('USD')
  // dnd-kit 在松手后 50ms 内拦截合成 click，模拟独立的第二次按下和松开。
  await button(page, '移除 CNY').click({ delay: 80 })
  await expect(page.locator('.sort')).toHaveCount(7)
  await button(page, '完成').click()
  await expect(page.locator('.currency')).toHaveCount(7)
  await page.reload()
  await expect(page.locator('.currency b')).toHaveText(['USD', 'EUR', 'JPY', 'HKD', 'GBP', 'CAD', 'KRW'])
  await expect(page.locator('.base b')).toHaveText('USD')
  const order = await page.locator('.currency b').allTextContents()
  await button(page, '计算器').click()
  await button(page, '填入币种').tap()
  await expect(page.locator('.currency-popover b')).toHaveText(order)
})

test('计算器预览、报错、取消、继续计算和回填', async ({ page }) => {
  await button(page, '计算器').click()
  for (const key of ['8', '÷', '0', '=']) await button(page, key).click()
  await expect(page.locator('output')).toContainText('除数不能为零')
  await button(page, '关闭').click()
  await expect(page.getByLabel('CNY 金额')).toHaveValue('1,000.00')
  await button(page, '计算器').click()
  for (const key of ['3', '9', '×', '3', '3', '6']) await button(page, key).click()
  await expect(page.locator('output')).toHaveText('= 13104')
  await button(page, '=').click()
  await button(page, '填入 CNY').click()
  await expect(page.getByLabel('CNY 金额')).toHaveValue('13,104.00')
})

test('填入后保留原算式，切换币种不改算式，重开可继续运算', async ({ page }, info) => {
  await button(page, '计算器').tap()
  const expression = page.getByLabel('算式')
  const target = button(page, '填入币种')
  for (const key of ['1', '0', '+', '1', '0']) await button(page, key).tap()
  await target.tap()
  await expect(page.locator('.currency-popover b')).toHaveText(['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP'])
  const menu = page.locator('.currency-popover')
  expect(await menu.evaluate(el => el.clientHeight)).toBe(220)
  await page.screenshot({ path: info.outputPath('currency-menu.png') })
  await page.locator('.currency-popover button').filter({ hasText: 'USD' }).tap()
  await expect(expression).toHaveText('10 + 10')
  await expect(page.locator('output')).toHaveText('= 20')
  await page.screenshot({ path: info.outputPath('expression.png') })
  await button(page, '填入 USD').tap()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.base b')).toHaveText('USD')
  await expect(page.getByLabel('USD 金额')).toHaveValue('20.00')
  await button(page, '计算器').tap()
  await expect(expression).toHaveText('10 + 10')
  await expect(target).toHaveText('USD')
  await button(page, '退格').tap()
  await button(page, '2').tap()
  await expect(expression).toHaveText('10 + 12')
  await target.tap()
  await page.locator('.currency-popover button').filter({ hasText: 'JPY' }).tap()
  await button(page, '关闭').tap()
  await page.reload()
  await button(page, '计算器').tap()
  await expect(expression).toHaveText('10 + 10')
  await expect(target).toHaveText('USD')
  await button(page, '×').tap()
  await button(page, '3').tap()
  await button(page, '填入 USD').tap()
  await expect(page.getByLabel('USD 金额')).toHaveValue('40.00')
  await page.getByLabel('CNY 金额').fill('88')
  await button(page, '计算器').click()
  await expect(expression).toHaveText('88')
  await expect(target).toHaveText('CNY')
})

test('计算器的币种列表跟随主页增删与排序，移除基准后不恢复旧算式', async ({ page }) => {
  await button(page, '计算器').click()
  for (const key of ['5', '×', '2']) await button(page, key).click()
  await button(page, '填入 CNY').click()
  await button(page, '添加货币').click()
  await page.getByRole('button', { name: /AUD/ }).click()
  await button(page, '添加 1').click()
  await button(page, '编辑').click()
  await button(page, '移除 CNY').click()
  await button(page, '完成').click()
  await button(page, '计算器').click()
  const picker = button(page, '填入币种')
  await expect(picker).toHaveText('USD')
  await picker.tap()
  await expect(page.locator('.currency-popover b')).toHaveText(['USD', 'EUR', 'JPY', 'HKD', 'GBP', 'AUD'])
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('算式')).not.toHaveText('5 × 2')
  await picker.tap()
  const menu = page.locator('.currency-popover')
  await menu.evaluate(el => { el.scrollTop = el.scrollHeight })
  await expect(menu.locator('button').last()).toBeInViewport({ ratio: 1 })
  await menu.locator('button').last().tap()
  await expect(picker).toHaveText('AUD')
})

test('手动汇率和小数设置可以切换、校验和恢复', async ({ page }, info) => {
  await button(page, '设置').click()
  await button(page, '4 位').click()
  await page.screenshot({ path: info.outputPath('settings.png') })
  await button(page, '配置手动汇率').click()
  await page.screenshot({ path: info.outputPath('manual.png') })
  await page.getByLabel('USD 汇率').fill('0')
  await button(page, '保存并使用').click()
  await expect(page.getByRole('alert')).toContainText('USD')
  await page.getByLabel('USD 汇率').fill('0.17')
  await button(page, '保存并使用').click()
  await expect(page.getByLabel('USD 金额')).toHaveValue('170.0000')
  await button(page, '选择汇率来源').click()
  await page.getByRole('button', { name: /Currency API/ }).click()
  await expect(page.getByLabel('USD 金额')).not.toHaveValue('170.0000')
  await button(page, '设置').click()
  await page.getByRole('button', { name: /^手动汇率/ }).click()
  await page.reload()
  await expect(page.getByLabel('USD 金额')).toHaveValue('170.0000')
})

test('自定义来源先验证覆盖范围，网络错误保持上次数据', async ({ page }) => {
  const url = 'https://example.com/test-rates'
  await button(page, '设置').click()
  await button(page, '配置自定义接口').click()
  await page.getByPlaceholder('https://example.com/rates').fill(url)
  await page.route(url, route => route.fulfill({ json: { date: seed.date, base: 'USD', rates: { CNY: 8 } } }))
  await button(page, '验证并使用').click()
  await expect(page.getByRole('alert')).toContainText('EUR')
  await page.route(url, route => route.fulfill({ json: { date: seed.date, base: 'USD', rates: { ...seed.rates, CNY: 8 } } }))
  await button(page, '验证并使用').click()
  await expect(page.getByLabel('USD 金额')).toHaveValue('125.00')
  await page.unroute(url)
  await button(page, '更新汇率').click()
  await expect(page.getByRole('status')).toContainText('更新失败')
  await page.reload()
  await expect(page.getByLabel('USD 金额')).toHaveValue('125.00')
})

test('深色外观及网页离线冷启动', async ({ page, context }, info) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByLabel('CNY 金额')).toHaveValue('1,000.00')
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await page.screenshot({ path: info.outputPath('dark.png') })
  await button(page, '计算器').click()
  await page.screenshot({ path: info.outputPath('dark-calc.png') })
  await button(page, '关闭').click()
  await page.getByLabel('USD 金额').fill('10')
  await expect(page.getByLabel('CNY 金额')).toHaveValue('66.66')
})

test('切换来源时取消旧请求，刷新只写入当前来源的缓存', async ({ page }) => {
  const url = 'https://api.frankfurter.dev/v2/rates?base=USD'
  let release: () => void = () => {}
  const waitForSwitch = new Promise<void>(resolve => { release = resolve })
  await page.route(url, async route => {
    await waitForSwitch
    const rows = Object.entries({ ...seed.rates, CNY: 5 }).map(([quote, rate]) =>
      ({ base: 'USD', quote, rate, date: seed.date }))
    await route.fulfill({ json: rows })
  })
  await page.route(/currency-api@latest/, route => {
    const usd = Object.fromEntries(Object.entries({ ...seed.rates, CNY: 8 })
      .map(([code, value]) => [code.toLowerCase(), value]))
    return route.fulfill({ json: { date: seed.date, usd } })
  })
  const pending = page.waitForRequest(url)
  await button(page, '更新汇率').click()
  await pending
  await button(page, '设置').click()
  await page.getByRole('button', { name: /Currency API/ }).click()
  release()
  await expect(page.getByLabel('USD 金额')).toHaveValue('125.00')
  await page.reload()
  await expect(page.locator('.provider')).toHaveText('Currency API')
  await expect(page.getByLabel('USD 金额')).toHaveValue('125.00')
})
