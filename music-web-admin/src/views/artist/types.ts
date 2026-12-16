/**
 * 「歌手管理」域类型契约（歌手全生命周期）
 * mock 数据（src/views/artist/mock.ts）与此文件保持一致；对接真实后端时仅替换实现。
 */

// ---------- 枚举 ----------

/** 资料审核状态：全生命周期（标签颜色映射见 constants.ts） */
export type AuditStatus =
  | 'draft' // 草稿
  | 'pending' // 待审核
  | 'approved' // 审核通过
  | 'rejected' // 审核驳回

/** 展示状态：仅"审核通过"的歌手允许"展示中" */
export type ArtistVisibility = 'visible' | 'hidden'

/** 别名 / 检索词类型 */
export type ArtistAliasType = 'stage' | 'alias' | 'former' | 'english' | 'pinyin' | 'initial'

/** 性别：1 男 / 2 女 / 0 组合或未说明 */
export type ArtistGender = 0 | 1 | 2

// ---------- 分类 ----------

/** 歌手分类（后台可维护，见 CategoryDialog） */
export interface ArtistCategory {
  id: number
  name: string
  sort: number
  status: 'enabled' | 'disabled'
  /** 引用该分类的歌手数（后端计算，用于删除 / 禁用时的"影响范围"提示） */
  artistCount?: number
  remark: string
}

// ---------- 别名 / 检索词 ----------

export interface ArtistAlias {
  id: number
  type: ArtistAliasType
  name: string
  /** 主别名：检索时的首选展示名，同一歌手最多一个 */
  isPrimary: boolean
}

// ---------- 关联关系 ----------

/** 歌手-歌曲关联类型：主唱 / 合作 / feat. */
export type SongRelationType = 'lead' | 'collab' | 'feat'

/** 业务规则：每首被引用的歌曲至少要有一个"主唱"（解除或降级最后一个主唱时后端拦截） */
export interface ArtistSongRelation {
  songId: number
  songName: string
  albumName: string
  /** 时长（秒） */
  durationSec: number
  /** 歌曲当前状态（来自歌曲管理域） */
  status: string
  relation: SongRelationType
}

/** 歌手-专辑参与关系：主艺人 / 参与艺人 / 合辑收录 */
export type AlbumRelationType = 'main' | 'guest' | 'compilation'

export interface ArtistAlbumRelation {
  albumId: number
  albumName: string
  /** 发行日期 */
  releaseDate: string
  /** 专辑类型：录音室专辑 / EP / 单曲 / 精选辑 / Live 现场辑 */
  albumType: string
  relation: AlbumRelationType
}

// ---------- 关联候选（弹窗"新增关联"的下拉数据） ----------

/** 可关联的歌曲候选（来自歌曲管理域） */
export interface SongOption {
  id: number
  name: string
  albumName: string
  durationSec: number
  status: string
}

/** 可关联的专辑候选 */
export interface AlbumOption {
  id: number
  name: string
  releaseDate: string
  albumType: string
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

// ---------- 歌手 ----------

export interface Artist {
  id: number
  /** 姓名（本名） */
  name: string
  /** 艺名（与别名联动，见别名弹窗的 stage 类型） */
  stageName: string
  /** 头像地址（Mock 为空串占位，列表显示首字头像） */
  avatar: string
  region: string
  gender: ArtistGender
  /** 出生日期 YYYY-MM-DD */
  birthday: string
  /** 出道时间 YYYY-MM-DD */
  debutDate: string
  /** 所属公司 / 厂牌 */
  company: string
  /** 风格标签（多选，可自定义） */
  tags: string[]
  description: string
  /** 关联分类 ID（分类详情见 /artist/categories） */
  categoryIds: number[]
  /** 分类名冗余字段（列表展示用，后端维护） */
  categoryNames: string[]
  auditStatus: AuditStatus
  visibility: ArtistVisibility
  /** 关联歌曲数 / 关联专辑数（由关联关系明细计算，保证与弹窗数据自洽） */
  songCount: number
  albumCount: number
  createTime: string
  updateTime: string
  /** 最近操作人 */
  operator: string
  /** 最近一次审核意见（驳回原因等），仅审核相关状态有值 */
  lastAuditComment?: string
}

/** 详情出参：基础信息 + 别名（歌曲 / 专辑 / 记录走独立接口） */
export interface ArtistDetail extends Artist {
  aliases: ArtistAlias[]
}

// ---------- 查询 / 分页 ----------

export interface ArtistQuery {
  page: number
  pageSize: number
  sortField?: string
  sortOrder?: 'ASC' | 'DESC'
  name?: string
  stageName?: string
  /** 别名模糊搜索（匹配全部别名 / 检索词） */
  alias?: string
  /** 拼音 / 首字母模糊搜索 */
  pinyin?: string
  region?: string
  /** 分类 ID */
  category?: number | ''
  auditStatus?: AuditStatus | ''
  visibility?: ArtistVisibility | ''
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

export interface ArtistFormPayload {
  name: string
  stageName: string
  avatar: string
  description: string
  region: string
  gender: ArtistGender
  birthday: string
  debutDate: string
  company: string
  tags: string[]
  categoryIds: number[]
  /** 展示状态：后端校验"仅审核通过的歌手可展示" */
  visibility: ArtistVisibility
  /** 保存方式：草稿直接保存；true 保存并提交审核 */
  submitForReview: boolean
}

/** 资料审核载荷：驳回时 reason 必填 */
export interface AuditArtistPayload {
  action: 'approve' | 'reject'
  reason: string
}

/** 批量调整标签载荷：mode 决定追加 / 移除 / 覆盖 */
export interface BatchTagPayload {
  ids: number[]
  tags: string[]
  mode: 'append' | 'remove' | 'replace'
}

// ---------- 批量 / 导入 ----------

export interface ImportResult {
  total: number
  successCount: number
  failCount: number
  /** 错误行明细 */
  errors: Array<{ row: number; name: string; message: string }>
}

/** 歌手异步任务状态（批量标签 / 批量导入共用） */
export interface ArtistTaskStatus {
  taskId: string
  status: 'processing' | 'success' | 'failed'
  /** 0 ~ 100 */
  progress: number
  successCount: number
  failCount: number
  /** 批量标签的失败明细 */
  failures: Array<{ id: number; name: string; reason: string }>
  /** 导入结果（导入任务返回） */
  importResult: ImportResult | null
  /** 失败明细下载地址 */
  failureFileUrl: string | null
}
