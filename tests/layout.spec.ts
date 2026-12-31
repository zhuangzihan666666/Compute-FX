import { expect, test } from '@playwright/test'
import seed from '../src/seed.json' with { type: 'json' }

test('手机和桌面布局不溢出，计算器全部按键在可视范围内', async ({ page }, info) => {
  const rows = Object.entries(seed.rates).map(([quote, rate]) =>
    ({ base: 'USD', quote, rate, date: seed.date }))
  await page.route(/^https:/, route => route.fulfill({ json: rows }))
  await page.goto('/')
  await expect(page.getByLabel('CNY 金额')).toHaveValue('1,000.00')
  await expect(page.locator('.timestamp')).toContainText('更新')
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [[390, 844], [320, 568], [430, 932], [1280, 900]]) {
    await page.setViewportSize({ width, height })
    await page.screenshot({ path: info.outputPath('home-' + width + '.png') })
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width)
    expect(await page.locator('.flag').evaluateAll(images => images.every(img => (img as HTMLImageElement).naturalWidth))).toBe(true)
    await page.getByRole('button', { name: '计算器' }).click()
    await expect(page.getByRole('button', { name: '=', exact: true })).toBeInViewport({ ratio: .99 })
    await page.screenshot({ path: info.outputPath('calc-' + width + '.png') })
    await page.getByRole('button', { name: '关闭' }).click()
  }
})
