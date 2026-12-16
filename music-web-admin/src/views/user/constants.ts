/**
 * 用户管理可配置项：状态枚举、封禁原因/期限、分群定义、风险规则阈值、脱敏
 * 预留系统管理配置入口（字典/阈值可视化配置），当前按约定集中在常量文件。
 */
import type {
  AppealStatusType,
  BanDurationType,
  BanRecordStatusType,
  RiskType,
  UserStatusType,
} from '@/types/user'

// ---------- 账号状态 ----------

export const USER_STATUS_META: Record<
  UserStatusType,
  { label: string; tagType: 'success' | 'warning' | 'danger' | 'info' }
> = {
  1: { label: '正常', tagType: 'success' },
  2: { label: '禁用', tagType: 'warning' },
  3: { label: '封禁', tagType: 'danger' },
  4: { label: '已注销', tagType: 'info' },
}

// ---------- 封禁原因（数据字典，初期前端维护；预留系统管理配置入口） ----------

export interface BanReasonOption {
  code: string
  label: string
}

export const BAN_REASONS: BanReasonOption[] = [
  { code: 'play_fraud', label: '恶意刷播放' },
  { code: 'illegal_comment', label: '发布违规评论' },
  { code: 'abnormal_register', label: '异常注册' },
  { code: 'other', label: '其他' },
]

/** 编码 -> 文案（详情/记录展示用） */
export const BAN_REASON_LABELS: Record<string, string> = Object.fromEntries(
  BAN_REASONS.map((item) => [item.code, item.label]),
)

// ---------- 封禁期限 ----------

export interface BanDurationOption {
  key: BanDurationType
  label: string
  /** 固定天数；permanent 为 null；custom 由用户选择日期 */
  days: number | null
}

export const BAN_DURATIONS: BanDurationOption[] = [
  { key: '7d', label: '7 天', days: 7 },
  { key: '30d', label: '30 天', days: 30 },
  { key: '90d', label: '90 天', days: 90 },
  { key: 'permanent', label: '永久', days: null },
  { key: 'custom', label: '自定义', days: null },
]

/** 自定义期限最大跨度（天） */
export const BAN_CUSTOM_MAX_DAYS = 3650

// ---------- 封禁记录 / 申诉状态 ----------

export const BAN_RECORD_STATUS_META: Record<
  BanRecordStatusType,
  { label: string; tagType: 'danger' | 'info' | 'success' }
> = {
  active: { label: '生效中', tagType: 'danger' },
  expired: { label: '已到期', tagType: 'info' },
  unbanned: { label: '已解封', tagType: 'success' },
}

export const APPEAL_STATUS_META: Record<
  AppealStatusType,
  { label: string; tagType: 'warning' | 'success' | 'danger' }
> = {
  pending: { label: '待处理', tagType: 'warning' },
  approved: { label: '已通过', tagType: 'success' },
  rejected: { label: '已驳回', tagType: 'danger' },
}

// ---------- 分群（固定枚举 + 规则组合；说明用于 tooltip） ----------

export interface SegmentOption {
  key: string
  label: string
  /** 分群定义说明（tooltip 展示，与 mock 的 computeSegments 规则一致） */
  description: string
}

export const SEGMENTS: SegmentOption[] = [
  { key: 'new_user', label: '新用户', description: '注册 7 天内的用户' },
  { key: 'old_user', label: '老用户', description: '注册超过 30 天的用户' },
  { key: 'high_active', label: '高活跃', description: '近 3 天内有登录' },
  { key: 'normal_active', label: '普通', description: '近 30 天内有登录' },
  { key: 'silent', label: '沉默', description: '30 天未登录' },
  { key: 'lost', label: '流失', description: '90 天未登录' },
  { key: 'high_play', label: '高频播放', description: '日均播放 ≥ 20 次' },
  { key: 'high_comment', label: '高频评论', description: '日均评论 ≥ 5 条' },
  { key: 'has_report', label: '有举报记录', description: '曾举报他人或被举报' },
]

export const SEGMENT_LABELS: Record<string, string> = Object.fromEntries(
  SEGMENTS.map((item) => [item.key, item.label]),
)

// ---------- 风险规则（规则检测；阈值初期硬编码，预留配置入口） ----------

export interface RiskRuleOption {
  type: RiskType
  label: string
  /** 规则说明（风险详情 popover 展示） */
  description: string
  /** 规则阈值（预留配置化入口，当前仅展示用途） */
  threshold: string
}

export const RISK_RULES: RiskRuleOption[] = [
  {
    type: 'abnormal_register',
    label: '异常注册',
    description: '同 IP / 同设备短时间注册多个账号',
    threshold: '同设备 24h 内 ≥ 5 个账号',
  },
  {
    type: 'play_fraud',
    label: '刷播放',
    description: '单位时间播放次数异常或播放间隔过短',
    threshold: '单小时播放 ≥ 200 次 或 平均间隔 < 3 秒',
  },
  {
    type: 'malicious_comment',
    label: '恶意评论',
    description: '命中敏感词、高频评论或多次被举报',
    threshold: '单日评论 ≥ 50 条 或 7 天内被举报 ≥ 3 次',
  },
  {
    type: 'abnormal_login',
    label: '异常登录',
    description: '异地登录或短时间多地登录',
    threshold: '2 小时内跨城市登录 ≥ 2 次',
  },
]

export const RISK_LABELS: Record<string, string> = Object.fromEntries(
  RISK_RULES.map((item) => [item.type, item.label]),
)

/** 列表"风险标记"列标红的数量阈值：标记数 ≥ 该值显示红色 */
export const RISK_COUNT_WARN = 5

// ---------- 行为概览 ----------

/** 行为概览可选时间范围 */
export const BEHAVIOR_DAYS_OPTIONS = [7, 30, 90] as const

/** 行为口径说明与更新频率（与后端返回一致，此处为加载前占位文案） */
export const BEHAVIOR_SCOPE_NOTE = '播放次数按播放事件计数，过滤 <3 秒播放；收藏/评论按行为次数计数'

// ---------- 下钻目标 ----------

export interface DrillTarget {
  moduleName: string
  path: string
  query?: Record<string, string>
}

/** 行为卡片 -> 明细页（播放记录/评论列表等页面规划中，未上线时统一提示） */
export const BEHAVIOR_DRILL: Record<string, DrillTarget> = {
  playCount: { moduleName: '播放记录', path: '/user/play-records' },
  favoriteCount: { moduleName: '收藏记录', path: '/user/favorites' },
  commentCount: { moduleName: '评论列表', path: '/user/comments' },
  reportCount: { moduleName: '举报记录', path: '/user/reports' },
}

/** 手机号展示（明文查看）审计原因占位 */
export const PLAIN_MOBILE_AUDIT_NOTE = '查看明文将记录操作人与时间（审计日志可检索）'
