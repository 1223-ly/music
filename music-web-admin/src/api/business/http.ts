import request from '@/api/request'

/**
 * 统一请求封装：requestP 风格（与老项目保持一致的调用习惯）
 *
 * 内部复用 @/api/request 的 axios 实例，因此以下能力全部保留：
 * - Token 自动注入（Authorization: Bearer xxx）
 * - 统一响应解包（后端 { code, message, data } -> 直接返回 data）
 * - 401 统一登出、403/500 等错误文案映射
 * - silent 静默模式（失败时不在全局弹提示，由调用方自行处理）
 *
 * 方法约定：
 * - POST/PUT：data 作为请求体（JSON 对象或 FormData）
 * - GET/DELETE：data 作为查询参数拼接到 URL
 * - 文件流下载不在 requestP 范围内，使用 request.download
 */

/** requestP 的请求配置 */
export interface RequestPConfig {
  /** 接口地址（相对 API 前缀，如 'sfgl/sfgl/xxx/retrieve'） */
  url: string
  /** 请求数据：POST/PUT 为请求体，GET/DELETE 为查询参数 */
  data?: any
  /** 请求方法，默认 POST */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  /** 静默模式：失败时不在全局弹错误提示 */
  silent?: boolean
  /** 超时时间（毫秒），不传使用全局配置 */
  timeout?: number
  /** 取消请求的信号 */
  signal?: AbortSignal
  /** 上传进度回调（百分比 0 ~ 100） */
  onUploadProgress?: (percent: number) => void
}

/** 上传进度百分比回调转为 axios 的 onUploadProgress 原始事件 */
function toAxiosProgress(handler?: (percent: number) => void) {
  return handler
    ? (event: { loaded: number; total?: number }) => {
        if (event.total) {
          handler(Math.round((event.loaded / event.total) * 100))
        }
      }
    : undefined
}

class HyRequestClass {
  /**
   * 发起请求，返回后端 data 的 Promise
   * 注意：GET/DELETE 的 data 会转为查询参数，而不是请求体
   */
  requestP<T = any>(config: RequestPConfig): Promise<T> {
    const { url, data, method = 'POST', silent, timeout, signal, onUploadProgress } = config
    const axiosConfig = {
      silent,
      timeout,
      signal,
      onUploadProgress: toAxiosProgress(onUploadProgress),
    }
    switch (method) {
      case 'GET':
        return request.get<T>(url, data, axiosConfig)
      case 'PUT':
        return request.put<T>(url, data, axiosConfig)
      case 'DELETE':
        return request.delete<T>(url, data, axiosConfig)
      default:
        return request.post<T>(url, data, axiosConfig)
    }
  }
}

export const HyRequest = new HyRequestClass()
