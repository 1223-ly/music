/**
 * 专辑管理 Mock 数据：30 张专辑，覆盖草稿/已提交、展示/隐藏、完整/缺失/关联异常、
 * 单版本与多版本（3 个版本组）等各种情况。
 *
 * 数据自洽设计：
 * - 前 6 张专辑与歌曲管理模块的专辑名一致（同名同 ID，对应 ARTIST_ALBUMS 5001-5006），
 *   曲目与所属歌手直接从歌曲库 musicSongs 按专辑名派生；
 * - 其余专辑的曲目从歌曲库伪随机挑选（专辑-歌曲为多对多关系，允许跨专辑引用）；
 * - 曲目数 / 完整性状态均由明细实时计算，而非硬编码；
 * - 歌手反向关联写入歌手模块的 artistAlbumRelations（5025 / 5029 故意不写，
 *   用于演示关联校验的"反向关联缺失"警告）。
 *
 * 该文件仅被 mock 中间件（mock/handlers.ts）引用——专辑是可变数据，
 * 浏览器侧一律通过接口访问，不直接 import 本文件（与歌手模块同理）。
 */
import type {
  Album,
  AlbumSong,
  AlbumStatus,
  AuditRecord,
  CompletenessItem,
  CompletenessResult,
  OperationRecord,
  ValidationItem,
  ValidationResult,
} from './types'
import { MUSIC_ARTISTS, musicSongs } from '../music/mock'
import { artistAlbumRelations, artists as artistRecords } from '../artist/mock'

// ---------- 种子 ----------

interface AlbumSeed {
  name: string
  albumType: string
  versionType: string
  /** 版本组标识，默认 = name（独立专辑） */
  groupKey?: string
  /** 是否版本组主版本，默认 true */
  isMain?: boolean
  language: string
  company: string
  copyright: string
  description: string
  /** 发行日期向前偏移天数 */
  releaseOffset: number
}

/** 资料缺陷标记：用于构造"缺失必填项 / 关联异常"的演示数据 */
type Defect = 'noCover' | 'noDescription' | 'noCompany' | 'noCopyright' | 'noSongs' | 'brokenSong' | 'orderGap'

const DEFECTS: Record<number, Defect[]> = {
  5008: ['noCover'],
  5009: ['noSongs'],
  5010: ['noDescription'],
  5012: ['noCompany', 'noCopyright'],
  5013: ['noCover', 'noDescription'],
  5016: ['noCopyright'],
  5023: ['brokenSong'],
  5024: ['orderGap'],
  5028: ['brokenSong'],
}

/** 草稿状态的专辑 ID（其余为已提交） */
const DRAFT_IDS = new Set([5009, 5010, 5013, 5016, 5020, 5024, 5028])

/** 故意不写歌手反向关联的专辑（关联校验演示"警告"项） */
const NO_REVERSE_LINK = new Set([5025, 5029])

const DESCRIPTIONS = [
  '收录歌手 2025 年秋冬创作的 5 首作品，模拟磁带录音，保留人声呼吸感与房间混响。',
  '以"城市夜行"为主题的概念专辑，从晚风、霓虹到末班车，完整记录一座城市的入睡过程。',
  '与多位独立音乐人合作的合辑，风格横跨民谣、电子与爵士，尝试声音质感上的更多可能。',
  ' Live 现场实录专辑，收录巡演三站的高光时刻，观众声与呼吸声均未做后期修饰。',
  '迷你专辑（EP），三首主打 + 一首 bonus track，主题围绕"夏天结束前的最后一次出发"。',
]

const pad = (value: number): string => String(value).padStart(2, '0')

/** 固定日期生成（以 2026-03-01 为基准向前偏移），保证 mock 数据稳定不随时间漂移 */
function dateText(dayOffset: number, hour = 10, minute = 30): string {
  const base = Date.UTC(2026, 2, 1)
  const d = new Date(base - dayOffset * 86400_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(hour)}:${pad(minute)}:00`
}

function dayDateText(dayOffset: number): string {
  return dateText(dayOffset).slice(0, 10)
}

const SEEDS: AlbumSeed[] = [
  { name: '城市漫游指南', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '星弦文化', copyright: '© 星弦文化 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[1] ?? '', releaseOffset: 420 },
  { name: '雨季备忘录', albumType: 'EP', versionType: '标准版', language: '国语', company: '声浪娱乐', copyright: '© 声浪娱乐 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[4] ?? '', releaseOffset: 390 },
  { name: '白色噪音集', albumType: '精选辑', versionType: '标准版', language: '英语', company: '云端唱片', copyright: '© 云端唱片 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[2] ?? '', releaseOffset: 360 },
  { name: '午夜飞行', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '海豚音乐', copyright: '© 海豚音乐 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[0] ?? '', releaseOffset: 330 },
  { name: '夏日终点站', albumType: 'EP', versionType: '标准版', language: '国语', company: '月光社', copyright: '© 月光社 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[4] ?? '', releaseOffset: 300 },
  { name: '自选辑 2026', albumType: '精选辑', versionType: '标准版', language: '国语', company: '独立发行', copyright: '© 独立发行 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[2] ?? '', releaseOffset: 280 },
  { name: '晚风电台', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '星弦文化', copyright: '© 星弦文化 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[1] ?? '', releaseOffset: 260 },
  { name: '银河月台', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '云端唱片', copyright: '© 云端唱片 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[0] ?? '', releaseOffset: 240 },
  { name: '未命名 Demo', albumType: '单曲', versionType: '数字版', language: '国语', company: '独立发行', copyright: '© 独立发行 · 未经授权不得转载', description: DESCRIPTIONS[3] ?? '', releaseOffset: 220 },
  { name: '环岛志', albumType: 'Live 现场辑', versionType: '标准版', language: '国语', company: '月光社', copyright: '© 月光社 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[3] ?? '', releaseOffset: 200 },
  { name: '逆光行走', albumType: '录音室专辑', versionType: '标准版', language: '粤语', company: '声浪娱乐', copyright: '© 声浪娱乐 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[2] ?? '', releaseOffset: 180 },
  { name: '碎片收藏', albumType: '精选辑', versionType: '标准版', language: '国语', company: '独立发行', copyright: '© 独立发行 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[2] ?? '', releaseOffset: 160 },
  { name: '海雾信号', albumType: 'EP', versionType: '标准版', language: '日语', company: '海豚音乐', copyright: '© 海豚音乐 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[0] ?? '', releaseOffset: 140 },
  { name: '折叠城市', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '星弦文化', copyright: '© 星弦文化 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[1] ?? '', releaseOffset: 120 },
  { name: '一千零一夜现场', albumType: 'Live 现场辑', versionType: '标准版', language: '国语', company: '云端唱片', copyright: '© 云端唱片 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[3] ?? '', releaseOffset: 100 },
  { name: '起风了再出发', albumType: '单曲', versionType: '数字版', language: '国语', company: '月光社', copyright: '© 月光社 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[4] ?? '', releaseOffset: 90 },
  { name: '城市漫游指南（豪华版）', albumType: '录音室专辑', versionType: '豪华版', groupKey: '城市漫游指南', isMain: false, language: '国语', company: '星弦文化', copyright: '© 星弦文化 · 含中国大陆信息网络传播权授权（豪华版追加曲目）', description: '标准版基础上追加 2 首 bonus track 与纯音乐版本，附 24 页写真册。', releaseOffset: 380 },
  { name: '午夜飞行（黑胶版）', albumType: '录音室专辑', versionType: '黑胶版', groupKey: '午夜飞行', isMain: false, language: '国语', company: '海豚音乐', copyright: '© 海豚音乐 · 黑胶母带直刻', description: ' analog 黑胶母带直刻版本，附编号证书，限量 1000 张。', releaseOffset: 300 },
  { name: '午夜飞行（纪念版）', albumType: '录音室专辑', versionType: '纪念版', groupKey: '午夜飞行', isMain: false, language: '国语', company: '海豚音乐', copyright: '© 海豚音乐 · 发行十周年纪念版', description: '发行十周年纪念版，追加 Live 录音与创作手记朗读。', releaseOffset: 150 },
  { name: '雨季备忘录（黑胶版）', albumType: 'EP', versionType: '黑胶版', groupKey: '雨季备忘录', isMain: false, language: '国语', company: '声浪娱乐', copyright: '© 声浪娱乐 · 黑胶母带直刻', description: 'EP 黑胶版本，A/B 面各两首，附歌词本。', releaseOffset: 350 },
  { name: '深夜通勤歌单', albumType: 'EP', versionType: '数字版', language: '国语', company: '云端唱片', copyright: '© 云端唱片 · 仅限数字平台发行', description: DESCRIPTIONS[1] ?? '', releaseOffset: 80 },
  { name: '城市入眠时', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '月光社', copyright: '© 月光社 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[1] ?? '', releaseOffset: 70 },
  { name: '公路快车', albumType: 'EP', versionType: '标准版', language: '英语', company: '独立发行', copyright: '© 独立发行 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[2] ?? '', releaseOffset: 60 },
  { name: '山谷回声', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '海豚音乐', copyright: '© 海豚音乐 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[0] ?? '', releaseOffset: 55 },
  { name: '海岸线计划', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '声浪娱乐', copyright: '© 声浪娱乐 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[4] ?? '', releaseOffset: 45 },
  { name: '夜航西飞', albumType: 'EP', versionType: '标准版', language: '英语', company: '云端唱片', copyright: '© 云端唱片 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[2] ?? '', releaseOffset: 40 },
  { name: '城市之间的风', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '星弦文化', copyright: '© 星弦文化 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[1] ?? '', releaseOffset: 35 },
  { name: '冬眠期', albumType: 'EP', versionType: '标准版', language: '国语', company: '独立发行', copyright: '© 独立发行 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[4] ?? '', releaseOffset: 30 },
  { name: '玻璃晴朗', albumType: '录音室专辑', versionType: '标准版', language: '国语', company: '海豚音乐', copyright: '© 海豚音乐 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[0] ?? '', releaseOffset: 25 },
  { name: '橘子汽水与夏天', albumType: 'EP', versionType: '标准版', language: '国语', company: '月光社', copyright: '© 月光社 · 含中国大陆信息网络传播权授权', description: DESCRIPTIONS[4] ?? '', releaseOffset: 20 },
]

// ---------- 曲目派生 ----------

/** 有效歌曲（未删除），用于伪随机挑选曲目 */
const validSongs = musicSongs.filter((song) => song.status !== 'deleted')

/** 由歌曲库记录构造曲目行 */
function toTrack(song: (typeof musicSongs)[number], orderNo: number): AlbumSong {
  return {
    songId: song.id,
    songName: song.name,
    artistNames: song.artistNames,
    durationSec: song.durationSec,
    status: song.status,
    orderNo,
  }
}

/** 按专辑名精确匹配歌曲库；无匹配时伪随机挑选 3-6 首（跨专辑引用，演示数据） */
function deriveTracks(albumId: number, name: string): AlbumSong[] {
  const matched = musicSongs.filter((song) => song.albumName === name && song.status !== 'deleted')
  const source =
    matched.length > 0
      ? matched
      : (() => {
          const count = 3 + (albumId % 4)
          const start = (albumId * 5) % validSongs.length
          const picked: typeof validSongs = []
          const seen = new Set<number>()
          for (let k = 0; k < count * 2 && picked.length < count; k++) {
            const song = validSongs[(start + k * 2) % validSongs.length]
            if (!song || seen.has(song.id)) continue
            seen.add(song.id)
            picked.push(song)
          }
          return picked
        })()
  return source.map((song, index) => toTrack(song, index + 1))
}

/** 应用资料缺陷：序号断档（5024）与已删除歌曲的残留引用（5023 / 5028） */
function applyDefects(albumId: number, tracks: AlbumSong[]): AlbumSong[] {
  const defects = DEFECTS[albumId] ?? []
  let result = tracks
  if (defects.includes('orderGap')) {
    // 构造序号断档：[1,2,4,5,...]（缺 3），完整性检查应报"曲目序号"缺失
    result = result.map((track, index) =>
      index < 2 ? track : { ...track, orderNo: index + 2 },
    )
  }
  if (defects.includes('brokenSong')) {
    // 构造关联异常：追加一条指向"已删除"歌曲的残留引用
    const staleSong =
      musicSongs.find((song) => song.status === 'deleted' && song.id % 2 === albumId % 2) ??
      musicSongs.find((song) => song.status === 'deleted')
    if (staleSong) result = [...result, toTrack(staleSong, result.length + 1)]
  }
  return result
}

// ---------- 数据集 ----------

export interface AlbumRecord extends Album {
  auditRecords: AuditRecord[]
  operationRecords: OperationRecord[]
}

/** 专辑-曲目关联（按专辑 ID 分组；handlers 直接增删改，前端经接口访问） */
export const albumSongs: Record<number, AlbumSong[]> = {}

export const albums: AlbumRecord[] = SEEDS.map((seed, index) => {
  const id = 5001 + index
  const status: AlbumStatus = DRAFT_IDS.has(id) ? 'draft' : 'published'
  const defects = DEFECTS[id] ?? []
  // 曲目：先派生再应用缺陷；noSongs 缺陷直接清空
  let tracks = applyDefects(id, deriveTracks(id, seed.name))
  if (defects.includes('noSongs')) tracks = []
  albumSongs[id] = tracks

  // 所属歌手：优先取曲目在歌曲库中的歌手并集；无曲目时伪随机指派 1-2 位
  const songArtistIds = new Set<number>()
  tracks.forEach((track) => {
    const song = musicSongs.find((song) => song.id === track.songId)
    song?.artistIds.forEach((artistId) => songArtistIds.add(artistId))
  })
  const artistIds =
    songArtistIds.size > 0
      ? [...songArtistIds]
      : [
          (MUSIC_ARTISTS[id % MUSIC_ARTISTS.length] ?? MUSIC_ARTISTS[0])?.id ?? 1,
          ...((id % 3 === 0 ? [MUSIC_ARTISTS[(id + 3) % MUSIC_ARTISTS.length]?.id ?? 1] : []) as number[]),
        ]
  const has = (defect: Defect): boolean => defects.includes(defect)
  const operator = index % 3 === 0 ? 'admin' : 'editor'
  return {
    id,
    name: seed.name,
    // 存量专辑默认带占位封面（mock 文件服务会返回占位 SVG）；noCover 缺陷为空串
    cover: has('noCover') ? '' : `/mock-files/album-${id}-cover.jpg`,
    artistIds,
    artistNames: artistIds
      .map((artistId) => MUSIC_ARTISTS.find((item) => item.id === artistId)?.name ?? '')
      .filter(Boolean),
    releaseDate: dayDateText(seed.releaseOffset),
    albumType: seed.albumType,
    versionType: seed.versionType,
    language: seed.language,
    company: has('noCompany') ? '' : seed.company,
    copyright: has('noCopyright') ? '' : seed.copyright,
    description: has('noDescription') ? '' : seed.description,
    status,
    // 展示状态与状态/完整性联动：草稿一律隐藏，已提交的部分隐藏用于演示
    visibility: status === 'published' && index % 4 !== 3 ? 'visible' : 'hidden',
    groupKey: seed.groupKey ?? seed.name,
    isMain: seed.isMain ?? true,
    trackCount: tracks.length,
    completenessStatus: 'complete',
    createTime: dateText(index + 50),
    updateTime: dateText(index),
    operator,
    auditRecords:
      status === 'published'
        ? [
            {
              id: id * 10 + 1,
              status: 'passed',
              checker: '完整性检查服务',
              comment: '完整性检查通过，已提交展示',
              time: dateText(index + 3),
            },
          ]
        : [],
    operationRecords: [
      { id: id * 100 + 1, operator, action: '创建', detail: `创建专辑「${seed.name}」`, time: dateText(index + 50) },
      ...(status === 'published'
        ? [
            {
              id: id * 100 + 2,
              operator,
              action: '提交展示',
              detail: `专辑「${seed.name}」提交展示（完整性检查通过）`,
              time: dateText(index + 3),
            },
          ]
        : []),
    ],
  }
})

// ---------- 歌手反向关联（写入歌手模块，保证跨模块校验可用） ----------

// 除 NO_REVERSE_LINK 外，为专辑的所属歌手补建"参与专辑"反向关系
albums.forEach((album) => {
  if (NO_REVERSE_LINK.has(album.id)) return
  album.artistIds.forEach((artistId) => {
    const list = artistAlbumRelations[artistId] ?? (artistAlbumRelations[artistId] = [])
    if (!list.some((relation) => relation.albumId === album.id)) {
      list.push({
        albumId: album.id,
        albumName: album.name,
        releaseDate: album.releaseDate,
        albumType: album.albumType,
        relation: album.versionType === '标准版' ? 'main' : 'guest',
      })
    }
  })
})

// 反向关系变化后，同步歌手模块的专辑计数（歌手列表展示用）
artistRecords.forEach((artist) => {
  artist.albumCount = artistAlbumRelations[artist.id]?.length ?? 0
})

// ---------- 完整性检查（handlers 与详情接口共用） ----------

/** 完整性检查：8 个检查项，关联异常 > 缺失必填项 > 完整 */
export function getCompleteness(record: AlbumRecord): CompletenessResult {
  const tracks = albumSongs[record.id] ?? []
  const items: CompletenessItem[] = []
  const add = (
    key: string,
    label: string,
    ok: boolean,
    passDetail: string,
    failDetail: string,
    failStatus: 'missing' | 'error' = 'missing',
  ): void => {
    items.push({ key, label, status: ok ? 'pass' : failStatus, detail: ok ? passDetail : failDetail })
  }

  add('cover', '封面', !!record.cover, '已上传', '缺失：请上传专辑封面')
  add('description', '简介', (record.description ?? '').length >= 10, '已填写', '缺失：简介不足 10 字')
  add('company', '唱片公司', !!record.company, '已填写', '缺失：请填写唱片公司')
  add('copyright', '版权信息', !!record.copyright, '已填写', '缺失：请填写版权信息')
  add('releaseDate', '发行日期', !!record.releaseDate, '已填写', '缺失：请选择发行日期')
  add('songs', '曲目', tracks.length > 0, `已关联 ${tracks.length} 首`, '缺失：未关联任何曲目')

  // 曲目序号连续性：应为 1..N 连续编号
  const orders = tracks.map((track) => track.orderNo).sort((a, b) => a - b)
  const continuous = orders.every((order, index) => order === index + 1)
  add('order', '曲目序号', continuous && tracks.length > 0, '从 1 连续编号', '序号存在重复或断档，请在曲目管理中调整后保存排序')

  // 关联有效性：引用的歌曲必须存在且未删除（删除/缺失 → 关联异常）
  const brokenTracks = tracks.filter((track) => {
    const song = musicSongs.find((song) => song.id === track.songId)
    return !song || song.status === 'deleted'
  })
  add(
    'relation',
    '关联歌曲',
    brokenTracks.length === 0,
    '引用歌曲均有效',
    `异常：${brokenTracks.length} 首曲目（${brokenTracks.map((track) => track.songName).join('、')}）已删除或不存在，请移除后重新关联`,
    'error',
  )

  const hasError = items.some((item) => item.status === 'error')
  const missingLabels = items.filter((item) => item.status === 'missing').map((item) => item.label)
  const status = hasError ? 'broken' : missingLabels.length > 0 ? 'missing' : 'complete'
  const summary =
    status === 'complete'
      ? '完整性检查通过，全部检查项均符合展示要求'
      : hasError
        ? `关联异常：${brokenTracks.length} 首曲目引用已删除或不存在的歌曲，请修正后重新检查`
        : `缺失必填项：${missingLabels.join('、')}，修正后才能提交展示`
  return { status, items, summary }
}

// ---------- 关联校验（handlers 与详情接口共用） ----------

/** 关联校验：歌手关联 / 歌曲关联 / 反向关联 / 封面 / 发行日期，输出处理建议 */
export function buildValidation(record: AlbumRecord): ValidationResult {
  const tracks = albumSongs[record.id] ?? []
  const items: ValidationItem[] = []

  // 1. 所属歌手存在且资料审核通过
  const missingArtists = record.artistIds.filter((id) => !artistRecords.find((item) => item.id === id))
  const unapprovedArtists = record.artistIds
    .map((id) => artistRecords.find((item) => item.id === id))
    .filter((item): item is (typeof artistRecords)[number] => !!item && item.auditStatus !== 'approved')
  if (missingArtists.length > 0) {
    items.push({
      key: 'artist',
      label: '所属歌手',
      status: 'error',
      message: `歌手 ID ${missingArtists.join('、')} 在歌手库中不存在`,
      suggestion: '请在编辑抽屉中重新选择所属歌手',
    })
  } else if (unapprovedArtists.length > 0) {
    items.push({
      key: 'artist',
      label: '所属歌手',
      status: 'warning',
      message: `所属歌手「${unapprovedArtists.map((item) => item.name).join('、')}」资料未审核通过`,
      suggestion: '建议先在歌手管理中完成资料审核，否则用户端无法展示歌手主页',
    })
  } else {
    items.push({
      key: 'artist',
      label: '所属歌手',
      status: 'pass',
      message: `全部 ${record.artistIds.length} 位所属歌手均有效且审核通过`,
      suggestion: '',
    })
  }

  // 2. 曲目引用有效性（已删除/不存在 → 错误；未上架 → 警告）
  const brokenTracks = tracks.filter((track) => {
    const song = musicSongs.find((song) => song.id === track.songId)
    return !song || song.status === 'deleted'
  })
  const offShelfTracks = tracks.filter((track) => {
    const song = musicSongs.find((song) => song.id === track.songId)
    return song && song.status !== 'deleted' && song.status !== 'online' && song.status !== 'approved'
  })
  if (brokenTracks.length > 0) {
    items.push({
      key: 'song',
      label: '曲目引用',
      status: 'error',
      message: `${brokenTracks.length} 首曲目（${brokenTracks.map((track) => track.songName).join('、')}）已删除或不存在`,
      suggestion: '在曲目管理中移除失效曲目并重新关联',
    })
  } else if (offShelfTracks.length > 0) {
    items.push({
      key: 'song',
      label: '曲目引用',
      status: 'warning',
      message: `${offShelfTracks.length} 首曲目（${offShelfTracks.map((track) => track.songName).join('、')}）未上架`,
      suggestion: '曲目展示时用户端不可播放，建议先在歌曲管理中上架',
    })
  } else {
    items.push({
      key: 'song',
      label: '曲目引用',
      status: 'pass',
      message: `全部 ${tracks.length} 首曲目引用有效`,
      suggestion: '',
    })
  }

  // 3. 歌手反向关联：歌手管理中应建立"参与专辑"关系，否则用户端歌手主页看不到本专辑
  const unlinkedArtists = record.artistIds.filter(
    (id) => !(artistAlbumRelations[id] ?? []).some((relation) => relation.albumId === record.id),
  )
  if (unlinkedArtists.length > 0) {
    const names = unlinkedArtists.map(
      (id) => artistRecords.find((item) => item.id === id)?.name ?? `歌手 ${id}`,
    )
    items.push({
      key: 'reverse',
      label: '歌手反向关联',
      status: 'warning',
      message: `歌手「${names.join('、')}」未建立本专辑的参与关系`,
      suggestion: '在歌手管理中为该歌手补建"关联专辑"，保证歌手主页可展示本专辑',
    })
  } else {
    items.push({
      key: 'reverse',
      label: '歌手反向关联',
      status: 'pass',
      message: '全部所属歌手均已建立本专辑的参与关系',
      suggestion: '',
    })
  }

  // 4. 封面可访问性
  items.push({
    key: 'cover',
    label: '封面',
    status: record.cover ? 'pass' : 'warning',
    message: record.cover ? '封面已上传' : '封面未上传，展示时将使用占位图',
    suggestion: record.cover ? '' : '在编辑抽屉中上传封面',
  })

  // 5. 发行日期合法性
  const today = new Date().toISOString().slice(0, 10)
  if (!record.releaseDate) {
    items.push({
      key: 'releaseDate',
      label: '发行日期',
      status: 'warning',
      message: '发行日期未填写',
      suggestion: '在编辑抽屉中选择发行日期',
    })
  } else if (record.releaseDate > today) {
    items.push({
      key: 'releaseDate',
      label: '发行日期',
      status: 'warning',
      message: `发行日期 ${record.releaseDate} 晚于今天（预售专辑请确认）`,
      suggestion: '如为预售专辑可忽略；否则请修正发行日期',
    })
  } else {
    items.push({
      key: 'releaseDate',
      label: '发行日期',
      status: 'pass',
      message: `发行日期 ${record.releaseDate}`,
      suggestion: '',
    })
  }

  const hasError = items.some((item) => item.status === 'error')
  const hasWarning = items.some((item) => item.status === 'warning')
  return {
    status: hasError ? 'error' : hasWarning ? 'warning' : 'pass',
    items,
    checkedAt: dateText(0),
  }
}
