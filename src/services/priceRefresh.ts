import { buildNameToSlugMap, fetchAllItems, fetchSellPrices, WfmBlockedError } from '../api/wfm'
import { db, getMeta, setMeta } from '../db'
import { invalidateItemIndex } from './itemIndex'
import type { PriceRecord, RefreshProgress } from '../types'
import { getUniqueRewardNames } from './relicLoader'

// warframe.market 公共 API 限速为 3 req/s,
// 保守按 350ms/请求(约 2.9 req/s)留出安全余量
const REQUEST_INTERVAL_MS = 350
// 槽位并发的批大小:限速器保证全局速率,小批量只为抵消网络往返耗时
const CONCURRENCY = 3
// 10 分钟内已刷新过的价格直接复用,避免重复请求(增量更新)
const FRESH_WINDOW_MS = 10 * 60 * 1000

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 全局槽位限速器:无论多少并发调用,请求间隔都不小于 intervalMs */
class RateLimiter {
  private nextSlot = Date.now()
  private readonly intervalMs: number

  constructor(intervalMs: number) {
    this.intervalMs = intervalMs
  }

  async acquire(): Promise<void> {
    const now = Date.now()
    const slot = Math.max(this.nextSlot, now)
    this.nextSlot = slot + this.intervalMs
    const wait = slot - now
    if (wait > 0) await sleep(wait)
  }
}

export async function refreshPrices(
  onProgress?: (progress: RefreshProgress) => void,
): Promise<void> {
  const relics = await db.relics.toArray()
  const rewardNames = getUniqueRewardNames(relics)

  let items = await db.items.toArray()
  if (items.length === 0) {
    items = await fetchAllItems()
    await db.items.bulkPut(items)
  }

  const nameToSlug = buildNameToSlugMap(items)
  const existing = new Map((await db.prices.toArray()).map((p) => [p.slug, p]))
  const freshBefore = Date.now() - FRESH_WINDOW_MS

  const tasks: Array<{ itemName: string; slug: string }> = []
  for (const name of rewardNames) {
    const slug = nameToSlug.get(name)
    if (!slug) continue
    // 增量刷新:最近更新过的条目跳过,减少不必要的请求
    if ((existing.get(slug)?.updatedAt ?? 0) > freshBefore) continue
    tasks.push({ itemName: name, slug })
  }

  const limiter = new RateLimiter(REQUEST_INTERVAL_MS)
  const total = tasks.length
  let current = 0

  for (let i = 0; i < tasks.length; i += CONCURRENCY) {
    const batch = tasks.slice(i, i + CONCURRENCY)
    await Promise.all(
      batch.map(async ({ itemName, slug }) => {
        await limiter.acquire()

        current += 1
        onProgress?.({ current, total, itemName })

        // 风控拦截时立即中止整个刷新(避免对上游连续发送注定失败的请求)
        // 单项失败时跳过写入,保留本地已有数据不被空值覆盖
        try {
          const sellPrices = await fetchSellPrices(slug)
          const record: PriceRecord = {
            slug,
            itemName,
            lowestSell: sellPrices[0] ?? null,
            sellPrices,
            updatedAt: Date.now(),
          }
          await db.prices.put(record)
        } catch (e) {
          if (e instanceof WfmBlockedError) throw e
        }
      }),
    )
  }

  await setMeta('lastRefresh', new Date().toISOString())
  invalidateItemIndex()
}

export async function getLastRefreshTime(): Promise<string | null> {
  return getMeta('lastRefresh')
}

export async function getPriceCount(): Promise<number> {
  return db.prices.count()
}
