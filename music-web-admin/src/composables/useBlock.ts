import { ref, type Ref } from 'vue'
import { BizError } from '@/api/request'

export interface BlockState<T> {
  data: Ref<T>
  loading: Ref<boolean>
  /** 区块级错误信息：仅本区块展示"加载失败，点击重试"，不影响其他区块 */
  error: Ref<string>
  /** 拉取数据；失败时置 error，不向外抛出 */
  load: () => Promise<void>
}

/**
 * 区块级数据加载状态：实现"单区块错误隔离"
 *
 * 每个数据区块（卡片 / 趋势 / 内容概况 / 排行 / 告警）各自持有一份
 * loading / error / data，任一接口失败只影响本区块；
 * 请求以 silent 方式发出（见 api/modules/dashboard.ts），
 * 避免全局 ElMessage 重复弹窗——错误提示由区块内自己渲染。
 */
export function useBlock<T>(fetcher: () => Promise<T>, initial: T): BlockState<T> {
  const data = ref(initial) as Ref<T>
  const loading = ref(false)
  const error = ref('')

  async function load(): Promise<void> {
    if (loading.value) return // 防重复点击
    loading.value = true
    error.value = ''
    try {
      data.value = await fetcher()
    } catch (err) {
      // 统一提取可读的错误信息：BizError 携带后端 message，其余取通用文案
      error.value = err instanceof BizError ? err.message : '加载失败，请稍后重试'
    } finally {
      loading.value = false
    }
  }

  return { data, loading, error, load }
}
