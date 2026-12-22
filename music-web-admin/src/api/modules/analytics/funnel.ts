import { HyRequest } from '@/api/business/http'
import type { DashboardRangeParams, ExportTask } from '@/api/modules/dashboard'
// 维度类型定义在 views/analytics/types.ts（纯类型，无外部依赖），
// 因为视图 mock 会被 mock/handlers.ts 引入 node 工程，无法走 `@/` 别名与 api 模块；
// 这里引入后 re-export，视图与 store 仍统一从本模块取类型。
import type { FunnelSourcePage, FunnelStepKey, FunnelUserGroup } from '@/views/analytics/types'

export type { FunnelSourcePage, FunnelStepKey, FunnelUserGroup }

// ---------- 类型契约（视图与 store 引用，保持导出不变） ----------

/**
 * 漏斗查询参数：时间范围 + 维度切片
 * 时间参数复用 DashboardRangeParams 结构，保证与数据总览同口径
 */
export interface FunnelQueryParams extends DashboardRangeParams {
  /** 歌曲分类编码，空串表示全部 */
  category?: string
  /** 用户群体，默认全部 */
  userGroup?: FunnelUserGroup
  /** 来源页面，默认全部 */
  sourcePage?: FunnelSourcePage
}

/** 单个漏斗环节数据 */
export interface FunnelStep {
  /** 环节编码，与 FUNNEL_STEPS 常量一一对应 */
  key: FunnelStepKey
  /** 环节名称（如"推荐曝光"） */
  name: string
  /** 该环节去重用户数 */
  users: number
  /** 环节转化率：相对上一环节，首环节为 1 */
  stepRatio: number
  /** 累计转化率：相对曝光环节，首环节为 1 */
  overallRatio: number
  /** 相对上一环节流失的用户数，首环节为 null */
  lostUsers: number | null
}

/** 漏斗总览响应 */
export interface FunnelOverviewData {
  /** 固定五环节，按 曝光 → 收藏 顺序返回 */
  steps: FunnelStep[]
  /** 统计口径说明（后端下发，保证与指标字典同源） */
  definition: string
  /** 本批数据的产出时间 */
  updateTime: string
  /** T+1 数据未按时产出时为 true：最近一天不可查，前端显著提示 */
  delayed: boolean
  /** 数据范围权限生效时为 true：仅统计该管理员可见范围 */
  partialData: boolean
}

// ---------- 接口 ----------

/**
 * 转化漏斗总览：各环节去重用户数 + 环节间转化率
 * 漏斗为 T+1 数据（delayed 标识），环节定义固定：
 * 推荐曝光 → 点击 → 开始播放 → 完整播放 → 收藏
 */
export function funnelOverview(dataArr: FunnelQueryParams) {
  return HyRequest.requestP({
    url: 'analytics/funnel/overview',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 提交漏斗报表导出任务（CSV），需 analytics:export 权限，后端记录审计日志
 * 流程：提交 → 返回 taskId → 轮询 funnelExportTaskDetail → 完成后下载
 */
export function submitFunnelExport(dataArr: FunnelQueryParams) {
  return HyRequest.requestP<{ taskId: string }>({
    url: 'analytics/export',
    data: { ...dataArr, reportKey: 'analytics-funnel', format: 'csv' },
    silent: true,
  })
}

/**
 * 查询导出任务状态（进度/结果文件/失败原因），与 dashboard/export/{taskId} 同构
 */
export function funnelExportTaskDetail(taskId: string) {
  return HyRequest.requestP<ExportTask>({
    url: `analytics/export/${taskId}`,
    method: 'GET',
    silent: true,
  })
}
