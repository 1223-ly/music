/**
 * 专辑管理可配置项：状态标签颜色、展示流转规则、字典选项。
 * 展示/隐藏按钮的禁用与提示全部引用 visibilityDenyReason，
 * 避免各处硬编码出现口径不一致。
 */
import type { Album, AlbumStatus, CompletenessStatus } from './types'

// ---------- 状态映射 ----------

/** 专辑状态：草稿 / 已提交 */
export const ALBUM_STATUS_META: Record<
  AlbumStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  draft: { label: '草稿', tagType: 'info' },
  published: { label: '已提交', tagType: 'success' },
}

/** 展示状态：展示中 / 已隐藏 */
export const VISIBILITY_META: Record<
  string,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  visible: { label: '展示中', tagType: 'success' },
  hidden: { label: '已隐藏', tagType: 'info' },
}

/** 完整性状态：完整 / 缺失必填项 / 关联异常 */
export const COMPLETENESS_META: Record<
  CompletenessStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  complete: { label: '完整', tagType: 'success' },
  missing: { label: '缺失必填项', tagType: 'warning' },
  broken: { label: '关联异常', tagType: 'danger' },
}

// ---------- 字典 ----------

export const ALBUM_TYPE_OPTIONS = ['录音室专辑', 'EP', '单曲', '精选辑', 'Live 现场辑']

export const VERSION_TYPE_OPTIONS = ['标准版', '豪华版', '纪念版', '黑胶版', '数字版']

export const LANGUAGE_OPTIONS = ['国语', '粤语', '英语', '日语', '韩语']

export const COMPANY_OPTIONS = ['星弦文化', '声浪娱乐', '海豚音乐', '云端唱片', '月光社', '独立发行']

// ---------- 展示流转规则 ----------
// 合法流转：
//   draft → published（提交展示，触发完整性检查；不通过则拦截）
//   published + 完整性完整 → visible（展示中）；visible ⇄ hidden（展示 / 隐藏切换）
//   删除：任意状态可删（二次确认）；批量展示同样受完整性检查约束

/** 判断当前专辑是否允许某操作；不允许时返回原因（用于禁用按钮的 tooltip） */
export function visibilityDenyReason(
  album: Pick<Album, 'status' | 'visibility' | 'completenessStatus'>,
  action: 'show' | 'hide' | 'submit',
): string | null {
  if (action === 'submit') {
    return album.status === 'draft' ? null : '仅"草稿"状态的专辑需要提交展示'
  }
  if (action === 'hide') {
    return album.visibility === 'visible' ? null : '仅"展示中"的专辑可隐藏'
  }
  // show：已提交 + 完整性检查通过才可展示
  if (album.status !== 'published') return '草稿状态不可展示，请先在编辑中"提交展示"'
  if (album.completenessStatus !== 'complete') {
    return '完整性检查不通过，禁止展示，请在详情中查看缺失项并修正'
  }
  return null
}
