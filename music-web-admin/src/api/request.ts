import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from 'axios'
import {
  API_BASE_URL,
  REQUEST_TIMEOUT,
  RESULT_CODE,
  TOKEN_HEADER_KEY,
  TOKEN_PREFIX,
} from '@/config'
import type { ApiResponse } from '@/types/api'
import { getToken, removeToken } from '@/utils/auth'
import { appEmitter } from '@/utils/emitter'

/** 业务异常：HTTP 请求成功，但后端返回的业务状态码不是成功 */
export class BizError extends Error {
  readonly code: number
  readonly data: unknown

  constructor(code: number, message: string, data: unknown = null) {
    super(message)
    this.name = 'BizError'
    this.code = code
    this.data = data
  }
}

const HTTP_STATUS_MESSAGE: Record<number, string> = {
  400: '请求参数错误',
  403: '没有操作权限',
  404: '请求的资源不存在',
  405: '请求方法不允许',
  408: '请求超时',
  409: '数据冲突，请刷新后重试',
  413: '上传文件过大',
  415: '不支持的文件类型',
  422: '参数校验失败',
  429: '请求过于频繁，请稍后重试',
  500: '服务器内部错误',
  502: '网关错误',
  503: '服务不可用',
  504: '网关超时',
}

const TIMEOUT_MESSAGE = '请求超时，请稍后重试'
const NETWORK_MESSAGE = '网络异常，请检查网络连接'
const SESSION_EXPIRED_MESSAGE = '登录状态已过期，请重新登录'
const BAD_CREDENTIALS_MESSAGE = '用户名或密码错误'

function showErrorMessage(message: string): void {
  // grouping：相同内容的提示合并显示，避免并发请求同时失败时刷屏
  ElMessage({ type: 'error', message, grouping: true })
}

// 多个请求同时返回 401 时，只广播一次"登录态失效"
let unauthorizedLock = false

/** 清理本地登录态；仅在"已登录状态下失效"时广播事件，返回之前是否存在 Token */
function handleUnauthorized(): boolean {
  const hadToken = !!getToken()
  removeToken()
  if (!hadToken || unauthorizedLock) return hadToken
  unauthorizedLock = true
  appEmitter.emit('unauthorized')
  // 跳转到登录页后解锁，使下次失效可以再次触发
  setTimeout(() => {
    unauthorizedLock = false
  }, 1500)
  return hadToken
}

function resolveErrorMessage(error: AxiosError<ApiResponse>, hadToken: boolean): string {
  const status = error.response?.status
  if (status === 401) return hadToken ? SESSION_EXPIRED_MESSAGE : BAD_CREDENTIALS_MESSAGE
  const backendMessage = error.response?.data?.message
  if (status && backendMessage) return backendMessage
  if (status && HTTP_STATUS_MESSAGE[status]) return HTTP_STATUS_MESSAGE[status]
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return TIMEOUT_MESSAGE
  return NETWORK_MESSAGE
}

const service = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT,
})

// 请求拦截：注入 Token
service.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.set(TOKEN_HEADER_KEY, `${TOKEN_PREFIX}${token}`)
  }
  return config
})

/**
 * 响应拦截：统一处理业务状态码与 HTTP 错误，成功时直接返回 data
 * （axios 1.21 的拦截器类型要求返回 AxiosResponse，这里对解包结果做显式断言）
 */
service.interceptors.response.use(
  (response: AxiosResponse): AxiosResponse => {
    // 文件流交给调用方自行处理
    if (response.config.responseType === 'blob' || response.config.responseType === 'arraybuffer') {
      return response
    }
    const res = response.data as ApiResponse
    if (res?.code === RESULT_CODE.SUCCESS) {
      return res.data as unknown as AxiosResponse
    }

    let hadToken = false
    if (res?.code === RESULT_CODE.UNAUTHORIZED) {
      hadToken = handleUnauthorized()
    }
    const fallback =
      res?.code === RESULT_CODE.UNAUTHORIZED
        ? hadToken
          ? SESSION_EXPIRED_MESSAGE
          : BAD_CREDENTIALS_MESSAGE
        : '请求失败'
    const message = res?.message || fallback
    if (!response.config.silent) {
      showErrorMessage(message)
    }
    return Promise.reject(new BizError(res?.code, message, res?.data)) as unknown as AxiosResponse
  },
  (error: AxiosError<ApiResponse>) => {
    const status = error.response?.status
    const hadToken = status === 401 ? handleUnauthorized() : false
    if (!error.config?.silent) {
      showErrorMessage(resolveErrorMessage(error, hadToken))
    }
    return Promise.reject(error)
  },
)

/**
 * 统一请求封装：返回 Promise<T>，T 即后端 data 的类型
 * （拦截器已解包 data，axios 1.21 的 AxiosResponseResult 条件类型无法对裸泛型解包，此处做断言）
 */
const request = {
  get<T>(url: string, params?: object, config?: AxiosRequestConfig): Promise<T> {
    return service.get(url, { ...config, params }) as unknown as Promise<T>
  },
  post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    return service.post(url, data, config) as unknown as Promise<T>
  },
  put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    return service.put(url, data, config) as unknown as Promise<T>
  },
  delete<T>(url: string, params?: object, config?: AxiosRequestConfig): Promise<T> {
    return service.delete(url, { ...config, params }) as unknown as Promise<T>
  },
  /** 下载文件 */
  download(url: string, params?: object, config?: AxiosRequestConfig): Promise<Blob> {
    return service
      .get(url, { ...config, params, responseType: 'blob' })
      .then((response) => (response as unknown as AxiosResponse<Blob>).data)
  },
}

export { service as axiosInstance }
export default request
