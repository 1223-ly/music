/**
 * 「音乐管理」域类型契约（歌曲全生命周期）
 * mock 数据（src/views/music/mock.ts）与此文件保持一致；对接真实后端时仅替换实现。
 */

// ---------- 枚举 ----------

/** 歌曲状态：全生命周期（标签颜色映射见 constants.ts） */
export type SongStatus =
  | 'draft' // 草稿
  | 'pending' // 待审核
  | 'approved' // 审核通过
  | 'rejected' // 审核驳回
  | 'online' // 已上架
  | 'offline' // 已下架
  | 'deleted' // 已删除

/** 资源校验状态：待校验 / 校验中 / 校验通过 / 校验失败 */
export type FileCheckStatus = 'pending' | 'checking' | 'passed' | 'failed'

/** 资源文件类型 */
export type SongFileType = 'audio' | 'cover' | 'lyrics'

// ---------- 资源文件 ----------

export interface SongFile {
  type: SongFileType
  /** 文件名 */
  name: string
  url: string
  /** 格式：mp3 / flac / jpg / lrc 等 */
  format: string
  /** 文件大小（字节） */
  sizeBytes: number
  /** 音频时长（秒），仅 audio 类型 */
  durationSec?: number
  checkStatus: FileCheckStatus
  /** 校验结果说明（通过项摘要或失败原因） */
  checkMessage?: string
}

// ---------- 版权信息 ----------

export interface CopyrightInfo {
  /** 版权来源：原创 / 授权引进 / 代理发行 */
  source: string
  /** 授权方 */
  licensor: string
  /** 授权范围：如"中国大陆信息网络传播权" */
  scope: string
  /** 授权开始日期 */
  startDate: string
  /** 授权截止日期，null 表示长期 */
  endDate: string | null
  /** 授权到期是否有下架要求 */
  takedownRequired: boolean
  remark: string
}

// ---------- 审核记录 / 操作记录 ----------

export interface AuditRecord {
  id: number
  /** submitted 提交审核 / approved 通过 / rejected 驳回 */
  status: 'submitted' | 'approved' | 'rejected'
  auditor: string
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

// ---------- 歌曲 ----------

export interface Song {
  id: number
  name: string
  /** 封面地址（Mock 为空串占位） */
  cover: string
  artistIds: number[]
  artistNames: string[]
  albumName: string
  /** 时长（秒） */
  durationSec: number
  category: string
  tags: string[]
  language: string
  releaseDate: string
  description: string
  status: SongStatus
  playCount: number
  createTime: string
  updateTime: string
  /** 最近操作人 */
  operator: string
  /** 最近一次审核意见（驳回原因等），仅审核相关状态有值 */
  lastAuditComment?: string
  files: SongFile[]
  /** 版权信息（未维护时为 null） */
  copyright: CopyrightInfo | null
}

// ---------- 查询 / 分页 ----------

export interface SongQuery {
  page: number
  pageSize: number
  sortField?: string
  sortOrder?: 'ASC' | 'DESC'
  name?: string
  artist?: string
  album?: string
  category?: string
  status?: SongStatus | ''
  createTimeStart?: string
  createTimeEnd?: string
  updateTimeStart?: string
  updateTimeEnd?: string
}

/** 统一分页结构（本模块约定：{ list, total, page, pageSize }） */
export interface Paged<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}

// ---------- 表单载荷（新建 / 编辑共用） ----------

export interface SongFormPayload {
  name: string
  artistIds: number[]
  albumName: string
  durationSec: number
  category: string
  tags: string[]
  language: string
  releaseDate: string
  description: string
  /** 版权信息（随表单一并提交） */
  copyright: Omit<CopyrightInfo, 'remark'> & { remark: string }
  /** 资源文件（audio 必填；cover/lyrics 选填） */
  files: SongFile[]
  /** 保存方式：草稿直接保存；pending 保存并提交审核 */
  submitForReview: boolean
}

// ---------- 批量 / 导入 ----------

export interface ImportResult {
  total: number
  successCount: number
  failCount: number
  /** 错误行明细 */
  errors: Array<{ row: number; name: string; message: string }>
}

export interface MusicTaskStatus {
  taskId: string
  status: 'processing' | 'success' | 'failed'
  /** 0 ~ 100 */
  progress: number
  successCount: number
  failCount: number
  /** 批量上下架的失败明细 */
  failures: Array<{ id: number; name: string; reason: string }>
  /** 导入结果（导入任务返回） */
  importResult: ImportResult | null
  /** 失败明细下载地址 */
  failureFileUrl: string | null
}

// ---------- 资源替换 ----------

export interface ReplaceResourceParams {
  id: number
  /** 新音频文件 */
  newFile: SongFile
  /** 替换原因（必填，入操作记录） */
  reason: string
}
