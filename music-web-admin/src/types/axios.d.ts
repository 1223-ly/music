/* eslint-disable @typescript-eslint/no-explicit-any -- 泛型默认值必须与 axios 原声明完全一致，interface 合并才生效 */
import 'axios'

// 与 axios 原声明的泛型参数保持一致，interface 合并才会生效
declare module 'axios' {
  export interface AxiosRequestConfig<D = any, P = any> {
    /** 为 true 时不弹出全局错误提示，由调用方自行处理错误（如分片上传的重试场景） */
    silent?: boolean
  }
  export interface InternalAxiosRequestConfig<D = any, P = any> {
    /** 为 true 时不弹出全局错误提示，由调用方自行处理错误（如分片上传的重试场景） */
    silent?: boolean
  }
}
