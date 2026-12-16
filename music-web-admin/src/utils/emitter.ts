type Handler = (payload?: unknown) => void

/** 轻量的类型安全事件总线，用于在非组件环境（如 axios 拦截器）中广播事件 */
export function createEmitter<Events extends Record<string, unknown>>() {
  const handlers = new Map<keyof Events, Set<Handler>>()
  return {
    /** 监听事件，返回取消监听的函数 */
    on<K extends keyof Events>(event: K, handler: (payload: Events[K]) => void): () => void {
      let set = handlers.get(event)
      if (!set) {
        set = new Set()
        handlers.set(event, set)
      }
      set.add(handler as Handler)
      return () => handlers.get(event)?.delete(handler as Handler)
    },
    emit<K extends keyof Events>(
      event: K,
      ...args: Events[K] extends void ? [] : [payload: Events[K]]
    ) {
      handlers.get(event)?.forEach((handler) => {
        handler(...args)
      })
    },
  }
}

/** 应用级事件 */
export type AppEvents = {
  /** 登录态失效（Token 过期 / 被踢下线），由响应拦截器触发 */
  unauthorized: void
}

export const appEmitter = createEmitter<AppEvents>()
