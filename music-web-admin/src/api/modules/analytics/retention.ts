import { HyRequest } from '@/api/business/http'
import type { DashboardRangeParams, ExportTask } from '@/api/modules/dashboard'
// 维度类型定义在 views/analytics/types.ts（纯类型，无外部依赖），
// 因为视图 mock 会被 mock/handlers.ts 引入 node 工程，无法走 `@/` 别名与 api 模块；
// 这里引入后 re-export，视图与 store 仍统一从本模块取类型。
import type { FunnelUserGroup, RetentionPeriodKey } from '@/views/analytics/types'

export type { FunnelUserGroup, RetentionPeriodKey }

/** 留存分析查询参数：时间范围即 cohort（新增日期）区间 */
export interface RetentionQueryParams extends DashboardRangeParams {
  /** 用户群体，默认全部 */
  userGroup?: FunnelUserGroup
}

// ---------- 类型契约（视图与 store 引用，保持导出不变） ----------

/** 留存概览单项 */
export interface RetentionSummaryItem {
  key: RetentionPeriodKey
  label: string
  /** 留存率 0~1（概览取最新可计算 cohort，始终成熟） */
  value: number
  /** 环比：与上一个 cohort 的同周期留存比较，0.05 表示 +5 个百分点；无对照时为 null */
  changeRatio: number | null
  /** 该指标对应的 cohort 日期（口径透明：指标卡展示"哪一批用户"） */
  cohortDate: string
}

/** 留存概览响应：取每个周期最新可计算的 cohort（不随时间范围变化） */
export interface RetentionSummaryData {
  metrics: RetentionSummaryItem[]
  /** 统计口径说明（后端下发，保证与指标字典同源） */
  definition: string
  /** 本批数据的产出时间 */
  updateTime: string
  /** 概览始终取成熟 cohort，无 delayed 场景，字段保持同构 */
  delayed: boolean
  /** 数据范围权限生效时为 true */
  partialData: boolean
}

/** 矩阵单个 cohort 行 */
export interface RetentionCohort {
  /** cohort 日（D0）yyyy-MM-dd */
  date: string
  /** 分母：当日新增用户数 */
  newSize: number
  /** 各周期留存率 0~1；数据未成熟时为 null（前端显示「—」而非 0） */
  retention: Record<RetentionPeriodKey, number | null>
}

/** 留存矩阵响应 */
export interface RetentionMatrixData {
  cohorts: RetentionCohort[]
  definition: string
  updateTime: string
  /** T+1 数据未按时产出时为 true */
  delayed: boolean
  partialData: boolean
}

/** 曲线单系列：一个留存周期随 cohort 日期的变化 */
export interface RetentionCurveSeries {
  key: RetentionPeriodKey
  label: string
  /** 与矩阵的 cohort 日期一一对应；未成熟为 null（曲线断点） */
  points: Array<{ date: string; rate: number | null }>
}

/** 留存曲线响应 */
export interface RetentionCurveData {
  series: RetentionCurveSeries[]
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
}

// ---------- 接口 ----------

/** 留存概览：次日 / 7 日 / 30 日留存指标卡（口径：每个周期取最新可计算 cohort） */
export function retentionSummary(dataArr: RetentionQueryParams) {
  return HyRequest.requestP({
    url: 'analytics/retention/summary',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 留存矩阵：行 = cohort 日（新增日期），列 = D1/D7/D30，未成熟显示 null */
export function retentionMatrix(dataArr: RetentionQueryParams) {
  return HyRequest.requestP({
    url: 'analytics/retention/matrix',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 留存曲线：各周期留存率随 cohort 日期的变化（未成熟为断点） */
export function retentionCurve(dataArr: RetentionQueryParams) {
  return HyRequest.requestP({
    url: 'analytics/retention/curve',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 提交留存矩阵报表导出任务（CSV），需 analytics:export 权限，后端记录审计日志
 * 流程：提交 → 返回 taskId → 轮询 retentionExportTaskDetail → 完成后下载
 */
export function submitRetentionExport(dataArr: RetentionQueryParams) {
  return HyRequest.requestP<{ taskId: string }>({
    url: 'analytics/export',
    data: { ...dataArr, reportKey: 'analytics-retention-matrix', format: 'csv' },
    silent: true,
  })
}

/** 查询导出任务状态（与 analytics/export/{taskId} 通用端点同构） */
export function retentionExportTaskDetail(taskId: string) {
  return HyRequest.requestP<ExportTask>({
    url: `analytics/export/${taskId}`,
    method: 'GET',
    silent: true,
  })
}
