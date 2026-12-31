# Compute FX · 汇率换算

移动端多币种汇率计算器。编辑一种货币，其他货币同步换算。支持 59 种法定货币、离线换算、手动报价和自定义汇率接口。

[下载 Android v1.1.0 调试版](https://github.com/zhuangzihan666666/Compute-FX/releases/download/v1.1.0/Compute-FX-1.1.0-debug.apk) · [查看发布记录](https://github.com/zhuangzihan666666/Compute-FX/releases)

| 浅色换算页 | 深色换算页 | 计算器 |
| --- | --- | --- |
| ![浅色换算页](docs/home-390.png) | ![深色换算页](docs/dark.png) | ![计算器与币种选择](docs/expression.png) |

[手续费计算预览](docs/fees.png) · [Android 桌面小组件预览](docs/widget.png)

## 使用

- 浮窗顶部的拖拉条可以向下拖动。短拉松手后回弹，超过阈值后滑出关闭。点击叉号、遮罩或使用系统返回键也可关闭最上层浮窗。系统开启减少动态效果时会跳过过渡动画。

- 点任一行输入金额，其他行同步换算。仅在实际输入时改变基准，点选或查看其他货币不会改动原值。
- 长按货币行（桌面端右键或聚焦金额后按 Shift+F10）打开快捷操作。可复制不带千分位的金额、复制带币种的换算结果或将该行移到顶部。基准行可一次复制全部换算结果。置顶不会改变基准或清空算式，后续仍可手动排序。
- 在主页顶部下拉到「松开刷新」后松手，支持的设备会提供轻触反馈。刷新失败保留已存报价。手动汇率模式不联网刷新。
- 点击右上角的小票图标，或长按目标货币选择「手续费计算」。消费或换出币种取自主页基准，可在浮窗内调整金额和结算币种。手续费等于未舍入的换算金额乘以费率再加固定费用。「刷卡支付」加上手续费，「换汇到账」扣除手续费。固定费用使用结算币种，切换币种后需重新填写。试算不会改动主页金额。
- 点「添加货币」按名称或代码搜索并多选。点「编辑」后上下拖动右侧手柄排序，或点左侧减号移除。至少保留两种货币。移除基准时，第一行接替基准并保留等值金额。
- 首次打开计算器会带入当前基准金额。点左上角的币种，在[币种菜单](docs/currency-menu.png)中选择填入目标。菜单沿用主页顺序，最多显示 5 行，上下滑动可查看更多币种。关闭菜单会返回计算器，保留原算式。
- 输入 `10 + 10` 后点「填入 USD」，主页按 20 美元换算。再打开计算器会恢复 `10 + 10`，可以接着编辑。按等号会把算式替换为结果。在主页直接输入新金额或移除原基准货币后，计算器改为带入新的基准金额。
- 点来源名称或齿轮切换数据源、手动填写汇率或接入 HTTPS 接口。金额、币种、顺序、小数设置及各来源的最近报价分开保存在本机。清除浏览器站点数据或应用数据会清除这些设置。

### Android 桌面小组件

长按桌面空白处，选择「小组件 → 汇率换算 → 常用汇率」。小组件以主页第一行为计价货币，显示其后最多三个币种的单位汇率、来源和报价日期。将常用币种置顶即可改变计价货币。小组件不显示个人金额。

首次使用时打开一次应用即可同步。应用更新报价、更换来源或调整列表时会同步到桌面。应用关闭期间保留最近一次报价，不单独在后台联网。轻点小组件可打开应用并下拉刷新。

## 开发和验证

前端使用 React 和 TypeScript，Android 通过 WebView 加载本地资源。界面参考 Apple 的[排版](https://developer.apple.com/design/human-interface-guidelines/typography)、[分组列表](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables)和[弹层](https://developer.apple.com/design/human-interface-guidelines/sheets)设计，支持浅色与深色外观。依赖许可见[第三方声明](public/THIRD-PARTY-NOTICES.txt)。

开发环境已用 Node.js 26、JDK 17、Android SDK 34 和 Chrome 验证。先执行 `npm ci` 安装锁定版本的依赖。

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动 Vite，按终端显示的本机地址访问 |
| `npm run build` | 运行 TypeScript 检查并生成 `dist/` |
| `npm run preview` | 在本机预览已构建的版本 |
| `npm test` | Vitest 验证金额、计算器、汇率解析及存储规则 |
| `npm run test:ui` | 构建后用 Playwright 在本机 Chrome 中验证核心流程和布局 |
| `npm run android` | 构建前端并运行 Gradle 的 `assembleDebug` |

Android 构建需配置 `ANDROID_HOME` 或在 `android/local.properties` 设置 `sdk.dir`。输出位于 `android/app/build/outputs/apk/debug/app-debug.apk`。GitHub 提供的 APK 使用调试签名，未作商店发布签名。

生产网页需要将 `dist/` 部署到站点根路径。在 HTTPS 或 localhost 下首次完整加载后，Service Worker 会缓存应用资源。Android 已内置所有页面和旗帜，首次启动即可离线使用。建议使用较新版本的 Android System WebView。

## 汇率与精度

首版收录 59 种法定货币。在线源为 [Frankfurter](https://frankfurter.dev/) 和 [Currency API](https://github.com/fawazahmed0/exchange-api)，分别附带 2026-12-31 与 2026-12-30 的美元基准快照。均为参考报价，银行实际成交价及手续费可能不同。

启动、回到前台或恢复网络时，当前来源距上次成功获取满一小时即尝试更新，也可点刷新按钮。出现网络错误或响应校验失败时，继续使用该来源上一次的有效报价或内置快照。页面日期为来源的报价日，跨多个日期时显示最早日期。手动模式只用本机保存的报价。

汇率表的每项表示 1 单位报价基准可兑换的目标货币数量。换算用 decimal.js 直接计算 `输入金额 × 目标汇率 ÷ 输入币种汇率`。支持最多 18 位整数和 12 位小数。结果默认显示 2 位小数，可切换为 0、4 或 6 位。非零金额若会舍入为零，会自动增加显示精度。基准金额始终保留用户的输入精度。

## 自定义接口

在「换算设置 → 自定义接口」中输入支持跨域 GET 的 HTTPS 地址。请求不携带用户金额或账户凭据。地址会明文保存在本机，请勿将密钥放在 URL 中。

接口需返回 JSON 对象，`base` 使用支持的三位大写货币代码，`date` 使用有效的年月日，`rates` 使用正数报价。需覆盖当前列表的全部货币。基准汇率可省略，若提供则必须为 1。以下示例覆盖初始六种货币。

```json
{
  "base": "USD",
  "date": "2026-12-31",
  "rates": {
    "CNY": 6.6658,
    "EUR": 0.94127,
    "JPY": 162.61,
    "HKD": 7.8461,
    "GBP": 0.78547
  }
}
```

自定义接口未提供报价的币种会显示「暂无汇率」。更换来源时不会混入其他来源的报价。支持的货币与中文名称在 `src/currencies.ts` 中维护，报价解析与校验在 `src/rates.ts`，精度和显示规则在 `src/money.ts`。
