import type { WfmItemRecord } from '../types'

const BASE = `${import.meta.env.BASE_URL}api/wfm/v2`
// warframe.market v2 API:Language 头声明中文数据;
// 物品列表的 i18n 字段自带全部语言(含 zh-hans),中文名直接从 i18n['zh-hans'] 读取
const HEADERS = {
  Language: 'zh-hans',
  Platform: 'pc',
}

// 公共限速 3 req/s;万一命中 429,退避后重试一次
const RATE_LIMIT_RETRY_DELAY_MS = 2000

/** warframe.market 人机验证拦截(数据中心出口被风控) */
export class WfmBlockedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WfmBlockedError'
  }
}

interface WfmItemsResponse {
  data: Array<{
    slug: string
    tags: string[]
    i18n: {
      en: { name: string }
      'zh-hans'?: { name: string }
    }
  }>
}

interface WfmTopOrdersResponse {
  data: {
    sell: Array<{ platinum: number; visible: boolean }>
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function wfmFetch<T>(path: string, attempt = 0): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: HEADERS })
  if (res.status === 429 && attempt < 1) {
    await sleep(RATE_LIMIT_RETRY_DELAY_MS)
    return wfmFetch<T>(path, attempt + 1)
  }
  // warframe.market 的 Cloudflare 风控会拦截数据中心出口 IP,
  // 返回 403 + "Just a moment..." 验证页;此为上游临时风控,非本应用故障
  if (res.status === 403 || res.headers.get('cf-mitigated') === 'challenge') {
    throw new WfmBlockedError(
      'warframe.market 正在进行人机验证,暂时无法获取数据(上游临时风控),请稍后重试;本地 npm run dev 直连不受影响',
    )
  }
  // 静态托管(GitHub Pages)没有 /api 代理,实时刷新仅本地开发支持
  if (res.status === 404) {
    throw new WfmBlockedError('当前环境不支持实时刷新,请更新快照数据(本地 npm run dev 支持实时刷新)')
  }
  if (!res.ok) {
    throw new Error(`WFM API error ${res.status}: ${path}`)
  }
  return res.json() as Promise<T>
}

export async function fetchAllItems(): Promise<WfmItemRecord[]> {
  const body = await wfmFetch<WfmItemsResponse>('/items')
  return body.data.map((item) => ({
    slug: item.slug,
    nameEn: item.i18n.en.name,
    nameZh: item.i18n['zh-hans']?.name ?? item.i18n.en.name,
    tags: item.tags,
  }))
}

export async function fetchSellPrices(slug: string): Promise<number[]> {
  const body = await wfmFetch<WfmTopOrdersResponse>(`/orders/item/${slug}/top`)
  const sell = body.data.sell?.filter((o) => o.visible) ?? []
  return sell.slice(0, 5).map((o) => o.platinum)
}

export function buildNameToSlugMap(items: WfmItemRecord[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const item of items) {
    map.set(item.nameEn, item.slug)
  }
  return map
}
