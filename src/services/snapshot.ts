// 从静态快照 public/wfm-snapshot.json 初始化本地数据
// 快照由 GitHub Actions 定时抓取 warframe.market 生成并提交,
// 线上首次打开无需任何运行时 API 调用(规避 warframe.market 对数据中心出口的风控)

import { db, setMeta } from '../db'
import { invalidateItemIndex } from './itemIndex'
import type { WfmSnapshot } from '../types'

// GitHub raw 直链仓库 main 分支的最新快照(raw 支持跨域,带约 5 分钟 CDN 缓存)
const REPO_RAW_SNAPSHOT =
  'https://raw.githubusercontent.com/lukesyy/warframe-relic-util/main/public/wfm-snapshot.json'

async function fetchSnapshot(bustCache: boolean): Promise<WfmSnapshot | null> {
  // 「同步数据」优先直连仓库最新文件,绕过站点构建延迟;失败回退站点部署版本
  // 初始化走站点文件(更快更稳)
  const base = import.meta.env.BASE_URL
  const urls = bustCache
    ? [REPO_RAW_SNAPSHOT, `${base}wfm-snapshot.json?t=${Date.now()}`]
    : [`${base}wfm-snapshot.json`]

  for (const url of urls) {
    try {
      const res = await fetch(url)
      if (res.ok) {
        const data = (await res.json()) as WfmSnapshot
        if (data?.updatedAtMs) return data
      }
    } catch {
      // 尝试下一个来源
    }
  }
  return null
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
