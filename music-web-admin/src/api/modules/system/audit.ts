import { HyRequest } from '@/api/business/http'
import type { ExportTask } from '@/api/modules/dashboard'
import type { PageQuery, PageResult } from '@/types/api'

/** 日志来源：业务操作日志 / 敏感访问审计（导出等） */
export type AuditLogSource = 'operation' | 'audit'

/** 审计日志检索入参：多条件组合，时间范围默认近 7 天 */
export interface AuditLogQuery extends PageQuery {
  /** 来源：operation / audit */
  source: AuditLogSource
  /** 操作人（模糊） */
  operator?: string
  /** 动作编码或动作名（模糊，如 system:role:add / 新增角色） */
  action?: string
  /** 业务模块（如 系统管理 / 用户管理 / 报表导出） */
  module?: string
  /** 对象（模糊，如 用户 #1008） */
  targetName?: string
  /** 结果：success / failed，空串 = 全部 */
  result?: 'success' | 'failed' | ''
  /** 时间范围（闭区间，yyyy-MM-dd HH:mm:ss） */
  timeStart?: string
  timeEnd?: string
}

/** 单条日志 */
export interface AuditLogItem {
  id: string
  source: AuditLogSource
  operator: string
  /** 动作（操作日志为动作名，审计日志为权限编码） */
  action: string
  /** 业务模块 */
  module: string
  /** 操作对象（如 用户 #1008 / 角色 #2），无则展示 — */
  targetName: string
  /** 摘要 / 失败原因（含确认原因） */
  detail: string
  /** 请求参数快照（JSON 字符串，仅审计来源有值，只读展示） */
  params: string
  result: 'success' | 'failed'
  /** 客户端 IP（Mock 置空） */
  ip: string
  /** 操作时间（yyyy-MM-dd HH:mm:ss） */
  time: string
}

/**
 * 审计日志检索：服务端分页 + 多条件筛选，需 system:audit:view 权限
 */
export function fetchAuditLogs(dataArr: AuditLogQuery) {
  return HyRequest.requestP<PageResult<AuditLogItem>>({
    url: 'system/audit/logs',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 提交审计日志导出任务（CSV），需 system:audit:export 权限，导出行为本身写审计
 * 流程：提交 → 返回 taskId → 轮询 auditExportTaskDetail → 完成后下载
 */
export function exportAuditLogs(dataArr: AuditLogQuery) {
  return HyRequest.requestP<{ taskId: string }>({
    url: 'system/audit/export',
    data: { ...dataArr, reportKey: 'system-audit', format: 'csv' },
    silent: true,
  })
}

/**
 * 查询导出任务状态（与 analytics/export/{taskId} 通用端点同构）
 */
export function auditExportTaskDetail(taskId: string) {
  return HyRequest.requestP<ExportTask>({
    url: `system/audit/export/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/** 模块筛选项（与 Mock 的模块归类规则保持一致） */
export const AUDIT_MODULE_OPTIONS = ['系统管理', '用户管理', '音乐管理', '推荐管理', '报表导出', '其他'] as const
