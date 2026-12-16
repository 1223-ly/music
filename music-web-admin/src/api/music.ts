import { HyRequest } from '@/api/business/http'
import type {
  AuditRecord,
  CopyrightInfo,
  MusicTaskStatus,
  OperationRecord,
  ReplaceResourceParams,
  SongFormPayload,
} from '@/views/music/types'

/**
 * 音乐管理接口（歌曲全生命周期）
 * 权限：music:view 查看 / music:operate 上下架与删除 / music:import 批量导入 / music:copyright 版权维护
 * 异步任务（批量上下架、批量导入）：提交 → taskId → 轮询 getTaskStatus → 完成通知
 */

/**
 * 分页查询歌曲列表（多条件筛选 + 服务端排序）
 */
export function retrieve(dataArr: any) {
  return HyRequest.requestP({
    url: 'music/songs',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 歌曲详情（含资源文件、版权信息）
 */
export function detail(id: number) {
  return HyRequest.requestP({
    url: `music/songs/${id}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 创建歌曲（saveAsReview=false 保存草稿；true 保存并提交审核）
 */
export function save(dataArr: SongFormPayload) {
  return HyRequest.requestP({
    url: 'music/songs',
    data: dataArr,
    silent: true,
  })
}

/**
 * 修改歌曲（url 带 id；敏感字段变更由前端二次确认，后端记录操作日志）
 */
export function update(id: number, dataArr: SongFormPayload) {
  return HyRequest.requestP({
    url: `music/songs/${id}`,
    method: 'PUT',
    data: dataArr,
    silent: true,
  })
}

/**
 * 删除歌曲（移入回收站，状态置为 deleted）
 */
export function remove(ids: number[]) {
  return HyRequest.requestP({
    url: 'music/songs',
    method: 'DELETE',
    data: { ids: ids.join(',') },
    silent: true,
  })
}

/**
 * 上架（仅"审核通过/已下架"状态，后端做状态机校验）
 */
export function publish(id: number) {
  return HyRequest.requestP({
    url: `music/songs/${id}/publish`,
    silent: true,
  })
}

/**
 * 下架（仅"已上架"状态）
 */
export function unpublish(id: number) {
  return HyRequest.requestP({
    url: `music/songs/${id}/unpublish`,
    silent: true,
  })
}

/**
 * 批量上架（异步任务，返回 taskId）
 */
export function batchPublish(ids: number[]) {
  return HyRequest.requestP({
    url: 'music/songs/batch/publish',
    data: { ids },
    silent: true,
  })
}

/**
 * 批量下架（异步任务，返回 taskId）
 */
export function batchUnpublish(ids: number[]) {
  return HyRequest.requestP({
    url: 'music/songs/batch/unpublish',
    data: { ids },
    silent: true,
  })
}

/**
 * 轮询音乐异步任务（批量上下架 / 批量导入共用）
 */
export function getTaskStatus(taskId: string) {
  return HyRequest.requestP<MusicTaskStatus>({
    url: `music/tasks/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 批量导入（异步任务；返回 ImportResult 含错误行明细）
 */
export function importSongs(dataArr: any) {
  return HyRequest.requestP({
    url: 'music/songs/import',
    data: dataArr,
    silent: true,
  })
}

/**
 * 替换资源（上传新音频 + 原因必填；提交后触发文件校验）
 */
export function replaceResource(id: number, dataArr: ReplaceResourceParams) {
  return HyRequest.requestP({
    url: `music/songs/${id}/replace-resource`,
    data: { newFile: dataArr.newFile, reason: dataArr.reason },
    silent: true,
  })
}

/**
 * 审核记录
 */
export function auditRecords(id: number) {
  return HyRequest.requestP<AuditRecord[]>({
    url: `music/songs/${id}/audit-records`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 操作记录
 */
export function operationRecords(id: number) {
  return HyRequest.requestP<OperationRecord[]>({
    url: `music/songs/${id}/operation-records`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 版权信息
 */
export function copyrightInfo(id: number) {
  return HyRequest.requestP<CopyrightInfo | null>({
    url: `music/songs/${id}/copyright`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 更新版权信息（敏感操作，后端记录审计日志）
 */
export function updateCopyright(id: number, dataArr: CopyrightInfo) {
  return HyRequest.requestP({
    url: `music/songs/${id}/copyright`,
    method: 'PUT',
    data: dataArr,
    silent: true,
  })
}

// ---------- 类型再导出：视图统一从这里引用 ----------

export type {
  AuditRecord,
  CopyrightInfo,
  ImportResult,
  MusicTaskStatus,
  OperationRecord,
  Paged,
  Song,
  SongFile,
  SongFileType,
  SongQuery,
  SongStatus,
} from '@/views/music/types'
