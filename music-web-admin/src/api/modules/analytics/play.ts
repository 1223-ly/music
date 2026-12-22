import { HyRequest } from '@/api/business/http'
import type { DashboardRangeParams, ExportTask } from '@/api/modules/dashboard'
// 维度类型定义在 views/analytics/types.ts（纯类型，无外部依赖），
// 因为视图 mock 会被 mock/handlers.ts 引入 node 工程，无法走 `@/` 别名与 api 模块；
// 这里引入后 re-export，视图与 store 仍统一从本模块取类型。
import type {
  FunnelSourcePage,
  FunnelUserGroup,
  PlayDistributionDimension,
  PlayGranularity,
} from '@/views/analytics/types'

export type { FunnelSourcePage, FunnelUserGroup, PlayDistributionDimension, PlayGranularity }

// ---------- 类型契约（视图与 store 引用，保持导出不变） ----------

/** 播放分析查询参数：时间范围 + 维度切片（granularity 仅趋势接口使用） */
export interface PlayQueryParams extends DashboardRangeParams {
  /** 歌曲分类编码，空串表示全部 */
  category?: string
  /** 用户群体，默认全部 */
  userGroup?: FunnelUserGroup
  /** 来源页面，默认全部 */
  sourcePage?: FunnelSourcePage
}

/** 单个趋势数据点 */
export interface PlayTrendPoint {
  /** 日粒度 "MM-DD"；周粒度 "MM-DD~MM-DD"；月粒度 "YYYY-MM"；今日+日粒度为小时 "HH:00" */
  label: string
  /** 播放量（不去重） */
  playCount: number
  /** 活跃用户（去重） */
  activeUsers: number
}

/** 播放趋势响应 */
export interface PlayTrendData {
  /** 实际返回的粒度（与入参一致） */
  granularity: PlayGranularity
  points: PlayTrendPoint[]
  /** 统计口径说明（后端下发，保证与指标字典同源） */
  definition: string
  /** 本批数据的产出时间 */
  updateTime: string
  /** 数据未按时产出时为 true */
  delayed: boolean
  /** 数据范围权限生效时为 true */
  partialData: boolean
}

/** 播放分布单项 */
export interface PlayDistributionItem {
  name: string
  value: number
  /** 占比 0~1 */
  ratio: number
}

/** 播放分布响应 */
export interface PlayDistributionData {
  dimension: PlayDistributionDimension
  items: PlayDistributionItem[]
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
}

/** 热力图单元格：weekday 1~7（周一~周日），hour 0~23 */
export interface PlayHeatmapCell {
  weekday: number
  hour: number
  value: number
}

/** 时段热力图响应（小时级实时数据，无 delayed 场景，字段保持同构） */
export interface PlayHeatmapData {
  cells: PlayHeatmapCell[]
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
}

// ---------- 接口 ----------

/** 播放趋势：播放量 + 活跃用户，粒度由用户切换（day/week/month），服务端聚合 */
export function playTrend(dataArr: PlayQueryParams & { granularity: PlayGranularity }) {
  return HyRequest.requestP({
    url: 'analytics/play/trend',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 播放分布：按平台 / 来源页面 / 歌曲分类的播放量构成 */
export function playDistribution(dataArr: PlayQueryParams & { dimension: PlayDistributionDimension }) {
  return HyRequest.requestP({
    url: 'analytics/play/distribution',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 时段热力图：周 × 24 小时的播放量分布（实时数据，不随粒度切换变化） */
export function playHeatmap(dataArr: PlayQueryParams) {
  return HyRequest.requestP({
    url: 'analytics/play/heatmap',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 提交播放分析报表导出任务（CSV），需 analytics:export 权限，后端记录审计日志
 * 携带 granularity：保证导出的趋势报表与页面当前视图一致
 * 流程：提交 → 返回 taskId → 轮询 playExportTaskDetail → 完成后下载
 */
export function submitPlayExport(dataArr: PlayQueryParams & { granularity: PlayGranularity }) {
  return HyRequest.requestP<{ taskId: string }>({
    url: 'analytics/export',
    data: { ...dataArr, reportKey: 'analytics-play', format: 'csv' },
    silent: true,
  })
}

/** 查询导出任务状态（与 analytics/export/{taskId} 通用端点同构） */
export function playExportTaskDetail(taskId: string) {
  return HyRequest.requestP<ExportTask>({
    url: `analytics/export/${taskId}`,
    method: 'GET',
    silent: true,
  })
}
