import { expect, test } from '@playwright/test'

test.use({ reducedMotion: 'no-preference' })

for (const name of ['计算器', '编辑', '添加货币', '设置', '手续费计算']) {
  test(name + '跟手下拉，短拉回弹并在关闭时滑出', async ({ page }) => {
    await page.route(/^https:/, route => route.abort())
    await page.goto('/')
    const sheet = page.locator('dialog')
    const handle = sheet.locator('.handle')
    const client = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] })
    await page.getByRole('button', { name, exact: true }).click()
    await handle.waitFor()
    await sheet.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)))
    const y = Math.round((await handle.boundingBox())!.y + 12)
    await touch('touchStart', y)
    await touch('touchMove', y + 48)
    await expect.poll(async () => Math.round((await handle.boundingBox())!.y + 12)).toBe(y + 48)
    await touch('touchEnd', y + 48)
    await expect.poll(async () => Math.round((await handle.boundingBox())!.y + 12)).toBe(y)
    if (name === '编辑' || name === '设置') {
      await sheet.getByRole('button', { name: '关闭' }).click()
    } else {
      await touch('touchStart', y)
      await touch('touchMove', y + 165)
      await touch('touchEnd', y + 165)
    }
    await expect(sheet).toHaveAttribute('data-closing', 'true')
    const exit = await sheet.evaluate(el => el.getAnimations().find(a => a.id === 'sheet-exit')?.playState)
    expect(exit).toBe('running')
    await expect(sheet).toHaveCount(0)
    await client.detach()
  })
}

test('嵌套币种菜单仅关闭顶层，保持计算器原算式', async ({ page }) => {
  await page.route(/^https:/, route => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: '计算器' }).tap()
  await page.getByRole('button', { name: '7', exact: true }).tap()
  await page.getByRole('button', { name: '填入币种' }).tap()
  await expect(page.locator('dialog')).toHaveCount(2)
  await page.evaluate(() => (window as Window & { dismissPanel?: () => boolean }).dismissPanel?.())
  await expect(page.locator('dialog')).toHaveCount(1)
  await expect(page.getByLabel('算式')).toHaveText('7')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
})
