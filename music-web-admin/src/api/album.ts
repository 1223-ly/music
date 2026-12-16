import { HyRequest } from '@/api/business/http'
import type { AlbumFormPayload, AlbumTaskStatus } from '@/views/album/types'

/**
 * 专辑管理接口（专辑全生命周期）
 * 权限：album:view 查看 / album:operate 资料与曲目维护、展示控制、版本管理、删除 /
 *       album:import 批量导入（批量校验走 album:operate）
 * 异步任务（批量展示 / 批量隐藏 / 批量校验 / 批量导入）：
 *   提交 → taskId → 轮询 getTaskStatus → 完成通知
 */

/**
 * 分页查询专辑列表（多条件筛选 + 服务端排序）
 */
export function retrieve(dataArr: any) {
  return HyRequest.requestP({
    url: 'album/albums',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 专辑详情
 */
export function detail(id: number) {
  return HyRequest.requestP({
    url: `album/albums/${id}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 创建专辑（submitForShow=false 保存草稿；true 保存并提交展示，
 * 提交时触发完整性检查，不通过则返回 400 与缺失项明细）
 */
export function save(dataArr: AlbumFormPayload) {
  return HyRequest.requestP({
    url: 'album/albums',
    data: dataArr,
    silent: true,
  })
}

/**
 * 修改专辑（submitForShow 同创建；展示状态由后端校验）
 */
export function update(id: number, dataArr: AlbumFormPayload) {
  return HyRequest.requestP({
    url: `album/albums/${id}`,
    method: 'PUT',
    data: dataArr,
    silent: true,
  })
}

/**
 * 删除专辑（ids 逗号分隔，同时解除曲目关联）
 */
export function remove(ids: number[]) {
  return HyRequest.requestP({
    url: 'album/albums',
    method: 'DELETE',
    data: { ids: ids.join(',') },
    silent: true,
  })
}

/**
 * 切换单个专辑展示状态（visible=true 要求已提交且完整性检查通过）
 */
export function updateVisibility(id: number, visible: boolean) {
  return HyRequest.requestP({
    url: `album/albums/${id}/visibility`,
    method: 'PUT',
    data: { visible },
    silent: true,
  })
}

/**
 * 批量展示（异步任务，返回 taskId；完整性不通过 / 草稿的专辑被跳过并计入失败）
 */
export function batchShow(ids: number[]) {
  return HyRequest.requestP({
    url: 'album/albums/batch/show',
    data: { ids },
    silent: true,
  })
}

/**
 * 批量隐藏（异步任务，返回 taskId）
 */
export function batchHide(ids: number[]) {
  return HyRequest.requestP({
    url: 'album/albums/batch/hide',
    data: { ids },
    silent: true,
  })
}

/**
 * 批量校验（异步任务，返回 taskId；完成后携带每张专辑的完整性 + 关联校验问题明细）
 */
export function batchValidate(ids: number[]) {
  return HyRequest.requestP({
    url: 'album/albums/batch/validate',
    data: { ids },
    silent: true,
  })
}

/**
 * 曲目列表（含序号，按序号升序）
 */
export function getSongs(id: number) {
  return HyRequest.requestP({
    url: `album/albums/${id}/songs`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 新增关联曲目（追加到末尾，序号 = 现有最大序号 + 1）
 */
export function addSong(id: number, dataArr: { songId: number }) {
  return HyRequest.requestP({
    url: `album/albums/${id}/songs`,
    data: dataArr,
    silent: true,
  })
}

/**
 * 移除关联曲目（二次确认后调用；剩余曲目序号保持不变，可能产生断档）
 */
export function removeSong(id: number, songId: number) {
  return HyRequest.requestP({
    url: `album/albums/${id}/songs/${songId}`,
    method: 'DELETE',
    silent: true,
  })
}

/**
 * 保存曲目排序（songIds 为目标顺序；后端校验集合一致且无重复后按 1..N 重排）
 */
export function updateSongOrder(id: number, songIds: number[]) {
  return HyRequest.requestP({
    url: `album/albums/${id}/songs/order`,
    method: 'PUT',
    data: { songIds },
    silent: true,
  })
}

/**
 * 版本组信息（同 groupKey 的全部版本 + 各自曲目，用于主版本设置与差异对比）
 */
export function getVersions(id: number) {
  return HyRequest.requestP({
    url: `album/albums/${id}/versions`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 设置为版本组主版本
 */
export function setMainVersion(id: number) {
  return HyRequest.requestP({
    url: `album/albums/${id}/main-version`,
    method: 'PUT',
    silent: true,
  })
}

/**
 * 完整性检查结果（检查项 / 状态 / 明细；资料或曲目变更后实时计算）
 */
export function checkCompleteness(id: number) {
  return HyRequest.requestP({
    url: `album/albums/${id}/completeness`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 关联校验结果（校验项 / 通过-警告-错误 / 处理建议）
 */
export function validateRelations(id: number) {
  return HyRequest.requestP({
    url: `album/albums/${id}/validation`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 可关联歌曲候选（来自歌曲管理域，仅审核通过 / 已上架的歌曲）
 */
export function getSongOptions() {
  return HyRequest.requestP({
    url: 'album/song-options',
    method: 'GET',
    silent: true,
  })
}

/**
 * 批量导入（异步任务；返回 ImportResult 含错误行明细）
 */
export function importAlbums(dataArr: any) {
  return HyRequest.requestP({
    url: 'album/albums/import',
    data: dataArr,
    silent: true,
  })
}

/**
 * 轮询专辑异步任务（批量展示 / 隐藏 / 校验 / 导入共用）
 */
export function getTaskStatus(taskId: string) {
  return HyRequest.requestP<AlbumTaskStatus>({
    url: `album/tasks/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 操作记录
 */
export function getOperationRecords(id: number) {
  return HyRequest.requestP({
    url: `album/albums/${id}/operation-records`,
    method: 'GET',
    silent: true,
  })
}

// ---------- 类型再导出：视图统一从这里引用 ----------

export type {
  Album,
  AlbumCheckResult,
  AlbumDetail,
  AlbumFormPayload,
  AlbumQuery,
  AlbumSong,
  AlbumStatus,
  AlbumTaskStatus,
  AlbumVersionSummary,
  AlbumVisibility,
  AuditRecord,
  CompletenessItem,
  CompletenessResult,
  CompletenessStatus,
  ImportResult,
  OperationRecord,
  Paged,
  SongOption,
  ValidationItem,
  ValidationResult,
  VersionGroup,
} from '@/views/album/types'
