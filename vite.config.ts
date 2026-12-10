import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [vue(), cloudflare()],
  // /api/wfm/* 由 src/worker.ts 统一代理(wrangler.jsonc 已配置 run_worker_first),
  // 开发与生产行为一致:专用 User-Agent + 边缘缓存,不再走 vite proxy
})