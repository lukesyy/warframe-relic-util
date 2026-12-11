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

- 主站（Cloudflare Pages）：[wfrelic.pages.dev](https://wfrelic.pages.dev)
- 备用（GitHub Pages）：[lukesyy.github.io/warframe-relic-util](https://lukesyy.github.io/warframe-relic-util/)

## 启动

双击 `启动.bat`，或在项目目录执行：

```bash
npm run dev
```

浏览器打开 http://localhost:5173

## 数据来源与更新

线上为纯静态托管（GitHub Pages），价格数据来自仓库内的静态快照 `public/wfm-snapshot.json`，不依赖运行时访问 warframe.market。

更新快照（二选一，均为手动）：

- **GitHub 上点一下**：仓库 Actions 页 → `update-prices` → Run workflow，脚本会拉取最新价格并自动提交
- **本机执行**：`npm run snapshot`（约 6 分钟，需能直连 warframe.market），完成后提交推送 `public/wfm-snapshot.json`

本地 `npm run dev` 走 vite 代理实时访问 warframe.market，「数据重载」即实时增量刷新（限速约 2.9 req/s）。

## 使用流程

1. 首次打开自动从静态快照加载遗物掉落表与市场价格（无需任何 API 调用）
2. 选择功能标签页，设置筛选条件，点击搜索
3. 需要新价格时按上文方式更新快照；本地开发可点「数据重载」实时刷新

## 技术栈

- Vue 3 + TypeScript + Vite
- Element Plus
- Dexie.js (IndexedDB)
- GitHub Pages 托管 + GitHub Actions（快照抓取 / 部署）
- 遗物数据：WFCD warframe-drop-data（仅光辉状态）
- 价格数据：WFM API v2 静态快照（中文数据来自 `i18n.zh-hans`，本地开发经 vite 代理实时获取）

## warframe.market API 合规

遵循 [第三方客户端规则](https://docs.warframe.market/docs/rules/overview)：

- **身份标识**：所有请求使用专用 User-Agent（`warframe-relic-util/1.0.0 (+repo)`），不伪装成浏览器
- **请求限速**：公共 API 限速 3 req/s，快照脚本与本地客户端均按 350ms/请求串行（远低于上限）；命中 429 自动退避重试
- **缓存复用**：快照模式线上零运行时请求；本地客户端 10 分钟内已刷新的价格直接复用（增量更新）

## 背景说明：为什么线上用快照而不是实时请求

warframe.market 的 Cloudflare 会拦截**来自数据中心（含 Cloudflare Pages/Workers）出口 IP** 的 API 请求，返回 403 + "Just a moment..." 验证页，且 API 响应不带 CORS 头（浏览器无法直连）。实测该拦截与 User-Agent 形态无关（裸请求同样被拦），属基础设施层封锁，合规层面无法绕过（伪装浏览器为规则所禁止）。

因此线上采用「GitHub Actions / 本机抓取 → 静态快照 → Pages 部署」的架构：数据依然来自 warframe.market 官方 API，但请求发自允许的出口，线上零运行时依赖。

## 作者

[lukesyy](https://github.com/lukesyy)
