/**
 * 「评论管理」域类型契约（评论治理全流程）
 * mock 数据（src/views/comment/mock.ts）与此文件保持一致；对接真实后端时仅替换实现。
 */

// ---------- 枚举 ----------

/** 评论状态：正常 / 已隐藏 / 已删除（删除不可恢复） */
export type CommentStatus = 'normal' | 'hidden' | 'deleted'

/**
 * 审核状态：待处理 / 已通过 / 已驳回 / 已处理。
 * "已处理"指经过违规处理流转（隐藏 / 删除 / 恢复）的评论，区别于单纯的人工审核结论。
 */
export type AuditStatus = 'pending' | 'approved' | 'rejected' | 'handled'

/** 举报状态：有举报（存在未合并处理的举报）/ 无举报 */
export type ReportStatus = 'reported' | 'none'

/** 敏感词规则类型：普通匹配 / 正则 / 变体识别（忽略分隔符） */
export type SensitiveRuleType = 'normal' | 'regex' | 'variant'

// ---------- 评论 ----------

export interface Comment {
  id: number
  /** 评论内容（全文；列表摘要截断由前端处理） */
  content: string
  userId: number
  /** 评论用户昵称（冗余字段，后端维护） */
  userNickname: string
  songId: number
  /** 关联歌曲名（冗余字段，后端维护） */
  songName: string
  /** 父评论 ID（null = 顶层评论） */
  parentId: number | null
  /** 所在楼层（同一歌曲内从 1 递增） */
  floor: number
  likeCount: number
  commentStatus: CommentStatus
  auditStatus: AuditStatus
  /** 未处理举报数（= 举报明细中 pending 条数，保证"总览数字 = 明细条数"） */
  reportCount: number
  /** 敏感词命中数（由检测实时计算） */
  sensitiveHitCount: number
  /** 最近处理人（无处理记录为空） */
  handler: string | null
  /** 最近处理时间 */
  handleTime: string | null
  createTime: string
  updateTime: string
}

// ---------- 敏感词与检测 ----------

export interface SensitiveWord {
  id: number
  word: string
  /** 规则类型：normal 普通匹配 / regex 正则 / variant 变体识别（忽略分隔符与特殊符号） */
  ruleType: SensitiveRuleType
  /** 启用状态：停用的词不参与检测 */
  enabled: boolean
  /** 命中评论数（由检测实时计算） */
  hitCount: number
  remark: string
  createTime: string
}

/** 单次敏感词命中 */
export interface SensitiveHit {
  /** 命中的敏感词 */
  word: string
  ruleType: SensitiveRuleType
  /** 命中位置：内容中的字符偏移（正则 / 变体按实际匹配起点计） */
  position: number
  /** 命中片段（正则 / 变体可能与词面不同） */
  matched: string
}

export interface DetectionItem {
  key: string
  label: string
  /** pass 通过 / warning 警告 / error 错误 */
  status: 'pass' | 'warning' | 'error'
  detail: string
}

/**
 * 规则检测结果：敏感词命中 + 辅助规则项（长度 / 重复度 / 广告特征）。
 * 检测结果仅作辅助判断，不自动处置内容（业务规则，见 constants.ts）。
 */
export interface RuleDetectionResult {
  /** pass 无命中 / warning 有辅助规则警告 / error 存在敏感词命中 */
  status: 'pass' | 'warning' | 'error'
  summary: string
  items: DetectionItem[]
  /** 敏感词命中明细 */
  hits: SensitiveHit[]
  checkedAt: string
}

// ---------- 审核记录 / 操作记录 ----------

export interface AuditRecord {
  id: number
  auditor: string
  result: 'approved' | 'rejected' | 'submitted'
  reason: string
  time: string
}

/** 操作记录：含处理前后状态，供留痕与审计检索 */
export interface OperationRecord {
  id: number
  commentId: number
  operator: string
  /** 操作类型：审核 / 隐藏 / 删除 / 恢复 / 举报处理 / 用户处罚 / 申诉复核 等 */
  action: string
  detail: string
  /** 操作原因（必填类操作记录） */
  reason: string
  /** 处理前 / 后的评论状态（审核类操作为原状态） */
  beforeStatus: CommentStatus
  afterStatus: CommentStatus
  time: string
}

// ---------- 举报 ----------

export interface ReportRecord {
  id: number
  commentId: number
  /** 评论内容摘要（冗余，列表展示用） */
  commentExcerpt: string
  reporter: string
  /** 举报原因编码（字典见 constants.ts REPORT_REASON_META） */
  reasonCode: string
  reasonText: string
  reportTime: string
  /** pending 待处理 / handled 已处理 / ignored 已忽略 */
  status: 'pending' | 'handled' | 'ignored'
  /** 处理方式：hide 联动隐藏 / delete 联动删除 / restore 联动恢复 / ignore 忽略 */
  handleResult?: 'hide' | 'delete' | 'restore' | 'ignore'
  handleComment?: string
  handler?: string
  handleTime?: string
}

/** 举报合并处理载荷：同一评论的多条举报一次性处理，联动处置评论 */
export interface ReportHandlePayload {
  /** 要处理的举报记录 ID（可多条合并） */
  ids: number[]
  handleResult: 'hide' | 'delete' | 'restore' | 'ignore'
  /** 处理意见必填；联动隐藏 / 删除时作为处置原因记录 */
  comment: string
}

// ---------- 用户处罚 ----------

/** 处罚方式：警告 / 限制评论 / 提交封禁 */
export type PunishType = 'warning' | 'comment_ban' | 'ban_submit'

export interface PunishRecord {
  id: number
  userId: number
  userNickname: string
  type: PunishType
  reason: string
  /** 处罚期限（天）；null = 永久（ban_submit 可选）；warning 无期限 */
  durationDays: number | null
  startTime: string
  /** 到期时间（warning / 永久为 null） */
  endTime: string | null
  operator: string
  /** active 生效中 / expired 已到期 / revoked 已撤销（申诉复核联动） */
  status: 'active' | 'expired' | 'revoked'
}

/** 用户处罚载荷 */
export interface PunishPayload {
  type: PunishType
  reason: string
  /** 处罚期限（天）；warning 传 0；ban_submit 传 0 表示永久 */
  durationDays: number
}

// ---------- 申诉 ----------

export interface AppealRecord {
  id: number
  commentId: number
  commentExcerpt: string
  userId: number
  userNickname: string
  /** 申诉原因 */
  reason: string
  /** 原处理结果摘要（创建申诉时的评论状态快照） */
  originalResult: string
  appealTime: string
  /** pending 待复核 / reviewed 已复核 */
  status: 'pending' | 'reviewed'
  /** 复核方式：maintain 维持 / restore 恢复评论 / revoke 撤销处罚 */
  reviewResult?: 'maintain' | 'restore' | 'revoke'
  reviewComment?: string
  reviewer?: string
  reviewTime?: string
}

/** 申诉复核载荷：复核意见必填 */
export interface AppealReviewPayload {
  result: 'maintain' | 'restore' | 'revoke'
  comment: string
}

// ---------- 详情 / 上下文 ----------

/** 评论上下文：父评论摘要 + 回复列表 */
export interface CommentContext {
  parent: { id: number; userNickname: string; content: string; createTime: string } | null
  replies: Array<{ id: number; userNickname: string; content: string; createTime: string }>
}

/** 详情出参：基础信息 + 上下文 + 检测结果 + 各类记录（userInfo 为用户维度聚合） */
export interface CommentDetail extends Comment {
  context: CommentContext
  detection: RuleDetectionResult
  auditRecords: AuditRecord[]
  punishRecords: PunishRecord[]
  appealRecords: AppealRecord[]
  /** 评论用户信息（注册时间 + 历史违规次数，详情"用户信息"Tab） */
  userInfo: {
    id: number
    nickname: string
    registerTime: string
    /** 历史处罚记录条数 */
    punishCount: number
  } | null
}

// ---------- 查询 / 分页 / 统计 ----------

export interface CommentQuery {
  page: number
  pageSize: number
  sortField?: string
  sortOrder?: 'ASC' | 'DESC'
  /** 评论内容关键词 */
  keyword?: string
  /** 评论用户（昵称模糊） */
  user?: string
  /** 关联歌曲（歌名模糊） */
  song?: string
  commentStatus?: CommentStatus | ''
  auditStatus?: AuditStatus | ''
  /** reported 有举报 / none 无举报 */
  reportStatus?: ReportStatus | ''
  /** hit 有敏感词命中 / none 无命中 */
  sensitiveHit?: 'hit' | 'none' | ''
  createTimeStart?: string
  createTimeEnd?: string
  handleTimeStart?: string
  handleTimeEnd?: string
}

/** 统一分页结构（本模块约定：{ list, total, page, pageSize }） */
export interface Paged<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}

/** 审核队列统计：四类队列的数量概览（点击卡片切换视图） */
export interface QueueStats {
  pending: number
  approved: number
  rejected: number
  handled: number
}

// ---------- 批量处理 / 异步任务 ----------

/** 批量处理单条载荷：reason 为按条原因（统一原因时全体同值） */
export interface BatchHandleItem {
  id: number
  reason: string
}

export interface BatchHandlePayload {
  /** hide 批量隐藏 / delete 批量删除（不可恢复） */
  action: 'hide' | 'delete'
  items: BatchHandleItem[]
}

/** 评论异步任务状态（批量隐藏 / 批量删除共用） */
export interface CommentTaskStatus {
  taskId: string
  status: 'processing' | 'success' | 'failed'
  /** 0 ~ 100 */
  progress: number
  successCount: number
  failCount: number
  /** 失败明细（含原因） */
  failures: Array<{ id: number; name: string; reason: string }>
  /** 失败明细下载地址 */
  failureFileUrl: string | null
}
