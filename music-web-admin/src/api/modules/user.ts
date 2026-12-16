import { HyRequest } from '@/api/business/http'
import type {
  AppealHandleParams,
  BanSubmitParams,
  BatchDisableParams,
  BatchTagsParams,
  BatchTaskStatus,
  SegmentStat,
  UserExportParams,
  UserExportTaskStatus,
  UserTagParams,
} from '@/types/user'

/**
 * 用户管理接口（平台 C 端用户）
 * 权限：user:view 查看 / user:operate 状态与封禁操作 / user:export 导出 / user:mobile:plain 明文手机号
 * 数据范围：retrieve/detail/behaviors/segments 由后端按管理员数据范围过滤，响应携带 partialData 或后端直接过滤
 */

/**
 * 分页查询用户列表（多条件筛选 + 服务端排序）
 */
export function retrieve(dataArr: any) {
  return HyRequest.requestP({
    url: 'user/retrieve',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 用户详情（基础资料）
 */
export function detail(id: number) {
  return HyRequest.requestP({
    url: `user/detail/${id}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 行为概览（params: { id, days }，days 支持 7/30/90）
 */
export function behaviors(dataArr: any) {
  return HyRequest.requestP({
    url: `user/${dataArr.id}/behaviors`,
    method: 'GET',
    data: { days: dataArr.days },
    silent: true,
  })
}

/**
 * 启用 / 禁用（params: { id, status, reason }，原因必填，状态机校验见后端）
 */
export function updateStatus(dataArr: any) {
  return HyRequest.requestP({
    url: `user/${dataArr.id}/status`,
    method: 'PUT',
    data: { status: dataArr.status, reason: dataArr.reason },
    silent: true,
  })
}

/**
 * 封禁（BanSubmitParams；封禁中重复封禁后端返回 400 并提示到期时间）
 */
export function ban(dataArr: BanSubmitParams) {
  return HyRequest.requestP({
    url: `user/${dataArr.id}/ban`,
    data: {
      reasonCode: dataArr.reasonCode,
      durationType: dataArr.durationType,
      endTime: dataArr.endTime,
      remark: dataArr.remark,
    },
    silent: true,
  })
}

/**
 * 解封（params: { id, reason }，原因必填）
 */
export function unban(dataArr: any) {
  return HyRequest.requestP({
    url: `user/${dataArr.id}/unban`,
    data: { reason: dataArr.reason },
    silent: true,
  })
}

/**
 * 封禁记录（不传 userId 为全局列表，传则为该用户记录）
 */
export function banRecords(dataArr: any) {
  return HyRequest.requestP({
    url: 'user/ban-records',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 申诉记录（不传 userId 为全局列表）
 */
export function appeals(dataArr: any) {
  return HyRequest.requestP({
    url: 'user/appeals',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 处理申诉（通过/驳回 + 处理说明必填；通过可联动解封）
 */
export function handleAppeal(dataArr: AppealHandleParams) {
  return HyRequest.requestP({
    url: `user/appeals/${dataArr.id}/handle`,
    data: { result: dataArr.result, comment: dataArr.comment, unban: dataArr.unban },
    silent: true,
  })
}

/**
 * 用户操作日志（params: { userId, startTime?, endTime? }）
 */
export function logs(dataArr: any) {
  return HyRequest.requestP({
    url: `user/${dataArr.userId}/logs`,
    method: 'GET',
    data: {
      startTime: dataArr.startTime,
      endTime: dataArr.endTime,
      pageNum: dataArr.pageNum,
      pageSize: dataArr.pageSize,
    },
    silent: true,
  })
}

/**
 * 添加用户标签（记录操作日志）
 */
export function addTag(dataArr: UserTagParams) {
  return HyRequest.requestP({
    url: `user/${dataArr.id}/tags`,
    data: { tag: dataArr.tag },
    silent: true,
  })
}

/**
 * 移除用户标签（记录操作日志）
 */
export function removeTag(dataArr: UserTagParams) {
  return HyRequest.requestP({
    url: `user/${dataArr.id}/tags`,
    method: 'DELETE',
    data: { tag: dataArr.tag },
    silent: true,
  })
}

/**
 * 批量打标签（异步任务，返回 taskId）
 */
export function batchTags(dataArr: BatchTagsParams) {
  return HyRequest.requestP({
    url: 'user/batch/tags',
    data: { ids: dataArr.ids, tags: dataArr.tags },
    silent: true,
  })
}

/**
 * 批量禁用（异步任务，返回 taskId）
 */
export function batchDisable(dataArr: BatchDisableParams) {
  return HyRequest.requestP({
    url: 'user/batch/disable',
    data: { ids: dataArr.ids, reason: dataArr.reason },
    silent: true,
  })
}

/**
 * 轮询批量任务状态（进度/成功数/失败数/失败明细下载）
 */
export function batchTask(taskId: string) {
  return HyRequest.requestP<BatchTaskStatus>({
    url: `user/batch/task/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 提交用户数据导出任务（默认脱敏；明文需高权限并单独审计）
 */
export function exportUsers(dataArr: UserExportParams) {
  return HyRequest.requestP({
    url: 'user/export',
    data: { query: dataArr.query, plain: dataArr.plain, ids: dataArr.ids },
    silent: true,
  })
}

/**
 * 轮询导出任务状态
 */
export function exportTask(taskId: string) {
  return HyRequest.requestP<UserExportTaskStatus>({
    url: `user/export/task/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 查看明文手机号（需 user:mobile:plain 权限，后端记录审计日志）
 */
export function plaintextMobile(dataArr: { id: number; reason?: string }) {
  return HyRequest.requestP<{ mobile: string }>({
    url: `user/${dataArr.id}/mobile-plain`,
    data: { reason: dataArr.reason ?? '' },
    silent: true,
  })
}

/**
 * 分群统计（分群页卡片数量）
 */
export function segmentStats() {
  return HyRequest.requestP<SegmentStat[]>({
    url: 'user/segments/stats',
    method: 'GET',
    silent: true,
  })
}

// ---------- 类型再导出：列表/记录页等调用方从此处引用，保持 import 路径统一 ----------

export type {
  Appeal,
  AppealQuery,
  BanRecord,
  BanRecordQuery,
  BehaviorOverview,
  SegmentStat,
  UserDetail,
  UserListQuery,
  UserListResult,
  UserOpLog,
  UserOpLogQuery,
} from '@/types/user'
