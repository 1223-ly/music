import { HyRequest } from '@/api/business/http'

// ---------- 类型契约（视图与 store 引用，保持导出不变） ----------

/** 时间范围快捷类型 */
export type DashboardRangeType = 'today' | 'last7d' | 'last30d' | 'custom'

/** 时间范围参数：custom 时必须携带 startDate / endDate（yyyy-MM-dd，跨度最大 90 天） */
export interface DashboardRangeParams {
  range: DashboardRangeType
  startDate?: string
  endDate?: string
}

/** 数据更新频率分级（用于各区块右上角标识） */
export type DataFreshness = 'realtime' | 'hourly' | 't1'

/** 排行排序指标：播放量 / 收藏量 */
export type RankingMetric = 'play' | 'collect'

/** 全局统计（导航栏共享） */
export interface GlobalStats {
  dataUpdateTime: string
  alarmCount: number
}

/** 单个指标卡片数据 */
export interface MetricCardData {
  /** 指标编码，对应指标字典（/metrics/dict）的 key */
  key: string
  /** 当前值 */
  value: number
  /** 副值（如歌曲卡片的"已上架数"），无则为 null */
  subValue: number | null
  subLabel: string | null
  /** 环比变化：0.12 表示 +12%，与上一等长周期比较；null 表示不适用（如存量指标） */
  changeRatio: number | null
  /** 环比对照周期描述（如"较昨日"），null 表示不展示 */
  changeLabel: string | null
  /** 迷你趋势线：固定近 7 天数据，不随筛选范围变化 */
  spark: number[]
  freshness: DataFreshness
  /** 该指标数据的产出时间 */
  updateTime: string
}

export interface DashboardSummary {
  /** 数据范围权限生效时为 true：仅统计该管理员可见范围 */
  partialData: boolean
  updateTime: string
  metrics: MetricCardData[]
}

/** 时间粒度：今日→小时，≤30 天→日，>30 天→周 */
export type TrendGranularity = 'hour' | 'day' | 'week'

export interface TrendPoint {
  /** 小时粒度 "HH:00"；日粒度 "MM-DD"；周粒度 "MM-DD~MM-DD" */
  label: string
  newUsers: number
  activeUsers: number
  playCount: number
}

export interface TrendData {
  granularity: TrendGranularity
  points: TrendPoint[]
  /** 口径说明（如异常播放过滤规则） */
  scopeNote: string
  updateTime: string
  /** T+1 数据未按时产出时为 true */
  delayed: boolean
}

/** 内容状态：与音乐管理的状态映射保持一致 */
export type ContentStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'offline'

export interface ContentStatusCount {
  status: ContentStatus
  count: number
}

export interface ContentCategoryOverview {
  /** song | artist | album | playlist */
  type: string
  total: number
  statuses: ContentStatusCount[]
  /** 最久待审核停留时长（小时），无待审核时为 null */
  oldestPendingHours: number | null
  updateTime: string
}

export interface ContentOverviewData {
  categories: ContentCategoryOverview[]
  delayed: boolean
}

export interface RankingItem {
  id: number
  name: string
  value: number
  /** 环比：0.12 表示 +12% */
  changeRatio: number
}

export interface RankingGroup {
  type: 'song' | 'artist' | 'playlist'
  items: RankingItem[]
}

export type AlertLevel = 'critical' | 'warning' | 'notice'

export interface DashboardAlert {
  id: number
  level: AlertLevel
  title: string
  triggerTime: string
  /** 触发的规则编码，与"任务与告警"模块的告警历史联动 */
  rule: string
  /** 处理入口的路由路径 */
  target: string
  /** target 对应的模块名 */
  targetName: string
}

export type ExportFormat = 'csv' | 'excel'

export interface ExportParams extends DashboardRangeParams {
  format: ExportFormat
}

export type ExportStatus = 'pending' | 'processing' | 'success' | 'failed'

/** 异步导出任务（任务中心展示同一结构） */
export interface ExportTask {
  taskId: string
  status: ExportStatus
  /** 0 ~ 100 */
  progress: number
  fileUrl: string | null
  /** 失败原因，status=failed 时返回 */
  failureReason: string | null
}

/** 指标口径字典：由系统管理维护，各统计页面统一引用 */
export interface MetricDictItem {
  key: string
  name: string
  /** 统计定义 */
  definition: string
  /** 计算公式 */
  formula: string
  /** 数据来源 */
  source: string
  /** 更新频率 */
  updateFrequency: string
  /** 是否去重 */
  dedup: string
  /** 异常数据过滤规则 */
  anomalyFilter: string
}

// ---------- 接口 ----------

/**
 * 全局统计：数据更新时间、待处理告警数（导航栏使用）
 */
export function globalStats() {
  return HyRequest.requestP({
    url: 'dashboard/global-stats',
    method: 'GET',
    silent: true,
  })
}

/**
 * 数据总览：核心指标卡片（含环比、sparkline、更新频率）
 */
export function summary(dataArr: any) {
  return HyRequest.requestP({
    url: 'dashboard/summary',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 数据总览：用户/播放趋势（粒度由后端按时间范围计算）
 */
export function trend(dataArr: any) {
  return HyRequest.requestP({
    url: 'dashboard/trend',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 数据总览：内容概况（歌曲/歌手/专辑/歌单状态分布）
 */
export function contentOverview() {
  return HyRequest.requestP({
    url: 'dashboard/content-overview',
    method: 'GET',
    silent: true,
  })
}

/**
 * 数据总览：热门排行（歌曲/歌手/歌单 Top 10）
 */
export function ranking(dataArr: any) {
  return HyRequest.requestP({
    url: 'dashboard/ranking',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 数据总览：异常指标提醒（规则检测）
 */
export function alerts() {
  return HyRequest.requestP({
    url: 'dashboard/alerts',
    method: 'GET',
    silent: true,
  })
}

/**
 * 提交报表导出任务（需 dashboard:export 权限，后端记录审计日志）
 * 流程：提交 → 返回 taskId → 轮询 exportTaskDetail → 完成后下载
 */
export function exportReport(dataArr: any) {
  return HyRequest.requestP({
    url: 'dashboard/export',
    data: dataArr,
    silent: true,
  })
}

/**
 * 查询导出任务状态（进度/结果文件/失败原因）
 */
export function exportTaskDetail(taskId: string) {
  return HyRequest.requestP({
    url: `dashboard/export/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 指标口径字典（系统管理维护）
 */
export function metricsDict() {
  return HyRequest.requestP({
    url: 'metrics/dict',
    method: 'GET',
    silent: true,
  })
}
