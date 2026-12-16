import type { PluginOption } from 'vite'
import { createMockFileHandler, createMockHandler } from './handlers'

/**
 * 开发期 Mock 插件
 *
 * 在 Vite dev server 上模拟后端接口（/api 前缀）与假文件下载（/mock-files 前缀），
 * 让前端在后端未就绪时也能跑通登录、动态路由、RBAC、分页表格、分片上传等完整流程。
 * 通过 .env.development 的 VITE_USE_MOCK=false 可整体关闭。
 */
export function mockPlugin(): PluginOption {
  return {
    name: 'mock-server',
    configureServer(server) {
      server.middlewares.use(createMockFileHandler())
      server.middlewares.use(createMockHandler())
    },
  }
}

export * from './handlers'
