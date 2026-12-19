import { defineConfig } from 'vitest/config'

// 使用真实 easemob-websdk 的端到端测试。
// 运行：npm run test:e2e
// 依赖本地 server-demo（:3917）和 tools/e2e/peer-bot.mjs（:3918）。
export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['**/*.e2e.test.ts'],
    testTimeout: 60000,
    hookTimeout: 30000,
    // SDK 一个进程只能登录一个用户，所有测试串行
    pool: 'forks',
    poolOptions: {
      forks: { singleFork: true },
    },
  },
})
