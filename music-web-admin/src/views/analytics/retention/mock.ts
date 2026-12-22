import dayjs from 'dayjs'
// 本文件被 mock/handlers.ts 引入并纳入 tsconfig.node.json 工程（无 `@/*` 映射），
// 因此只能使用相对导入；类型来自 ../types（纯类型文件）而非 api 模块。
import type { RetentionPeriodKey } from '../types'
import { RETENTION_DEFINITION, RETENTION_PERIODS } from '../constants'

/**
 * 留存分析 Mock 数据生成：仅存内存、确定性输出（相同入参输出相同数据）
 *
 * 供 mock/handlers.ts 的 /analytics/retention/* 路由调用；
 * 口径文案引用 ../constants 的 RETENTION_DEFINITION，保证与页面展示同源。
 *
 * 成熟度口径（与页面展示规则一致）：
 * cohort 日 C 的 N 日留存需要 C+N 日的播放数据，该数据 T+1 产出，
 * 因此仅当 C + N <= 昨天（即 C+N < 今天）时视为成熟，否则 retention 为 null。
 */

/** Mock 入参：handlers 解析查询参数后传入（矩阵 / 曲线） */
export interface RetentionMockInput {
  /** 统计跨度（天） */
  spanDays: number
  /** 查询区间起止日期（yyyy-MM-dd），即 cohort 区间 */
  start: string
  end: string
  /** 数据范围权限生效（部分数据视图） */
  partialData: boolean
}

/** 平稳的伪随机波动：围绕 1 上下浮动，输入相同则输出相同（保证刷新后数据稳定） */
function wave(index: number, salt: number): number {
  return Math.sin(index * 7.3 + salt * 1.7) * 0.25 + 1
}

/** 各周期基准留存率（真实漏斗形态：周期越长留存越低） */
const BASE_RETENTION: Record<RetentionPeriodKey, number> = {
  d1: 0.22,
  d7: 0.1,
  d30: 0.06,
}

/** cohort 日新增用户数：基数 × 跨度无关（单日）× 波动，部分数据视图按 1/4 缩放 */
function cohortNewSize(index: number, salt: number, partialData: boolean): number {
  return Math.round(14_800 * (partialData ? 0.25 : 1) * wave(index, salt))
}

/** 成熟度判定：cohort 日 + N 天 < 今天（第 C+N 天的数据 T+1 已产出） */
function isMature(cohortDate: string, days: number): boolean {
  return dayjs(cohortDate).add(days, 'day').isBefore(dayjs(), 'day')
}

/** 单个 cohort 的各周期留存率；未成熟为 null */
function cohortRetention(cohortDate: string, index: number, salt: number): Record<RetentionPeriodKey, number | null> {
  const result = {} as Record<RetentionPeriodKey, number | null>
  RETENTION_PERIODS.forEach((period, periodIndex) => {
    if (!isMature(cohortDate, period.days)) {
      result[period.key] = null
      return
    }
    // 留存率：基准值 ± 波动（按 cohort 与周期双盐值），保底为正
    const ratio = BASE_RETENTION[period.key] * wave(index, salt + periodIndex * 7)
    result[period.key] = Math.max(0.01, Math.min(0.6, ratio))
  })
  return result
}

/** 矩阵接口：区间内每个 cohort 日的分母与各周期留存率 */
export function buildRetentionMatrix(input: RetentionMockInput): {
  cohorts: Array<{
    date: string
    newSize: number
    retention: Record<RetentionPeriodKey, number | null>
  }>
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const { spanDays, start, partialData } = input
  const cohorts = Array.from({ length: spanDays }, (_, index) => {
    const date = dayjs(start).add(index, 'day').format('YYYY-MM-DD')
    return {
      date,
      newSize: cohortNewSize(index, spanDays, partialData),
      retention: cohortRetention(date, index, spanDays),
    }
  })

  return {
    cohorts,
    definition: RETENTION_DEFINITION,
    updateTime: dayjs().format('YYYY-MM-DD') + ' 06:00',
    delayed: false,
    partialData,
  }
}

/** 曲线接口：各周期留存率随 cohort 日期的变化（未成熟为断点 null） */
export function buildRetentionCurve(input: RetentionMockInput): {
  series: Array<{
    key: RetentionPeriodKey
    label: string
    points: Array<{ date: string; rate: number | null }>
  }>
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const matrix = buildRetentionMatrix(input)
  const series = RETENTION_PERIODS.map((period) => ({
    key: period.key,
    label: period.label,
    points: matrix.cohorts.map((cohort) => ({
      date: cohort.date,
      rate: cohort.retention[period.key],
    })),
  }))

  return {
    series,
    definition: RETENTION_DEFINITION,
    updateTime: matrix.updateTime,
    delayed: matrix.delayed,
    partialData: matrix.partialData,
  }
}

/**
 * 概览接口：每个周期取最新可计算的 cohort（不随时间范围变化）。
 * 最新成熟 cohort：d1 = 前天（需昨日数据）、d7 = 8 天前、d30 = 31 天前；
 * 环比对照为其前一个同周期 cohort。
 */
export function buildRetentionSummary(): {
  metrics: Array<{
    key: RetentionPeriodKey
    label: string
    value: number
    changeRatio: number | null
    cohortDate: string
  }>
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const today = dayjs()
  const metrics = RETENTION_PERIODS.map((period, periodIndex) => {
    // 最新成熟 cohort：需要 cohort + N 天的数据已产出（T+1）
    const latest = today.subtract(period.days + 1, 'day')
    const latestRate = BASE_RETENTION[period.key] * wave(0, periodIndex * 7 + 3)
    const previousRate = BASE_RETENTION[period.key] * wave(1, periodIndex * 7 + 3)
    return {
      key: period.key,
      label: period.label,
      value: latestRate,
      changeRatio: latestRate - previousRate,
      cohortDate: latest.format('YYYY-MM-DD'),
    }
  })

  return {
    metrics,
    definition: RETENTION_DEFINITION,
    updateTime: today.format('YYYY-MM-DD') + ' 06:00',
    delayed: false,
    partialData: false,
  }
}
