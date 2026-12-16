/**
 * 「歌单管理」域类型契约（歌单全生命周期）
 * mock 数据（src/views/playlist/mock.ts）与此文件保持一致；对接真实后端时仅替换实现。
 */

// ---------- 枚举 ----------

/** 审核状态：待审核 / 审核通过 / 审核驳回 / 已下架 */
export type AuditStatus = 'pending' | 'approved' | 'rejected' | 'offline'

/** 展示状态：仅"审核通过"的歌单允许"展示中" */
export type DisplayStatus = 'visible' | 'hidden'

/** 精选状态：已精选（存在精选排期）/ 未精选 */
export type FeatureStatus = 'featured' | 'none'

// ---------- 歌单 ----------

export interface Playlist {
  id: number
  name: string
  /** 封面地址（Mock 为空串占位，列表显示首字封面） */
  cover: string
  /** 创建者：C 端用户昵称；平台官方歌单创建者为"平台运营" */
  creator: string
  /** 歌单类型（字典见 constants.ts PLAYLIST_TYPE_OPTIONS） */
  playlistType: string
  /** 歌曲数量（由关联明细实时计算，保证与详情歌曲列表自洽） */
  songCount: number
  auditStatus: AuditStatus
  displayStatus: DisplayStatus
  featureStatus: FeatureStatus
  /** 未处理举报数（= 举报明细中 pending 条数，保证"总览数字 = 明细条数"） */
  reportCount: number
  /** 最近一次质量检查状态（列表冗余，用于行内禁用审核 / 精选按钮，明细走 checkQuality） */
  qualityStatus: 'pass' | 'warning' | 'error'
  description: string
  createTime: string
  updateTime: string
  /** 最近操作人 */
  operator: string
}

// ---------- 歌曲列表 ----------

/** 歌单内歌曲（详情"歌曲列表"Tab） */
export interface PlaylistSong {
  /** 曲目序号：从 1 连续编号 */
  orderNo: number
  songId: number
  songName: string
  /** 演唱歌手（来自歌曲库） */
  artistNames: string[]
  /** 时长（秒） */
  durationSec: number
  /** 歌曲当前状态（来自歌曲管理域） */
  status: string
  /**
   * 资源有效性：valid 有效 / invalid 资源失效（歌曲已下架或被驳回）/
   * missing 已删除或不存在（质量检查记"错误"）
   */
  resourceStatus: 'valid' | 'invalid' | 'missing'
  /** 不可播放原因（resourceStatus 非 valid 时有值） */
  invalidReason?: string
}

// ---------- 审核记录 / 操作记录 ----------

/** 审核记录：submitted 提交 / approved 通过 / rejected 驳回 / offline 下架 */
export interface AuditRecord {
  id: number
  auditor: string
  result: 'submitted' | 'approved' | 'rejected' | 'offline'
  reason: string
  time: string
}

export interface OperationRecord {
  id: number
  operator: string
  action: string
  detail: string
  time: string
}

/** 详情出参：基础信息 + 审核记录（歌曲 / 举报 / 排期 / 统计走独立接口） */
export interface PlaylistDetail extends Playlist {
  auditRecords: AuditRecord[]
}

// ---------- 质量检查 ----------

export interface QualityCheckItem {
  key: string
  label: string
  /** pass 通过 / warning 警告 / error 错误 */
  status: 'pass' | 'warning' | 'error'
  detail: string
}

export interface QualityCheckResult {
  /** pass 全部通过 / warning 存在警告 / error 存在错误（error 禁止审核通过与精选） */
  status: 'pass' | 'warning' | 'error'
  items: QualityCheckItem[]
  /** 汇总文案（弹窗顶部提示） */
  summary: string
  checkedAt: string
}

// ---------- 精选与排期 ----------

/** 精选排期：同一推荐位同一时段仅允许一条启用中的排期 */
export interface FeatureSchedule {
  id: number
  playlistId: number
  playlistName: string
  /** 推荐位（字典见 constants.ts FEATURE_POSITIONS） */
  position: string
  /** 起止时间 YYYY-MM-DD HH:mm:ss */
  startTime: string
  endTime: string
  /** 展示顺序：数字越小越靠前 */
  sortOrder: number
  enabled: boolean
  createTime: string
}

/** 精选设置载荷 */
export interface FeaturePayload {
  position: string
  startTime: string
  endTime: string
  sortOrder: number
  enabled: boolean
}

// ---------- 举报 ----------

export interface ReportRecord {
  id: number
  playlistId: number
  playlistName: string
  reporter: string
  /** 举报原因编码（字典见 constants.ts REPORT_REASON_META） */
  reasonCode: string
  /** 举报补充说明 */
  reasonText: string
  reportTime: string
  /** pending 待处理 / handled 已处理 / ignored 已忽略 */
  status: 'pending' | 'handled' | 'ignored'
  /** 处理方式：linkage_audit 联动重新审核 / offline 联动下架 / ignore 忽略 */
  handleResult?: 'linkage_audit' | 'offline' | 'ignore'
  handleComment?: string
  handler?: string
  handleTime?: string
}

/** 举报处理载荷：handleResult = offline 时 reason 必填（联动下架原因） */
export interface ReportHandlePayload {
  handleResult: 'linkage_audit' | 'offline' | 'ignore'
  comment: string
}

// ---------- 运营统计 ----------

export interface StatsPoint {
  date: string
  expose: number
  click: number
  play: number
  collect: number
}

export interface PositionStat {
  position: string
  expose: number
  click: number
  play: number
}

export interface PlaylistStats {
  exposeCount: number
  clickCount: number
  playCount: number
  collectCount: number
  /** 点击率 = click / expose */
  ctr: number
  /** 播放转化 = play / click */
  playRate: number
  /** 统计天数 */
  days: number
  /** 筛选的推荐位，空串 = 全部位置 */
  position: string
  trend: StatsPoint[]
  positionBreakdown: PositionStat[]
  updateTime: string
  /** 统计口径说明 */
  scopeNote: string
}

// ---------- 查询 / 分页 ----------

export interface PlaylistQuery {
  page: number
  pageSize: number
  sortField?: string
  sortOrder?: 'ASC' | 'DESC'
  name?: string
  creator?: string
  playlistType?: string
  songCountMin?: number
  songCountMax?: number
  auditStatus?: AuditStatus | ''
  displayStatus?: DisplayStatus | ''
  featureStatus?: FeatureStatus | ''
  /** 最低举报数（≥ 该值的歌单） */
  reportMin?: number
  createTimeStart?: string
  createTimeEnd?: string
}

/** 统一分页结构（本模块约定：{ list, total, page, pageSize }） */
export interface Paged<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}

// ---------- 新建平台歌单 ----------

export interface PlaylistFormPayload {
  name: string
  playlistType: string
  description: string
}

// ---------- 批量审核 / 异步任务 ----------

/** 批量审核单条载荷：reason 仅驳回时必填 */
export interface BatchAuditItem {
  id: number
  name: string
  /** 统一原因 / 按条原因 */
  reason: string
}

/** 批量审核提交载荷 */
export interface BatchAuditPayload {
  /** approved 批量通过 / rejected 批量驳回 */
  result: 'approved' | 'rejected'
  items: BatchAuditItem[]
}

/** 歌单异步任务状态（批量审核 / 批量下架共用） */
export interface PlaylistTaskStatus {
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
