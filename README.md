# WF 遗物价值段扫描器

输入白金价格区间，找出稀有奖励落在该区间的 Warframe 遗物，方便组队开核桃。
<img width="1438" height="974" alt="1" src="https://github.com/user-attachments/assets/902802e7-40c6-48f3-9124-aa7d60dc0ba8" />

## 功能

### 🥜 遗物扫描
- 按价格区间筛选遗物（默认 30～40p）
- 支持按遗物查询和按物品查询两种模式
- 物品联想输入，支持中英文搜索
- 遗物类型筛选：古纪 / 前纪 / 中纪 / 后纪 / 安魂

### 🏆 遗物排行
- 按期望白金价值排列所有遗物（价值 = 奖励价格 × 掉率）
- 默认展示 TOP20
- 支持遗物名称和类型筛选
- 展开查看遗物全部奖励及每项的期望贡献

### 💰 物品价值
- 多物品选择查询，默认展示价值 TOP20
- 点击遗物标签查看遗物全部奖励
- 按遗物类型筛选

### ⚙️ 实用功能
- **价格基准**：可选卖一～卖五作为参考价格
- **主题切换**：暗色 / 亮色一键切换
- **首次引导**：新用户弹窗介绍功能
- 所有数据缓存在本地 IndexedDB，无需注册登录

## 在线访问

[wf-ewz.pages.dev](https://wf-ewz.pages.dev)

## 启动

双击 `启动.bat`，或在项目目录执行：

```bash
npm run dev
```

浏览器打开 http://localhost:5173

## 使用流程

1. 首次打开会自动加载遗物掉落表（光辉状态约 753 条）
2. 点击 **数据重载** 加载物品数据并从 warframe.market 拉取市场价格（约 580 个可交易物品，需几分钟）
3. 选择功能标签页，设置筛选条件，点击搜索

## 技术栈

- Vue 3 + TypeScript + Vite
- Element Plus
- Dexie.js (IndexedDB)
- Cloudflare Pages + Pages Function (API 代理，`functions/api/wfm/`)
- 遗物数据：WFCD warframe-drop-data（仅光辉状态）
- 价格数据：WFM API v2（经 Pages Function 反向代理解决 CORS，中文数据来自 `i18n.zh-hans`）

## warframe.market API 合规

遵循 [第三方客户端规则](https://docs.warframe.market/docs/rules/overview)：

- **身份标识**：代理统一使用专用 User-Agent（`warframe-relic-util/1.0.0 (+repo)`），不伪装成浏览器，不转发 Cookie / Referer 等浏览器头
- **请求限速**：公共 API 限速 3 req/s，客户端按 350ms/请求（约 2.9 req/s）全局限速；命中 429 自动退避重试
- **缓存复用**：物品列表在 Cloudflare 边缘缓存 6 小时、订单价格缓存 3 分钟；客户端 10 分钟内已刷新的价格直接复用（增量更新）


## 已知限制：线上数据拉取可能被 warframe.market 风控拦截

warframe.market 的 Cloudflare 会在反爬高峰期拦截**来自数据中心（含 Cloudflare Pages/Workers）出口 IP** 的 API 请求，返回 403 + "Just a moment..." 验证页。实测与 User-Agent 形态无关（裸请求同样被拦），属基础设施层封锁，无法在应用侧合规绕过（伪装浏览器为规则所禁止）。

受影响时的表现与应对：

- 线上「数据重载」会提示「warframe.market 正在进行人机验证」，已在 IndexedDB 中的旧数据不受影响，可稍后重试
- 本地 `npm run dev` 走本机直连出口，不受影响
- 长期方案：到 [warframe.market Discord](https://discord.gg/warframemarket) 联系官方，为 `warframe-relic-util` 申请白名单

## 作者

[lukesyy](https://github.com/lukesyy)
