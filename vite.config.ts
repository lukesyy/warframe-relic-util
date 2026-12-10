import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages 项目站点部署在 /warframe-relic-util/ 子路径:
// 生产构建启用子路径 base,本地开发保持根路径
export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/warframe-relic-util/' : '/',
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
