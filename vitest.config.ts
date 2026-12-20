import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'happy-dom',
    globals: true,
    // 端到端测试需要真实 SDK 和网络，使用 vitest.e2e.config.ts 单独运行；排除各级 node_modules 避免误跑依赖包内置测试
    exclude: ['**/*.e2e.test.ts', '**/node_modules/**'],
  },
})
