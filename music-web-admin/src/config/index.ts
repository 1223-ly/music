/**
 * 应用级配置
 *
 * 对接真实后端时，接口约定相关的差异（响应结构、状态码、Token 请求头等）
 * 集中在本文件和 src/api/request.ts 中调整，业务代码无需改动。
 */

/** 应用标题 */
export const APP_TITLE = import.meta.env.VITE_APP_TITLE || '后台管理系统'

/** 接口基础路径 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

/** 开发环境是否启用了本地 Mock（见 .env.development 的 VITE_USE_MOCK） */
export const IS_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

/** 请求超时时间（毫秒） */
export const REQUEST_TIMEOUT = 30_000

/** 后端统一响应中的业务状态码 */
export const RESULT_CODE = {
  /** 成功 */
  SUCCESS: 200,
  /** 未登录 / Token 失效 */
  UNAUTHORIZED: 401,
  /** 无权限 */
  FORBIDDEN: 403,
  /** 资源不存在 */
  NOT_FOUND: 404,
  /** 服务器错误 */
  ERROR: 500,
} as const

/** 携带 Token 的请求头名称及前缀 */
export const TOKEN_HEADER_KEY = 'Authorization'
export const TOKEN_PREFIX = 'Bearer '

/** 登录成功后默认跳转的地址 */
export const HOME_PATH = '/'

/** 无需登录即可访问的路由名称 */
export const WHITE_LIST = ['Login', 'Forbidden', 'NotFound']

/** 不计入页签的路由名称 */
export const TAB_EXCLUDED = ['Login', 'Redirect', 'Forbidden', 'NotFound', 'CatchAll']

/** 分页默认配置 */
export const PAGINATION = {
  defaultPageSize: 10,
  pageSizes: [10, 20, 50, 100],
  layout: 'total, sizes, prev, pager, next, jumper',
} as const
