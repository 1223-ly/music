import { HyRequest } from '@/api/business/http'
import type { ExportTask } from '@/api/modules/dashboard'
import type { PageQuery, PageResult } from '@/types/api'
// 维度类型定义在 views/analytics/types.ts（纯类型，无外部依赖），
// 因为视图 mock 会被 mock/handlers.ts 引入 node 工程，无法走 `@/` 别名与 api 模块；
// 这里引入后 re-export，视图与 store 仍统一从本模块取类型。
import type { QualityIssueLevel, QualityIssueType } from '@/views/analytics/types'

export type { QualityIssueLevel, QualityIssueType }

// ---------- 类型契约（视图与 store 引用，保持导出不变） ----------

/** 质量概览单项：四类问题当日总量 + 较前一日环比 */
export interface QualityMetricItem {
  key: QualityIssueType
  label: string
  value: number
  /** 环比：0.12 表示较前一日 +12%；前一日无数据时为 null */
  changeRatio: number | null
}

/** 质量概览响应（单日核查） */
export interface QualityOverviewData {
  /** 健康分 0~100，口径见 definition */
  healthScore: number
  metrics: QualityMetricItem[]
  /** 统计口径说明（后端下发，保证与指标字典同源） */
  definition: string
  /** 本批数据的产出时间 */
  updateTime: string
}

/** 健康分趋势单点 */
export interface QualityTrendPoint {
  date: string
  healthScore: number
}

/** 健康分趋势响应（截止 date 的近 N 天） */
export interface QualityTrendData {
  points: QualityTrendPoint[]
  definition: string
  updateTime: string
}

/** 单条质量问题 */
export interface QualityIssue {
  id: number
  type: QualityIssueType
  /** 涉及的指标/事件名 */
  metric: string
  /** 问题描述（含数值与阈值） */
  detail: string
  /** 级别：danger 行高亮 */
  level: QualityIssueLevel
  /** 检出时间 */
  detectedAt: string
}

export interface QualityIssueQuery extends PageQuery {
  /** 核查日期 yyyy-MM-dd */
  date: string
  /** 问题类型筛选，all = 全部 */
  type: QualityIssueType | 'all'
}

// ---------- 接口 ----------

/** 质量概览：健康分 + 四类问题当日总量（单日核查，T+1） */
export function qualityOverview(dataArr: { date: string }) {
  return HyRequest.requestP({
    url: 'analytics/quality/overview',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 健康分趋势：截止 date 的近 N 天 */
export function qualityTrend(dataArr: { date: string; days?: number }) {
  return HyRequest.requestP({
    url: 'analytics/quality/trend',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 质量问题列表：按日期 + 类型筛选，服务端分页/排序 */
export function qualityIssues(dataArr: QualityIssueQuery) {
  return HyRequest.requestP({
    url: 'analytics/quality/issues',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 提交质量问题清单导出任务（CSV），需 analytics:export 权限，后端记录审计日志
 * 流程：提交 → 返回 taskId → 轮询 qualityExportTaskDetail → 完成后下载
 */
export function submitQualityExport(dataArr: { date: string; type: QualityIssueType | 'all' }) {
  return HyRequest.requestP<{ taskId: string }>({
    url: 'analytics/export',
    data: { ...dataArr, reportKey: 'analytics-quality', format: 'csv' },
    silent: true,
  })
}

/** 查询导出任务状态（与 analytics/export/{taskId} 通用端点同构） */
export function qualityExportTaskDetail(taskId: string) {
  return HyRequest.requestP<ExportTask>({
    url: `analytics/export/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/** 质量接口的类型辅助：PageResult 泛型标注在页面调用处使用 */
export type QualityIssuePage = PageResult<QualityIssue>
