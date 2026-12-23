import { HyRequest } from '@/api/business/http'
import type { PageQuery, PageResult } from '@/types/api'

// ---------- 类型契约 ----------

/** 异步任务状态 */
export type AsyncTaskStatus = 'pending' | 'processing' | 'success' | 'failed'

/** 任务类型：导出 / 导入 / 批量审核 / 数据统计（与系统管理说明的任务域对应） */
export type AsyncTaskType = 'export' | 'import' | 'audit' | 'report'

/** 异步任务记录（进行中与历史同构） */
export interface AsyncTaskItem {
  taskId: string
  type: AsyncTaskType
  /** 任务名（如 "歌曲批量导入（2月批次）"），提交时生成、后端落库 */
  name: string
  status: AsyncTaskStatus
  /** 0~100，仅 pending/processing 有意义 */
  progress: number
  /** 成功后的下载地址（对象存储签名 URL，有过期时间，过期可用续期接口换取新地址） */
  fileUrl: string | null
  /** 失败原因，status=failed 时返回 */
  failureReason: string | null
  /** 剩余可重试次数（后端控制，前端据此展示重试按钮） */
  retryLeft: number
  operator: string
  createdAt: string
  finishedAt: string | null
}

export interface AsyncTaskQuery extends PageQuery {
  status?: AsyncTaskStatus | ''
  type?: AsyncTaskType | ''
}

// ---------- 接口 ----------

/**
 * 任务历史列表：服务端分页 + 状态/类型筛选
 * 进行中任务的实时进度以任务详情轮询为准，列表仅作兜底展示
 */
export function taskList(dataArr: AsyncTaskQuery) {
  return HyRequest.requestP<PageResult<AsyncTaskItem>>({
    url: 'system/tasks',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 任务详情：进行中任务轮询入口（进度/结果文件/失败原因）
 */
export function taskDetail(taskId: string) {
  return HyRequest.requestP<AsyncTaskItem>({
    url: `system/tasks/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 失败重试：后端校验任务归属人（或管理员）与剩余次数，重新入队并递减 retryLeft
 */
export function taskRetry(taskId: string) {
  return HyRequest.requestP({
    url: `system/tasks/${taskId}/retry`,
    method: 'POST',
    silent: true,
  })
}

/**
 * 下载链接续期：对成功任务换取新的签名 URL（旧链接过期时使用）
 */
export function taskRefresh(taskId: string) {
  return HyRequest.requestP<{ fileUrl: string }>({
    url: `system/tasks/${taskId}/refresh`,
    method: 'POST',
    silent: true,
  })
}
