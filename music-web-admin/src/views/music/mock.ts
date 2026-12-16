/**
 * 音乐管理 Mock 数据：31 首歌曲，覆盖全部 7 种状态与资源校验状态。
 * 该文件同时被前端（分类/歌手字典）与 mock 中间件（mock/handlers.ts）引用，
 * 保证"页面看到的字典 = 接口返回的数据"。
 */
import type { AuditRecord, OperationRecord, Song, SongFile, SongStatus } from './types'

// ---------- 字典 ----------

export const MUSIC_CATEGORIES = ['流行', '民谣', '摇滚', '电子', '嘻哈', '爵士', '古典']

export const MUSIC_LANGUAGES = ['国语', '粤语', '英语', '日语', '韩语']

export interface ArtistOption {
  id: number
  name: string
}

export const MUSIC_ARTISTS: ArtistOption[] = [
  { id: 1, name: '陈叙白' },
  { id: 2, name: 'Luna 海' },
  { id: 3, name: '一苇渡江' },
  { id: 4, name: 'Northwave' },
  { id: 5, name: '苏禾' },
  { id: 6, name: 'CITYLIGHT' },
  { id: 7, name: '白噪音乐团' },
  { id: 8, name: '洛尘' },
  { id: 9, name: 'Momo 雨' },
  { id: 10, name: '青屿' },
]

export const MUSIC_TAGS = ['热门推荐', '新歌首发', '影视原声', '翻唱', '纯音乐', 'REMIX']

// ---------- 生成规则 ----------

/** 状态分布：覆盖全部 7 种状态（含 2 条已删除用于过滤验证） */
const STATUS_PLAN: SongStatus[] = [
  'online',
  'online',
  'draft',
  'pending',
  'online',
  'approved',
  'rejected',
  'online',
  'draft',
  'pending',
  'offline',
  'online',
  'approved',
  'draft',
  'pending',
  'online',
  'rejected',
  'offline',
  'draft',
  'online',
  'pending',
  'offline',
  'approved',
  'online',
  'deleted',
  'draft',
  'online',
  'pending',
  'offline',
  'rejected',
  'deleted',
]

const SONG_NAMES = [
  '晚风信笺',
  '城市星轨',
  '雨季来客',
  '心跳频率',
  '旧磁带',
  '午夜电台',
  '月光泳池',
  '褪色海报',
  '云端车站',
  '夏日尽头',
  '银河便利店',
  '慢速快门',
  '候鸟备忘',
  '反方向的钟',
  '房间里的海',
  '第七个夏天',
  '落日大道',
  '口袋里的宇宙',
  '未寄出的信',
  '霓虹沼泽',
  '环岛旅行',
  '无声电影',
  '雨后的柏油路',
  '白昼梦',
  '此致敬礼',
  '信号灯',
  '二手月光',
  '折叠时间',
  '南风过境',
  '碎星集',
  '停电的夜晚',
]

const ALBUM_NAMES = [
  '城市漫游指南',
  '雨季备忘录',
  '白色噪音集',
  '午夜飞行',
  '夏日终点站',
  '自选辑 2026',
]

const DESCRIPTION_TEXT = '录制于 2025 年冬，采用模拟磁带录音机混音，保留了人声的呼吸感与房间混响。'

const pad = (value: number): string => String(value).padStart(2, '0')

/** 固定日期生成（2026-01 ~ 2026-03），保证 mock 数据稳定不随时间漂移 */
function dateText(dayOffset: number, hour = 10, minute = 30): string {
  // 以 2026-03-01 为基准向前偏移
  const base = Date.UTC(2026, 2, 1)
  const d = new Date(base - dayOffset * 86400_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(hour)}:${pad(minute)}:00`
}

function dayDateText(dayOffset: number): string {
  return dateText(dayOffset).slice(0, 10)
}

/** 组装资源文件组：audio 必有；cover 大多有；lyrics 约半数有 */
function buildFiles(index: number, status: SongStatus): SongFile[] {
  const files: SongFile[] = []
  // 音频校验状态分布：绝大多数通过；draft 为待校验；个别失败（演示"失败重试"）
  const failedAudio = index === 2 || index === 17
  const audio: SongFile = {
    type: 'audio',
    name: `${SONG_NAMES[index]}-master.${index % 3 === 0 ? 'flac' : 'mp3'}`,
    url: `/mock-files/song-${1000 + index}-audio.${index % 3 === 0 ? 'flac' : 'mp3'}`,
    format: index % 3 === 0 ? 'flac' : 'mp3',
    sizeBytes: 8_400_000 + index * 137_000,
    durationSec: 180 + ((index * 7) % 120),
    checkStatus: failedAudio ? 'failed' : status === 'draft' ? 'pending' : 'passed',
    checkMessage: failedAudio
      ? '校验失败：音频比特率低于 128kbps，请重新导出后上传'
      : status === 'draft'
        ? '待校验：提交审核前将自动校验'
        : '已通过：格式、比特率、响度均符合标准',
  }
  files.push(audio)
  if (index % 7 !== 5) {
    files.push({
      type: 'cover',
      name: `${SONG_NAMES[index]}-cover.jpg`,
      url: `/mock-files/song-${1000 + index}-cover.jpg`,
      format: 'jpg',
      sizeBytes: 240_000 + index * 1_700,
      checkStatus: 'passed',
      checkMessage: '已通过：3000×3000，满足封面规范',
    })
  }
  if (index % 2 === 0) {
    files.push({
      type: 'lyrics',
      name: `${SONG_NAMES[index]}.lrc`,
      url: `/mock-files/song-${1000 + index}.lrc`,
      format: 'lrc',
      sizeBytes: 3_200 + index * 90,
      checkStatus: 'passed',
      checkMessage: '已通过：时间轴与音频对齐',
    })
  }
  return files
}

/** 审核记录：仅 pending / approved / rejected 有 */
function buildAuditRecords(index: number, status: SongStatus): AuditRecord[] {
  if (status === 'pending') {
    return [
      {
        id: index * 10 + 1,
        status: 'submitted',
        auditor: '待分配',
        comment: '等待审核队列分配',
        time: dateText(index + 1),
      },
    ]
  }
  if (status === 'approved') {
    return [
      {
        id: index * 10 + 1,
        status: 'submitted',
        auditor: '系统',
        comment: '进入审核队列',
        time: dateText(index + 3),
      },
      {
        id: index * 10 + 2,
        status: 'approved',
        auditor: '审核员甲',
        comment: '内容合规，资源校验通过',
        time: dateText(index + 2),
      },
    ]
  }
  if (status === 'rejected') {
    return [
      {
        id: index * 10 + 1,
        status: 'submitted',
        auditor: '系统',
        comment: '进入审核队列',
        time: dateText(index + 3),
      },
      {
        id: index * 10 + 2,
        status: 'rejected',
        auditor: '审核员乙',
        comment:
          index % 2 === 0 ? '歌词含未授权引用，请替换后重新提交' : '音频存在明显爆音，请替换母带',
        time: dateText(index + 2),
      },
    ]
  }
  return []
}

function buildOperationRecords(
  index: number,
  status: SongStatus,
  operator: string,
): OperationRecord[] {
  const records: OperationRecord[] = [
    {
      id: index * 10 + 1,
      operator,
      action: '创建',
      detail: `创建歌曲「${SONG_NAMES[index]}」`,
      time: dateText(index + 6),
    },
  ]
  if (status !== 'draft') {
    records.push({
      id: index * 10 + 2,
      operator,
      action: '提交审核',
      detail: `提交「${SONG_NAMES[index]}」进入审核`,
      time: dateText(index + 3),
    })
  }
  if (status === 'online') {
    records.push({
      id: index * 10 + 3,
      operator,
      action: '上架',
      detail: `歌曲「${SONG_NAMES[index]}」上架`,
      time: dateText(index + 1),
    })
  }
  if (status === 'offline') {
    records.push({
      id: index * 10 + 3,
      operator,
      action: '下架',
      detail: `歌曲「${SONG_NAMES[index]}」下架`,
      time: dateText(index + 1),
    })
  }
  if (status === 'deleted') {
    records.push({
      id: index * 10 + 3,
      operator,
      action: '删除',
      detail: `歌曲「${SONG_NAMES[index]}」移入回收站`,
      time: dateText(index + 1),
    })
  }
  return records
}

/** 版权信息：约 2/3 的歌曲有（引进/代理的歌必有） */
function buildCopyright(index: number) {
  if (index % 3 === 1) return null
  return {
    source: index % 3 === 0 ? '授权引进' : '原创',
    licensor: index % 2 === 0 ? '星海版权代理' : '独立音乐人工作室',
    scope: '中国大陆信息网络传播权',
    startDate: dayDateText(index + 30),
    endDate: index % 4 === 0 ? null : dayDateText(-(index + 60)),
    takedownRequired: index % 4 === 0,
    remark: '',
  }
}

// ---------- 数据集 ----------

export interface MusicSongRecord extends Song {
  copyright: ReturnType<typeof buildCopyright>
  auditRecords: AuditRecord[]
  operationRecords: OperationRecord[]
}

export const musicSongs: MusicSongRecord[] = SONG_NAMES.map((name, index) => {
  const status = STATUS_PLAN[index] ?? 'draft'
  // noUncheckedIndexedAccess：数组索引返回 T | undefined，统一用兜底函数
  const artistAt = (i: number) =>
    MUSIC_ARTISTS[i % MUSIC_ARTISTS.length] ?? { id: 1, name: '陈叙白' }
  const artists = [artistAt(index), ...(index % 5 === 0 ? [artistAt(index + 3)] : [])]
  const operator = index % 3 === 0 ? 'admin' : 'editor'
  return {
    id: 3001 + index,
    name,
    cover: '',
    artistIds: artists.map((artist) => artist.id),
    artistNames: artists.map((artist) => artist.name),
    albumName: ALBUM_NAMES[index % ALBUM_NAMES.length] ?? '自选辑 2026',
    durationSec: 180 + ((index * 11) % 140),
    category: MUSIC_CATEGORIES[index % MUSIC_CATEGORIES.length] ?? '流行',
    tags: index % 4 === 0 ? [MUSIC_TAGS[index % MUSIC_TAGS.length] ?? '热门推荐'] : [],
    language: MUSIC_LANGUAGES[index % MUSIC_LANGUAGES.length] ?? '国语',
    releaseDate: dayDateText(index + 20),
    description: DESCRIPTION_TEXT,
    status,
    playCount: status === 'online' ? 420_000 - index * 13_400 : Math.max(0, 38_000 - index * 1_240),
    createTime: dateText(index + 6),
    updateTime: dateText(index),
    operator,
    lastAuditComment:
      status === 'rejected' ? buildAuditRecords(index, status).at(-1)?.comment : undefined,
    files: buildFiles(index, status),
    copyright: buildCopyright(index),
    auditRecords: buildAuditRecords(index, status),
    operationRecords: buildOperationRecords(index, status, operator),
  }
})

/** 歌曲名 -> 歌手选项的快捷查找（表单回显用） */
export function findArtist(id: number): ArtistOption | undefined {
  return MUSIC_ARTISTS.find((artist) => artist.id === id)
}
