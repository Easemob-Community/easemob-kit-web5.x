import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

/** 基于 import.meta.url 解析 workspace 包绝对路径（不依赖 @types/node） */
function pkgEntry(relPath: string): string {
  return decodeURIComponent(new URL(relPath, import.meta.url).pathname)
}

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      // 单元测试直接解析到各 workspace 包源码，避免受旧 dist 构建产物影响
      '@emkit/core': pkgEntry('./packages/core/src/index.ts'),
      '@emkit/vue': pkgEntry('./packages/vue/src/index.ts'),
      '@emkit/plugin-reaction': pkgEntry('./packages/plugin-reaction/src/index.ts'),
      '@emkit/plugin-thread': pkgEntry('./packages/plugin-thread/src/index.ts'),
      '@emkit/plugin-translate': pkgEntry('./packages/plugin-translate/src/index.ts'),
    },
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    // 端到端测试需要真实 SDK 和网络，使用 vitest.e2e.config.ts 单独运行；排除各级 node_modules 避免误跑依赖包内置测试
    exclude: ['**/*.e2e.test.ts', '**/node_modules/**'],
  },
})
