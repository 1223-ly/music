import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import dayjs from 'dayjs'
import type {
  DashboardRangeParams,
  DashboardRangeType,
  RankingMetric,
} from '@/api/modules/dashboard'
import { MAX_CUSTOM_SPAN_DAYS } from '@/views/dashboard/constants'
// 引入持久化插件的类型，使 persist 选项获得类型支持（插件安装见 main.ts）
import type {} from 'pinia-plugin-persistedstate'

/**
 * 数据总览的筛选状态
 *
 * 放在 Pinia（而非页面级 ref）的原因：
 * 1. 下钻到明细页再返回时，即使页面组件被重建（非 keepAlive / 页签刷新），筛选状态也能恢复；
 * 2. 时间范围被多个区块共享，未来若做"任务中心回跳"等跨页交互，无需层层传递。
 * 持久化 pick 仅保存筛选偏好，统计数据不持久化（返回时重新拉取最新数据）。
 */
export const useDashboardStore = defineStore(
  'dashboard',
  () => {
    /** 时间范围快捷类型 */
    const rangeType = ref<DashboardRangeType>('last7d')
    /** 自定义日期区间 [yyyy-MM-dd, yyyy-MM-dd]，仅 rangeType=custom 时有效 */
    const customRange = ref<[string, string] | null>(null)
    /** 排行排序指标 */
    const rankingMetric = ref<RankingMetric>('play')
    /** 最近一次手动刷新时间（页面内展示，不持久化） */
    const lastRefreshTime = ref('')

    /** 自定义区间跨度（天）；非自定义时按快捷项计算 */
    const spanDays = computed(() => {
      if (rangeType.value === 'today') return 1
      if (rangeType.value === 'last7d') return 7
      if (rangeType.value === 'last30d') return 30
      if (!customRange.value) return MAX_CUSTOM_SPAN_DAYS
      const [start, end] = customRange.value
      return dayjs(end).diff(dayjs(start), 'day') + 1
    })

    /** 统计接口共用的时间范围参数（发给后端的唯一口径） */
    const rangeParams = computed<DashboardRangeParams>(() => {
      if (rangeType.value !== 'custom') return { range: rangeType.value }
      const [start, end] = customRange.value ?? []
      return {
        range: 'custom',
        startDate: start ?? dayjs().subtract(6, 'day').format('YYYY-MM-DD'),
        endDate: end ?? dayjs().format('YYYY-MM-DD'),
      }
    })

    function setRange(type: DashboardRangeType, range?: [string, string] | null): void {
      rangeType.value = type
      // 非自定义时清空自定义区间，避免残留旧区间影响下次切换
      if (type !== 'custom') {
        customRange.value = null
      } else if (range) {
        customRange.value = range
      }
    }

    function setRankingMetric(metric: RankingMetric): void {
      rankingMetric.value = metric
    }

    function markRefreshed(): void {
      lastRefreshTime.value = dayjs().format('YYYY-MM-DD HH:mm')
    }

    return {
      rangeType,
      customRange,
      rankingMetric,
      lastRefreshTime,
      spanDays,
      rangeParams,
      setRange,
      setRankingMetric,
      markRefreshed,
    }
  },
  // 仅持久化筛选偏好；lastRefreshTime 每次进入页面重新拉取
  { persist: { pick: ['rangeType', 'customRange', 'rankingMetric'] } },
)
