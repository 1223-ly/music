/**
 * 评论管理可配置项：状态标签颜色、队列定义、处置流转规则、字典选项。
 * 行内按钮的禁用与提示全部引用 handleDenyReason / approveDenyReason，
 * 避免各处硬编码出现口径不一致。
 */
import type {
  AuditStatus,
  Comment,
  CommentStatus,
  PunishType,
  ReportStatus,
  SensitiveRuleType,
} from './types'

// ---------- 状态映射 ----------

/** 评论状态：正常 / 已隐藏 / 已删除 */
export const COMMENT_STATUS_META: Record<
  CommentStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  normal: { label: '正常', tagType: 'success' },
  hidden: { label: '已隐藏', tagType: 'warning' },
  deleted: { label: '已删除', tagType: 'danger' },
}

/** 审核状态：待处理 / 已通过 / 已驳回 / 已处理 */
export const AUDIT_STATUS_META: Record<
  AuditStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  pending: { label: '待处理', tagType: 'warning' },
  approved: { label: '已通过', tagType: 'success' },
  rejected: { label: '已驳回', tagType: 'danger' },
  handled: { label: '已处理', tagType: 'info' },
}

/** 举报记录状态：待处理 / 已处理 / 已忽略（举报明细的 status 字段） */
export const REPORT_STATUS_META: Record<
  'pending' | 'handled' | 'ignored',
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  pending: { label: '待处理', tagType: 'warning' },
  handled: { label: '已处理', tagType: 'success' },
  ignored: { label: '已忽略', tagType: 'info' },
}

/** 举报标记状态：有举报 / 无举报（列表列展示用，按未处理举报数推导） */
export const REPORT_FLAG_META: Record<
  ReportStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  reported: { label: '有举报', tagType: 'danger' },
  none: { label: '无举报', tagType: 'info' },
}

/** 举报处理方式 */
export const REPORT_HANDLE_META: Record<
  'hide' | 'delete' | 'restore' | 'ignore',
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  hide: { label: '联动隐藏', tagType: 'warning' },
  delete: { label: '联动删除', tagType: 'danger' },
  restore: { label: '联动恢复', tagType: 'success' },
  ignore: { label: '忽略', tagType: 'info' },
}

/** 敏感词规则类型 */
export const RULE_TYPE_META: Record<
  SensitiveRuleType,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  normal: { label: '普通匹配', tagType: 'info' },
  regex: { label: '正则', tagType: 'warning' },
  variant: { label: '变体识别', tagType: 'danger' },
}

/** 处罚方式 */
export const PUNISH_TYPE_META: Record<
  PunishType,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  warning: { label: '警告', tagType: 'warning' },
  comment_ban: { label: '限制评论', tagType: 'danger' },
  ban_submit: { label: '提交封禁', tagType: 'danger' },
}

/** 举报原因字典（与 mock 保持一致） */
export const REPORT_REASON_META: Record<string, string> = {
  spam: '垃圾广告',
  abuse: '人身攻击',
  porn: '色情低俗',
  infringement: '侵权',
  irrelevant: '与歌曲无关',
  other: '其他',
}

// ---------- 队列定义 ----------
// 队列 = 审核状态视角的固定过滤：切换队列会重置其他筛选条件（明确交互，
// 见 QueueOverview 与 index.vue 的 onQueueSelect），避免与已有筛选叠加产生歧义。

export const QUEUE_META: Array<{
  key: AuditStatus
  label: string
  description: string
}> = [
  { key: 'pending', label: '待处理', description: '进入审核队列待人工处理的评论' },
  { key: 'approved', label: '已通过', description: '人工审核通过的评论' },
  { key: 'rejected', label: '已驳回', description: '人工审核驳回的评论' },
  { key: 'handled', label: '已处理', description: '经过违规处理流转（隐藏 / 删除 / 恢复）的评论' },
]

// ---------- 处置流转规则 ----------
// 合法流转（评论状态 commentStatus）：
//   normal → hidden（隐藏：原因必填，可恢复）
//   hidden → normal（恢复：原因必填）
//   normal / hidden / pending → deleted（删除：原因必填，不可恢复，需二次确认）
// 审核流转（auditStatus）：pending → approved / rejected；违规处理后 → handled
// 业务规则：
//   - 检测结果（敏感词命中）仅作辅助判断，不自动拦截任何操作
//   - 删除不可恢复；申诉复核"恢复评论"是管理端对误删的唯一救济通道

/** 判断当前评论是否允许某处置；不允许时返回原因（用于禁用按钮的 tooltip） */
export function handleDenyReason(
  comment: Pick<Comment, 'commentStatus'>,
  action: 'approve' | 'hide' | 'restore' | 'delete',
): string | null {
  if (action === 'approve') {
    return comment.commentStatus === 'deleted' ? '已删除的评论无法审核' : null
  }
  if (action === 'hide') {
    return comment.commentStatus === 'normal'
      ? null
      : comment.commentStatus === 'hidden'
        ? '已是隐藏状态，无需重复操作'
        : '已删除的评论不可操作'
  }
  if (action === 'restore') {
    return comment.commentStatus === 'hidden'
      ? null
      : comment.commentStatus === 'deleted'
        ? '已删除的评论不可直接恢复，请通过申诉复核处理'
        : '仅"已隐藏"的评论可恢复'
  }
  // delete：正常 / 隐藏 / 待审核可删除；已删除无需重复操作
  return comment.commentStatus === 'deleted' ? '已删除的评论无需重复操作' : null
}

/** 处罚期限选项：限制评论按天；提交封禁支持永久 */
export const COMMENT_BAN_DAYS = [1, 3, 7, 30]
export const BAN_SUBMIT_DAYS = [1, 3, 7, 30]

/** 处罚方式默认期限说明（弹窗展示用） */
export const PUNISH_DURATION_HINT: Record<PunishType, string> = {
  warning: '警告无期限，仅记入用户违规历史',
  comment_ban: '限制评论按天生效，到期自动解除',
  ban_submit: '提交封禁按天或永久，提交后进入封禁审批流程',
}
