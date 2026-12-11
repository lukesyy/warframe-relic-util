import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 相对路径 base:同一构建产物可同时部署在 Cloudflare Pages(根路径)
// 与 GitHub Pages(/warframe-relic-util/ 子路径)及本地开发
export default defineConfig(() => ({
  base: './',
  plugins: [vue()],
  server: {
    proxy: {
      // 开发环境代理,本地实时刷新 warframe.market 数据;
      // 线上(GitHub Pages)为纯静态托管,数据来自 CI/手动生成的 wfm-snapshot.json
      '/api/wfm': {
        target: 'https://api.warframe.market',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/wfm/, ''),
        headers: {
          'User-Agent':
            'warframe-relic-util-dev/1.0.0 (+https://github.com/lukesyy/warframe-relic-util)',
        },
      },
    },
  },
}))
