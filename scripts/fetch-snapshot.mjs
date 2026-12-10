// 抓取 warframe.market 物品与价格,生成 public/wfm-snapshot.json 静态快照
// 由 GitHub Actions 定时运行(Actions 出口 IP 不被 warframe.market 风控拦截),
// 也可在本机手动运行:node scripts/fetch-snapshot.mjs
//
// 合规:专用 User-Agent;串行请求 + 350ms 间隔(远低于 3 req/s 公共限速);
// 429 退避重试一次;403 人机验证直接失败退出(说明出口被拦)

import { readFile, writeFile } from 'node:fs/promises'

const API = 'https://api.warframe.market'
const UA = 'warframe-relic-util/1.0.0 (+https://github.com/lukesyy/warframe-relic-util)'
const REQUEST_INTERVAL_MS = 350
const OUT_PATH = new URL('../public/wfm-snapshot.json', import.meta.url)
const RELICS_PATH = new URL('../public/relics.json', import.meta.url)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class BlockedError extends Error {}

async function apiGet(path, attempt = 0) {
  const res = await fetch(API + path, {
    headers: {
      'User-Agent': UA,
      Accept: 'application/json',
      // 不带 Language 头时 /v2/items 的 i18n 只含 en,必须显式请求中文
      Language: 'zh-hans',
      Platform: 'pc',
    },
  })
  if (res.status === 429 && attempt < 1) {
    await sleep(2000)
    return apiGet(path, attempt + 1)
  }
  if (res.status === 403 || res.headers.get('cf-mitigated') === 'challenge') {
    throw new BlockedError(`warframe.market 人机验证拦截(403): ${path}`)
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${path}`)
  return res.json()
}

async function main() {
  console.log('[1/4] 拉取物品列表 /v2/items ...')
  const itemsBody = await apiGet('/v2/items')
  const allItems = itemsBody.data
  console.log(`      共 ${allItems.length} 个物品`)

  console.log('[2/4] 读取遗物掉落表,提取光辉状态奖励 ...')
  const relicsJson = JSON.parse(await readFile(RELICS_PATH, 'utf8'))
  const rewardNames = [
    ...new Set(
      relicsJson.relics
        .filter((r) => r.state === 'Radiant')
        .flatMap((r) => r.rewards.map((w) => w.itemName)),
    ),
  ]
  console.log(`      共 ${rewardNames.length} 个待询价奖励`)

  // 英文名 → v2 物品(取中文名)
  const byName = new Map(
    allItems.map((it) => [it.i18n?.en?.name ?? '', it]),
  )
  const matched = []
  for (const name of rewardNames) {
    const it = byName.get(name)
    if (it) {
      matched.push({
        slug: it.slug,
        nameEn: it.i18n.en.name,
        nameZh: it.i18n['zh-hans']?.name ?? it.i18n.en.name,
        tags: it.tags ?? [],
      })
    }
  }
  console.log(`      匹配到 ${matched.length} 个可交易物品`)

  console.log('[3/4] 逐个拉取最低卖价(限速串行,约 6 分钟)...')
  const prices = []
  let done = 0
  for (const item of matched) {
    let sellPrices = []
    try {
      const body = await apiGet(`/v2/orders/item/${item.slug}/top`)
      sellPrices = (body.data?.sell ?? [])
        .filter((o) => o.visible)
        .slice(0, 5)
        .map((o) => o.platinum)
    } catch (e) {
      if (e instanceof BlockedError) throw e
      console.warn(`      ${item.slug}: ${e.message}`)
    }
    prices.push({
      slug: item.slug,
      itemName: item.nameEn,
      lowestSell: sellPrices[0] ?? null,
      sellPrices,
    })
    done += 1
    if (done % 50 === 0) console.log(`      进度 ${done}/${matched.length}`)
    await sleep(REQUEST_INTERVAL_MS)
  }

  const now = new Date()
  const snapshot = {
    updatedAt: now.toISOString(),
    updatedAtMs: now.getTime(),
    items: matched,
    prices: prices.map((p) => ({ ...p, updatedAt: now.getTime() })),
  }

  console.log('[4/4] 写入 public/wfm-snapshot.json')
  await writeFile(OUT_PATH, JSON.stringify(snapshot), 'utf8')

  const priced = prices.filter((p) => p.lowestSell != null).length
  console.log(`完成:${matched.length} 个物品,${priced} 个有卖价,快照时间 ${now.toISOString()}`)
}

main().catch((e) => {
  console.error(e.message || e)
  process.exit(1)
})
