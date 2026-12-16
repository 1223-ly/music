/**
 * 歌单管理可配置项：状态标签颜色、审核/展示/精选流转规则、字典选项。
 * 行内按钮的禁用与提示全部引用 *DenyReason 函数，避免各处硬编码出现口径不一致。
 */
import type { AuditStatus, DisplayStatus, FeatureStatus, Playlist } from './types'

// ---------- 状态映射 ----------

/** 审核状态：待审核 / 审核通过 / 审核驳回 / 已下架 */
export const AUDIT_STATUS_META: Record<
  AuditStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  pending: { label: '待审核', tagType: 'warning' },
  approved: { label: '审核通过', tagType: 'success' },
  rejected: { label: '审核驳回', tagType: 'danger' },
  offline: { label: '已下架', tagType: 'info' },
}

/** 展示状态：展示中 / 已隐藏 */
export const DISPLAY_STATUS_META: Record<
  DisplayStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  visible: { label: '展示中', tagType: 'success' },
  hidden: { label: '已隐藏', tagType: 'info' },
}

/** 精选状态：已精选 / 未精选 */
export const FEATURE_STATUS_META: Record<
  FeatureStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  featured: { label: '已精选', tagType: 'warning' },
  none: { label: '未精选', tagType: 'info' },
}

/** 质量检查状态：通过 / 警告 / 错误 */
export const QUALITY_STATUS_META: Record<
  'pass' | 'warning' | 'error',
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  pass: { label: '通过', tagType: 'success' },
  warning: { label: '警告', tagType: 'warning' },
  error: { label: '错误', tagType: 'danger' },
}

/** 举报处理状态 */
export const REPORT_STATUS_META: Record<
  'pending' | 'handled' | 'ignored',
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  pending: { label: '待处理', tagType: 'warning' },
  handled: { label: '已处理', tagType: 'success' },
  ignored: { label: '已忽略', tagType: 'info' },
}

/** 举报处理方式 */
export const REPORT_HANDLE_META: Record<
  'linkage_audit' | 'offline' | 'ignore',
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  linkage_audit: { label: '联动重新审核', tagType: 'success' },
  offline: { label: '联动下架', tagType: 'danger' },
  ignore: { label: '忽略', tagType: 'info' },
}

// ---------- 字典 ----------

export const PLAYLIST_TYPE_OPTIONS = [
  '流行',
  '民谣',
  '摇滚',
  '电子',
  '嘻哈',
  '爵士',
  '学习专注',
  '运动健身',
  '睡眠放松',
  '影视原声',
]

/** 推荐位字典（精选设置与排期管理共用） */
export const FEATURE_POSITIONS = ['首页 Banner', '首页精选流', '分类精选位', '新歌推荐位', '周末企划位']

/** 举报原因字典（与 mock 保持一致） */
export const REPORT_REASON_META: Record<string, string> = {
  illegal_content: '内容违规',
  copyright: '侵权盗版',
  spam: '垃圾广告',
  duplicate: '内容重复',
  bad_cover: '封面不当',
  other: '其他',
}

// ---------- 业务流转规则 ----------
// 合法流转：
//   pending → approved（审核通过：质量检查存在 error 时禁止）
//   pending → rejected（审核驳回：原因必填）
//   approved → offline（下架：原因必填；下架后展示状态置为已隐藏）
//   approved 且未下架 ⇄ visible / hidden（展示 / 隐藏切换）
//   approved → 精选（质量检查存在 error 时禁止；排期时间冲突由服务端校验）
//   删除：任意状态可删（二次确认）

/** 判断当前歌单是否允许某操作；不允许时返回原因（用于禁用按钮的 tooltip） */
export function playlistDenyReason(
  playlist: Pick<Playlist, 'auditStatus' | 'displayStatus' | 'qualityStatus'>,
  action: 'audit' | 'feature' | 'offline' | 'show' | 'hide',
): string | null {
  // 审核：仅待审核的歌单需要审核；质量检查存在"错误"时禁止通过（驳回不受限）
  if (action === 'audit') {
    if (playlist.auditStatus !== 'pending') return '仅"待审核"状态的歌单需要审核'
    return null
  }
  if (action === 'feature') {
    if (playlist.auditStatus !== 'approved') return '仅"审核通过"的歌单可设置精选'
    if (playlist.qualityStatus === 'error') return '质量检查存在错误，禁止设置精选，请先修正'
    return null
  }
  if (action === 'offline') {
    if (playlist.auditStatus !== 'approved') return '仅"审核通过"的歌单可下架'
    return null
  }
  if (action === 'hide') {
    return playlist.displayStatus === 'visible' ? null : '仅"展示中"的歌单可隐藏'
  }
  // show：审核通过且未下架才可展示
  if (playlist.auditStatus !== 'approved') return '仅"审核通过"的歌单可设为展示中'
  if (playlist.displayStatus === 'visible') return '歌单已是展示中状态'
  return null
}
