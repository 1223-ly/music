import { HyRequest } from '@/api/business/http'
import type { ExportTask } from '@/api/modules/dashboard'
import type { FunnelQueryParams } from './funnel'
// 维度类型定义在 views/analytics/types.ts（纯类型，无外部依赖），
// 因为视图 mock 会被 mock/handlers.ts 引入 node 工程，无法走 `@/` 别名与 api 模块；
// 这里引入后 re-export，视图与 store 仍统一从本模块取类型。
import type { UserNamedValue, UserRadarPoint, UserSegmentKey } from '@/views/analytics/types'

export type { UserNamedValue, UserRadarPoint, UserSegmentKey }

/** 用户分析查询参数：与漏斗共用同一套筛选结构（时间范围 + 分类 + 群体 + 来源） */
export type UserQueryParams = FunnelQueryParams

// ---------- 类型契约（视图与 store 引用，保持导出不变） ----------

/** 用户画像响应：常听风格 / 兴趣标签 / 活跃程度雷达 */
export interface UserProfileData {
  /** 常听风格分布 */
  style: UserNamedValue[]
  /** 兴趣标签 Top10（按播放关联度降序） */
  interestTags: UserNamedValue[]
  /** 活跃程度雷达：指数 0~100，全体用户均值 = 50（口径见 definition） */
  activityRadar: UserRadarPoint[]
  /** 统计口径说明（后端下发，保证与指标字典同源） */
  definition: string
  /** 本批数据的产出时间 */
  updateTime: string
  /** T+1 数据未按时产出时为 true */
  delayed: boolean
  /** 数据范围权限生效时为 true */
  partialData: boolean
}

/** 单个分群的对比指标 */
export interface UserSegmentMetrics {
  key: UserSegmentKey
  name: string
  /** 群体当前规模（人） */
  size: number
  /** 人均日播放次数 */
  playPerUser: number
  /** 人均日播放时长（分钟） */
  avgDuration: number
  /** 收藏率 0~1（群体内有收藏行为的用户占比） */
  collectRate: number
  /** 7 日留存率 0~1（口径与留存分析页一致） */
  retentionD7: number
  /** 活跃程度雷达（指数 0~100，全体均值 = 50） */
  radar: UserRadarPoint[]
}

/** 分群对比响应 */
export interface SegmentCompareData {
  /** 固定三群体：新用户 / 活跃用户 / 沉默用户 */
  groups: UserSegmentMetrics[]
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
}

/** 分群规模趋势单点：各群体当日规模 */
export interface SegmentTrendPoint {
  /** yyyy-MM-dd */
  date: string
  perGroup: Record<UserSegmentKey, number>
}

/** 分群规模趋势响应 */
export interface SegmentTrendData {
  points: SegmentTrendPoint[]
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
}

// ---------- 接口 ----------

/** 用户画像：当前筛选群体（userGroup）的常听风格 / 兴趣标签 / 活跃程度 */
export function userProfile(dataArr: UserQueryParams) {
  return HyRequest.requestP({
    url: 'analytics/user/profile',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 分群对比：新用户 / 活跃用户 / 沉默用户的规模与关键指标并列对比 */
export function segmentCompare(dataArr: UserQueryParams) {
  return HyRequest.requestP({
    url: 'analytics/user/segments-compare',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 分群规模趋势：各群体规模按日变化 */
export function segmentTrend(dataArr: UserQueryParams) {
  return HyRequest.requestP({
    url: 'analytics/user/segments-trend',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 提交用户画像报表导出任务（CSV），需 analytics:export 权限，后端记录审计日志
 * 流程：提交 → 返回 taskId → 轮询 userExportTaskDetail → 完成后下载
 */
export function submitUserExport(dataArr: UserQueryParams) {
  return HyRequest.requestP<{ taskId: string }>({
    url: 'analytics/export',
    data: { ...dataArr, reportKey: 'analytics-user-profile', format: 'csv' },
    silent: true,
  })
}

/** 查询导出任务状态（与 analytics/export/{taskId} 通用端点同构） */
export function userExportTaskDetail(taskId: string) {
  return HyRequest.requestP<ExportTask>({
    url: `analytics/export/${taskId}`,
    method: 'GET',
    silent: true,
  })
}
