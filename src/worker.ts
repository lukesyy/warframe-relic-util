// Cloudflare Worker 入口:反向代理 warframe.market API
// 路由:/api/wfm/* → https://api.warframe.market/*(其余路径由静态资源层处理)
//
// 遵循 warframe.market 第三方客户端规则(https://docs.warframe.market/docs/rules/overview):
// 1. Identify Your Application —— 使用可识别的专用 User-Agent,不伪装成浏览器,
//    不转发 Cookie / Referer 等浏览器特征头
// 2. Be Careful With Requests —— 利用 Cloudflare 边缘缓存复用响应,减少回源请求

const TARGET = 'https://api.warframe.market'
const USER_AGENT =
  'warframe-relic-util/1.0.0 (+https://github.com/lukesyy/warframe-relic-util)'

// 边缘缓存时长:物品列表变动很少,缓存 6 小时;订单价格缓存 3 分钟
const CACHE_RULES: Array<{ pattern: RegExp; ttl: number }> = [
  { pattern: /^\/api\/wfm\/v2\/items$/, ttl: 6 * 3600 },
  { pattern: /\/orders\//, ttl: 180 },
]

function cacheTtlFor(pathname: string): number {
  for (const rule of CACHE_RULES) {
    if (rule.pattern.test(pathname)) return rule.ttl
  }
  return 0
}

interface FetchInitWithCf extends RequestInit {
  cf?: { cacheTtl: number; cacheEverything: boolean }
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)

    if (!url.pathname.startsWith('/api/wfm/')) {
      return new Response('Not Found', { status: 404 })
    }
    if (request.method !== 'GET') {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET' } })
    }

    const targetUrl = TARGET + url.pathname.replace(/^\/api\/wfm/, '') + url.search

    // 只透传业务头(Language / Platform),浏览器特征头一律丢弃
    const headers = new Headers()
    headers.set('User-Agent', USER_AGENT)
    headers.set('Accept', 'application/json')
    for (const name of ['Language', 'Platform']) {
      const value = request.headers.get(name)
      if (value) headers.set(name, value)
    }

    const ttl = cacheTtlFor(url.pathname)
    const init: FetchInitWithCf = { method: 'GET', headers, redirect: 'follow' }
    if (ttl > 0) init.cf = { cacheTtl: ttl, cacheEverything: true }

    const response = await fetch(targetUrl, init)

    const newHeaders = new Headers(response.headers)
    newHeaders.set('Access-Control-Allow-Origin', '*')
    // 浏览器层不缓存,刷新时机由应用内 IndexedDB 缓存控制
    newHeaders.set('Cache-Control', 'no-store')

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    })
  },
}
