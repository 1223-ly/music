import dayjs from 'dayjs'
// 本文件被 mock/handlers.ts 引入并纳入 tsconfig.node.json 工程（无 `@/*` 映射），
// 因此只能使用相对导入；类型来自 ../types（纯类型文件）而非 api 模块。
import type { FunnelUserGroup, PlayDistributionDimension, PlayGranularity } from '../types'
import { PLATFORM_OPTIONS, PLAY_DEFINITION, SOURCE_PAGE_LABELS } from '../constants'

/**
 * 播放分析 Mock 数据生成：仅存内存、确定性输出（相同入参输出相同数据）
 *
 * 供 mock/handlers.ts 的 /analytics/play/* 路由调用；
 * 口径文案引用 ../constants 的 PLAY_DEFINITION，保证与页面展示同源。
 */

/** Mock 入参：handlers 解析查询参数后传入（趋势接口） */
export interface PlayTrendMockInput {
  /** 统计跨度（天） */
  spanDays: number
  /** 查询区间起止日期（yyyy-MM-dd） */
  start: string
  end: string
  /** 时间粒度（用户切换） */
  granularity: PlayGranularity
  /** 数据范围权限生效（部分数据视图） */
  partialData: boolean
}

/** 分布接口入参 */
export interface PlayDistributionMockInput {
  spanDays: number
  dimension: PlayDistributionDimension
  partialData: boolean
}

/** 热力图接口入参 */
export interface PlayHeatmapMockInput {
  userGroup: FunnelUserGroup
  partialData: boolean
}

/** 平稳的伪随机波动：围绕 1 上下浮动，输入相同则输出相同（保证刷新后数据稳定） */
function wave(index: number, salt: number): number {
  return Math.sin(index * 7.3 + salt * 1.7) * 0.25 + 1
}

/** 用户群体规模系数（与漏斗 mock 保持一致的比例感） */
const USER_GROUP_FACTOR: Record<FunnelUserGroup, number> = {
  all: 1,
  new: 0.18,
  active: 0.46,
  silent: 0.1,
}

/** 单日播放量基数 */
const DAILY_PLAY_BASE = 128_000

/** 小时曲线：凌晨低谷，午后与晚间双高峰（晚间最高），按 0~23 时取值 0.15~1.35 */
function hourCurve(hour: number): number {
  const evening = Math.exp(-((hour - 21) ** 2) / 18) * 0.85
  const noon = Math.exp(-((hour - 13) ** 2) / 10) * 0.45
  const night = hour <= 5 ? 0.15 : 0
  return Math.max(0.15, 0.35 + evening + noon + night)
}

/** 周内曲线：周末略高（weekday 1~7，周一~周日） */
function weekdayCurve(weekday: number): number {
  return weekday >= 6 ? 1.18 : 1
}

function trendPointLabel(index: number, input: PlayTrendMockInput, isHourly: boolean): string {
  if (isHourly) return `${String(index).padStart(2, '0')}:00`
  if (input.granularity === 'day') return dayjs(input.start).add(index, 'day').format('MM-DD')
  if (input.granularity === 'week') {
    // 周窗口从区间起点按 7 天对齐切分（末段不足 7 天时截到区间终点）
    const weekStart = dayjs(input.start).add(index * 7, 'day')
    const weekEnd = weekStart.add(6, 'day').isAfter(input.end) ? dayjs(input.end) : weekStart.add(6, 'day')
    return `${weekStart.format('MM-DD')}~${weekEnd.format('MM-DD')}`
  }
  // 月粒度按日历月对齐
  return dayjs(input.start).startOf('month').add(index, 'month').format('YYYY-MM')
}

/** 一个趋势点的覆盖天数：日=1、周=7（末段补齐）、月=该日历月与区间的重叠天数 */
function pointSpanDays(index: number, input: PlayTrendMockInput, isHourly: boolean): number {
  if (isHourly) return 1 / 24
  if (input.granularity === 'day') return 1
  if (input.granularity === 'week') return Math.min(7, input.spanDays - index * 7)
  const monthStart = dayjs(input.start).startOf('month').add(index, 'month')
  const monthEnd = monthStart.endOf('month')
  const overlapStart = monthStart.isAfter(input.start) ? monthStart : dayjs(input.start)
  const overlapEnd = monthEnd.isAfter(input.end) ? dayjs(input.end) : monthEnd
  return Math.max(1, overlapEnd.diff(overlapStart, 'day') + 1)
}

/** 趋势接口：粒度聚合后的播放量 + 活跃用户序列 */
export function buildPlayTrend(input: PlayTrendMockInput): {
  granularity: PlayGranularity
  points: Array<{ label: string; playCount: number; activeUsers: number }>
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const { spanDays, granularity, partialData } = input
  const isHourly = granularity === 'day' && spanDays === 1

  const pointCount =
    granularity === 'day'
      ? isHourly
        ? 24
        : spanDays
      : granularity === 'week'
        ? Math.ceil(spanDays / 7)
        : // 月粒度：区间覆盖的日历月数量
          dayjs(input.end).startOf('month').diff(dayjs(input.start).startOf('month'), 'month') + 1

  const scale = partialData ? 0.25 : 1
  const points = Array.from({ length: pointCount }, (_, index) => {
    const covered = pointSpanDays(index, input, isHourly)
    // 播放量：基数 × 覆盖天数 × 波动；小时粒度叠加日内曲线
    const playBase = DAILY_PLAY_BASE * covered * scale
    const playCount = Math.round(
      playBase * wave(index, spanDays) * (isHourly ? hourCurve(index) : 1),
    )
    // 活跃用户：人均播放次数 8~12 次浮动
    const activeUsers = Math.round(playCount * (0.1 + 0.02 * wave(index, spanDays + 5)))
    return { label: trendPointLabel(index, input, isHourly), playCount, activeUsers }
  })

  return {
    granularity: isHourly ? 'day' : granularity,
    points,
    definition: PLAY_DEFINITION,
    // 趋势为小时级数据：产出时间为当前整点
    updateTime: dayjs().format('YYYY-MM-DD HH:00'),
    delayed: dayjs(input.end).isSame(dayjs(), 'day') || dayjs(input.end).isAfter(dayjs(), 'day'),
    partialData,
  }
}

/** 分布接口：按维度返回播放量构成（占比基于波动后数值重算，保证加总为 1） */
export function buildPlayDistribution(input: PlayDistributionMockInput): {
  dimension: PlayDistributionDimension
  items: Array<{ name: string; value: number; ratio: number }>
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const { spanDays, dimension, partialData } = input
  const total = DAILY_PLAY_BASE * spanDays * (partialData ? 0.25 : 1)

  /** 各维度的基础占比（与业务规模感一致；分类与漏斗 mock 的 CATEGORY_FACTOR 保持同序） */
  const RATIO_BY_DIMENSION: Record<PlayDistributionDimension, Array<{ name: string; ratio: number; salt: number }>> = {
    platform: PLATFORM_OPTIONS.map((item, index) => ({ name: item.label, ratio: [0.52, 0.31, 0.17][index] ?? 0.1, salt: index + 1 })),
    sourcePage: (['recommend', 'search', 'playlist', 'ranking', 'other'] as const).map((key, index) => ({
      name: SOURCE_PAGE_LABELS[key],
      ratio: [0.46, 0.21, 0.18, 0.09, 0.06][index] ?? 0.05,
      salt: index + 2,
    })),
    category: [
      { name: '流行', ratio: 0.34, salt: 3 },
      { name: '说唱', ratio: 0.16, salt: 4 },
      { name: '摇滚', ratio: 0.14, salt: 5 },
      { name: '电子', ratio: 0.12, salt: 6 },
      { name: '民谣', ratio: 0.09, salt: 7 },
      { name: '古典', ratio: 0.08, salt: 8 },
      { name: '爵士', ratio: 0.07, salt: 9 },
    ],
  }

  const raw = RATIO_BY_DIMENSION[dimension].map((item) => ({
    name: item.name,
    value: Math.max(1, Math.round(total * item.ratio * wave(item.salt, spanDays))),
  }))
  const sum = raw.reduce((acc, item) => acc + item.value, 0)
  const items = raw.map((item) => ({ ...item, ratio: item.value / sum }))

  return {
    dimension,
    items,
    definition: PLAY_DEFINITION,
    updateTime: dayjs().format('YYYY-MM-DD HH:00'),
    delayed: false,
    partialData,
  }
}

/** 热力图接口：周 × 24 小时播放量分布（7×24 = 168 个单元格） */
export function buildPlayHeatmap(input: PlayHeatmapMockInput): {
  cells: Array<{ weekday: number; hour: number; value: number }>
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const { userGroup, partialData } = input
  const hourBase = (DAILY_PLAY_BASE * (partialData ? 0.25 : 1)) / 24
  const cells = Array.from({ length: 7 }, (_, weekdayIndex) =>
    Array.from({ length: 24 }, (_, hour) => ({
      weekday: weekdayIndex + 1,
      hour,
      value: Math.round(
        hourBase *
          hourCurve(hour) *
          weekdayCurve(weekdayIndex + 1) *
          USER_GROUP_FACTOR[userGroup] *
          wave(hour + weekdayIndex * 24, 11),
      ),
    })),
  ).flat()

  return {
    cells,
    definition: PLAY_DEFINITION,
    updateTime: dayjs().format('YYYY-MM-DD HH:00'),
    delayed: false,
    partialData,
  }
}
