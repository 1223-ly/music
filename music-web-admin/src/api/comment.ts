import { HyRequest } from '@/api/business/http'
import type {
  AppealReviewPayload,
  BatchHandlePayload,
  CommentTaskStatus,
  PunishPayload,
  ReportHandlePayload,
  SensitiveWord,
} from '@/views/comment/types'

/**
 * 评论管理接口（评论治理全流程）
 * 权限：comment:view 查看 / comment:operate 审核、隐藏、删除、恢复、举报处理 /
 *       comment:punish 用户处罚与申诉复核 / comment:word 敏感词配置
 * 异步任务（批量隐藏 / 批量删除）：提交 → taskId → 轮询 getBatchTask → 完成通知
 */

/**
 * 分页查询评论列表（多条件筛选 + 服务端排序；队列视图通过 auditStatus 参数实现）
 */
export function getCommentList(dataArr: any) {
  return HyRequest.requestP({
    url: 'comment/comments',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 评论详情（上下文 / 检测结果 / 审核记录 / 处罚记录 / 申诉记录）
 */
export function getCommentDetail(id: number) {
  return HyRequest.requestP({
    url: `comment/comments/${id}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 审核队列数量统计（队列概览卡片）
 */
export function getQueueStats() {
  return HyRequest.requestP({
    url: 'comment/queue-stats',
    method: 'GET',
    silent: true,
  })
}

/**
 * 审核通过（pending → approved）
 */
export function approveComment(dataArr: { id: number; comment?: string }) {
  return HyRequest.requestP({
    url: `comment/comments/${dataArr.id}/approve`,
    data: { comment: dataArr.comment ?? '' },
    silent: true,
  })
}

/**
 * 隐藏评论（normal/pending → hidden；原因必填，可恢复）
 */
export function hideComment(dataArr: { id: number; reason: string }) {
  return HyRequest.requestP({
    url: `comment/comments/${dataArr.id}/handle`,
    data: { action: 'hide', reason: dataArr.reason },
    silent: true,
  })
}

/**
 * 删除评论（不可恢复；原因必填，需二次确认）
 */
export function deleteComment(dataArr: { id: number; reason: string }) {
  return HyRequest.requestP({
    url: `comment/comments/${dataArr.id}/handle`,
    data: { action: 'delete', reason: dataArr.reason },
    silent: true,
  })
}

/**
 * 恢复评论（hidden → normal；原因必填；已删除评论不可直接恢复）
 */
export function restoreComment(dataArr: { id: number; reason: string }) {
  return HyRequest.requestP({
    url: `comment/comments/${dataArr.id}/handle`,
    data: { action: 'restore', reason: dataArr.reason },
    silent: true,
  })
}

/**
 * 批量通过（异步任务，返回 taskId；非"待处理"状态 / 已删除的计入失败明细）
 */
export function batchApprove(dataArr: { ids: number[]; comment?: string }) {
  return HyRequest.requestP({
    url: 'comment/batch/approve',
    data: dataArr,
    silent: true,
  })
}

/**
 * 批量隐藏（异步任务，返回 taskId）
 */
export function batchHide(dataArr: BatchHandlePayload) {
  return HyRequest.requestP({
    url: 'comment/batch/handle',
    data: { ...dataArr, action: 'hide' },
    silent: true,
  })
}

/**
 * 批量删除（异步任务，返回 taskId；不可恢复）
 */
export function batchDelete(dataArr: BatchHandlePayload) {
  return HyRequest.requestP({
    url: 'comment/batch/handle',
    data: { ...dataArr, action: 'delete' },
    silent: true,
  })
}

/**
 * 轮询评论异步任务（批量隐藏 / 批量删除共用）
 */
export function getBatchTask(taskId: string) {
  return HyRequest.requestP<CommentTaskStatus>({
    url: `comment/tasks/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 举报记录（不传 commentId 为全局列表）
 */
export function getReportRecords(dataArr?: { commentId?: number; status?: string }) {
  return HyRequest.requestP({
    url: 'comment/reports',
    method: 'GET',
    data: dataArr ?? {},
    silent: true,
  })
}

/**
 * 举报合并处理：同一评论的多条举报一次性处理；联动隐藏 / 删除 / 恢复，
 * 处理意见必填（联动处置时作为原因记录）
 */
export function handleReport(dataArr: ReportHandlePayload) {
  return HyRequest.requestP({
    url: 'comment/reports/handle',
    data: dataArr,
    silent: true,
  })
}

/**
 * 用户处罚：warning 警告 / comment_ban 限制评论（按天）/ ban_submit 提交封禁；
 * commentId 为触发处罚的评论上下文（可选，用于操作留痕关联）
 */
export function punishUser(dataArr: { userId: number; commentId?: number } & PunishPayload) {
  return HyRequest.requestP({
    url: `comment/users/${dataArr.userId}/punish`,
    data: {
      type: dataArr.type,
      reason: dataArr.reason,
      durationDays: dataArr.durationDays,
      commentId: dataArr.commentId ?? 0,
    },
    silent: true,
  })
}

/**
 * 用户处罚记录（不传 userId 为全局列表）
 */
export function getPunishRecords(dataArr?: { userId?: number }) {
  return HyRequest.requestP({
    url: 'comment/punish-records',
    method: 'GET',
    data: dataArr ?? {},
    silent: true,
  })
}

/**
 * 申诉记录（不传 commentId 为全局列表）
 */
export function getAppealRecords(dataArr?: { commentId?: number; status?: string }) {
  return HyRequest.requestP({
    url: 'comment/appeals',
    method: 'GET',
    data: dataArr ?? {},
    silent: true,
  })
}

/**
 * 申诉复核：maintain 维持 / restore 恢复评论（管理端救济通道）/ revoke 撤销处罚；
 * 复核意见必填
 */
export function reviewAppeal(dataArr: { id: number } & AppealReviewPayload) {
  return HyRequest.requestP({
    url: `comment/appeals/${dataArr.id}/review`,
    data: { result: dataArr.result, comment: dataArr.comment },
    silent: true,
  })
}

/**
 * 操作记录（含处理前后状态；支持操作人 / 操作类型 / 时间范围检索）
 */
export function getOperationRecords(dataArr?: {
  commentId?: number
  operator?: string
  action?: string
  timeStart?: string
  timeEnd?: string
}) {
  return HyRequest.requestP({
    url: 'comment/operation-records',
    method: 'GET',
    data: dataArr ?? {},
    silent: true,
  })
}

/**
 * 规则检测结果（重新检测：以当前敏感词表实时计算）
 */
export function getDetection(id: number) {
  return HyRequest.requestP({
    url: `comment/comments/${id}/detection`,
    method: 'POST',
    silent: true,
  })
}

/**
 * 敏感词列表
 */
export function getSensitiveWords() {
  return HyRequest.requestP({
    url: 'comment/sensitive-words',
    method: 'GET',
    silent: true,
  })
}

/**
 * 新增 / 编辑敏感词（带 id 为编辑）；保存后服务端自动重跑全量检测
 */
export function saveSensitiveWord(dataArr: Partial<SensitiveWord> & { word: string }) {
  return HyRequest.requestP({
    url: 'comment/sensitive-words',
    data: dataArr,
    silent: true,
  })
}

/**
 * 删除敏感词（保存后服务端自动重跑全量检测）
 */
export function removeSensitiveWord(id: number) {
  return HyRequest.requestP({
    url: `comment/sensitive-words/${id}`,
    method: 'DELETE',
    silent: true,
  })
}

// ---------- 类型再导出：视图统一从这里引用，保持 import 路径统一 ----------

export type {
  AppealRecord,
  AuditRecord,
  AuditStatus,
  BatchHandleItem,
  BatchHandlePayload,
  Comment,
  CommentContext,
  CommentDetail,
  CommentQuery,
  CommentStatus,
  CommentTaskStatus,
  DetectionItem,
  OperationRecord,
  Paged,
  PunishPayload,
  PunishRecord,
  PunishType,
  QueueStats,
  ReportHandlePayload,
  ReportRecord,
  ReportStatus,
  RuleDetectionResult,
  SensitiveHit,
  SensitiveRuleType,
  SensitiveWord,
} from '@/views/comment/types'
