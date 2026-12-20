// web-demo Vite 配置：启用 Vue 3 插件并代理 /api 到本地 server-demo。
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_APP_SERVER_BASE || 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
