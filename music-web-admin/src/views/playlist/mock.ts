/**
 * 歌单管理 Mock 数据：32 个歌单，覆盖待审核/审核通过/审核驳回/已下架、展示中/已隐藏、
 * 已精选/未精选、举报与质量检查（警告/错误）等各种情况。
 *
 * 数据自洽设计：
 * - 歌曲数量 songCount 由 playlistSongs 明细实时计算，而非硬编码；
 * - 未处理举报数 reportCount 由 reports 明细（status = pending）实时计算；
 * - 精选状态 featureStatus 由 featureSchedules 是否存在该歌单的排期推导；
 * - 质量检查状态由检查项实时计算（引用已删除歌曲 → 错误；封面缺失等 → 警告）；
 * - 排期中故意保留一对同推荐位时间重叠的存量数据（6006 / 6013），
 *   用于演示排期管理弹窗的冲突检测提示。
 *
 * 该文件仅被 mock 中间件（mock/handlers.ts）引用——歌单是可变数据，
 * 浏览器侧一律通过接口访问，不直接 import 本文件（与专辑模块同理）。
 */
import type {
  AuditRecord,
  AuditStatus,
  FeatureSchedule,
  OperationRecord,
  Playlist,
  PlaylistSong,
  QualityCheckResult,
  ReportRecord,
} from './types'
import { musicSongs } from '../music/mock'

// ---------- 状态分布 ----------

/** 待审核的歌单 ID */
const PENDING_IDS = new Set([6009, 6011, 6015, 6022, 6027, 6029])
/** 审核驳回的歌单 ID */
const REJECTED_IDS = new Set([6008, 6018, 6024, 6030])
/** 已下架的歌单 ID（下架后展示状态固定为已隐藏） */
const OFFLINE_IDS = new Set([6010, 6016, 6025, 6032])

/** 资料缺陷标记：用于构造质量检查"警告 / 错误"的演示数据 */
type Defect = 'noCover' | 'shortDesc' | 'fewSongs' | 'brokenSong' | 'manyOffline' | 'dupSong'

const DEFECTS: Record<number, Defect[]> = {
  6009: ['noCover'],
  6013: ['shortDesc'],
  6014: ['brokenSong'],
  6019: ['dupSong'],
  6022: ['fewSongs'],
  6026: ['brokenSong'],
  6028: ['manyOffline'],
  6030: ['noCover', 'shortDesc'],
}

const DESCRIPTIONS = [
  '适合深夜加班、写代码时的陪伴歌单，节奏平稳、人声克制，帮助大脑保持专注。',
  '雨天路过的咖啡馆、湿漉漉的街角与一杯温热的拿铁，收录最治愈的独立民谣。',
  '清晨通勤路上的能量补给站，节奏明快不吵闹，让早八人平稳开机。',
  '睡前一小时的白噪音与轻音乐，音量渐弱编排，帮助身体自然进入睡眠节律。',
  '周末公路旅行的 BGM 合集，从出发、高速到日落全程适配，自由感拉满。',
]

// ---------- 种子 ----------

interface PlaylistSeed {
  name: string
  playlistType: string
  creator: string
  description: string
}

const SEEDS: PlaylistSeed[] = [
  { name: '深夜写代码', playlistType: '学习专注', creator: '晚风曾来', description: DESCRIPTIONS[0] ?? '' },
  { name: '通勤能量站', playlistType: '运动健身', creator: 'Momo酱', description: DESCRIPTIONS[2] ?? '' },
  { name: '雨天咖啡馆', playlistType: '民谣', creator: '不睡觉的猫', description: DESCRIPTIONS[1] ?? '' },
  { name: '华语独立声音', playlistType: '流行', creator: '深海电台', description: DESCRIPTIONS[1] ?? '' },
  { name: '睡前白噪音', playlistType: '睡眠放松', creator: '一颗柠', description: DESCRIPTIONS[3] ?? '' },
  { name: '健身 BGM 精选', playlistType: '运动健身', creator: '山与雾', description: DESCRIPTIONS[2] ?? '' },
  { name: 'City Pop 复古夜', playlistType: '电子', creator: 'C酱不想上班', description: DESCRIPTIONS[4] ?? '' },
  { name: '民谣与诗歌', playlistType: '民谣', creator: '白日梦蓝', description: DESCRIPTIONS[1] ?? '' },
  { name: '专注学习 45 分钟', playlistType: '学习专注', creator: '耳机不离身', description: DESCRIPTIONS[0] ?? '' },
  { name: '午夜电台', playlistType: '爵士', creator: '落日收藏家', description: DESCRIPTIONS[3] ?? '' },
  { name: '周末公路旅行', playlistType: '流行', creator: '宇宙漫游者', description: DESCRIPTIONS[4] ?? '' },
  { name: '嘻哈新势力', playlistType: '嘻哈', creator: '柠檬味的风', description: DESCRIPTIONS[2] ?? '' },
  { name: '夜航西飞', playlistType: '电子', creator: '夜航西飞', description: DESCRIPTIONS[0] ?? '' },
  { name: '影视原声典藏', playlistType: '影视原声', creator: '云边有只猪', description: DESCRIPTIONS[4] ?? '' },
  { name: '民谣小酒馆', playlistType: '民谣', creator: '半糖去冰', description: DESCRIPTIONS[1] ?? '' },
  { name: '早八人自救指南', playlistType: '学习专注', creator: '小城夏天', description: DESCRIPTIONS[2] ?? '' },
  { name: '摇滚不死', playlistType: '摇滚', creator: '银河漫游队', description: DESCRIPTIONS[2] ?? '' },
  { name: '爵士深夜档', playlistType: '爵士', creator: '融化冰块', description: DESCRIPTIONS[3] ?? '' },
  { name: '午后轻音乐', playlistType: '睡眠放松', creator: 'CD机少女', description: DESCRIPTIONS[3] ?? '' },
  { name: '雨季来客精选', playlistType: '流行', creator: '风起于青萍', description: DESCRIPTIONS[1] ?? '' },
  { name: '夏日尽头', playlistType: '流行', creator: 'Melody', description: DESCRIPTIONS[4] ?? '' },
  { name: '电子雾都', playlistType: '电子', creator: '不晚', description: DESCRIPTIONS[0] ?? '' },
  { name: '拾荒者电台', playlistType: '民谣', creator: '拾荒者', description: DESCRIPTIONS[1] ?? '' },
  { name: '古典入门 30 首', playlistType: '爵士', creator: '低音炮', description: DESCRIPTIONS[0] ?? '' },
  { name: '跑步节奏 160', playlistType: '运动健身', creator: '午睡精灵', description: DESCRIPTIONS[2] ?? '' },
  { name: '深夜自习室', playlistType: '学习专注', creator: '橘子汽水', description: DESCRIPTIONS[0] ?? '' },
  { name: '都市夜归人', playlistType: '流行', creator: '独居青年', description: DESCRIPTIONS[3] ?? '' },
  { name: '草原与远方', playlistType: '民谣', creator: 'PlayItLoud', description: DESCRIPTIONS[4] ?? '' },
  { name: '慢热型电台', playlistType: '民谣', creator: '慢热型选手', description: DESCRIPTIONS[1] ?? '' },
  { name: '霓虹地铁站', playlistType: '电子', creator: '南方姑娘', description: DESCRIPTIONS[2] ?? '' },
  { name: '白色冬季', playlistType: '睡眠放松', creator: '北岛', description: DESCRIPTIONS[3] ?? '' },
  { name: '情绪稳定电台', playlistType: '流行', creator: '雾里看花', description: DESCRIPTIONS[0] ?? '' },
]

const pad = (value: number): string => String(value).padStart(2, '0')

/** 固定日期生成（以 2026-03-01 为基准向前偏移），保证 mock 数据稳定不随时间漂移 */
function dateText(dayOffset: number, hour = 10, minute = 30): string {
  const base = Date.UTC(2026, 2, 1)
  const d = new Date(base - dayOffset * 86400_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(hour)}:${pad(minute)}:00`
}

/** 以"今天"为基准偏移 N 天的时间文本（排期 / 统计需要贴近当前时间） */
function dayOffsetText(days: number, hour = 10, minute = 30): string {
  const d = new Date(Date.now() + days * 86400_000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(hour)}:${pad(minute)}:00`
}

// ---------- 歌曲派生 ----------

/** 有效歌曲（未删除），用于伪随机挑选曲目（handlers 新增平台歌单预置曲目也使用） */
export const validSongs = musicSongs.filter((song) => song.status !== 'deleted')

/** 已删除的歌曲（质量检查"错误"演示用） */
const deletedSongs = musicSongs.filter((song) => song.status === 'deleted')

/** 由歌曲库记录构造歌单曲目行 */
function toTrack(song: (typeof musicSongs)[number], orderNo: number): PlaylistSong {
  // 资源有效性：已删除 / 不存在 → missing；下架或被驳回 → invalid；其余 → valid
  let resourceStatus: PlaylistSong['resourceStatus'] = 'valid'
  let invalidReason: string | undefined
  if (song.status === 'deleted') {
    resourceStatus = 'missing'
    invalidReason = '歌曲已删除，资源不存在'
  } else if (song.status === 'offline' || song.status === 'rejected') {
    resourceStatus = 'invalid'
    invalidReason = '歌曲未上架，资源暂不可播放'
  }
  return {
    orderNo,
    songId: song.id,
    songName: song.name,
    artistNames: song.artistNames,
    durationSec: song.durationSec,
    status: song.status,
    resourceStatus,
    invalidReason,
  }
}

/** 伪随机挑选 6-10 首组成歌单（歌单-歌曲为多对多引用，演示数据允许跨歌单重复） */
function deriveSongs(playlistId: number): PlaylistSong[] {
  const count = 6 + (playlistId % 5)
  const start = (playlistId * 3) % validSongs.length
  const picked: Array<(typeof musicSongs)[number]> = []
  const seen = new Set<number>()
  for (let k = 0; k < count * 2 && picked.length < count; k++) {
    const song = validSongs[(start + k * 2) % validSongs.length]
    if (!song || seen.has(song.id)) continue
    seen.add(song.id)
    picked.push(song)
  }
  return picked.map((song, index) => toTrack(song, index + 1))
}

/** 应用资料缺陷：重复歌曲 / 已删除歌曲残留引用 / 极少曲目 / 高下架占比 */
function applyDefects(playlistId: number, songs: PlaylistSong[]): PlaylistSong[] {
  const defects = DEFECTS[playlistId] ?? []
  let result = songs
  if (defects.includes('dupSong') && result.length > 0) {
    // 重复添加同一首歌（质量检查"警告"项）
    const first = result[0]
    if (first) result = [...result, { ...first, orderNo: result.length + 1 }]
  }
  if (defects.includes('brokenSong')) {
    // 追加一条指向"已删除"歌曲的残留引用（质量检查"错误"项）
    const staleSong = deletedSongs[playlistId % 2] ?? deletedSongs[0]
    if (staleSong) result = [...result, toTrack(staleSong, result.length + 1)]
  }
  if (defects.includes('fewSongs')) {
    // 仅保留 2 首（质量检查"警告"项：歌曲数量过少）
    result = result.slice(0, 2)
  }
  if (defects.includes('manyOffline')) {
    // 将大部分曲目替换为未上架歌曲（质量检查"警告"项：下架歌曲占比过高）
    const offlineSongs = musicSongs
      .filter((song) => song.status === 'offline' || song.status === 'rejected')
      .slice(0, result.length)
    result = offlineSongs.map((song, index) => toTrack(song, index + 1))
  }
  return result
}

// ---------- 数据集 ----------

export interface PlaylistRecord extends Playlist {
  auditRecords: AuditRecord[]
  operationRecords: OperationRecord[]
}

/** 歌单-歌曲关联（按歌单 ID 分组；handlers 直接增删改，前端经接口访问） */
export const playlistSongs: Record<number, PlaylistSong[]> = {}

/** 审核状态与缺陷共同决定记录字段 */
function auditStatusOf(id: number): AuditStatus {
  if (PENDING_IDS.has(id)) return 'pending'
  if (REJECTED_IDS.has(id)) return 'rejected'
  if (OFFLINE_IDS.has(id)) return 'offline'
  return 'approved'
}

/** 各歌单的驳回 / 下架原因（审核记录展示用） */
const REJECT_REASONS: Record<number, string> = {
  6008: '歌单简介含外链二维码，不符合平台内容规范',
  6018: '歌单内 80% 曲目与其他官方歌单重复，内容价值不足',
  6024: '封面素材未获得授权，请更换原创或已授权素材',
  6030: '歌单名称含敏感词，请修改后重新提交',
}

const OFFLINE_REASONS: Record<number, string> = {
  6010: '歌单内多首歌曲版权到期，临时下架待替换曲目',
  6016: '用户举报集中（封面不当），核实后先行下架',
  6025: '运营位调整，下架让位给当期企划歌单',
  6032: '数据异常（疑似刷量），安全审查期间下架',
}

export const playlists: PlaylistRecord[] = SEEDS.map((seed, index) => {
  const id = 6001 + index
  const auditStatus = auditStatusOf(id)
  const defects = DEFECTS[id] ?? []
  const songs = applyDefects(id, deriveSongs(id))
  playlistSongs[id] = songs
  // 展示状态与审核状态联动：仅"审核通过"的歌单允许展示中（部分隐藏用于演示）
  const displayStatus =
    auditStatus === 'approved' && index % 4 !== 3 ? ('visible' as const) : ('hidden' as const)
  const operator = index % 3 === 0 ? 'admin' : 'editor'
  const has = (defect: Defect): boolean => defects.includes(defect)

  // 审核记录：按状态推导一条最近记录（存量数据，真实环境为完整流水）
  const auditRecords: AuditRecord[] = []
  if (auditStatus === 'approved') {
    auditRecords.push({
      id: id * 10 + 1,
      auditor: operator,
      result: 'approved',
      reason: '内容与资源检查通过，予以通过',
      time: dateText(index + 3, 14),
    })
  } else if (auditStatus === 'rejected') {
    auditRecords.push({
      id: id * 10 + 1,
      auditor: operator,
      result: 'rejected',
      reason: REJECT_REASONS[id] ?? '不符合上架规范',
      time: dateText(index + 3, 14),
    })
  } else if (auditStatus === 'offline') {
    auditRecords.push({
      id: id * 10 + 2,
      auditor: operator,
      result: 'approved',
      reason: '内容与资源检查通过，予以通过',
      time: dateText(index + 20, 14),
    })
    auditRecords.unshift({
      id: id * 10 + 1,
      auditor: operator,
      result: 'offline',
      reason: OFFLINE_REASONS[id] ?? '运营调整下架',
      time: dateText(index, 16),
    })
  }

  return {
    id,
    name: seed.name,
    // 存量歌单默认带占位封面（mock 文件服务会返回占位 SVG）；noCover 缺陷为空串
    cover: has('noCover') ? '' : `/mock-files/playlist-${id}-cover.jpg`,
    creator: seed.creator,
    playlistType: seed.playlistType,
    songCount: songs.length,
    auditStatus,
    displayStatus,
    featureStatus: 'none',
    reportCount: 0,
    qualityStatus: 'pass',
    description: has('shortDesc') ? '每日更新。' : seed.description,
    createTime: dateText(index + 60),
    updateTime: dateText(index),
    operator,
    auditRecords,
    operationRecords: [
      { id: id * 100 + 1, operator: seed.creator, action: '创建', detail: `用户「${seed.creator}」创建歌单「${seed.name}」`, time: dateText(index + 60) },
      ...(auditRecords.length > 0
        ? [
            {
              id: id * 100 + 2,
              operator,
              action: '审核',
              detail: `歌单「${seed.name}」${auditStatus === 'approved' ? '审核通过' : auditStatus === 'rejected' ? '审核驳回' : '审核通过后下架'}`,
              time: auditRecords[0]?.time ?? dateText(index + 3),
            },
          ]
        : []),
    ],
  }
})

// ---------- 举报记录 ----------

/** 举报明细：reportCount 由本表 pending 条数实时计算（保证"总览数字 = 明细条数"） */
const REPORT_SEEDS: Array<{
  playlistId: number
  reporter: string
  reasonCode: string
  reasonText: string
  daysAgo: number
  status: ReportRecord['status']
  handleResult?: ReportRecord['handleResult']
  handleComment?: string
}> = [
  { playlistId: 6014, reporter: 'Momo酱', reasonCode: 'copyright', reasonText: '第 6 首歌疑似未经授权的翻唱', daysAgo: 3, status: 'pending' },
  { playlistId: 6014, reporter: '一颗柠', reasonCode: 'other', reasonText: '歌曲列表与歌单名不符', daysAgo: 1, status: 'pending' },
  { playlistId: 6019, reporter: '深海电台', reasonCode: 'duplicate', reasonText: '歌单内歌曲重复添加', daysAgo: 2, status: 'pending' },
  { playlistId: 6028, reporter: '山与雾', reasonCode: 'spam', reasonText: '简介含广告链接', daysAgo: 4, status: 'pending' },
  { playlistId: 6028, reporter: 'C酱不想上班', reasonCode: 'bad_cover', reasonText: '封面打码不清晰且含水印', daysAgo: 3, status: 'pending' },
  { playlistId: 6028, reporter: '白日梦蓝', reasonCode: 'other', reasonText: '内容质量差，全是不完整的歌曲', daysAgo: 1, status: 'pending' },
  { playlistId: 6004, reporter: '耳机不离身', reasonCode: 'illegal_content', reasonText: '评论区分流到外部交易群', daysAgo: 2, status: 'pending' },
  { playlistId: 6022, reporter: '落日收藏家', reasonCode: 'other', reasonText: '歌单只有两首歌，标题党', daysAgo: 1, status: 'pending' },
  { playlistId: 6001, reporter: '宇宙漫游者', reasonCode: 'duplicate', reasonText: '与另一个歌单高度重复', daysAgo: 9, status: 'handled', handleResult: 'ignore', handleComment: '核实为同主题官方歌单，保留两者' },
  { playlistId: 6006, reporter: '柠檬味的风', reasonCode: 'bad_cover', reasonText: '封面文字遮挡主体', daysAgo: 12, status: 'handled', handleResult: 'linkage_audit', handleComment: '运营已更换封面后重新提审' },
  { playlistId: 6006, reporter: '夜航西飞', reasonCode: 'spam', reasonText: '简介含推广二维码', daysAgo: 11, status: 'handled', handleResult: 'offline', handleComment: '下架整改，移除违规内容后恢复' },
  { playlistId: 6002, reporter: '云边有只猪', reasonCode: 'other', reasonText: '推荐歌曲不符合个人口味', daysAgo: 15, status: 'ignored', handleComment: '个性化推荐主观反馈，不构成违规' },
]

export const reports: ReportRecord[] = REPORT_SEEDS.map((seed, index) => {
  const playlist = playlists.find((item) => item.id === seed.playlistId)
  const base: ReportRecord = {
    id: 8001 + index,
    playlistId: seed.playlistId,
    playlistName: playlist?.name ?? `歌单${seed.playlistId}`,
    reporter: seed.reporter,
    reasonCode: seed.reasonCode,
    reasonText: seed.reasonText,
    reportTime: dayOffsetText(-seed.daysAgo, 9 + (index % 10), (index * 11) % 60),
    status: seed.status,
  }
  if (seed.status !== 'pending') {
    base.handleResult = seed.handleResult
    base.handleComment = seed.handleComment ?? ''
    base.handler = 'admin'
    base.handleTime = dayOffsetText(-seed.daysAgo + 1, 15, 20)
  }
  return base
})

// ---------- 精选排期 ----------

/**
 * 精选排期明细。6006 与 6013 在"分类精选位"上存在时间重叠（存量数据，
 * 用于演示排期管理弹窗的冲突检测；新增排期时服务端会拒绝冲突）。
 */
export const featureSchedules: FeatureSchedule[] = [
  { id: 9001, playlistId: 6001, playlistName: '深夜写代码', position: '首页 Banner', startTime: dayOffsetText(-5, 0, 0), endTime: dayOffsetText(10, 23, 59), sortOrder: 1, enabled: true, createTime: dayOffsetText(-6, 11) },
  { id: 9002, playlistId: 6003, playlistName: '雨天咖啡馆', position: '首页 Banner', startTime: dayOffsetText(12, 0, 0), endTime: dayOffsetText(20, 23, 59), sortOrder: 2, enabled: true, createTime: dayOffsetText(-2, 11) },
  { id: 9003, playlistId: 6006, playlistName: '健身 BGM 精选', position: '分类精选位', startTime: dayOffsetText(-2, 0, 0), endTime: dayOffsetText(5, 23, 59), sortOrder: 1, enabled: true, createTime: dayOffsetText(-3, 11) },
  { id: 9004, playlistId: 6013, playlistName: '夜航西飞', position: '分类精选位', startTime: dayOffsetText(1, 0, 0), endTime: dayOffsetText(6, 23, 59), sortOrder: 2, enabled: true, createTime: dayOffsetText(-1, 11) },
  { id: 9005, playlistId: 6012, playlistName: '嘻哈新势力', position: '首页精选流', startTime: dayOffsetText(0, 8, 0), endTime: dayOffsetText(30, 23, 59), sortOrder: 1, enabled: true, createTime: dayOffsetText(-1, 11) },
  { id: 9006, playlistId: 6021, playlistName: '夏日尽头', position: '周末企划位', startTime: dayOffsetText(3, 0, 0), endTime: dayOffsetText(4, 23, 59), sortOrder: 1, enabled: true, createTime: dayOffsetText(-1, 11) },
  { id: 9007, playlistId: 6002, playlistName: '通勤能量站', position: '新歌推荐位', startTime: dayOffsetText(-10, 0, 0), endTime: dayOffsetText(-1, 23, 59), sortOrder: 1, enabled: false, createTime: dayOffsetText(-11, 11) },
  { id: 9008, playlistId: 6007, playlistName: 'City Pop 复古夜', position: '分类精选位', startTime: dayOffsetText(8, 0, 0), endTime: dayOffsetText(9, 23, 59), sortOrder: 3, enabled: true, createTime: dayOffsetText(-1, 16) },
]

/** 有排期（无论启用与否）的歌单视为"已精选"：列表冗余字段按此推导 */
export function refreshFeatureStatus(): void {
  playlists.forEach((record) => {
    record.featureStatus = featureSchedules.some((item) => item.playlistId === record.id)
      ? 'featured'
      : 'none'
  })
}

/** 未处理举报数回写（handlers 在举报增删改后调用） */
export function refreshReportCount(): void {
  playlists.forEach((record) => {
    record.reportCount = reports.filter(
      (item) => item.playlistId === record.id && item.status === 'pending',
    ).length
  })
}

// 初始化：种子举报与排期写入后，同步各歌单的冗余计数字段（保证列表首屏即自洽）
refreshFeatureStatus()
refreshReportCount()
playlists.forEach((record) => {
  record.qualityStatus = getQuality(record).status
})

// ---------- 质量检查（handlers 与审核 / 精选接口共用） ----------

/**
 * 质量检查：6 个检查项。
 * 任何"错误"项 → 整体 error（禁止审核通过与设置精选，见 constants.ts 规则注释）；
 * 只有"警告"项 → warning；全部通过 → pass。
 */
export function getQuality(record: PlaylistRecord): QualityCheckResult {
  const songs = playlistSongs[record.id] ?? []
  const items: Array<{
    key: string
    label: string
    status: 'pass' | 'warning' | 'error'
    detail: string
  }> = []

  // 1. 封面：缺失 → 警告（展示时使用占位图）
  items.push({
    key: 'cover',
    label: '封面',
    status: record.cover ? 'pass' : 'warning',
    detail: record.cover ? '封面已上传' : '封面未上传，展示时将使用占位图',
  })

  // 2. 简介：不足 10 字 → 警告
  items.push({
    key: 'description',
    label: '简介',
    status: (record.description ?? '').length >= 10 ? 'pass' : 'warning',
    detail:
      (record.description ?? '').length >= 10 ? '简介已填写' : '简介不足 10 字，影响用户理解歌单主题',
  })

  // 3. 歌曲数量：少于 5 首 → 警告
  items.push({
    key: 'songCount',
    label: '歌曲数量',
    status: songs.length >= 5 ? 'pass' : 'warning',
    detail:
      songs.length >= 5
        ? `共 ${songs.length} 首歌曲`
        : `仅 ${songs.length} 首歌曲，低于推荐的 5 首下限`,
  })

  // 4. 曲目引用有效性：引用已删除 / 不存在的歌曲 → 错误（资源彻底缺失）
  const brokenSongs = songs.filter((song) => song.resourceStatus === 'missing')
  items.push({
    key: 'relation',
    label: '曲目引用',
    status: brokenSongs.length === 0 ? 'pass' : 'error',
    detail:
      brokenSongs.length === 0
        ? '引用歌曲均存在且未删除'
        : `异常：${brokenSongs.length} 首（${brokenSongs.map((song) => song.songName).join('、')}）已删除或不存在，请移除后重新关联`,
  })

  // 5. 可播比例：未上架歌曲占比 > 30% → 警告
  const unplayable = songs.filter((song) => song.resourceStatus === 'invalid')
  const ratio = songs.length > 0 ? unplayable.length / songs.length : 0
  items.push({
    key: 'playable',
    label: '可播比例',
    status: ratio > 0.3 ? 'warning' : 'pass',
    detail:
      ratio > 0.3
        ? `${unplayable.length}/${songs.length} 首（${Math.round(ratio * 100)}%）未上架，用户端大量曲目不可播放`
        : `可播比例 ${(100 - Math.round(ratio * 100))}%`,
  })

  // 6. 重复歌曲：同首歌单内重复添加 → 警告
  const dupNames = [...new Set(songs.map((song) => song.songName))]
  const dupCount = songs.length - dupNames.length
  items.push({
    key: 'duplicate',
    label: '重复歌曲',
    status: dupCount === 0 ? 'pass' : 'warning',
    detail: dupCount === 0 ? '无重复歌曲' : `发现 ${dupCount} 首重复添加的歌曲，请去重`,
  })

  const hasError = items.some((item) => item.status === 'error')
  const hasWarning = items.some((item) => item.status === 'warning')
  const status = hasError ? 'error' : hasWarning ? 'warning' : 'pass'
  const summary = hasError
    ? '质量检查存在错误项：存在已删除或不存在的曲目引用，禁止审核通过与设置精选，请修正后重新检查'
    : hasWarning
      ? '质量检查存在警告项：可继续操作，但建议修正后发布以获得更好的用户体验'
      : '质量检查通过，全部检查项均符合要求'
  return { status, items, summary, checkedAt: dayOffsetText(0, new Date().getHours(), new Date().getMinutes()) }
}

// ---------- 运营统计（handlers 按 playlistId + 天数 + 推荐位伪随机生成，保证刷新稳定） ----------

/** 平稳的伪随机波动：输入相同则输出相同 */
function wave(index: number, salt: number): number {
  return Math.sin(index * 7.3 + salt * 1.7) * 0.3 + 1
}

/**
 * 生成指定歌单的运营统计数据。
 * 口径：曝光→点击→播放→收藏漏斗；按推荐位过滤时仅聚合该推荐位的曝光（演示数据）。
 */
export function buildStats(playlistId: number, days: number, position: string) {
  const base = 800 + (playlistId % 17) * 130
  const positionFactor = position ? 0.45 : 1
  const trend = Array.from({ length: days }, (_, i) => {
    const expose = Math.round(base * wave(i, playlistId) * positionFactor)
    const click = Math.round(expose * (0.12 + (playlistId % 5) * 0.01) * wave(i, 11))
    const play = Math.round(click * (0.55 + (playlistId % 4) * 0.04) * wave(i, 13))
    const collect = Math.round(play * 0.08 * wave(i, 17))
    const d = new Date(Date.now() - (days - 1 - i) * 86400_000)
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    return { date, expose, click, play, collect }
  })
  const sum = (pick: (point: (typeof trend)[number]) => number): number =>
    trend.reduce((total, point) => total + pick(point), 0)
  const exposeCount = sum((point) => point.expose)
  const clickCount = sum((point) => point.click)
  const playCount = sum((point) => point.play)
  const collectCount = sum((point) => point.collect)
  // 推荐位对比：仅未按推荐位过滤时返回全部位置的分布
  const positionBreakdown = position
    ? []
    : ['首页 Banner', '首页精选流', '分类精选位', '新歌推荐位'].map((pos, index) => {
        const factor = [0.38, 0.27, 0.21, 0.14][index] ?? 0.1
        return {
          position: pos,
          expose: Math.round(exposeCount * factor * wave(index, 19)),
          click: Math.round(clickCount * factor * wave(index, 23)),
          play: Math.round(playCount * factor * wave(index, 29)),
        }
      })
  return {
    exposeCount,
    clickCount,
    playCount,
    collectCount,
    ctr: exposeCount > 0 ? clickCount / exposeCount : 0,
    playRate: clickCount > 0 ? playCount / clickCount : 0,
    days,
    position,
    trend,
    positionBreakdown,
    updateTime: dayOffsetText(0, new Date().getHours(), new Date().getMinutes()),
    scopeNote:
      '曝光为歌单卡片进入用户可视区域的次数；点击率 = 点击/曝光；播放转化 = 播放/点击；同一用户 10 分钟内重复曝光去重',
  }
}
