import { expect, test, type Page } from '@playwright/test'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, route => route.abort())
  await page.addInitScript(() => {
    window.ComputeAndroid = {
      tick() {},
      updateWidget(data) { sessionStorage.snapshot = data },
      requestPinWidget(columns) {
        sessionStorage.request = JSON.stringify({ columns, ...JSON.parse(sessionStorage.snapshot) })
        return true
      },
    }
  })
  await page.goto('/')
  await expect(button(page, '更新汇率')).toBeEnabled()
})

test('从主页添加五列小部件，预览和桌面同步两组自选汇率，置顶不改报价', async ({ page }, info) => {
  await button(page, '添加桌面小部件').tap()
  await button(page, '2 行 × 5 列').tap()
  for (const [side, code] of [['第一组原币种', 'EUR'], ['第一组目标币种', 'JPY'],
    ['第二组原币种', 'CAD'], ['第二组目标币种', 'HKD']]) {
    await button(page, side).tap()
    const menu = page.getByRole('dialog', { name: side })
    await menu.getByPlaceholder('搜索货币名称或代码').fill(code)
    await menu.getByRole('button', { name: new RegExp(code) }).tap()
  }
  await button(page, '对调第一组').tap()
  await expect(page.locator('.widget-preview div')).toHaveText([/^1 JPY ≈ .+ EUR$/, /^1 CAD ≈ .+ HKD$/])
  await page.screenshot({ path: info.outputPath('widget-editor.png') })
  const quotes = await page.locator('.widget-preview div').allTextContents()
  await button(page, '添加到桌面').tap()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => JSON.parse(sessionStorage.request))).toMatchObject({ columns: 5, quotes })
  await page.getByLabel('USD 金额').press('Shift+F10')
  await button(page, '置顶货币').tap()
  await expect(page.locator('.currency b').first()).toHaveText('USD')
  await page.reload()
  await button(page, '设置').tap()
  await page.getByRole('button', { name: /桌面小部件.*设置与添加/ }).tap()
  await expect(button(page, '2 行 × 5 列')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.widget-preview div')).toHaveText(quotes)
  expect(await page.evaluate(() => JSON.parse(sessionStorage.snapshot).quotes)).toEqual(quotes)
  await button(page, '2 行 × 4 列').tap()
  await button(page, '添加到桌面').tap()
  await expect(page.getByRole('dialog', { name: '换算设置' })).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(sessionStorage.request).columns)).toBe(4)
})

test('保存会更新已有小部件，取消编辑和关闭内层菜单均不应误发添加请求', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await button(page, '设置').tap()
  await page.getByRole('button', { name: /桌面小部件.*设置与添加/ }).tap()
  await button(page, '对调第二组').tap()
  const editor = page.getByRole('dialog', { name: '桌面小部件' })
  await button(page, '第一组目标币种').tap()
  await page.keyboard.press('Escape')
  await expect(editor).toBeVisible()
  const quotes = await page.locator('.widget-preview div').allTextContents()
  await button(page, '保存').tap()
  await expect(editor).toHaveCount(0)
  expect(await page.evaluate(() => JSON.parse(sessionStorage.snapshot).quotes)).toEqual(quotes)
  await page.getByRole('button', { name: /桌面小部件.*设置与添加/ }).tap()
  expect(await editor.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true)
  await button(page, '对调第一组').tap()
  await page.keyboard.press('Escape')
  await page.reload()
  await button(page, '添加桌面小部件').tap()
  await expect(page.locator('.widget-preview div')).toHaveText(quotes)
  expect(await page.evaluate(() => sessionStorage.request)).toBeUndefined()
})

test('桌面不支持应用内添加时显示手动路径和所选尺寸', async ({ page }) => {
  await page.evaluate(() => { window.ComputeAndroid!.requestPinWidget = () => false })
  await button(page, '添加桌面小部件').tap()
  await button(page, '添加到桌面').tap()
  await expect(page.getByRole('alert')).toContainText('长按桌面空白处')
  await expect(page.getByRole('alert')).toContainText('2 行 × 4 列')
})
