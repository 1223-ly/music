import { HyRequest } from '@/api/business/http'
import type {
  BatchAuditPayload,
  FeaturePayload,
  PlaylistFormPayload,
  PlaylistTaskStatus,
  ReportHandlePayload,
} from '@/views/playlist/types'

/**
 * 歌单管理接口（歌单全生命周期）
 * 权限：playlist:view 查看 / playlist:operate 审核、下架、删除、举报处理 /
 *       playlist:feature 精选设置与排期管理 / playlist:export 运营统计导出
 * 异步任务（批量审核 / 批量下架）：提交 → taskId → 轮询 getBatchTask → 完成通知
 */

/**
 * 分页查询歌单列表（多条件筛选 + 服务端排序）
 */
export function getPlaylistList(dataArr: any) {
  return HyRequest.requestP({
    url: 'playlist/playlists',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 歌单详情（基础信息 + 审核记录；歌曲 / 举报 / 排期 / 统计走独立接口）
 */
export function getPlaylistDetail(id: number) {
  return HyRequest.requestP({
    url: `playlist/playlists/${id}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 新增平台歌单（平台运营创建的官方歌单，初始为待审核状态）
 */
export function createPlaylist(dataArr: PlaylistFormPayload) {
  return HyRequest.requestP({
    url: 'playlist/playlists',
    data: dataArr,
    silent: true,
  })
}

/**
 * 删除歌单（ids 逗号分隔，同时解除歌曲关联与精选排期）
 */
export function removePlaylist(ids: number[]) {
  return HyRequest.requestP({
    url: 'playlist/playlists',
    method: 'DELETE',
    data: { ids: ids.join(',') },
    silent: true,
  })
}

/**
 * 审核通过（result = approved；质量检查存在"错误"时后端拒绝并返回原因）
 */
export function auditPlaylist(dataArr: { id: number; comment: string }) {
  return HyRequest.requestP({
    url: `playlist/playlists/${dataArr.id}/audit`,
    data: { result: 'approved', comment: dataArr.comment },
    silent: true,
  })
}

/**
 * 审核驳回（reason 必填）
 */
export function rejectPlaylist(dataArr: { id: number; reason: string; comment?: string }) {
  return HyRequest.requestP({
    url: `playlist/playlists/${dataArr.id}/audit`,
    data: { result: 'rejected', reason: dataArr.reason, comment: dataArr.comment ?? '' },
    silent: true,
  })
}

/**
 * 下架（原因必填；下架后展示状态置为已隐藏）
 */
export function offlinePlaylist(dataArr: { id: number; reason: string }) {
  return HyRequest.requestP({
    url: `playlist/playlists/${dataArr.id}/offline`,
    data: { reason: dataArr.reason },
    silent: true,
  })
}

/**
 * 切换展示状态（visible = true 仅"审核通过"的歌单可用）
 */
export function updateDisplay(id: number, visible: boolean) {
  return HyRequest.requestP({
    url: `playlist/playlists/${id}/display`,
    method: 'PUT',
    data: { visible },
    silent: true,
  })
}

/**
 * 批量审核（异步任务，返回 taskId；统一原因或按条填写原因）
 */
export function batchAudit(dataArr: BatchAuditPayload) {
  return HyRequest.requestP({
    url: 'playlist/batch/audit',
    data: dataArr,
    silent: true,
  })
}

/**
 * 批量下架（异步任务，返回 taskId；统一原因）
 */
export function batchOffline(dataArr: { ids: number[]; reason: string }) {
  return HyRequest.requestP({
    url: 'playlist/batch/offline',
    data: dataArr,
    silent: true,
  })
}

/**
 * 轮询歌单异步任务（批量审核 / 批量下架共用）
 */
export function getBatchTask(taskId: string) {
  return HyRequest.requestP<PlaylistTaskStatus>({
    url: `playlist/tasks/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 设置精选（FeaturePayload；同一推荐位时间冲突时后端返回 409 与冲突明细）
 */
export function setFeature(dataArr: { id: number } & FeaturePayload) {
  return HyRequest.requestP({
    url: `playlist/playlists/${dataArr.id}/feature`,
    data: {
      position: dataArr.position,
      startTime: dataArr.startTime,
      endTime: dataArr.endTime,
      sortOrder: dataArr.sortOrder,
      enabled: dataArr.enabled,
    },
    silent: true,
  })
}

/**
 * 取消精选（同时停用该歌单的全部排期）
 */
export function cancelFeature(id: number) {
  return HyRequest.requestP({
    url: `playlist/playlists/${id}/feature`,
    method: 'DELETE',
    silent: true,
  })
}

/**
 * 精选位排期列表（不传 playlistId 返回全部排期，供排期管理弹窗使用）
 */
export function getFeatureSchedules(dataArr?: { playlistId?: number }) {
  return HyRequest.requestP({
    url: 'playlist/feature-schedules',
    method: 'GET',
    data: dataArr ?? {},
    silent: true,
  })
}

/**
 * 启用 / 停用排期（启用时做时间冲突校验）
 */
export function updateScheduleEnabled(dataArr: { id: number; enabled: boolean }) {
  return HyRequest.requestP({
    url: `playlist/feature-schedules/${dataArr.id}/enabled`,
    method: 'PUT',
    data: { enabled: dataArr.enabled },
    silent: true,
  })
}

/**
 * 保存排期展示顺序（scheduleIds 为目标顺序，数字越小越靠前）
 */
export function updateScheduleOrder(scheduleIds: number[]) {
  return HyRequest.requestP({
    url: 'playlist/feature-schedules/order',
    method: 'PUT',
    data: { scheduleIds },
    silent: true,
  })
}

/**
 * 质量检查结果（检查项 / 状态 / 明细；歌曲关联变更后实时计算）
 */
export function checkQuality(id: number) {
  return HyRequest.requestP({
    url: `playlist/playlists/${id}/quality`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 歌单内歌曲列表（含序号与资源有效性，按序号升序）
 */
export function getSongs(id: number) {
  return HyRequest.requestP({
    url: `playlist/playlists/${id}/songs`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 操作记录
 */
export function getOperationRecords(id: number) {
  return HyRequest.requestP({
    url: `playlist/playlists/${id}/operation-records`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 举报记录（不传 playlistId 为全局列表）
 */
export function getReportRecords(dataArr?: { playlistId?: number; status?: string }) {
  return HyRequest.requestP({
    url: 'playlist/reports',
    method: 'GET',
    data: dataArr ?? {},
    silent: true,
  })
}

/**
 * 处理举报：handleResult = linkage_audit 联动重新审核 / offline 联动下架（原因必填）/
 * ignore 忽略
 */
export function handleReport(dataArr: { id: number } & ReportHandlePayload) {
  return HyRequest.requestP({
    url: `playlist/reports/${dataArr.id}/handle`,
    data: { handleResult: dataArr.handleResult, comment: dataArr.comment },
    silent: true,
  })
}

/**
 * 运营统计数据（params: { id, days, position }，days 支持 7/30/90）
 */
export function getPlaylistStats(dataArr: { id: number; days: number; position?: string }) {
  return HyRequest.requestP({
    url: `playlist/playlists/${dataArr.id}/stats`,
    method: 'GET',
    data: { days: dataArr.days, position: dataArr.position ?? '' },
    silent: true,
  })
}

/**
 * 导出运营统计（返回占位文件地址，真实环境为对象存储签名 URL）
 */
export function exportStats(dataArr: { id: number; days: number; position?: string }) {
  return HyRequest.requestP<{ fileUrl: string }>({
    url: 'playlist/stats/export',
    data: { id: dataArr.id, days: dataArr.days, position: dataArr.position ?? '' },
    silent: true,
  })
}

// ---------- 类型再导出：视图统一从这里引用，保持 import 路径统一 ----------

export type {
  AuditRecord,
  AuditStatus,
  BatchAuditItem,
  BatchAuditPayload,
  DisplayStatus,
  FeatureSchedule,
  FeatureStatus,
  FeaturePayload,
  OperationRecord,
  Paged,
  Playlist,
  PlaylistDetail,
  PlaylistFormPayload,
  PlaylistQuery,
  PlaylistSong,
  PlaylistStats,
  PlaylistTaskStatus,
  PositionStat,
  QualityCheckItem,
  QualityCheckResult,
  ReportHandlePayload,
  ReportRecord,
  StatsPoint,
} from '@/views/playlist/types'
