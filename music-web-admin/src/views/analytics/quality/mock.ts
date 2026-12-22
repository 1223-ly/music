import dayjs from 'dayjs'
// 本文件被 mock/handlers.ts 引入并纳入 tsconfig.node.json 工程（无 `@/*` 映射），
// 因此只能使用相对导入；类型来自 ../types（纯类型文件）而非 api 模块。
import type { QualityIssueLevel, QualityIssueType } from '../types'
import { QUALITY_DEFINITION, QUALITY_TYPE_LABELS } from '../constants'

/**
 * 数据质量监控 Mock 数据生成：仅存内存、确定性输出（相同入参输出相同数据）
 *
 * 供 mock/handlers.ts 的 /analytics/quality/* 路由调用；
 * 口径文案引用 ../constants 的 QUALITY_DEFINITION，保证与页面展示同源。
 */

/** Mock 入参：handlers 解析查询参数后传入（概览 / 趋势） */
export interface QualityMockInput {
  /** 核查日期 yyyy-MM-dd（T+1：仅可查今天之前的日期） */
  date: string
  /** 趋势回看天数 */
  days?: number
}

/** 平稳的伪随机波动：围绕 1 上下浮动，输入相同则输出相同（保证刷新后数据稳定） */
function wave(index: number, salt: number): number {
  return Math.sin(index * 7.3 + salt * 1.7) * 0.25 + 1
}

/** 由日期生成稳定盐值：同一天的数据一致，不同天有差异 */
function dateSalt(date: string): number {
  return dayjs(date).diff('2026-01-01', 'day')
}

/** 问题模板：类型 -> 指标/事件 + 级别（detail 中的数值按日期波动） */
const ISSUE_TEMPLATES: Record<QualityIssueType, Array<{ metric: string; detail: string; level: QualityIssueLevel }>> = {
  missing: [
    { metric: 'play_count', detail: 'android 端播放事件缺失率 {rate}，高于阈值 1%', level: 'danger' },
    { metric: 'search_click', detail: 'ios 端搜索点击事件缺失率 {rate}，高于阈值 1%', level: 'warning' },
    { metric: 'collect_add', detail: 'web 端收藏事件缺失率 {rate}，高于阈值 1%', level: 'warning' },
    { metric: 'share_click', detail: 'android 端分享事件缺失率 {rate}，高于阈值 1%', level: 'warning' },
    { metric: 'session_start', detail: 'ios 端会话开始事件缺失率 {rate}，高于阈值 0.5%', level: 'danger' },
    { metric: 'ad_expose', detail: 'android 端广告曝光事件缺失率 {rate}，高于阈值 1%', level: 'warning' },
  ],
  duplicate: [
    { metric: 'play_report', detail: 'android 端播放上报重复率 {rate}，高于阈值 0.5%', level: 'warning' },
    { metric: 'session_start', detail: 'ios 端会话开始事件重复率 {rate}，高于阈值 0.5%', level: 'danger' },
    { metric: 'expose_report', detail: 'web 端曝光上报重复率 {rate}，高于阈值 0.5%', level: 'warning' },
    { metric: 'play_report', detail: 'ios 端播放上报重复率 {rate}，高于阈值 0.5%', level: 'warning' },
  ],
  abnormal: [
    { metric: 'play_count', detail: '单用户单日播放 {plays} 次（阈值 2000），疑似刷量 {users} 个账号', level: 'danger' },
    { metric: 'session_duration', detail: '单会话时长 {hours} 小时（阈值 24h），异常会话 {users} 个', level: 'danger' },
    { metric: 'play_duration', detail: '播放时长超过歌曲时长 3 倍的记录 {plays} 条', level: 'warning' },
    { metric: 'play_count', detail: '单设备单日播放 {plays} 次（阈值 5000），疑似群控 {users} 个设备', level: 'danger' },
  ],
  delayed: [
    { metric: 'retention_d7', detail: '7 日留存指标延迟 {hours} 小时产出（预计 06:00）', level: 'warning' },
    { metric: 'funnel_overview', detail: '漏斗汇总表延迟 {hours} 小时产出（预计 06:00）', level: 'danger' },
    { metric: 'user_profile', detail: '用户画像日表延迟 {hours} 小时产出（预计 05:30）', level: 'warning' },
  ],
}

/** 概览接口：健康分 + 四类问题当日总量与环比 */
export function buildQualityOverview(input: QualityMockInput): {
  healthScore: number
  metrics: Array<{ key: QualityIssueType; label: string; value: number; changeRatio: number | null }>
  definition: string
  updateTime: string
} {
  const { date } = input
  const salt = dateSalt(date)
  const prevSalt = salt - 1

  /** 各类型当日问题量的基数（异常播放量级最大） */
  const BASE_COUNT: Record<QualityIssueType, number> = {
    missing: 132,
    duplicate: 46,
    abnormal: 3540,
    delayed: 3,
  }

  const metrics = (Object.keys(BASE_COUNT) as QualityIssueType[]).map((key, index) => {
    const value = Math.round(BASE_COUNT[key] * wave(index, salt))
    const previous = BASE_COUNT[key] * wave(index, prevSalt)
    return {
      key,
      label: QUALITY_TYPE_LABELS[key],
      value,
      changeRatio: value / previous - 1,
    }
  })

  // 健康分 = 100 − 加权扣分（异常播放权重最高，口径见 definition），保留 1 位小数
  const missing = metrics[0]?.value ?? 0
  const duplicate = metrics[1]?.value ?? 0
  const abnormal = metrics[2]?.value ?? 0
  const delayed = metrics[3]?.value ?? 0
  const penalty = missing / 60 + duplicate / 20 + abnormal / 900 + delayed * 0.5
  const healthScore = Math.max(60, Math.min(100, 100 - penalty))

  return {
    healthScore: Math.round(healthScore * 10) / 10,
    metrics,
    definition: QUALITY_DEFINITION,
    updateTime: dayjs(date).add(1, 'day').format('YYYY-MM-DD') + ' 06:00',
  }
}

/** 趋势接口：截止 date 的近 N 天健康分 */
export function buildQualityTrend(input: QualityMockInput): {
  points: Array<{ date: string; healthScore: number }>
  definition: string
  updateTime: string
} {
  const { date, days = 30 } = input
  const points = Array.from({ length: days }, (_, index) => {
    const day = dayjs(date).subtract(days - 1 - index, 'day')
    const overview = buildQualityOverview({ date: day.format('YYYY-MM-DD') })
    return { date: day.format('YYYY-MM-DD'), healthScore: overview.healthScore }
  })

  return {
    points,
    definition: QUALITY_DEFINITION,
    updateTime: dayjs(date).add(1, 'day').format('YYYY-MM-DD') + ' 06:00',
  }
}

/** 问题清单接口：按日期 + 类型筛选，返回全量（分页/排序在 handlers 复用通用工具） */
export function buildQualityIssues(
  input: QualityMockInput & { type: QualityIssueType | 'all' },
): Array<{ id: number; type: QualityIssueType; metric: string; detail: string; level: QualityIssueLevel; detectedAt: string }> {
  const { date, type } = input
  const salt = dateSalt(date)
  const types: QualityIssueType[] =
    type === 'all' ? ['missing', 'duplicate', 'abnormal', 'delayed'] : [type]

  let id = 0
  const issues = types.flatMap((issueType) =>
    ISSUE_TEMPLATES[issueType].map((template, index) => {
      id += 1
      // 逐条错开检出时间：06:00 产出核查后陆续检出
      const detectedAt = `${date} 06:${String((index * 7 + 5) % 60).padStart(2, '0')}`
      return {
        id,
        type: issueType,
        metric: template.metric,
        detail: template.detail
          .replace('{rate}', `${(wave(index, salt) * 1.6).toFixed(2)}%`)
          .replace('{plays}', String(Math.round(2100 + wave(index, salt + 1) * 1800)))
          .replace('{users}', String(Math.round(12 + wave(index, salt + 2) * 30)))
          .replace('{hours}', String(Math.round(26 + wave(index, salt + 3) * 20)))
          .replace('{hours}', String(Math.round(1 + wave(index, salt + 4) * 4))),
        level: template.level,
        detectedAt,
      }
    }),
  )
  return issues
}
