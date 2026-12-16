/**
 * 音乐管理可配置项：状态标签颜色、状态机流转规则、文件校验说明。
 * 状态流转规则集中在这里，列表按钮的禁用/提示全部引用 canTransition，
 * 避免各处硬编码出现口径不一致。
 */
import type { SongStatus, SongFileType } from './types'

export const SONG_STATUS_META: Record<
  SongStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  draft: { label: '草稿', tagType: 'info' },
  pending: { label: '待审核', tagType: 'warning' },
  approved: { label: '审核通过', tagType: 'success' },
  rejected: { label: '审核驳回', tagType: 'danger' },
  online: { label: '已上架', tagType: 'success' },
  offline: { label: '已下架', tagType: 'info' },
  deleted: { label: '已删除', tagType: 'danger' },
}

export const FILE_CHECK_META: Record<
  string,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  pending: { label: '待校验', tagType: 'info' },
  checking: { label: '校验中', tagType: 'warning' },
  passed: { label: '校验通过', tagType: 'success' },
  failed: { label: '校验失败', tagType: 'danger' },
}

export const FILE_TYPE_LABELS: Record<SongFileType, string> = {
  audio: '音频',
  cover: '封面',
  lyrics: '歌词',
}

// ---------- 状态机 ----------
// 合法流转：
//   draft → pending（提交审核）
//   pending → approved / rejected（审核）
//   approved → online（上架）；rejected → pending（重新提交）
//   online ⇄ offline（上下架）；非 deleted → deleted（删除，谨慎操作）

/** 从当前状态出发允许的下一步操作 */
export type SongAction = 'submit' | 'publish' | 'unpublish' | 'delete' | 'edit' | 'replace'

export const STATUS_TRANSITIONS: Record<SongStatus, SongAction[]> = {
  draft: ['submit', 'edit', 'delete'],
  pending: ['edit', 'delete'],
  approved: ['publish', 'edit', 'delete'],
  rejected: ['submit', 'edit', 'delete'],
  online: ['unpublish', 'edit', 'replace', 'delete'],
  offline: ['publish', 'edit', 'replace', 'delete'],
  deleted: [],
}

/** 判断当前状态是否允许某操作；不允许时返回原因（用于禁用按钮的 tooltip） */
export function actionDenyReason(status: SongStatus, action: SongAction): string | null {
  if (STATUS_TRANSITIONS[status]?.includes(action)) return null
  const reasons: Partial<Record<SongAction, string>> = {
    publish: '仅"审核通过"或"已下架"的歌曲可上架',
    unpublish: '仅"已上架"的歌曲可下架',
    submit: '仅"草稿"或"审核驳回"的歌曲可提交审核',
    replace: '仅"已上架"或"已下架"的歌曲可替换资源',
    delete: '已删除的歌曲不可重复删除',
    edit: '已删除的歌曲不可编辑',
  }
  return reasons[action] ?? '当前状态不支持该操作'
}

/** 批量上架/下架时的"异常项"判定：状态不允许流转的歌曲将被跳过并计入失败 */
export function batchDenyReason(
  status: SongStatus,
  action: 'publish' | 'unpublish',
): string | null {
  return actionDenyReason(status, action)
}
