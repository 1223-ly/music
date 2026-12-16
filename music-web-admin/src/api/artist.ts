import { HyRequest } from '@/api/business/http'
import type {
  ArtistAlias,
  ArtistFormPayload,
  ArtistTaskStatus,
  AuditArtistPayload,
  BatchTagPayload,
} from '@/views/artist/types'

/**
 * 歌手管理接口（歌手全生命周期）
 * 权限：artist:view 查看 / artist:operate 资料与关联维护、审核、删除 /
 *       artist:import 批量导入与批量调整标签 / artist:category 分类维护
 * 异步任务（批量标签、批量导入）：提交 → taskId → 轮询 getTaskStatus → 完成通知
 */

/**
 * 分页查询歌手列表（多条件筛选 + 服务端排序）
 */
export function retrieve(dataArr: any) {
  return HyRequest.requestP({
    url: 'artist/artists',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 歌手详情（含别名 / 检索词）
 */
export function detail(id: number) {
  return HyRequest.requestP({
    url: `artist/artists/${id}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 创建歌手（submitForReview=false 保存草稿；true 保存并提交审核）
 */
export function save(dataArr: ArtistFormPayload) {
  return HyRequest.requestP({
    url: 'artist/artists',
    data: dataArr,
    silent: true,
  })
}

/**
 * 修改歌手资料（url 带 id；展示状态由后端校验"仅审核通过可展示"）
 */
export function update(id: number, dataArr: ArtistFormPayload) {
  return HyRequest.requestP({
    url: `artist/artists/${id}`,
    method: 'PUT',
    data: dataArr,
    silent: true,
  })
}

/**
 * 删除歌手（ids 逗号分隔；"待审核"的歌手会被后端拦截）
 */
export function remove(ids: number[]) {
  return HyRequest.requestP({
    url: 'artist/artists',
    method: 'DELETE',
    data: { ids: ids.join(',') },
    silent: true,
  })
}

/**
 * 资料审核：action=approve 通过 / reject 驳回（驳回原因必填）
 */
export function audit(id: number, dataArr: AuditArtistPayload) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/audit`,
    data: dataArr,
    silent: true,
  })
}

/**
 * 切换展示状态（visible=true 仅审核通过的歌手可设置）
 */
export function updateVisibility(id: number, visible: boolean) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/visibility`,
    method: 'PUT',
    data: { visible },
    silent: true,
  })
}

/**
 * 关联歌曲列表（含关联关系：主唱 / 合作 / feat.）
 */
export function getSongs(id: number) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/songs`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 新增关联歌曲
 */
export function addSongRelation(id: number, dataArr: { songId: number; relation: string }) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/songs`,
    data: dataArr,
    silent: true,
  })
}

/**
 * 调整关联关系（后端校验"每首歌至少一个主唱"）
 */
export function updateSongRelation(
  id: number,
  songId: number,
  dataArr: { relation: string },
) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/songs/${songId}`,
    method: 'PUT',
    data: dataArr,
    silent: true,
  })
}

/**
 * 解除歌曲关联（解除最后一个"主唱"时后端拦截）
 */
export function removeSongRelation(id: number, songId: number) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/songs/${songId}`,
    method: 'DELETE',
    silent: true,
  })
}

/**
 * 关联专辑列表（参与关系：主艺人 / 参与艺人 / 合辑收录）
 */
export function getAlbums(id: number) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/albums`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 新增专辑参与关系
 */
export function addAlbumRelation(id: number, dataArr: { albumId: number; relation: string }) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/albums`,
    data: dataArr,
    silent: true,
  })
}

/**
 * 调整专辑参与关系
 */
export function updateAlbumRelation(
  id: number,
  albumId: number,
  dataArr: { relation: string },
) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/albums/${albumId}`,
    method: 'PUT',
    data: dataArr,
    silent: true,
  })
}

/**
 * 解除专辑参与关系
 */
export function removeAlbumRelation(id: number, albumId: number) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/albums/${albumId}`,
    method: 'DELETE',
    silent: true,
  })
}

/**
 * 更新别名与检索词（全量替换；stage 类型别名会同步歌手艺名）
 */
export function updateAlias(id: number, dataArr: { aliases: ArtistAlias[] }) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/aliases`,
    method: 'PUT',
    data: dataArr,
    silent: true,
  })
}

/**
 * 分类列表（含每个分类的歌手引用数）
 */
export function getCategories() {
  return HyRequest.requestP({
    url: 'artist/categories',
    method: 'GET',
    silent: true,
  })
}

/**
 * 新增分类
 */
export function saveCategory(dataArr: any) {
  return HyRequest.requestP({
    url: 'artist/categories',
    data: dataArr,
    silent: true,
  })
}

/**
 * 修改分类（启用 / 禁用同样走此接口）
 */
export function updateCategory(id: number, dataArr: any) {
  return HyRequest.requestP({
    url: `artist/categories/${id}`,
    method: 'PUT',
    data: dataArr,
    silent: true,
  })
}

/**
 * 删除分类（被歌手引用时后端拦截并返回引用数）
 */
export function removeCategory(id: number) {
  return HyRequest.requestP({
    url: `artist/categories/${id}`,
    method: 'DELETE',
    silent: true,
  })
}

/**
 * 可关联歌曲候选（来自歌曲管理域，仅审核通过 / 已上架的歌曲）
 */
export function getSongOptions() {
  return HyRequest.requestP({
    url: 'artist/song-options',
    method: 'GET',
    silent: true,
  })
}

/**
 * 可关联专辑候选
 */
export function getAlbumOptions() {
  return HyRequest.requestP({
    url: 'artist/album-options',
    method: 'GET',
    silent: true,
  })
}

/**
 * 批量调整标签（异步任务，返回 taskId；"待审核"歌手将被跳过并计入失败）
 */
export function batchUpdateTags(dataArr: BatchTagPayload) {
  return HyRequest.requestP({
    url: 'artist/artists/batch/tags',
    data: dataArr,
    silent: true,
  })
}

/**
 * 批量导入（异步任务；返回 ImportResult 含错误行明细）
 */
export function importArtists(dataArr: any) {
  return HyRequest.requestP({
    url: 'artist/artists/import',
    data: dataArr,
    silent: true,
  })
}

/**
 * 轮询歌手异步任务（批量标签 / 批量导入共用）
 */
export function getTaskStatus(taskId: string) {
  return HyRequest.requestP<ArtistTaskStatus>({
    url: `artist/tasks/${taskId}`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 审核记录
 */
export function getAuditRecords(id: number) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/audit-records`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 操作记录
 */
export function getOperationRecords(id: number) {
  return HyRequest.requestP({
    url: `artist/artists/${id}/operation-records`,
    method: 'GET',
    silent: true,
  })
}

// ---------- 类型再导出：视图统一从这里引用 ----------

export type {
  Artist,
  ArtistAlbumRelation,
  ArtistAlias,
  ArtistAliasType,
  ArtistCategory,
  ArtistDetail,
  ArtistGender,
  ArtistQuery,
  ArtistSongRelation,
  ArtistTaskStatus,
  ArtistVisibility,
  AuditArtistPayload,
  AuditRecord,
  AuditStatus,
  BatchTagPayload,
  ImportResult,
  OperationRecord,
  Paged,
  AlbumRelationType,
  SongRelationType,
} from '@/views/artist/types'
