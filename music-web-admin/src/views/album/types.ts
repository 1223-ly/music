/**
 * 「专辑管理」域类型契约（专辑全生命周期）
 * mock 数据（src/views/album/mock.ts）与此文件保持一致；对接真实后端时仅替换实现。
 */

// ---------- 枚举 ----------

/** 专辑状态：草稿 / 已提交（提交展示后；展示与否由 visibility 控制） */
export type AlbumStatus = 'draft' | 'published'

/** 展示状态：仅"已提交且完整性检查通过"的专辑允许"展示中" */
export type AlbumVisibility = 'visible' | 'hidden'

/** 完整性状态：完整 / 缺失必填项 / 关联异常 */
export type CompletenessStatus = 'complete' | 'missing' | 'broken'

// ---------- 专辑 ----------

export interface Album {
  id: number
  name: string
  /** 封面地址（Mock 为空串占位，列表显示首字封面） */
  cover: string
  artistIds: number[]
  /** 所属歌手名冗余字段（后端维护） */
  artistNames: string[]
  /** 发行日期 YYYY-MM-DD */
  releaseDate: string
  /** 专辑类型：录音室专辑 / EP / 单曲 / 精选辑 / Live 现场辑 */
  albumType: string
  /** 版本类型：标准版 / 豪华版 / 纪念版 / 黑胶版 / 数字版 */
  versionType: string
  language: string
  /** 唱片公司 */
  company: string
  /** 版权信息 */
  copyright: string
  description: string
  status: AlbumStatus
  visibility: AlbumVisibility
  /**
   * 版本组标识：同组专辑互为版本（如"xx（豪华版）"与"xx"）；
   * 独立专辑的 groupKey 为自身名称
   */
  groupKey: string
  /** 是否为本版本组的主版本（版本管理弹窗中可切换） */
  isMain: boolean
  /** 曲目数（由关联明细计算，保证与曲目管理弹窗自洽） */
  trackCount: number
  /** 完整性状态（由检查项实时计算，随资料 / 曲目变更自动刷新） */
  completenessStatus: CompletenessStatus
  createTime: string
  updateTime: string
  /** 最近操作人 */
  operator: string
}

// ---------- 曲目 ----------

/** 可关联的歌曲候选（来自歌曲管理域） */
export interface SongOption {
  id: number
  name: string
  artistNames: string[]
  albumName: string
  durationSec: number
  status: string
}

/** 专辑-歌曲关联（曲目管理弹窗维护，支持排序） */
export interface AlbumSong {
  songId: number
  songName: string
  /** 演唱歌手（来自歌曲库） */
  artistNames: string[]
  /** 时长（秒） */
  durationSec: number
  /** 歌曲当前状态（来自歌曲管理域） */
  status: string
  /** 曲目序号：从 1 连续编号（保存排序时校验连续性与重复性） */
  orderNo: number
}

// ---------- 完整性检查 ----------

export interface CompletenessItem {
  key: string
  label: string
  /** pass 通过 / missing 缺失必填项 / error 关联异常 */
  status: 'pass' | 'missing' | 'error'
  detail: string
}

export interface CompletenessResult {
  status: CompletenessStatus
  items: CompletenessItem[]
  /** 汇总文案（弹窗顶部提示） */
  summary: string
}

// ---------- 关联校验 ----------

export interface ValidationItem {
  key: string
  label: string
  status: 'pass' | 'warning' | 'error'
  message: string
  /** 处理建议 */
  suggestion: string
}

export interface ValidationResult {
  /** pass 全部通过 / warning 存在警告 / error 存在错误 */
  status: 'pass' | 'warning' | 'error'
  items: ValidationItem[]
  checkedAt: string
}

// ---------- 版本管理 ----------

/** 版本组内单个版本的摘要（含曲目用于版本间差异对比） */
export interface AlbumVersionSummary {
  albumId: number
  name: string
  versionType: string
  releaseDate: string
  isMain: boolean
  trackCount: number
  tracks: Array<{ orderNo: number; songName: string }>
}

export interface VersionGroup {
  groupKey: string
  versions: AlbumVersionSummary[]
}

// ---------- 提交展示记录 / 操作记录 ----------

/** 提交展示记录：完整性检查服务的放行 / 拦截结果 */
export interface AuditRecord {
  id: number
  /** submitted 已提交 / passed 放行 / blocked 拦截（完整性不通过） */
  status: 'submitted' | 'passed' | 'blocked'
  checker: string
  comment: string
  time: string
}

export interface OperationRecord {
  id: number
  operator: string
  action: string
  detail: string
  time: string
}

/** 详情出参：基础信息 + 提交展示记录（曲目 / 版本 / 校验走独立接口） */
export interface AlbumDetail extends Album {
  auditRecords: AuditRecord[]
}

// ---------- 查询 / 分页 ----------

export interface AlbumQuery {
  page: number
  pageSize: number
  sortField?: string
  sortOrder?: 'ASC' | 'DESC'
  name?: string
  artist?: string
  releaseDateStart?: string
  releaseDateEnd?: string
  albumType?: string
  versionType?: string
  status?: AlbumStatus | ''
  completeness?: CompletenessStatus | ''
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

// ---------- 表单载荷（新建 / 编辑共用） ----------

export interface AlbumFormPayload {
  name: string
  cover: string
  releaseDate: string
  description: string
  artistIds: number[]
  albumType: string
  versionType: string
  language: string
  company: string
  copyright: string
  /** 展示状态：后端校验"已提交且完整性通过才可展示" */
  visibility: AlbumVisibility
  /** 保存方式：草稿直接保存；true 保存并提交展示（触发完整性检查，不通过则拦截） */
  submitForShow: boolean
}

// ---------- 批量 / 导入 / 异步任务 ----------

export interface ImportResult {
  total: number
  successCount: number
  failCount: number
  /** 错误行明细 */
  errors: Array<{ row: number; name: string; message: string }>
}

/** 批量校验的单专辑结果 */
export interface AlbumCheckResult {
  albumId: number
  albumName: string
  completenessStatus: CompletenessStatus
  /** 问题明细（完整性缺失项 + 关联校验警告 / 错误） */
  issues: string[]
}

/** 专辑异步任务状态（批量展示 / 批量隐藏 / 批量校验 / 批量导入共用） */
export interface AlbumTaskStatus {
  taskId: string
  status: 'processing' | 'success' | 'failed'
  /** 0 ~ 100 */
  progress: number
  successCount: number
  failCount: number
  /** 批量展示 / 隐藏的失败明细 */
  failures: Array<{ id: number; name: string; reason: string }>
  /** 导入结果（导入任务返回） */
  importResult: ImportResult | null
  /** 批量校验结果（校验任务返回） */
  checkResults: AlbumCheckResult[] | null
  /** 失败明细下载地址 */
  failureFileUrl: string | null
}
