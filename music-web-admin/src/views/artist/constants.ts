/**
 * 歌手管理可配置项：状态标签颜色、状态机流转规则、字典选项。
 * 状态流转规则集中在这里，列表按钮的禁用/提示全部引用 actionDenyReason，
 * 避免各处硬编码出现口径不一致。
 */
import type { ArtistAliasType, ArtistGender, AuditStatus, SongRelationType, AlbumRelationType } from './types'

// ---------- 状态映射 ----------

/** 资料审核状态：草稿 / 待审核 / 审核通过 / 审核驳回 */
export const AUDIT_STATUS_META: Record<
  AuditStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  draft: { label: '草稿', tagType: 'info' },
  pending: { label: '待审核', tagType: 'warning' },
  approved: { label: '审核通过', tagType: 'success' },
  rejected: { label: '审核驳回', tagType: 'danger' },
}

/** 展示状态：展示中 / 已隐藏 */
export const VISIBILITY_META: Record<
  string,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  visible: { label: '展示中', tagType: 'success' },
  hidden: { label: '已隐藏', tagType: 'info' },
}

/** 别名 / 检索词类型标签 */
export const ALIAS_TYPE_META: Record<ArtistAliasType, string> = {
  stage: '艺名',
  alias: '别名',
  former: '曾用名',
  english: '英文名',
  pinyin: '拼音',
  initial: '首字母',
}

/** 歌手-歌曲关联类型 */
export const SONG_RELATION_META: Record<SongRelationType, string> = {
  lead: '主唱',
  collab: '合作',
  feat: 'feat.',
}

/** 歌手-专辑参与关系 */
export const ALBUM_RELATION_META: Record<AlbumRelationType, string> = {
  main: '主艺人',
  guest: '参与艺人',
  compilation: '合辑收录',
}

// ---------- 字典 ----------

export const GENDER_OPTIONS: Array<{ label: string; value: ArtistGender }> = [
  { label: '男', value: 1 },
  { label: '女', value: 2 },
  { label: '组合', value: 0 },
]

export const REGION_OPTIONS = ['中国大陆', '中国台湾', '中国香港', '日本', '韩国', '欧美', '东南亚']

/** 风格标签候选（表单 / 批量标签弹窗共用，支持自定义） */
export const ARTIST_TAG_OPTIONS = [
  '热门推荐',
  '新声代',
  '独立音乐人',
  '宝藏歌手',
  '影视原声',
  '综艺新星',
  '经典回顾',
  '潜力新人',
]

export const ALBUM_TYPE_OPTIONS = ['录音室专辑', 'EP', '单曲', '精选辑', 'Live 现场辑']

// ---------- 状态机 ----------
// 合法流转：
//   draft / rejected → pending（提交审核）
//   pending → approved / rejected（资料审核，驳回原因必填）
//   approved ⇄ hidden（展示 / 隐藏切换，仅审核通过的歌手可"展示中"）
//   删除：draft / approved / rejected 可删，pending 不可（审核中的资料锁定）
//   编辑 / 别名维护：pending 资料锁定，不可修改
//   批量调整标签：pending 的歌手资料锁定，任务执行时被跳过并计入失败

/** 从当前审核状态出发允许的下一步操作 */
export type ArtistAction =
  | 'submit'
  | 'audit'
  | 'edit'
  | 'alias'
  | 'show'
  | 'hide'
  | 'delete'
  | 'batchTag'

export const STATUS_TRANSITIONS: Record<AuditStatus, ArtistAction[]> = {
  draft: ['submit', 'edit', 'alias', 'delete'],
  pending: ['audit'],
  approved: ['edit', 'alias', 'show', 'hide', 'delete'],
  rejected: ['submit', 'edit', 'alias', 'delete'],
}

/** 判断当前状态是否允许某操作；不允许时返回原因（用于禁用按钮的 tooltip） */
export function actionDenyReason(auditStatus: AuditStatus, action: ArtistAction): string | null {
  if (STATUS_TRANSITIONS[auditStatus]?.includes(action)) return null
  const reasons: Partial<Record<ArtistAction, string>> = {
    submit: '仅"草稿"或"审核驳回"的歌手可提交审核',
    audit: '仅"待审核"的歌手可执行资料审核',
    edit: '"待审核"的歌手资料已锁定，请先完成审核再编辑',
    alias: '"待审核"的歌手资料已锁定，请先完成审核再维护别名',
    show: '仅"审核通过"的歌手可设为展示中',
    hide: '仅"展示中"的歌手可隐藏',
    delete: '"待审核"的歌手资料已锁定，请先完成审核',
    batchTag: '"待审核"的歌手资料已锁定，批量调整标签时将被跳过',
  }
  return reasons[action] ?? '当前状态不支持该操作'
}
