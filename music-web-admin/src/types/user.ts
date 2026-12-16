import type { PageQuery, PageResult } from '@/types/api'

/**
 * 「用户管理」域类型契约（平台 C 端用户，注意与系统管理员的 SysUser 区分）
 * mock 数据结构与此文件保持一致；对接真实后端时仅替换实现，不改契约。
 */

// ---------- 枚举 ----------

/** 账号状态：正常 / 禁用 / 封禁 / 已注销 */
export type UserStatusType = 1 | 2 | 3 | 4

/** 封禁记录状态：生效中 / 已到期（系统自动解封）/ 已解封（人工） */
export type BanRecordStatusType = 'active' | 'expired' | 'unbanned'

/** 申诉处理状态：待处理 / 已通过 / 已驳回 */
export type AppealStatusType = 'pending' | 'approved' | 'rejected'

/** 风险标记类型（规则检测，阈值见 views/user/constants.ts） */
export type RiskType = 'abnormal_register' | 'play_fraud' | 'malicious_comment' | 'abnormal_login'

/** 数据更新频率（与数据总览的 DataFreshness 口径一致） */
export type DataFreshness = 'realtime' | 'hourly' | 't1'

// ---------- 用户列表 / 详情 ----------

/** 单条风险标记 */
export interface UserRiskMark {
  type: RiskType
  /** 触发次数 */
  count: number
  /** 最近触发时间 */
  lastTime: string
}

/** 用户列表行（手机号由后端脱敏后返回） */
export interface UserListItem {
  id: number
  nickname: string
  /** 脱敏格式：138****1234 */
  mobile: string
  status: UserStatusType
  registerTime: string
  lastLoginTime: string
  /** 用户标签 */
  tags: string[]
  /** 命中的分群 key（定义见 views/user/constants.ts 的 SEGMENTS） */
  segments: string[]
  /** 风险标记（空数组表示无风险） */
  risks: UserRiskMark[]
  /** 封禁到期时间，null 表示未封禁或永久封禁 */
  banEndTime: string | null
}

export interface UserListQuery extends PageQuery {
  /** 用户 ID：支持精确或模糊 */
  id?: string
  nickname?: string
  /** 手机号后四位精确匹配 */
  mobileLast4?: string
  registerStart?: string
  registerEnd?: string
  status?: UserStatusType | ''
  /** 分群 key */
  segment?: string
  riskType?: RiskType | ''
}

export interface UserListResult extends PageResult<UserListItem> {
  /** 数据范围权限生效：仅返回当前管理员可见范围的用户 */
  partialData: boolean
}

/** 用户详情（基础资料 Tab） */
export interface UserDetail extends UserListItem {
  /** 头像地址，可为空串 */
  avatar: string
  /** 当前生效封禁的原因文案（未封禁为 null） */
  banReasonLabel: string | null
}

// ---------- 行为概览 ----------

export interface BehaviorTrendPoint {
  date: string
  plays: number
  favorites: number
  comments: number
}

export interface BehaviorOverview {
  days: number
  playCount: number
  favoriteCount: number
  commentCount: number
  /** 举报他人次数 */
  reportCount: number
  /** 被举报次数 */
  reportedCount: number
  trend: BehaviorTrendPoint[]
  /** 统计口径说明（如"播放按事件计数，过滤 <3 秒播放"） */
  scopeNote: string
  freshness: DataFreshness
  updateTime: string
}

// ---------- 封禁 ----------

/** 封禁期限类型：7/30/90 天 / 永久 / 自定义 */
export type BanDurationType = '7d' | '30d' | '90d' | 'permanent' | 'custom'

export interface BanSubmitParams {
  id: number
  /** 封禁原因编码（字典见 views/user/constants.ts 的 BAN_REASONS） */
  reasonCode: string
  durationType: BanDurationType
  /** durationType=custom 时的到期时间（yyyy-MM-dd HH:mm:ss），其余由后端按天数推算 */
  endTime: string | null
  remark: string
}

export interface BanRecord {
  id: number
  userId: number
  userNickname: string
  reasonCode: string
  reasonLabel: string
  /** 操作人 */
  operator: string
  startTime: string
  /** 到期时间，null 表示永久 */
  endTime: string | null
  status: BanRecordStatusType
  /** 解封人：管理员名或"系统自动解封" */
  unbannedBy: string | null
  unbannedTime: string | null
  remark: string
}

export interface BanRecordQuery extends PageQuery {
  /** 不传为全局封禁记录（封禁记录页），传则为该用户的记录（详情页 Tab） */
  userId?: number
  status?: BanRecordStatusType | ''
}

// ---------- 申诉 ----------

export interface Appeal {
  id: number
  userId: number
  userNickname: string
  content: string
  submitTime: string
  /** 关联的封禁记录 ID，无关联为 null */
  relatedBanId: number | null
  status: AppealStatusType
  /** 处理结果：通过 / 驳回 */
  handleResult: 'approved' | 'rejected' | null
  handleComment: string | null
  handler: string | null
  handleTime: string | null
}

export interface AppealQuery extends PageQuery {
  /** 不传为全局申诉列表（申诉记录页） */
  userId?: number
  status?: AppealStatusType | ''
}

export interface AppealHandleParams {
  id: number
  /** 处理结果 */
  result: 'approved' | 'rejected'
  /** 处理说明（必填） */
  comment: string
  /** 通过时是否联动解封（用户封禁中才有效，后端二次校验） */
  unban: boolean
}

// ---------- 操作日志 ----------

export interface UserOpLog {
  id: number
  /** 关联用户，null 表示全局操作（如导出） */
  userId: number | null
  operator: string
  /** 动作：如 启用/禁用/封禁/解封/打标签/导出/申诉处理 */
  action: string
  detail: string
  reason: string
  result: string
  time: string
}

export interface UserOpLogQuery extends PageQuery {
  userId: number
  startTime?: string
  endTime?: string
}

// ---------- 标签 ----------

export interface UserTagParams {
  id: number
  tag: string
}

// ---------- 批量与导出（异步任务） ----------

export interface BatchDisableParams {
  ids: number[]
  /** 操作原因（必填，入审计日志） */
  reason: string
}

export interface BatchTagsParams {
  ids: number[]
  tags: string[]
}

export interface BatchTaskStatus {
  taskId: string
  status: 'processing' | 'success' | 'failed'
  /** 0 ~ 100 */
  progress: number
  successCount: number
  failCount: number
  /** 失败明细下载地址（无失败为 null） */
  failureFileUrl: string | null
}

export interface UserExportParams {
  /** 当前列表筛选条件（审计日志记录数据范围） */
  query: Omit<UserListQuery, 'pageNum' | 'pageSize' | 'sortField' | 'sortOrder'>
  /** 明文导出：需 user:mobile:plain 权限并单独审计 */
  plain: boolean
  ids?: number[]
}

export interface UserExportTaskStatus {
  taskId: string
  status: 'processing' | 'success' | 'failed'
  progress: number
  fileUrl: string | null
  failureReason: string | null
}

// ---------- 分群 ----------

/** 分群统计（分群页卡片） */
export interface SegmentStat {
  key: string
  count: number
}
