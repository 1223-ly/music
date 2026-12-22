import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { getSystemHealth, type SystemHealthData, type SystemHealthItem } from '@/api/modules/system/health'

/**
 * 系统健康状态
 *
 * 快照语义：接口失败时保留上一次快照并置 error 提示（监控自身故障不白屏）；
 * 健康页开启 30s 轮询，离开页面即停止；导航角标等外部消费方读 errorCount。
 */
export const useSystemHealthStore = defineStore('systemHealth', () => {
  const items = ref<SystemHealthItem[]>([])
  const updatedAt = ref('')
  /** 健康接口自身异常时置位：页面展示旧快照 + 提示条 */
  const fetchError = ref('')
  const fetching = ref(false)
  let timer: number | null = null

  /** 异常检查项数量（导航角标消费） */
  const errorCount = computed(() => items.value.filter((item) => item.status === 'error').length)
  /** 是否存在警告项 */
  const hasWarn = computed(() => items.value.some((item) => item.status === 'warn'))

  async function fetchHealth(): Promise<void> {
    if (fetching.value) return
    fetching.value = true
    try {
      const data: SystemHealthData = await getSystemHealth()
      items.value = data.items
      updatedAt.value = data.updateTime
      fetchError.value = ''
    } catch (err) {
      // 保留旧快照，仅提示数据已过期
      fetchError.value = err instanceof Error ? err.message : '健康状态获取失败，以下为最近一次快照'
    } finally {
      fetching.value = false
    }
  }

  /** 开启 30s 轮询（防重入：已有轮询时仅刷新一次） */
  function startHealthPoll(intervalMs = 30_000): void {
    if (timer !== null) {
      void fetchHealth()
      return
    }
    void fetchHealth()
    timer = window.setInterval(() => void fetchHealth(), intervalMs)
  }

  /** 停止轮询：页面卸载 / keepAlive 离开时调用 */
  function stopHealthPoll(): void {
    if (timer !== null) {
      window.clearInterval(timer)
      timer = null
    }
  }

  return {
    items,
    updatedAt,
    fetchError,
    fetching,
    errorCount,
    hasWarn,
    fetchHealth,
    startHealthPoll,
    stopHealthPoll,
  }
})
