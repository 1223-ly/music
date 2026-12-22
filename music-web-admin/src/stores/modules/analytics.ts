import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import dayjs from 'dayjs'
import type { DashboardRangeParams, DashboardRangeType } from '@/api/modules/dashboard'
import type { FunnelQueryParams, FunnelSourcePage, FunnelUserGroup } from '@/api/modules/analytics/funnel'
import type { PlayGranularity } from '@/api/modules/analytics/play'
import { MAX_CUSTOM_SPAN_DAYS } from '@/views/dashboard/constants'
// 引入持久化插件的类型，使 persist 选项获得类型支持（插件安装见 main.ts）
import type {} from 'pinia-plugin-persistedstate'

/**
 * 数据分析模块的共享筛选状态
 *
 * 与 dashboard store 的职责边界：
 * - 不共享 state，仅共享参数结构与口径约定（DashboardRangeParams、指标字典），
 *   两个模块互不影响；
 * - 时间范围 / 维度筛选被模块内多个页面共享，跨页返回时筛选状态可恢复。
 * 持久化 pick 仅保存筛选偏好，统计数据不持久化（进入页面重新拉取）。
 */
export const useAnalyticsStore = defineStore(
  'analytics',
  () => {
    /** 时间范围快捷类型（与数据总览同结构） */
    const rangeType = ref<DashboardRangeType>('last7d')
    /** 自定义日期区间 [yyyy-MM-dd, yyyy-MM-dd]，仅 rangeType=custom 时有效 */
    const customRange = ref<[string, string] | null>(null)

    /** 维度筛选：用户群体 */
    const userGroup = ref<FunnelUserGroup>('all')
    /** 维度筛选：歌曲分类编码，空串表示全部 */
    const category = ref('')
    /** 维度筛选：来源页面 */
    const sourcePage = ref<FunnelSourcePage>('all')

    /** 播放趋势时间粒度（用户手动切换；仅影响趋势聚合，不改变统计口径） */
    const granularity = ref<PlayGranularity>('day')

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

    /** 时间范围参数（发给后端的时间口径，与数据总览同构） */
    const rangeParams = computed<DashboardRangeParams>(() => {
      if (rangeType.value !== 'custom') return { range: rangeType.value }
      const [start, end] = customRange.value ?? []
      return {
        range: 'custom',
        startDate: start ?? dayjs().subtract(6, 'day').format('YYYY-MM-DD'),
        endDate: end ?? dayjs().format('YYYY-MM-DD'),
      }
    })

    /** 完整筛选参数：时间范围 + 维度切片（漏斗等分析接口的唯一入参口径） */
    const filterParams = computed<FunnelQueryParams>(() => ({
      ...rangeParams.value,
      category: category.value,
      userGroup: userGroup.value,
      sourcePage: sourcePage.value,
    }))

    function setRange(type: DashboardRangeType, range?: [string, string] | null): void {
      rangeType.value = type
      // 非自定义时清空自定义区间，避免残留旧区间影响下次切换
      if (type !== 'custom') {
        customRange.value = null
      } else if (range) {
        customRange.value = range
      }
    }

    function setUserGroup(value: FunnelUserGroup): void {
      userGroup.value = value
    }

    function setCategory(value: string): void {
      category.value = value
    }

    function setSourcePage(value: FunnelSourcePage): void {
      sourcePage.value = value
    }

    function setGranularity(value: PlayGranularity): void {
      granularity.value = value
    }

    /** 恢复默认筛选（last7d + 全部维度） */
    function resetFilters(): void {
      setRange('last7d')
      setUserGroup('all')
      setCategory('')
      setSourcePage('all')
    }

    function markRefreshed(): void {
      lastRefreshTime.value = dayjs().format('YYYY-MM-DD HH:mm')
    }

    return {
      rangeType,
      customRange,
      userGroup,
      category,
      sourcePage,
      granularity,
      lastRefreshTime,
      spanDays,
      rangeParams,
      filterParams,
      setRange,
      setUserGroup,
      setCategory,
      setSourcePage,
      setGranularity,
      resetFilters,
      markRefreshed,
    }
  },
  // 仅持久化筛选偏好；lastRefreshTime 每次进入页面重新记录
  { persist: { pick: ['rangeType', 'customRange', 'userGroup', 'category', 'sourcePage', 'granularity'] } },
)
