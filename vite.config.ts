import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [vue(), cloudflare()],
  server: {
    proxy: {
      // 开发环境代理;生产环境由 functions/api/wfm/(Pages Function)接管,
      // 两端均使用专用 User-Agent,符合 warframe.market 第三方客户端规则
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
})