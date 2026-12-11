// 从静态快照 public/wfm-snapshot.json 初始化本地数据
// 快照由 GitHub Actions 定时抓取 warframe.market 生成并提交,
// 线上首次打开无需任何运行时 API 调用(规避 warframe.market 对数据中心出口的风控)

import { db, setMeta } from '../db'
import { invalidateItemIndex } from './itemIndex'
import type { WfmSnapshot } from '../types'

async function fetchSnapshot(bustCache: boolean): Promise<WfmSnapshot | null> {
  try {
    const base = import.meta.env.BASE_URL
    const url = bustCache ? `${base}wfm-snapshot.json?t=${Date.now()}` : `${base}wfm-snapshot.json`
    const res = await fetch(url)
    if (!res.ok) return null
    return (await res.json()) as WfmSnapshot
  } catch {
    return null
  }
}

/**
 * 用快照填充 db.items / db.prices
 * - 仅当本地记录比快照旧时覆盖,避免冲掉更新的实时数据
 * - force 时强制重新拉取快照文件(带缓存穿透参数)
 * - 返回是否写入了数据
 */
export async function seedFromSnapshot(options: { force?: boolean } = {}): Promise<boolean> {
  const snapshot = await fetchSnapshot(options.force === true)
  if (!snapshot || !snapshot.updatedAtMs) return false

  let wrote = false

  if (snapshot.items?.length) {
    const existing = new Map((await db.items.toArray()).map((i) => [i.slug, i]))
    const toPut = snapshot.items.filter((i) => !existing.has(i.slug))
    if (toPut.length) {
      await db.items.bulkPut(toPut)
      wrote = true
    }
  }

  if (snapshot.prices?.length) {
    const existing = new Map((await db.prices.toArray()).map((p) => [p.slug, p]))
    const toPut = snapshot.prices.filter(
      (p) => (existing.get(p.slug)?.updatedAt ?? 0) < snapshot.updatedAtMs,
    )
    if (toPut.length) {
      await db.prices.bulkPut(toPut)
      wrote = true
    }
    // 只要成功取到快照就同步数据时间(本地数据已是最新时没有写入,也要更新时间戳)
    await setMeta('lastRefresh', snapshot.updatedAt)
  }

  if (wrote) {
    await setMeta('snapshotAt', snapshot.updatedAt)
    invalidateItemIndex()
  }

  return wrote
}
