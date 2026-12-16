import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv, type PluginOption } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

import { mockPlugin } from './mock'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const isDev = mode === 'development'
  // 开发环境可开启本地 Mock，不依赖后端即可跑通完整流程
  const useMock = isDev && env.VITE_USE_MOCK === 'true'
  const apiBaseURL = env.VITE_API_BASE_URL || '/api'

  const plugins: PluginOption[] = [
    vue(),
    // ElMessage / ElMessageBox / ElNotification / ElLoading 按需自动导入
    AutoImport({
      resolvers: [ElementPlusResolver()],
      dts: 'auto-imports.d.ts',
    }),
    // <el-xxx> 组件按需自动导入；src/components 下的通用组件无需手动 import
    Components({
      dirs: ['src/components'],
      resolvers: [ElementPlusResolver()],
      dts: 'components.d.ts',
    }),
  ]
  if (useMock) plugins.push(mockPlugin())
  if (isDev) plugins.push(vueDevTools())

  return {
    plugins,
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      // 未启用 Mock 时，把接口请求代理到后端服务，并去掉接口前缀
      proxy: useMock
        ? undefined
        : {
            [apiBaseURL]: {
              target: env.VITE_PROXY_TARGET || 'http://localhost:8080',
              changeOrigin: true,
              rewrite: (path) => path.replace(new RegExp(`^${apiBaseURL}`), ''),
            },
          },
    },
    build: {
      // ECharts、Element Plus 体积较大，放宽告警阈值
      chunkSizeWarningLimit: 1500,
    },
  }
})
