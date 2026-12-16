/// <reference types="vite/client" />

/** .env* 文件中 VITE_ 开头的变量声明，缺失时请同步补充 */
interface ImportMetaEnv {
  /** 应用标题（浏览器标签页、登录页） */
  readonly VITE_APP_TITLE: string
  /** 接口基础路径，同时作为开发期代理的前缀 */
  readonly VITE_API_BASE_URL: string
  /** 开发期是否启用本地 Mock：'true' | 'false' */
  readonly VITE_USE_MOCK: string
  /** 开发期接口代理目标（未启用 Mock 时生效） */
  readonly VITE_PROXY_TARGET: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
