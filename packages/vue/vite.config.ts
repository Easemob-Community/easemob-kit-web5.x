// @emkit/vue 单包构建配置：按 AGENTS.md 约定内联 @emkit/core，仅把 vue 与 easemob-websdk 作为 peerDependencies 外部化。

import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      // 构建时将 @emkit/core 源码直接内联进 @emkit/vue 产物，确保对外只交付单个 .tgz
      '@emkit/core': resolve(__dirname, '../core/src/index.ts'),
    },
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'EmkitVue',
      fileName: (format) => (format === 'es' ? 'index.mjs' : 'index.cjs'),
      formats: ['es', 'cjs'],
    },
    cssCodeSplit: false,
    rollupOptions: {
      external: ['vue', 'easemob-websdk'],
      output: {
        globals: {
          vue: 'Vue',
        },
        assetFileNames: (assetInfo) =>
          assetInfo.name && assetInfo.name.endsWith('.css') ? 'style.css' : '[name][extname]',
      },
    },
  },
})
