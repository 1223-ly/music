import { fileURLToPath, URL } from 'node:url'
import { defineConfig, configDefaults } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

// 测试环境独立的 Vite 配置：不合并 vite.config.ts（其为按 mode 的函数式配置），只保留测试所需的别名与插件
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [
    vue(),
    AutoImport({ resolvers: [ElementPlusResolver()], dts: 'auto-imports.d.ts' }),
    Components({ dirs: ['src/components'], resolvers: [ElementPlusResolver()], dts: 'components.d.ts' }),
  ],
  test: {
    environment: 'jsdom',
    exclude: [...configDefaults.exclude, 'e2e/**'],
    root: fileURLToPath(new URL('./', import.meta.url)),
    setupFiles: ['./vitest.setup.ts'],
    // element-plus 被外部化时，其按需样式（CSS 副作用导入）会由 Node 原生加载而报错，这里内联交给 Vite 处理
    server: {
      deps: {
        inline: [/element-plus/],
      },
    },
  },
})
