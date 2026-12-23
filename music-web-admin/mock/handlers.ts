/** Mock 路由与处理逻辑：模拟真实后端的响应结构、鉴权与权限校验 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  addUserOpLog,
  allocUserId,
  appeals,
  banRecords,
  chunkMap,
  addConfigChange,
  configChanges,
  systemConfig,
  fileNames,
  mergedFiles,
  menus,
  platformUsers,
  roles,
  rolePermissions,
  systemTasks,
  tokens,
  userOpLogs,
  userTasks,
  users,
  type MockPlatformUser,
  type MockTaskRecord,
  type MockUser,
} from './store'
import { MUSIC_ARTISTS, musicSongs, type MusicSongRecord } from '../src/views/music/mock'
import type { CopyrightInfo, SongFile } from '../src/views/music/types'
import {
  ARTIST_ALBUMS,
  ARTIST_CATEGORIES,
  artistAlbumRelations,
  artistSongRelations,
  artists,
  type ArtistRecord,
} from '../src/views/artist/mock'
import type {
  ArtistAliasType,
  ArtistGender,
  SongRelationType,
  AlbumRelationType,
} from '../src/views/artist/types'
import {
  ALBUM_RELATION_META,
  ALIAS_TYPE_META,
  SONG_RELATION_META,
} from '../src/views/artist/constants'
import {
  albumSongs,
  albums,
  buildValidation,
  getCompleteness,
  type AlbumRecord,
} from '../src/views/album/mock'
import {
  buildStats,
  featureSchedules,
  getQuality,
  playlistSongs,
  playlists,
  reports,
  refreshFeatureStatus,
  refreshReportCount,
  validSongs,
  type PlaylistRecord,
} from '../src/views/playlist/mock'
import type { ReportRecord } from '../src/views/playlist/types'
import {
  addOperationLog,
  appeals as commentAppeals,
  buildDetection,
  buildQueueStats,
  commentUsers,
  comments,
  detectSensitive,
  operationRecords,
  punishRecords,
  refreshDetection,
  refreshReportCount as refreshCommentReportCount,
  reports as commentReports,
  sensitiveWords,
  type CommentRecord,
} from '../src/views/comment/mock'
import type {
  CommentStatus,
  ReportRecord as CommentReportRecord,
  SensitiveWord,
} from '../src/views/comment/types'
import type {
  FunnelSourcePage,
  FunnelUserGroup,
  PlayDistributionDimension,
  PlayGranularity,
} from '../src/views/analytics/types'
import { buildFunnelOverview } from '../src/views/analytics/funnel/mock'
import { buildPlayDistribution, buildPlayHeatmap, buildPlayTrend } from '../src/views/analytics/play/mock'
import { buildSegmentCompare, buildSegmentTrend, buildUserProfile } from '../src/views/analytics/user/mock'
import { buildRetentionCurve, buildRetentionMatrix, buildRetentionSummary } from '../src/views/analytics/retention/mock'
import { buildQualityIssues, buildQualityOverview, buildQualityTrend } from '../src/views/analytics/quality/mock'

// ===== 推荐管理模块（数据源：src/views/recommend/mock.ts） =====
// 注意：comment/mock.ts 也导出同名 operationRecords，此处必须用别名避免绑定冲突
import {
  addRecommendOperationLog,
  blackWhiteItems,
  buildVersion,
  coldStartConfig,
  experiments,
  nextIdOf,
  operationSlots,
  recommendResults,
  strategies,
  strategyVersions,
  operationRecords as recommendOperationRecords,
} from '../src/views/recommend/mock'
import { WEIGHT_FEATURE_DEFS, WEIGHT_TOTAL_LIMIT } from '../src/views/recommend/constants'
import type {
  ABExperimentGroupResult,
  EffectCompareRow,
  EffectMetricKey,
  EffectOverview,
  EffectTrendPoint,
  GrayReleaseResult,
  RecommendReason,
  RecommendResult,
  StrategyVersion,
  VersionDiff,
  WeightConfig,
} from '../src/views/recommend/types'

/** 权重校验：全部为 0（无有效特征）或总和超限时返回错误文案；null 表示通过 */
function weightError(weight: WeightConfig): string | null {
  const sum = weight.items.reduce((acc, item) => acc + item.weight, 0)
  if (weight.items.some((item) => item.weight < 0)) return '权重配置异常：特征权重不能为负数'
  if (weight.items.every((item) => item.weight === 0))
    return '权重配置异常：全部特征权重为 0，无有效排序特征'
  if (sum > WEIGHT_TOTAL_LIMIT)
    return `权重配置异常：权重总和 ${sum} 超过上限 ${WEIGHT_TOTAL_LIMIT}`
  return null
}

/** 生成推荐原因追踪（确定性：特征贡献按得分固定比例拆分，Σ ≈ finalScore） */
function buildRecommendReason(result: RecommendResult): RecommendReason {
  const score = result.score
  const contributions = [
    { key: 'relevance', label: '内容相关性', value: Number((score * 0.42).toFixed(2)) },
    { key: 'preference', label: '用户偏好', value: Number((score * 0.28).toFixed(2)) },
    { key: 'freshness', label: '新鲜度', value: Number((score * 0.12).toFixed(2)) },
    { key: 'popularity', label: '热度', value: Number((score * 0.18).toFixed(2)) },
  ]
  const mainFeatures: string[] = []
  if (result.source === 'slot') {
    mainFeatures.push(`运营位「${result.scene}」排期内人工配置`, '展示顺序靠前，跳过排序打分')
  } else if (result.source === 'cold-start') {
    mainFeatures.push(
      '用户兴趣画像不足，走冷启动探索流量',
      `随机探索比例内命中「${result.contentTitle}」`,
    )
  } else if (result.source === 'hot') {
    mainFeatures.push(
      '策略召回不足，热门榜 Top20 兜底',
      `「${result.contentTitle}」近 7 日播放量进入分类前 20`,
    )
  } else {
    mainFeatures.push(`近 7 日听过与「${result.contentTitle}」同分类歌曲 3 次`)
    mainFeatures.push(`关注的歌手有相关作品更新`)
    mainFeatures.push('内容相关性得分高于同场景均值 35%')
  }
  return {
    resultId: result.id,
    source: result.source,
    mainFeatures,
    contributions,
    finalScore: score,
  }
}

/** 效果总览：曝光/点击从曝光流水聚合，其余指标按确定性公式合成（mock 口径） */
function buildEffectOverview(results: RecommendResult[]): EffectOverview {
  const clicked = results.filter((item) => item.clicked).length
  const exposure = results.length * 2100
  const click = clicked * 2100
  const jitter = results.length % 7
  const items = [
    {
      key: 'exposure' as EffectMetricKey,
      label: '曝光量',
      value: exposure,
      unit: '次' as const,
      changeRatio: Number(((jitter - 3) * 1.7).toFixed(2)),
      caliber: '推荐内容进入用户可见区域的次数',
    },
    {
      key: 'click' as EffectMetricKey,
      label: '点击量',
      value: click,
      unit: '次' as const,
      changeRatio: Number(((jitter - 2) * 2.1).toFixed(2)),
      caliber: '曝光后用户点击的次数',
    },
    {
      key: 'playComplete' as EffectMetricKey,
      label: '播放完成率',
      value: Number((61.2 + jitter * 0.4).toFixed(1)),
      unit: '%' as const,
      changeRatio: Number(((jitter - 2) * 0.6).toFixed(2)),
      caliber: '完整播放次数 / 播放开始次数',
    },
    {
      key: 'favorite' as EffectMetricKey,
      label: '收藏率',
      value: Number((4.1 + jitter * 0.15).toFixed(2)),
      unit: '%' as const,
      changeRatio: Number(((jitter - 3) * 0.8).toFixed(2)),
      caliber: '收藏次数 / 曝光次数',
    },
    {
      key: 'negative' as EffectMetricKey,
      label: '负反馈率',
      value: Number((0.9 + jitter * 0.05).toFixed(2)),
      unit: '%' as const,
      changeRatio: Number(((2 - jitter) * 0.5).toFixed(2)),
      caliber: '负反馈（不感兴趣/举报）次数 / 曝光次数',
    },
  ]
  const pad = (n: number): string => String(n).padStart(2, '0')
  const now = new Date()
  return {
    updateTime: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:00`,
    items,
  }
}

/** 指标趋势（近 N 天，确定性波动合成） */
function buildEffectTrend(results: RecommendResult[], days: number): EffectTrendPoint[] {
  const overview = buildEffectOverview(results)
  const valueOf = (key: EffectMetricKey, index: number): number => {
    const base = overview.items.find((item) => item.key === key)!.value
    const wave = Math.sin(index * 1.3) * 0.12 + Math.cos(index * 0.7) * 0.06
    return Number((base * (1 + wave)).toFixed(key === 'exposure' || key === 'click' ? 0 : 2))
  }
  const points: EffectTrendPoint[] = []
  const today = new Date('2026-12-02T00:00:00')
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(today)
    day.setDate(day.getDate() - i)
    const pad = (n: number): string => String(n).padStart(2, '0')
    points.push({
      date: `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`,
      values: {
        exposure: valueOf('exposure', days - i),
        click: valueOf('click', days - i),
        playComplete: valueOf('playComplete', days - i),
        favorite: valueOf('favorite', days - i),
        negative: valueOf('negative', days - i),
      },
    })
  }
  return points
}

/** 策略间效果对比（按启用策略确定性合成，mock 口径） */
function buildEffectCompare(): EffectCompareRow[] {
  return strategies
    .filter((strategy) => strategy.status === 'enabled')
    .map((strategy) => {
      const seed = strategy.id * 13
      return {
        strategyId: strategy.id,
        strategyName: strategy.name,
        values: {
          exposure: 42000 + (seed % 9) * 3100,
          click: 3100 + (seed % 5) * 460,
          playComplete: Number((57 + (seed % 6) * 1.3).toFixed(1)),
          favorite: Number((3.4 + (seed % 4) * 0.35).toFixed(2)),
          negative: Number((0.6 + (seed % 3) * 0.12).toFixed(2)),
        },
      }
    })
}

/** 实验结束后的结果计算（确定性合成：实验组小幅波动，uplift 相对对照组） */
function buildExperimentResults(
  experiment: (typeof experiments)[number],
): ABExperimentGroupResult[] {
  const exposureBase = 48000 + experiment.id * 120
  return experiment.groups
    .map((group, index) => {
      const seed = experiment.id * 7 + index * 3
      const ctr = Number((7.6 + (seed % 9) * 0.21).toFixed(2))
      const playCompleteRate = Number((58 + (seed % 7) * 0.9).toFixed(1))
      const favoriteRate = Number((3.8 + (seed % 5) * 0.24).toFixed(2))
      return {
        groupName: group.name,
        groupType: group.type,
        exposure: exposureBase + index * 260,
        ctr,
        playCompleteRate,
        favoriteRate,
        uplift: null,
      }
    })
    .map((item, _index, all) => {
      const control = all.find((row) => row.groupType === 'control')!
      const metricOf = (row: ABExperimentGroupResult): number =>
        row.ctr + row.playCompleteRate / 10 + row.favoriteRate
      if (item.groupType === 'control') return item
      const lift = ((metricOf(item) - metricOf(control)) / metricOf(control)) * 100
      return { ...item, uplift: Number(lift.toFixed(1)) }
    })
}

/** 版本对比：优先级 / 混合比例 / 参数（并集键）/ 各特征权重 逐字段差异 */
function buildVersionDiff(from: StrategyVersion, to: StrategyVersion): VersionDiff[] {
  const diffs: VersionDiff[] = []
  const push = (field: string, label: string, fromValue: unknown, toValue: unknown): void => {
    const left = String(fromValue ?? '（无）')
    const right = String(toValue ?? '（无）')
    diffs.push({ field, label, fromValue: left, toValue: right, changed: left !== right })
  }
  push('priority', '优先级', from.snapshot.priority, to.snapshot.priority)
  push('mixRatio', '混合比例(%)', from.snapshot.mixRatio, to.snapshot.mixRatio)
  const paramKeys = [
    ...new Set([...Object.keys(from.snapshot.params), ...Object.keys(to.snapshot.params)]),
  ]
  paramKeys.forEach((key) =>
    push(`params.${key}`, `参数 ${key}`, from.snapshot.params[key], to.snapshot.params[key]),
  )
  const weightKeys = [
    ...new Set(
      [...from.snapshot.weight.items, ...to.snapshot.weight.items].map((item) => item.key),
    ),
  ]
  weightKeys.forEach((key) => {
    const label = WEIGHT_FEATURE_DEFS.find((def) => def.key === key)?.label ?? key
    push(
      `weight.${key}`,
      `权重 ${label}`,
      from.snapshot.weight.items.find((item) => item.key === key)?.weight,
      to.snapshot.weight.items.find((item) => item.key === key)?.weight,
    )
  })
  return diffs
}

import {
  buildDeptTree,
  buildMenuTree,
  findRole,
  findUser,
  menusForRoles,
  toVoRole,
  toVoUser,
} from './data'

// ---------- 响应工具 ----------
function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

function ok(res: ServerResponse, data: unknown = null): void {
  send(res, 200, { code: 200, message: 'ok', data })
}

function bizFail(res: ServerResponse, code: number, message: string): void {
  send(res, 200, { code, message, data: null })
}

function httpFail(res: ServerResponse, status: number, message: string): void {
  send(res, status, { code: status, message, data: null })
}

// ---------- 请求工具 ----------
interface Ctx {
  req: IncomingMessage
  res: ServerResponse
  /** 正则匹配出的路径参数（pattern 中的捕获组） */
  params: string[]
  query: URLSearchParams
  body: Record<string, unknown>
}

type Handler = (ctx: Ctx) => void | Promise<void>

interface MockRoute {
  method: string
  pattern: RegExp
  handler: Handler
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** 从 multipart 请求体中提取文本字段的值（分片上传的 hash/index/total/fileName 都是小文本段） */
function extractMultipartFields(raw: string): Record<string, string> {
  const fields: Record<string, string> = {}
  const re = /name="([^"]+)"\r?\n\r?\n([\s\S]*?)\r?\n--/g
  let match: RegExpExecArray | null
  while ((match = re.exec(raw)) !== null) {
    fields[match[1] ?? ''] = match[2] ?? ''
  }
  return fields
}

// ---------- 鉴权 ----------
function requireAuth(ctx: Ctx): MockUser | null {
  const header = ctx.req.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const username = tokens.get(token)
  if (!username) {
    httpFail(ctx.res, 401, '登录状态已过期，请重新登录')
    return null
  }
  return users.find((user) => user.username === username) ?? null
}

function permissionsOf(user: MockUser): string[] {
  const result: string[] = []
  user.roleCodes.forEach((code) => result.push(...(rolePermissions[code] ?? [])))
  return [...new Set(result)]
}

function hasPermission(user: MockUser, permission: string): boolean {
  return permissionsOf(user).some((item) => item === '*' || item === permission)
}

/**
 * 数据范围：任一角色为"全部数据"即全部；否则取最宽松的限定范围
 * （1 全部 < 2 本部门及以下 < 3 本部门 < 4 仅本人 < 5 指定范围，数值越小越宽松）
 */
function dataScopeOf(user: MockUser): number {
  const scopes = user.roleCodes.map(
    (code) => roles.find((role) => role.code === code)?.dataScope ?? 4,
  )
  if (scopes.includes(1)) return 1
  return scopes.length > 0 ? Math.min(...scopes) : 4
}

/**
 * 任务中心出参：processing 状态按已耗时计算进度（约 4 秒完成），
 * 到点后在读取时翻转为成功并补齐文件地址与完成时间（模拟异步任务的终态落库）
 */
function toVoTask(record: MockTaskRecord) {
  if (record.status === 'processing' && record.processingSince) {
    const progress = Math.min(100, Math.floor(((Date.now() - record.processingSince) / 4000) * 100))
    if (progress >= 100) {
      record.status = 'success'
      record.processingSince = undefined
      record.finishedAt = nowStamp()
      record.fileUrl = record.fileUrl ?? `/mock-files/task-${record.taskId}.csv`
    }
    return { ...record, progress }
  }
  return { ...record, progress: record.status === 'success' ? 100 : 0 }
}

/** 日志动作 -> 业务模块（与前端 AUDIT_MODULE_OPTIONS 的筛选项保持一致） */
function auditModuleOf(action: string): string {
  if (action.includes('角色') || action.includes('菜单') || action.includes('配置')) return '系统管理'
  if (action.includes('封禁') || action.includes('解禁') || action.includes('解封') || action.includes('用户')) return '用户管理'
  if (action.includes('导出') || action.includes('报表')) return '报表导出'
  if (action.includes('歌') || action.includes('专辑') || action.includes('审核')) return '音乐管理'
  if (action.includes('推荐')) return '推荐管理'
  return '其他'
}

// ---------- 分页 / 排序 ----------
function paginate<T>(list: T[], pageNum: number, pageSize: number): { list: T[]; total: number } {
  const start = (pageNum - 1) * pageSize
  return { list: list.slice(start, start + pageSize), total: list.length }
}

function applySort<T>(list: T[], sortField?: string | null, sortOrder?: string | null): T[] {
  if (!sortField) return list
  const dir = sortOrder === 'ASC' ? 1 : -1
  return [...list].sort((a, b) => {
    const left = (a as Record<string, unknown>)[sortField]
    const right = (b as Record<string, unknown>)[sortField]
    if (typeof left === 'number' && typeof right === 'number') return (left - right) * dir
    return String(left ?? '').localeCompare(String(right ?? '')) * dir
  })
}

function nextId(list: Array<{ id: number }>): number {
  return Math.max(0, ...list.map((item) => item.id)) + 1
}

// ---------- 数据总览：Mock 工具 ----------

/** 数据范围权限：任一角色非"全部数据"（dataScope !== 1）即视为部分数据视图 */
function isPartialData(user: MockUser): boolean {
  return user.roleCodes.some((code) => {
    const role = roles.find((item) => item.code === code)
    return role ? role.dataScope !== 1 : false
  })
}

/** 当前时间戳字符串（YYYY-MM-DD HH:mm:ss） */
function nowStamp(): string {
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(
    now.getMinutes(),
  )}:${pad(now.getSeconds())}`
}

/** 以附件形式返回文本内容（推荐模块的 CSV 导出走这里，request.download 收 Blob） */
function sendAttachment(res: ServerResponse, fileName: string, content: string): void {
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader(
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  )
  res.end(`\uFEFF${content}`)
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function nowText(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function yesterdayText(): string {
  const d = new Date(Date.now() - 86400_000)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} 06:00`
}

/** 平稳的伪随机波动：围绕 1 上下浮动，输入相同则输出相同（保证刷新后数据稳定） */
function wave(index: number, salt: number): number {
  return Math.sin(index * 7.3 + salt * 1.7) * 0.25 + 1
}

/** 近 7 天 sparkline 数据 */
function sparkOf(base: number): number[] {
  return Array.from({ length: 7 }, (_, i) => Math.round(base * wave(i, 7)))
}

interface ResolvedRange {
  range: 'today' | 'last7d' | 'last30d' | 'custom'
  start: Date
  end: Date
  spanDays: number
}

/** 解析时间范围参数：与前端 src/views/dashboard/constants.ts 的规则保持一致 */
function resolveRangeQuery(query: URLSearchParams): ResolvedRange {
  const range = (query.get('range') ?? 'last7d') as ResolvedRange['range']
  const end = new Date()
  const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  if (range === 'today') {
    return { range, start: dayOf(end), end: dayOf(end), spanDays: 1 }
  }
  if (range === 'last7d' || range === 'last30d') {
    const spanDays = range === 'last7d' ? 7 : 30
    return {
      range,
      start: new Date(dayOf(end).getTime() - (spanDays - 1) * 86400_000),
      end: dayOf(end),
      spanDays,
    }
  }
  // 自定义区间：非法或缺失时回退近 7 天，跨度最大 90 天
  const startRaw = query.get('startDate')
  const endRaw = query.get('endDate')
  if (!startRaw || !endRaw) {
    return {
      range: 'custom',
      start: new Date(dayOf(end).getTime() - 6 * 86400_000),
      end: dayOf(end),
      spanDays: 7,
    }
  }
  const start = dayOf(new Date(startRaw))
  let endCustom = dayOf(new Date(endRaw))
  if (Number.isNaN(start.getTime()) || Number.isNaN(endCustom.getTime())) {
    return {
      range: 'custom',
      start: new Date(dayOf(end).getTime() - 6 * 86400_000),
      end: dayOf(end),
      spanDays: 7,
    }
  }
  let spanDays = Math.round((endCustom.getTime() - start.getTime()) / 86400_000) + 1
  if (spanDays > 90) {
    endCustom = new Date(start.getTime() + 89 * 86400_000)
    spanDays = 90
  }
  return { range: 'custom', start, end: endCustom, spanDays: Math.max(1, spanDays) }
}

/** 时间范围 -> 趋势粒度：今日→小时，≤30 天→日，>30 天→周（与前端 resolveGranularity 一致） */
function granularityOf(range: ResolvedRange['range'], spanDays: number): 'hour' | 'day' | 'week' {
  if (range === 'today') return 'hour'
  return spanDays > 30 ? 'week' : 'day'
}

// ---------- 用户管理：Mock 工具 ----------

/** 封禁原因字典（与前端 views/user/constants.ts 的 BAN_REASONS 保持一致） */
const BAN_REASON_LABELS: Record<string, string> = {
  play_fraud: '恶意刷播放',
  illegal_comment: '发布违规评论',
  abnormal_register: '异常注册',
  other: '其他',
}

/** 手机号脱敏：138****1234（后端职责，前端拿不到明文，除非单独申请并审计） */
function maskMobile(mobile: string): string {
  return `${mobile.slice(0, 3)}****${mobile.slice(-4)}`
}

/** 距今天数（按自然日向下取整） */
function daysAgo(dateText: string): number {
  return Math.floor((Date.now() - new Date(dateText.replace(' ', 'T')).getTime()) / 86400_000)
}

/** 以"今天"为基准偏移 N 天的时间文本 */
function dayOffsetText(days: number, hour = 10, minute = 30): string {
  const d = new Date(Date.now() + days * 86400_000)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(hour)}:${pad2(minute)}:00`
}

/** 封禁到期自动解封：读取路径上懒触发（真实后端为定时任务，此处保证演示自洽） */
function autoUnbanIfNeeded(userId: number): void {
  const target = platformUsers.find((item) => item.id === userId)
  if (!target || target.status !== 3 || !target.banEndTime) return
  if (target.banEndTime > nowText()) return
  target.status = 1
  target.banEndTime = null
  target.banReasonCode = null
  const record = banRecords.find((item) => item.userId === userId && item.status === 'active')
  if (record) {
    record.status = 'expired'
    record.unbannedBy = '系统自动解封'
    record.unbannedTime = record.endTime
  }
  addUserOpLog({
    userId,
    operator: '系统',
    action: '自动解封',
    detail: `封禁到期，系统自动解封用户 ${userId}`,
    reason: '封禁到期',
    result: '成功',
  })
}

/** 分群归属（规则与前端 views/user/constants.ts 的 SEGMENTS 一致） */
function computeSegments(target: MockPlatformUser): string[] {
  const segments: string[] = []
  const regDays = daysAgo(target.registerTime)
  const loginDays = daysAgo(target.lastLoginTime)
  if (regDays <= 7) segments.push('new_user')
  if (regDays > 30) segments.push('old_user')
  if (target.status !== 4) {
    if (loginDays <= 3) segments.push('high_active')
    else if (loginDays <= 30) segments.push('normal_active')
    else if (loginDays <= 90) segments.push('silent')
    else segments.push('lost')
  }
  segments.push(...target.features)
  return segments
}

/** 数据范围过滤：非全量范围角色仅可见 north 区（模拟部门/区域数据范围） */
function visibleToOperator(target: MockPlatformUser, operator: MockUser): boolean {
  return isPartialData(operator) ? target.region === 'north' : true
}

/** 列表/详情行的统一出参（脱敏 + 分群 + 到期自动解封） */
function toVoUserItem(target: MockPlatformUser) {
  autoUnbanIfNeeded(target.id)
  return {
    id: target.id,
    nickname: target.nickname,
    mobile: maskMobile(target.mobile),
    status: target.status,
    registerTime: target.registerTime,
    lastLoginTime: target.lastLoginTime,
    tags: target.tags,
    segments: computeSegments(target),
    risks: target.risks,
    banEndTime: target.status === 3 ? target.banEndTime : null,
  }
}

// ---------- 音乐管理：Mock 工具 ----------

interface MusicTaskEntry {
  createdAt: number
  successCount: number
  failCount: number
  failures: Array<{ id: number; name: string; reason: string }>
  importResult: {
    total: number
    successCount: number
    failCount: number
    errors: Array<{ row: number; name: string; message: string }>
  } | null
  fileUrl: string | null
}

/** 音乐异步任务（批量上下架 / 批量导入）：taskId -> 任务态 */
const musicTasks = new Map<string, MusicTaskEntry>()

let musicOpSeq = 9000

/** 追加歌曲操作记录 */
function musicOp(
  record: (typeof musicSongs)[number],
  operator: string,
  action: string,
  detail: string,
): void {
  record.operationRecords.unshift({ id: musicOpSeq++, operator, action, detail, time: nowText() })
}

/** 歌曲列表/详情出参：审核与操作记录走独立接口，不在列表返回 */
function toVoSong(record: (typeof musicSongs)[number]) {
  const { auditRecords: _auditRecords, operationRecords: _operationRecords, ...rest } = record
  return rest
}

/** 导出任务内存状态：taskId -> 创建信息（进度按已耗时计算，模拟异步执行） */
const exportTasks = new Map<string, { createdAt: number; operator: string }>()

/** 导出审计日志：真实后端持久化到审计表，Mock 仅存内存用于演示 */
const exportAuditLogs: Array<{
  operator: string
  time: string
  action: string
  params: Record<string, unknown>
  result: string
}> = []

// ---------- 歌手管理：Mock 工具 ----------

interface ArtistTaskEntry {
  createdAt: number
  successCount: number
  failCount: number
  failures: Array<{ id: number; name: string; reason: string }>
  importResult: {
    total: number
    successCount: number
    failCount: number
    errors: Array<{ row: number; name: string; message: string }>
  } | null
  fileUrl: string | null
  /**
   * 落库回调：任务首次轮询到完成态时执行（模拟异步任务在后台真正完成时写入数据，
   * 完成前歌手列表不受影响）；执行后立即清空，保证只落库一次
   */
  commit?: () => void
}

/** 歌手异步任务（批量标签 / 批量导入）：taskId -> 任务态 */
const artistTasks = new Map<string, ArtistTaskEntry>()

let artistOpSeq = 90000

/** 追加歌手操作记录 */
function artistOp(record: ArtistRecord, operator: string, action: string, detail: string): void {
  record.operationRecords.unshift({ id: artistOpSeq++, operator, action, detail, time: nowText() })
}

/** 歌手列表/详情出参：别名、审核与操作记录不在列表返回（详情含别名，记录走独立接口） */
function toVoArtist(record: ArtistRecord) {
  const {
    auditRecords: _auditRecords,
    operationRecords: _operationRecords,
    aliases: _aliases,
    ...rest
  } = record
  return rest
}

/** 重算歌手的歌曲 / 专辑计数（保证计数与关联明细一致） */
function refreshArtistCounts(record: ArtistRecord): void {
  record.songCount = artistSongRelations[record.id]?.length ?? 0
  record.albumCount = artistAlbumRelations[record.id]?.length ?? 0
}

/** 全局主唱数量：某首歌曲当前的"主唱"关联数（跨所有歌手统计，保证每首歌至少一个主唱） */
function leadCountOf(songId: number): number {
  let count = 0
  for (const list of Object.values(artistSongRelations)) {
    count += (list ?? []).filter(
      (item) => item.songId === songId && item.relation === 'lead',
    ).length
  }
  return count
}

/** 同步歌手的分类名冗余字段（分类改名 / 歌手改分类后调用） */
function syncArtistCategoryNames(record: ArtistRecord): void {
  record.categoryNames = record.categoryIds
    .map((categoryId) => ARTIST_CATEGORIES.find((item) => item.id === categoryId)?.name ?? '')
    .filter(Boolean)
}

/** 分类的歌手引用数（删除 / 禁用时的"影响范围"提示） */
function categoryUsageCount(categoryId: number): number {
  return artists.filter((item) => item.categoryIds.includes(categoryId)).length
}

/** 分配新的别名 ID（别名弹窗允许新增行，ID 由服务端统一分配） */
function nextAliasId(): number {
  let max = 0
  artists.forEach((item) =>
    item.aliases.forEach((alias) => {
      max = Math.max(max, alias.id)
    }),
  )
  return max + 1
}

// ---------- 专辑管理：Mock 工具 ----------

interface AlbumTaskEntry {
  createdAt: number
  successCount: number
  failCount: number
  failures: Array<{ id: number; name: string; reason: string }>
  importResult: {
    total: number
    successCount: number
    failCount: number
    errors: Array<{ row: number; name: string; message: string }>
  } | null
  checkResults: Array<{
    albumId: number
    albumName: string
    completenessStatus: string
    issues: string[]
  }> | null
  fileUrl: string | null
  /** 落库回调：任务首次轮询到完成态时执行，执行后清空（模拟异步后台完成时写入） */
  commit?: () => void
}

/** 专辑异步任务（批量展示 / 隐藏 / 校验 / 导入）：taskId -> 任务态 */
const albumTasks = new Map<string, AlbumTaskEntry>()

let albumOpSeq = 190000

/** 追加专辑操作记录 */
function albumOp(record: AlbumRecord, operator: string, action: string, detail: string): void {
  record.operationRecords.unshift({ id: albumOpSeq++, operator, action, detail, time: nowText() })
}

/** 专辑列表/详情出参：曲目与记录不在列表返回；曲目数与完整性状态实时计算 */
function toVoAlbum(record: AlbumRecord) {
  const { auditRecords: _auditRecords, operationRecords: _operationRecords, ...rest } = record
  return {
    ...rest,
    trackCount: (albumSongs[record.id] ?? []).length,
    completenessStatus: getCompleteness(record).status,
  }
}

/** 单张专辑的展示拦截原因；null 表示可展示（展示流转规则见 views/album/constants.ts） */
function showBlockReason(record: AlbumRecord): string | null {
  if (record.status !== 'published') return '草稿状态不可展示，请先在编辑中"提交展示"'
  const completeness = getCompleteness(record)
  if (completeness.status !== 'complete') {
    const reasonText =
      completeness.status === 'broken'
        ? '关联异常'
        : `缺失：${completeness.items
            .filter((item) => item.status === 'missing')
            .map((item) => item.label)
            .join('、')}`
    return `完整性检查不通过，禁止展示（${reasonText}）`
  }
  return null
}

/** 生成一条"提交展示"的检查记录 */
function albumAuditRecord(
  status: 'passed' | 'blocked',
  comment: string,
): { id: number; status: 'passed' | 'blocked'; checker: string; comment: string; time: string } {
  return { id: albumOpSeq++, status, checker: '完整性检查服务', comment, time: nowText() }
}

// ---------- 歌单管理：Mock 工具 ----------

interface PlaylistTaskEntry {
  createdAt: number
  successCount: number
  failCount: number
  failures: Array<{ id: number; name: string; reason: string }>
  fileUrl: string | null
  /** 落库回调：任务首次轮询到完成态时执行，执行后清空（模拟异步后台完成时写入） */
  commit?: () => void
}

/** 歌单异步任务（批量审核 / 批量下架）：taskId -> 任务态 */
const playlistTasks = new Map<string, PlaylistTaskEntry>()

let playlistOpSeq = 290000

/** 追加歌单操作记录 */
function playlistOp(
  record: PlaylistRecord,
  operator: string,
  action: string,
  detail: string,
): void {
  record.operationRecords.unshift({
    id: playlistOpSeq++,
    operator,
    action,
    detail,
    time: nowText(),
  })
}

/** 歌单列表/详情出参：审核与操作记录不在列表返回；计数类字段实时计算保证自洽 */
function toVoPlaylist(record: PlaylistRecord) {
  const { auditRecords: _auditRecords, operationRecords: _operationRecords, ...rest } = record
  return {
    ...rest,
    songCount: (playlistSongs[record.id] ?? []).length,
    reportCount: reports.filter(
      (item) => item.playlistId === record.id && item.status === 'pending',
    ).length,
    featureStatus: featureSchedules.some((item) => item.playlistId === record.id)
      ? ('featured' as const)
      : ('none' as const),
    qualityStatus: getQuality(record).status,
  }
}

/** 审核通过前置校验：仅待审核 + 质量检查无"错误"（规则见 views/playlist/constants.ts） */
function auditApproveBlockReason(record: PlaylistRecord): string | null {
  if (record.auditStatus !== 'pending') return '仅"待审核"状态的歌单可以审核'
  const quality = getQuality(record)
  if (quality.status === 'error') return `质量检查存在错误，禁止审核通过：${quality.summary}`
  return null
}

/** 排期时间冲突检测：同推荐位、启用中、时间区间重叠（excludeScheduleId 用于编辑场景） */
function scheduleConflict(
  position: string,
  startTime: string,
  endTime: string,
  excludeScheduleId?: number,
): (typeof featureSchedules)[number] | undefined {
  return featureSchedules.find(
    (item) =>
      item.id !== excludeScheduleId &&
      item.enabled &&
      item.position === position &&
      item.startTime <= endTime &&
      item.endTime >= startTime,
  )
}

// ---------- 评论管理：Mock 工具 ----------

interface CommentTaskEntry {
  createdAt: number
  successCount: number
  failCount: number
  failures: Array<{ id: number; name: string; reason: string }>
  fileUrl: string | null
  /** 落库回调：任务首次轮询到完成态时执行，执行后清空（模拟异步后台完成时写入） */
  commit?: () => void
}

/** 评论异步任务（批量隐藏 / 批量删除）：taskId -> 任务态 */
const commentTasks = new Map<string, CommentTaskEntry>()

/** 评论列表/详情出参：记录不在列表返回；计数类字段实时计算保证自洽 */
function toVoComment(record: CommentRecord) {
  const { auditRecords: _auditRecords, ...rest } = record
  return {
    ...rest,
    reportCount: commentReports.filter(
      (item) => item.commentId === record.id && item.status === 'pending',
    ).length,
    sensitiveHitCount: detectSensitive(record.content, sensitiveWords).length,
  }
}

/** 处置前置校验：状态机规则见 views/comment/constants.ts（hide/restore/delete） */
function handleBlockReason(record: CommentRecord, action: string): string | null {
  if (action === 'hide') {
    return record.commentStatus === 'normal'
      ? null
      : record.commentStatus === 'hidden'
        ? '已是隐藏状态，无需重复操作'
        : '已删除的评论不可操作'
  }
  if (action === 'restore') {
    return record.commentStatus === 'hidden'
      ? null
      : record.commentStatus === 'deleted'
        ? '已删除的评论不可直接恢复，请通过申诉复核处理'
        : '仅"已隐藏"的评论可恢复'
  }
  // delete：正常 / 隐藏 / 待审核可删除
  return record.commentStatus === 'deleted' ? '已删除的评论无需重复操作' : null
}

/** 执行处置并留痕（单个 / 批量 / 举报联动共用） */
function applyCommentAction(
  record: CommentRecord,
  action: 'hide' | 'delete' | 'restore',
  reason: string,
  operatorName: string,
  actionLabel: string,
): void {
  const beforeStatus: CommentStatus = record.commentStatus
  if (action === 'hide') record.commentStatus = 'hidden'
  else if (action === 'delete') record.commentStatus = 'deleted'
  else record.commentStatus = 'normal'
  record.auditStatus = 'handled'
  record.handler = operatorName
  record.handleTime = nowText()
  record.updateTime = nowText()
  const statusLabel: Record<CommentStatus, string> = {
    normal: '正常',
    hidden: '已隐藏',
    deleted: '已删除',
  }
  addOperationLog(
    record.id,
    operatorName,
    actionLabel,
    `${actionLabel}评论 #${record.id}（${record.songName} ${record.floor} 楼）：${statusLabel[beforeStatus]} → ${statusLabel[record.commentStatus]}`,
    reason,
    beforeStatus,
    record.commentStatus,
  )
}

// ---------- 路由表 ----------
// ===== 系统管理：系统配置（契约见 src/api/modules/system/config.ts） =====
/** 配置项元信息：键/名称/类型/备注（默认值在 store.ts 的 systemConfig） */
const CONFIG_DEFS: Array<{
  key: string
  label: string
  type: 'text' | 'number' | 'switch' | 'textarea'
  remark?: string
}> = [
  { key: 'site.name', label: '平台名称', type: 'text' },
  { key: 'site.title', label: '后台标题', type: 'text' },
  { key: 'site.description', label: '平台描述', type: 'textarea' },
  { key: 'upload.maxSize', label: '上传大小上限', type: 'number', remark: 'MB' },
  { key: 'upload.chunkThreshold', label: '分片上传阈值', type: 'number', remark: 'MB，超过后走分片上传' },
  { key: 'upload.allowTypes', label: '允许的文件类型', type: 'text', remark: '逗号分隔扩展名' },
  { key: 'maintain.enabled', label: '维护模式', type: 'switch', remark: '开启后用户端展示维护公告' },
  { key: 'maintain.notice', label: '维护公告', type: 'textarea' },
  { key: 'security.tokenExpireHours', label: '会话有效期', type: 'number', remark: '小时' },
  { key: 'security.maxLoginFails', label: '登录失败锁定阈值', type: 'number', remark: '连续失败次数' },
  { key: 'security.lockMinutes', label: '账号锁定时长', type: 'number', remark: '分钟' },
]

/** 配置分组（页签顺序即展示顺序） */
const CONFIG_GROUP_KEYS: Array<{ key: string; label: string; keys: string[] }> = [
  {
    key: 'base',
    label: '基础设置',
    keys: ['site.name', 'site.title', 'site.description'],
  },
  {
    key: 'upload',
    label: '上传设置',
    keys: ['upload.maxSize', 'upload.chunkThreshold', 'upload.allowTypes'],
  },
  {
    key: 'maintain',
    label: '维护设置',
    keys: ['maintain.enabled', 'maintain.notice'],
  },
  {
    key: 'security',
    label: '登录安全',
    keys: ['security.tokenExpireHours', 'security.maxLoginFails', 'security.lockMinutes'],
  },
]

/** 校验单个配置值：按类型校验格式，返回错误文案或 null */
function validateConfigValue(def: (typeof CONFIG_DEFS)[number], value: string): string | null {
  if (def.type === 'number' && !/^\d+(\.\d+)?$/.test(value)) return `${def.label} 必须为非负数字`
  if (def.type === 'switch' && !['0', '1'].includes(value)) return `${def.label} 取值仅允许 0/1`
  if ((def.type === 'text' || def.type === 'textarea') && value.trim() === '') {
    return `${def.label} 不能为空`
  }
  return null
}

const routes: MockRoute[] = [
  // ===== 认证 =====
  {
    method: 'POST',
    pattern: /^\/auth\/login$/,
    handler: (ctx) => {
      const username = String(ctx.body.username ?? '')
      const password = String(ctx.body.password ?? '')
      const user = users.find((item) => item.username === username)
      if (!user || user.password !== password) {
        bizFail(ctx.res, 401, '用户名或密码错误')
        return
      }
      if (user.status === 0) {
        bizFail(ctx.res, 403, '账号已被禁用，请联系管理员')
        return
      }
      const token = `mock-${user.username}-${Math.random().toString(36).slice(2, 10)}`
      tokens.set(token, user.username)
      ok(ctx.res, { token, expiresIn: 24 * 3600 })
    },
  },
  {
    method: 'POST',
    pattern: /^\/auth\/logout$/,
    handler: (ctx) => {
      const header = ctx.req.headers.authorization ?? ''
      const token = header.startsWith('Bearer ') ? header.slice(7) : ''
      tokens.delete(token)
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/auth\/user-info$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      ok(ctx.res, {
        user: toVoUser(user),
        permissions: permissionsOf(user),
        roles: user.roleCodes,
        // 数据范围：多角色取最宽松（任一全部即全部）；前端仅用于展示提示，过滤由后端完成
        dataScope: dataScopeOf(user),
      })
    },
  },
  {
    method: 'GET',
    pattern: /^\/auth\/menus$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      ok(ctx.res, menusForRoles(user.roleCodes))
    },
  },
  {
    method: 'POST',
    pattern: /^\/auth\/password$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const oldPassword = String(ctx.body.oldPassword ?? '')
      const newPassword = String(ctx.body.newPassword ?? '')
      if (user.password !== oldPassword) {
        bizFail(ctx.res, 400, '原密码不正确')
        return
      }
      if (newPassword.length < 6) {
        bizFail(ctx.res, 400, '新密码长度不能少于 6 位')
        return
      }
      user.password = newPassword
      ok(ctx.res)
    },
  },

  // ===== 数据总览（契约见 src/api/modules/dashboard.ts） =====
  {
    method: 'GET',
    pattern: /^\/dashboard\/global-stats$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      ok(ctx.res, {
        dataUpdateTime: new Date().toISOString(),
        alarmCount: 3,
      })
    },
  },
  {
    method: 'GET',
    pattern: /^\/dashboard\/summary$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const { spanDays } = resolveRangeQuery(ctx.query)
      // 数据范围权限：非"全部数据"范围的角色仅统计可见数据，前端标注"部分数据视图"
      const partialData = isPartialData(user)
      const activeBase = partialData ? 1180 : 5236
      // "今日新增用户"直接按用户表统计，保证下钻后列表条数与卡片数字一致
      const today = new Date()
      const pad = (value: number) => String(value).padStart(2, '0')
      const todayPrefix = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
      const newUsersToday = users.filter((item) => item.createTime.startsWith(todayPrefix)).length
      ok(ctx.res, {
        partialData,
        updateTime: nowText(),
        metrics: [
          {
            key: 'user-total',
            value: partialData ? 3128 : 128460,
            subValue: null,
            subLabel: null,
            changeRatio: null,
            changeLabel: null,
            spark: sparkOf(420),
            freshness: 'hourly',
            updateTime: nowText(),
          },
          {
            key: 'new-users-today',
            value: newUsersToday,
            subValue: null,
            subLabel: null,
            changeRatio: 0.124,
            changeLabel: '较昨日',
            spark: sparkOf(146),
            freshness: 'hourly',
            updateTime: nowText(),
          },
          {
            key: 'active-users',
            value: Math.round(activeBase * (0.8 + Math.min(spanDays, 30) * 0.02)),
            subValue: null,
            subLabel: null,
            changeRatio: null,
            changeLabel: null,
            spark: sparkOf(activeBase),
            freshness: 't1',
            updateTime: yesterdayText(),
          },
          {
            key: 'song-total',
            value: 36520,
            subValue: 31208,
            subLabel: '已上架',
            changeRatio: null,
            changeLabel: null,
            spark: sparkOf(352),
            freshness: 'realtime',
            updateTime: nowText(),
          },
          {
            key: 'play-total',
            value: 182456090,
            subValue: null,
            subLabel: null,
            changeRatio: null,
            changeLabel: null,
            spark: sparkOf(782),
            freshness: 'hourly',
            updateTime: nowText(),
          },
          {
            // 与告警"今日播放量较近 7 日均值下降超 30%"保持口径一致（-35%）
            key: 'play-today',
            value: 128430,
            subValue: null,
            subLabel: null,
            changeRatio: -0.35,
            changeLabel: '较昨日',
            spark: sparkOf(782),
            freshness: 'realtime',
            updateTime: nowText(),
          },
        ],
      })
    },
  },
  {
    method: 'GET',
    pattern: /^\/dashboard\/trend$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      const { range, start, spanDays } = resolveRangeQuery(ctx.query)
      const granularity = granularityOf(range, spanDays)
      const points: Array<{
        label: string
        newUsers: number
        activeUsers: number
        playCount: number
      }> = []
      if (granularity === 'hour') {
        for (let h = 0; h < 24; h++) {
          const seed = wave(h, 1)
          points.push({
            label: `${String(h).padStart(2, '0')}:00`,
            newUsers: Math.round(60 * seed),
            activeUsers: Math.round(540 * seed),
            playCount: Math.round(6800 * seed),
          })
        }
      } else if (granularity === 'day') {
        for (let i = 0; i < spanDays; i++) {
          const date = new Date(start.getTime() + i * 86400_000)
          const seed = wave(i, 2)
          points.push({
            label: `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
            newUsers: Math.round(420 * seed),
            activeUsers: Math.round(5236 * seed),
            playCount: Math.round(196000 * seed),
          })
        }
      } else {
        const weeks = Math.ceil(spanDays / 7)
        for (let w = 0; w < weeks; w++) {
          const from = new Date(start.getTime() + w * 7 * 86400_000)
          const to = new Date(Math.min(start.getTime() + (w * 7 + 6) * 86400_000, Date.now()))
          const seed = wave(w, 3)
          const fmt = (d: Date) =>
            `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
          points.push({
            label: `${fmt(from)}~${fmt(to)}`,
            newUsers: Math.round(2940 * seed),
            activeUsers: Math.round(36652 * seed),
            playCount: Math.round(1372000 * seed),
          })
        }
      }
      ok(ctx.res, {
        granularity,
        points,
        // 口径说明：统计范围 + 异常过滤规则，前端展示在图表下方与 tooltip 中
        scopeNote:
          '播放事件去除播放时长 < 3 秒及同用户同一小时内重复播放的疑似刷量数据；用户数按设备+账号去重',
        updateTime: nowText(),
        delayed: false,
      })
    },
  },
  {
    method: 'GET',
    pattern: /^\/dashboard\/content-overview$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      const categories = [
        {
          type: 'song',
          statuses: [
            { status: 'draft', count: 2100 },
            { status: 'pending', count: 58 },
            { status: 'approved', count: 31208 },
            { status: 'rejected', count: 96 },
            { status: 'offline', count: 3058 },
          ],
          oldestPendingHours: 26,
        },
        {
          type: 'artist',
          statuses: [
            { status: 'draft', count: 6 },
            { status: 'pending', count: 6 },
            { status: 'approved', count: 2790 },
            { status: 'rejected', count: 12 },
            { status: 'offline', count: 46 },
          ],
          oldestPendingHours: 8,
        },
        {
          type: 'album',
          statuses: [
            { status: 'draft', count: 120 },
            { status: 'pending', count: 18 },
            { status: 'approved', count: 8420 },
            { status: 'rejected', count: 42 },
            { status: 'offline', count: 340 },
          ],
          oldestPendingHours: 12,
        },
        {
          type: 'playlist',
          statuses: [
            { status: 'draft', count: 420 },
            { status: 'pending', count: 12 },
            { status: 'approved', count: 11480 },
            { status: 'rejected', count: 68 },
            { status: 'offline', count: 480 },
          ],
          oldestPendingHours: 5,
        },
      ].map((category) => ({
        ...category,
        total: category.statuses.reduce((sum, item) => sum + item.count, 0),
        updateTime: yesterdayText(),
      }))
      ok(ctx.res, {
        categories,
        // T+1 数据 10 点后仍未产出时标记延迟（演示：10 点后恒为延迟）
        delayed: new Date().getHours() >= 10,
      })
    },
  },
  {
    method: 'GET',
    pattern: /^\/dashboard\/ranking$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      const metric = ctx.query.get('metric') === 'collect' ? 'collect' : 'play'
      const names: Record<'song' | 'artist' | 'playlist', string[]> = {
        song: [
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
        ],
        artist: [
          '陈叙白',
          'Luna 海',
          '一苇渡江',
          'Northwave',
          '苏禾',
          'CITYLIGHT',
          '白噪音乐团',
          '洛尘',
          'Momo 雨',
          '青屿',
        ],
        playlist: [
          '深夜写代码',
          '通勤能量站',
          '雨天咖啡馆',
          '华语独立声音',
          '睡前白噪音',
          '健身 BGM 精选',
          'City Pop 复古夜',
          '民谣与诗歌',
          '周末公路旅行',
          '专注学习 45 分钟',
        ],
      }
      ok(
        ctx.res,
        (Object.keys(names) as Array<'song' | 'artist' | 'playlist'>).map((type) => ({
          type,
          // Top 10 按指标值降序排列（先计算带波动的值再排序，保证排名与数值一致）
          items: names[type]
            .map((name, index) => {
              const value =
                metric === 'play'
                  ? Math.round((420000 - index * 31500) * wave(index, 4))
                  : Math.round((28600 - index * 2100) * wave(index, 5))
              return {
                id: index + 1,
                name,
                value,
                changeRatio: Math.round((wave(index, 6) - 1) * 40) / 100,
              }
            })
            .sort((a, b) => b.value - a.value)
            .map((item, index) => ({ ...item, id: index + 1 })),
        })),
      )
    },
  },
  {
    method: 'GET',
    pattern: /^\/dashboard\/alerts$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      // 规则检测（非算法）：与指标卡片数据保持口径一致，便于验收对照
      ok(ctx.res, [
        {
          id: 1,
          level: 'critical',
          title: '今日播放量 128,430，较近 7 日均值（19.6 万）下降 35%，超过 30% 阈值',
          triggerTime: new Date(Date.now() - 26 * 60_000).toISOString(),
          rule: 'PLAY_DROP_30PCT',
          target: '/analytics/play',
          targetName: '数据分析-播放分析',
        },
        {
          id: 2,
          level: 'warning',
          title: '待审核歌曲积压 58 条（阈值 50），最久已停留 26 小时未处理',
          triggerTime: new Date(Date.now() - 2 * 3600_000).toISOString(),
          rule: 'CONTENT_PENDING_BACKLOG',
          target: '/music/song',
          targetName: '音乐管理',
        },
        {
          id: 3,
          level: 'notice',
          title: '昨日新增歌曲 216 首，为前 7 日均值（约 20 首/日）的 10.6 倍，疑似批量导入',
          triggerTime: new Date(Date.now() - 9 * 3600_000).toISOString(),
          rule: 'SONG_SPIKE_10X',
          target: '/music/song',
          targetName: '音乐管理',
        },
      ])
    },
  },
  {
    // 导出为异步任务：权限 dashboard:export 由后端校验（前端隐藏按钮不等于权限安全）
    method: 'POST',
    pattern: /^\/dashboard\/export$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'dashboard:export')) {
        bizFail(ctx.res, 403, '没有导出报表的权限')
        return
      }
      const taskId = `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      exportTasks.set(taskId, { createdAt: Date.now(), operator: user.username })
      // 任务中心登记：进行中与历史列表共用同一份记录
      systemTasks.unshift({
        taskId,
        type: 'export',
        name: '数据总览报表导出',
        status: 'processing',
        processingSince: Date.now(),
        fileUrl: null,
        failureReason: null,
        retryLeft: 1,
        operator: user.username,
        createdAt: nowStamp(),
        finishedAt: null,
      })
      // 审计日志：记录操作人、时间、筛选条件与数据范围（真实后端持久化，这里仅存内存）
      exportAuditLogs.push({
        operator: user.username,
        time: new Date().toISOString(),
        action: 'dashboard:export',
        params: { ...ctx.body },
        result: 'submitted',
      })
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/dashboard\/export\/([\w-]+)$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      const taskId = ctx.params[0] ?? ''
      const task = exportTasks.get(taskId)
      if (!task) {
        bizFail(ctx.res, 404, '导出任务不存在')
        return
      }
      // 模拟异步任务：约 4 秒完成，进度按已耗时计算
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 4000) * 100))
      if (progress >= 100) {
        ok(ctx.res, {
          taskId,
          status: 'success',
          progress: 100,
          // Mock 占位文件（dev server 提供）；真实环境为对象存储签名 URL
          fileUrl: `/mock-files/dashboard-report-${taskId}.csv`,
          failureReason: null,
        })
      } else {
        ok(ctx.res, { taskId, status: 'processing', progress, fileUrl: null, failureReason: null })
      }
    },
  },

  // ===== 数据分析：用户分析（契约见 src/api/modules/analytics/user.ts） =====
  {
    method: 'GET',
    pattern: /^\/analytics\/user\/profile$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const { end, spanDays } = resolveRangeQuery(ctx.query)
      ok(
        ctx.res,
        buildUserProfile({
          spanDays,
          end: `${end.getFullYear()}-${pad2(end.getMonth() + 1)}-${pad2(end.getDate())}`,
          category: ctx.query.get('category') ?? '',
          userGroup: (ctx.query.get('userGroup') ?? 'all') as FunnelUserGroup,
          // 数据范围权限：非"全部数据"范围的角色仅统计可见数据，前端标注"部分数据视图"
          partialData: isPartialData(user),
        }),
      )
    },
  },
  {
    method: 'GET',
    pattern: /^\/analytics\/user\/segments-compare$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const { start, end, spanDays } = resolveRangeQuery(ctx.query)
      const dayText = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
      ok(
        ctx.res,
        buildSegmentCompare({
          spanDays,
          start: dayText(start),
          end: dayText(end),
          partialData: isPartialData(user),
        }),
      )
    },
  },
  {
    method: 'GET',
    pattern: /^\/analytics\/user\/segments-trend$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const { start, end, spanDays } = resolveRangeQuery(ctx.query)
      const dayText = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
      ok(
        ctx.res,
        buildSegmentTrend({
          spanDays,
          start: dayText(start),
          end: dayText(end),
          partialData: isPartialData(user),
        }),
      )
    },
  },

  // ===== 数据分析：留存分析（契约见 src/api/modules/analytics/retention.ts） =====
  {
    method: 'GET',
    pattern: /^\/analytics\/retention\/summary$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      // 概览取每个周期最新可计算 cohort，不随时间范围变化（口径见 definition）
      ok(ctx.res, buildRetentionSummary())
    },
  },
  {
    method: 'GET',
    pattern: /^\/analytics\/retention\/matrix$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const { start, end, spanDays } = resolveRangeQuery(ctx.query)
      const dayText = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
      ok(
        ctx.res,
        buildRetentionMatrix({
          spanDays,
          start: dayText(start),
          end: dayText(end),
          // 数据范围权限：非"全部数据"范围的角色仅统计可见数据，前端标注"部分数据视图"
          partialData: isPartialData(user),
        }),
      )
    },
  },
  {
    method: 'GET',
    pattern: /^\/analytics\/retention\/curve$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const { start, end, spanDays } = resolveRangeQuery(ctx.query)
      const dayText = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
      ok(
        ctx.res,
        buildRetentionCurve({
          spanDays,
          start: dayText(start),
          end: dayText(end),
          partialData: isPartialData(user),
        }),
      )
    },
  },

  // ===== 数据分析：数据质量监控（契约见 src/api/modules/analytics/quality.ts） =====
  {
    method: 'GET',
    pattern: /^\/analytics\/quality\/overview$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      ok(ctx.res, buildQualityOverview({ date: ctx.query.get('date') ?? '' }))
    },
  },
  {
    method: 'GET',
    pattern: /^\/analytics\/quality\/trend$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      ok(
        ctx.res,
        buildQualityTrend({
          date: ctx.query.get('date') ?? '',
          days: Math.min(90, Math.max(7, Number(ctx.query.get('days') ?? 30))),
        }),
      )
    },
  },
  {
    method: 'GET',
    pattern: /^\/analytics\/quality\/issues$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      const typeRaw = ctx.query.get('type') ?? 'all'
      const type = (['missing', 'duplicate', 'abnormal', 'delayed'] as const).includes(
        typeRaw as 'missing',
      )
        ? (typeRaw as 'missing' | 'duplicate' | 'abnormal' | 'delayed')
        : 'all'
      // 服务端分页 + 排序：复用通用工具，清单按检出时间等字段排序
      const list = applySort(buildQualityIssues({ date: ctx.query.get('date') ?? '', type }), ctx.query.get('sortField'), ctx.query.get('sortOrder'))
      ok(ctx.res, paginate(list, Number(ctx.query.get('pageNum') ?? 1), Number(ctx.query.get('pageSize') ?? 10)))
    },
  },

  // ===== 数据分析：播放分析（契约见 src/api/modules/analytics/play.ts） =====
  {
    method: 'GET',
    pattern: /^\/analytics\/play\/trend$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const { start, end, spanDays } = resolveRangeQuery(ctx.query)
      const dayText = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
      // 粒度白名单校验：非法取值回退 day（用户手动切换，不做自动推导）
      const granularityRaw = ctx.query.get('granularity') ?? 'day'
      const granularity = (['day', 'week', 'month'] as const).includes(granularityRaw as PlayGranularity)
        ? (granularityRaw as PlayGranularity)
        : 'day'
      ok(
        ctx.res,
        buildPlayTrend({
          spanDays,
          start: dayText(start),
          end: dayText(end),
          granularity,
          // 数据范围权限：非"全部数据"范围的角色仅统计可见数据，前端标注"部分数据视图"
          partialData: isPartialData(user),
        }),
      )
    },
  },
  {
    method: 'GET',
    pattern: /^\/analytics\/play\/distribution$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const { spanDays } = resolveRangeQuery(ctx.query)
      const dimensionRaw = ctx.query.get('dimension') ?? 'platform'
      const dimension = (['platform', 'sourcePage', 'category'] as const).includes(
        dimensionRaw as PlayDistributionDimension,
      )
        ? (dimensionRaw as PlayDistributionDimension)
        : 'platform'
      ok(
        ctx.res,
        buildPlayDistribution({ spanDays, dimension, partialData: isPartialData(user) }),
      )
    },
  },
  {
    method: 'GET',
    pattern: /^\/analytics\/play\/heatmap$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      ok(
        ctx.res,
        buildPlayHeatmap({
          userGroup: (ctx.query.get('userGroup') ?? 'all') as FunnelUserGroup,
          partialData: isPartialData(user),
        }),
      )
    },
  },

  // ===== 数据分析：转化漏斗（契约见 src/api/modules/analytics/funnel.ts） =====
  {
    method: 'GET',
    pattern: /^\/analytics\/funnel\/overview$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const { end, spanDays } = resolveRangeQuery(ctx.query)
      ok(
        ctx.res,
        buildFunnelOverview({
          spanDays,
          end: `${end.getFullYear()}-${pad2(end.getMonth() + 1)}-${pad2(end.getDate())}`,
          category: ctx.query.get('category') ?? '',
          userGroup: (ctx.query.get('userGroup') ?? 'all') as FunnelUserGroup,
          sourcePage: (ctx.query.get('sourcePage') ?? 'all') as FunnelSourcePage,
          // 数据范围权限：非"全部数据"范围的角色仅统计可见数据，前端标注"部分数据视图"
          partialData: isPartialData(user),
        }),
      )
    },
  },
  {
    // 导出为异步任务：权限 analytics:export 由后端校验（前端隐藏按钮不等于权限安全）
    method: 'POST',
    pattern: /^\/analytics\/export$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'analytics:export')) {
        bizFail(ctx.res, 403, '没有导出报表的权限')
        return
      }
      const taskId = `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      exportTasks.set(taskId, { createdAt: Date.now(), operator: user.username })
      // 任务中心登记：进行中与历史列表共用同一份记录（报表名取 reportKey 便于区分来源）
      systemTasks.unshift({
        taskId,
        type: 'export',
        name: `报表导出（${String(ctx.body.reportKey ?? 'analytics')}）`,
        status: 'processing',
        processingSince: Date.now(),
        fileUrl: null,
        failureReason: null,
        retryLeft: 1,
        operator: user.username,
        createdAt: nowStamp(),
        finishedAt: null,
      })
      // 审计日志：记录操作人、时间、筛选条件与数据范围（真实后端持久化，这里仅存内存）
      exportAuditLogs.push({
        operator: user.username,
        time: new Date().toISOString(),
        action: 'analytics:export',
        params: { ...ctx.body },
        result: 'submitted',
      })
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/analytics\/export\/([\w-]+)$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      const taskId = ctx.params[0] ?? ''
      const task = exportTasks.get(taskId)
      if (!task) {
        bizFail(ctx.res, 404, '导出任务不存在')
        return
      }
      // 模拟异步任务：约 4 秒完成，进度按已耗时计算
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 4000) * 100))
      if (progress >= 100) {
        ok(ctx.res, {
          taskId,
          status: 'success',
          progress: 100,
          // Mock 占位文件（dev server 提供）；真实环境为对象存储签名 URL
          fileUrl: `/mock-files/analytics-funnel-${taskId}.csv`,
          failureReason: null,
        })
      } else {
        ok(ctx.res, { taskId, status: 'processing', progress, fileUrl: null, failureReason: null })
      }
    },
  },

  // ===== 指标字典 =====
  {
    method: 'GET',
    pattern: /^\/metrics\/dict$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      ok(ctx.res, [
        {
          key: 'user-total',
          name: '用户总数',
          definition: '平台累计注册用户数',
          formula: 'COUNT(DISTINCT user_id)，含已封禁用户，按账号去重',
          source: '用户表（注册事件）',
          updateFrequency: '小时级',
          dedup: '按用户账号去重',
          anomalyFilter: '不过滤（封禁用户计入，口径包含历史全量）',
        },
        {
          key: 'new-users-today',
          name: '今日新增用户',
          definition: '当日 0 点（Asia/Shanghai）起注册的用户数',
          formula: 'COUNT(DISTINCT user_id) WHERE register_time >= 当日 00:00',
          source: '用户表（注册事件）',
          updateFrequency: '小时级',
          dedup: '按用户账号去重',
          anomalyFilter: '不适用',
        },
        {
          key: 'active-users',
          name: '活跃用户',
          definition: '筛选周期内有过登录或播放行为的去重用户数',
          formula: 'COUNT(DISTINCT user_id) WHERE (login OR play) IN 周期',
          source: '登录日志 + 播放事件表',
          updateFrequency: 'T+1',
          dedup: '按用户去重（登录与播放取并集）',
          anomalyFilter: '播放行为沿用播放量口径的刷量过滤',
        },
        {
          key: 'song-total',
          name: '歌曲总数',
          definition: '曲库歌曲总量，卡片同时展示其中已上架可播放的数量',
          formula: 'COUNT(song) / COUNT(song WHERE status=approved)',
          source: '歌曲表',
          updateFrequency: '实时',
          dedup: '不适用',
          anomalyFilter: '不适用',
        },
        {
          key: 'play-total',
          name: '累计播放量',
          definition: '历史有效播放事件总数',
          formula: 'COUNT(play_event) WHERE 有效播放',
          source: '播放事件表',
          updateFrequency: '小时级',
          dedup: '不去重（按事件计数）',
          anomalyFilter: '过滤播放时长 < 3 秒及同用户 1 小时内重复播放',
        },
        {
          key: 'play-today',
          name: '今日播放量',
          definition: '当日 0 点（Asia/Shanghai）起的有效播放事件数',
          formula: 'COUNT(play_event) WHERE 有效播放 AND 当日',
          source: '播放事件表（实时流）',
          updateFrequency: '实时（分钟级刷新）',
          dedup: '不去重（按事件计数）',
          anomalyFilter: '过滤播放时长 < 3 秒及同用户 1 小时内重复播放',
        },
      ])
    },
  },

  // ===== 用户管理：平台 C 端用户（契约见 src/types/user.ts） =====
  // 权限：user:view 查看 / user:operate 状态与封禁操作 / user:export 导出 / user:mobile:plain 明文手机号
  // 工具函数（脱敏/分群/自动解封等）见上方"用户管理：Mock 工具"区

  {
    method: 'GET',
    pattern: /^\/user\/retrieve$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:view')) {
        bizFail(ctx.res, 403, '没有查看用户的权限')
        return
      }
      const id = (ctx.query.get('id') ?? '').trim()
      const nickname = (ctx.query.get('nickname') ?? '').trim().toLowerCase()
      const mobileLast4 = (ctx.query.get('mobileLast4') ?? '').trim()
      const registerStart = ctx.query.get('registerStart')
      const registerEnd = ctx.query.get('registerEnd')
      const status = ctx.query.get('status')
      const segment = ctx.query.get('segment')
      const riskType = ctx.query.get('riskType')

      let list = platformUsers
        .filter((item) => visibleToOperator(item, operator))
        .map((item) => toVoUserItem(item))
      if (id) list = list.filter((item) => String(item.id).includes(id))
      if (nickname) list = list.filter((item) => item.nickname.toLowerCase().includes(nickname))
      if (mobileLast4) list = list.filter((item) => item.mobile.endsWith(mobileLast4))
      if (registerStart)
        list = list.filter((item) => item.registerTime >= `${registerStart} 00:00:00`)
      if (registerEnd) list = list.filter((item) => item.registerTime <= `${registerEnd} 23:59:59`)
      if (status) list = list.filter((item) => String(item.status) === status)
      if (segment) list = list.filter((item) => item.segments.includes(segment))
      if (riskType) list = list.filter((item) => item.risks.some((risk) => risk.type === riskType))

      // 默认按注册时间倒序
      list = applySort(
        list,
        ctx.query.get('sortField') ?? 'registerTime',
        ctx.query.get('sortOrder') ?? 'DESC',
      )
      const pageNum = Math.max(1, Number(ctx.query.get('pageNum')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      const page = paginate(list, pageNum, pageSize)
      ok(ctx.res, { ...page, partialData: isPartialData(operator) })
    },
  },
  {
    method: 'GET',
    pattern: /^\/user\/detail\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:view')) {
        bizFail(ctx.res, 403, '没有查看用户的权限')
        return
      }
      const target = platformUsers.find((item) => item.id === Number(ctx.params[0]))
      if (!target) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      if (!visibleToOperator(target, operator)) {
        bizFail(ctx.res, 403, '没有查看该用户的权限（数据范围限制）')
        return
      }
      ok(ctx.res, {
        ...toVoUserItem(target),
        avatar: target.avatar,
        banReasonLabel:
          target.status === 3 ? (BAN_REASON_LABELS[target.banReasonCode ?? ''] ?? '其他') : null,
      })
    },
  },
  {
    method: 'GET',
    pattern: /^\/user\/(\d+)\/behaviors$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:view')) {
        bizFail(ctx.res, 403, '没有查看用户的权限')
        return
      }
      const userId = Number(ctx.params[0])
      const target = platformUsers.find((item) => item.id === userId)
      if (!target) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      const days = Math.min(90, Math.max(7, Number(ctx.query.get('days')) || 30))
      // 用 userId 做种子的伪随机，保证同一用户刷新后数据稳定
      const base = 5 + (userId % 13)
      const wave = (i: number, salt: number) => Math.sin(i * 7.3 + userId + salt * 1.7) * 0.3 + 1
      const trend = Array.from({ length: days }, (_, i) => ({
        date: dayOffsetText(-(days - 1 - i)).slice(5, 10),
        plays: Math.round(base * 4 * wave(i, 1)),
        favorites: Math.round(base * 0.6 * wave(i, 2)),
        comments: Math.round(base * 0.3 * wave(i, 3)),
      }))
      const sum = (
        pick: (point: { plays: number; favorites: number; comments: number }) => number,
      ) => trend.reduce((total, point) => total + pick(point), 0)
      ok(ctx.res, {
        days,
        playCount: sum((point) => point.plays),
        favoriteCount: sum((point) => point.favorites),
        commentCount: sum((point) => point.comments),
        reportCount: userId % 7,
        reportedCount: (userId % 5) + (target.risks.length > 0 ? 2 : 0),
        trend,
        // 统计口径说明：保证"每个数字都能回答口径"
        scopeNote:
          '播放次数按播放事件计数，过滤 <3 秒播放；收藏/评论按行为次数计数，不区分内容是否已删除',
        freshness: 't1',
        updateTime: yesterdayText(),
      })
    },
  },
  {
    method: 'PUT',
    pattern: /^\/user\/(\d+)\/status$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:operate')) {
        bizFail(ctx.res, 403, '没有用户管理操作的权限')
        return
      }
      const target = platformUsers.find((item) => item.id === Number(ctx.params[0]))
      if (!target) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      const nextStatus = Number(ctx.body.status)
      const reason = String(ctx.body.reason ?? '').trim()
      if (!reason) {
        bizFail(ctx.res, 400, '操作原因必填')
        return
      }
      // 状态机：仅允许 正常⇄禁用；封禁/注销账号需先解封，不允许直接改状态
      const allowed =
        (target.status === 1 && nextStatus === 2) || (target.status === 2 && nextStatus === 1)
      if (!allowed) {
        bizFail(ctx.res, 400, '当前状态不允许该操作')
        return
      }
      target.status = nextStatus as 1 | 2
      const action = nextStatus === 2 ? '禁用' : '启用'
      addUserOpLog({
        userId: target.id,
        operator: operator.username,
        action,
        detail: `${action}用户 ${target.id}（${target.nickname}）`,
        reason,
        result: '成功',
      })
      ok(ctx.res)
    },
  },
  {
    method: 'POST',
    pattern: /^\/user\/(\d+)\/ban$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:operate')) {
        bizFail(ctx.res, 403, '没有用户管理操作的权限')
        return
      }
      const target = platformUsers.find((item) => item.id === Number(ctx.params[0]))
      if (!target) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      const reasonCode = String(ctx.body.reasonCode ?? '')
      const durationType = String(ctx.body.durationType ?? '')
      const remark = String(ctx.body.remark ?? '')
      if (!BAN_REASON_LABELS[reasonCode]) {
        bizFail(ctx.res, 400, '请选择封禁原因')
        return
      }
      if (target.status === 3) {
        // 重复封禁检测：提示当前到期时间
        bizFail(ctx.res, 400, `该用户已在封禁中，到期时间 ${target.banEndTime ?? '永久'}`)
        return
      }
      if (target.status === 4) {
        bizFail(ctx.res, 400, '已注销账号不可操作')
        return
      }
      // 期限：7/30/90 天由后端推算，permanent 为 null，custom 使用前端传入的到期时间
      const dayMap: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90 }
      let endTime: string | null
      if (durationType === 'permanent') endTime = null
      else if (durationType === 'custom') {
        endTime = String(ctx.body.endTime ?? '')
        if (!endTime || endTime <= nowText()) {
          bizFail(ctx.res, 400, '自定义到期时间必须晚于当前时间')
          return
        }
      } else if (dayMap[durationType]) endTime = dayOffsetText(dayMap[durationType], 0, 0)
      else {
        bizFail(ctx.res, 400, '请选择封禁期限')
        return
      }
      target.status = 3
      target.banEndTime = endTime
      target.banReasonCode = reasonCode
      banRecords.push({
        id: nextId(banRecords),
        userId: target.id,
        reasonCode,
        operator: operator.username,
        startTime: nowText(),
        endTime,
        status: 'active',
        unbannedBy: null,
        unbannedTime: null,
        remark,
      })
      addUserOpLog({
        userId: target.id,
        operator: operator.username,
        action: '封禁',
        detail: `封禁用户 ${target.id}（${target.nickname}）至 ${endTime ?? '永久'}`,
        reason: BAN_REASON_LABELS[reasonCode],
        result: '成功',
      })
      ok(ctx.res, { endTime })
    },
  },
  {
    method: 'POST',
    pattern: /^\/user\/(\d+)\/unban$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:operate')) {
        bizFail(ctx.res, 403, '没有用户管理操作的权限')
        return
      }
      const target = platformUsers.find((item) => item.id === Number(ctx.params[0]))
      if (!target) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      const reason = String(ctx.body.reason ?? '').trim()
      if (!reason) {
        bizFail(ctx.res, 400, '解封原因必填')
        return
      }
      if (target.status !== 3) {
        bizFail(ctx.res, 400, '该用户不在封禁中')
        return
      }
      target.status = 1
      target.banEndTime = null
      target.banReasonCode = null
      const record = banRecords.find(
        (item) => item.userId === target.id && item.status === 'active',
      )
      if (record) {
        record.status = 'unbanned'
        record.unbannedBy = operator.username
        record.unbannedTime = nowText()
      }
      addUserOpLog({
        userId: target.id,
        operator: operator.username,
        action: '解封',
        detail: `解封用户 ${target.id}（${target.nickname}）`,
        reason,
        result: '成功',
      })
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/user\/ban-records$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:view')) {
        bizFail(ctx.res, 403, '没有查看用户的权限')
        return
      }
      const userId = ctx.query.get('userId')
      const status = ctx.query.get('status')
      // 读取时批量触发到期自动解封，保证列表状态准确
      banRecords.forEach((record) => autoUnbanIfNeeded(record.userId))
      let list = banRecords.map((record) => ({
        ...record,
        userNickname:
          platformUsers.find((item) => item.id === record.userId)?.nickname ??
          `用户${record.userId}`,
        reasonLabel: BAN_REASON_LABELS[record.reasonCode] ?? '其他',
      }))
      if (userId) list = list.filter((item) => String(item.userId) === userId)
      if (status) list = list.filter((item) => item.status === status)
      list = applySort(
        list,
        ctx.query.get('sortField') ?? 'startTime',
        ctx.query.get('sortOrder') ?? 'DESC',
      )
      const pageNum = Math.max(1, Number(ctx.query.get('pageNum')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      ok(ctx.res, paginate(list, pageNum, pageSize))
    },
  },
  {
    method: 'GET',
    pattern: /^\/user\/appeals$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:view')) {
        bizFail(ctx.res, 403, '没有查看用户的权限')
        return
      }
      const userId = ctx.query.get('userId')
      const status = ctx.query.get('status')
      let list = appeals.map((item) => ({
        ...item,
        userNickname:
          platformUsers.find((user) => user.id === item.userId)?.nickname ?? `用户${item.userId}`,
      }))
      if (userId) list = list.filter((item) => String(item.userId) === userId)
      if (status) list = list.filter((item) => item.status === status)
      list = applySort(list, 'submitTime', 'DESC')
      const pageNum = Math.max(1, Number(ctx.query.get('pageNum')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      ok(ctx.res, paginate(list, pageNum, pageSize))
    },
  },
  {
    method: 'POST',
    pattern: /^\/user\/appeals\/(\d+)\/handle$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:operate')) {
        bizFail(ctx.res, 403, '没有处理申诉的权限')
        return
      }
      const appeal = appeals.find((item) => item.id === Number(ctx.params[0]))
      if (!appeal) {
        bizFail(ctx.res, 404, '申诉不存在')
        return
      }
      if (appeal.status !== 'pending') {
        bizFail(ctx.res, 400, '该申诉已处理')
        return
      }
      const result = ctx.body.result === 'approved' ? 'approved' : 'rejected'
      const comment = String(ctx.body.comment ?? '').trim()
      if (!comment) {
        bizFail(ctx.res, 400, '处理说明必填')
        return
      }
      appeal.status = result
      appeal.handleResult = result
      appeal.handleComment = comment
      appeal.handler = operator.username
      appeal.handleTime = nowText()
      // 通过时可联动解封（用户封禁中才生效）
      if (result === 'approved' && ctx.body.unban === true) {
        const target = platformUsers.find((item) => item.id === appeal.userId)
        if (target && target.status === 3) {
          target.status = 1
          target.banEndTime = null
          target.banReasonCode = null
          const record = banRecords.find(
            (item) => item.userId === target.id && item.status === 'active',
          )
          if (record) {
            record.status = 'unbanned'
            record.unbannedBy = operator.username
            record.unbannedTime = nowText()
          }
          addUserOpLog({
            userId: target.id,
            operator: operator.username,
            action: '解封',
            detail: `申诉通过，解封用户 ${target.id}（${target.nickname}）`,
            reason: `申诉通过：${comment}`,
            result: '成功',
          })
        }
      }
      addUserOpLog({
        userId: appeal.userId,
        operator: operator.username,
        action: '申诉处理',
        detail: `处理用户 ${appeal.userId} 申诉（申诉 #${appeal.id}）：${result === 'approved' ? '通过' : '驳回'}`,
        reason: comment,
        result: '成功',
      })
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/user\/(\d+)\/logs$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:view')) {
        bizFail(ctx.res, 403, '没有查看用户的权限')
        return
      }
      const userId = Number(ctx.params[0])
      const startTime = ctx.query.get('startTime')
      const endTime = ctx.query.get('endTime')
      let list = userOpLogs.filter((item) => item.userId === userId)
      if (startTime) list = list.filter((item) => item.time >= `${startTime} 00:00:00`)
      if (endTime) list = list.filter((item) => item.time <= `${endTime} 23:59:59`)
      list = applySort(list, 'time', 'DESC')
      const pageNum = Math.max(1, Number(ctx.query.get('pageNum')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      ok(ctx.res, paginate(list, pageNum, pageSize))
    },
  },
  {
    method: 'POST',
    pattern: /^\/user\/(\d+)\/tags$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:operate')) {
        bizFail(ctx.res, 403, '没有用户管理操作的权限')
        return
      }
      const target = platformUsers.find((item) => item.id === Number(ctx.params[0]))
      const tag = String(ctx.body.tag ?? '').trim()
      if (!target || !tag) {
        bizFail(ctx.res, 400, '参数不完整')
        return
      }
      if (target.tags.includes(tag)) {
        bizFail(ctx.res, 400, '该标签已存在')
        return
      }
      target.tags.push(tag)
      addUserOpLog({
        userId: target.id,
        operator: operator.username,
        action: '打标签',
        detail: `为用户 ${target.id}（${target.nickname}）添加标签「${tag}」`,
        reason: '运营标记',
        result: '成功',
      })
      ok(ctx.res, { tags: target.tags })
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/user\/(\d+)\/tags$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:operate')) {
        bizFail(ctx.res, 403, '没有用户管理操作的权限')
        return
      }
      const target = platformUsers.find((item) => item.id === Number(ctx.params[0]))
      const tag = ctx.query.get('tag') ?? ''
      if (!target || !tag) {
        bizFail(ctx.res, 400, '参数不完整')
        return
      }
      target.tags = target.tags.filter((item) => item !== tag)
      addUserOpLog({
        userId: target.id,
        operator: operator.username,
        action: '移除标签',
        detail: `移除用户 ${target.id}（${target.nickname}）标签「${tag}」`,
        reason: '运营调整',
        result: '成功',
      })
      ok(ctx.res, { tags: target.tags })
    },
  },
  {
    // 批量打标签：异步任务（mock 立即计算结果，进度按耗时模拟）
    method: 'POST',
    pattern: /^\/user\/batch\/tags$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:operate')) {
        bizFail(ctx.res, 403, '没有用户管理操作的权限')
        return
      }
      const ids = (ctx.body.ids as number[]) ?? []
      const tags = (ctx.body.tags as string[]) ?? []
      if (ids.length === 0 || tags.length === 0) {
        bizFail(ctx.res, 400, '请选择用户并填写标签')
        return
      }
      const failures: Array<{ id: number; nickname: string; reason: string }> = []
      ids.forEach((id) => {
        const target = platformUsers.find((item) => item.id === id)
        if (!target) {
          failures.push({ id, nickname: `用户${id}`, reason: '用户不存在' })
          return
        }
        tags.forEach((tag) => {
          if (!target.tags.includes(tag)) target.tags.push(tag)
        })
      })
      addUserOpLog({
        userId: null,
        operator: operator.username,
        action: '批量打标签',
        detail: `为 ${ids.length} 个用户添加标签「${tags.join('、')}」，成功 ${ids.length - failures.length}，失败 ${failures.length}`,
        reason: '批量运营',
        result: '成功',
      })
      const taskId = `utask-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      userTasks.set(taskId, {
        createdAt: Date.now(),
        result: {
          successCount: ids.length - failures.length,
          failCount: failures.length,
          failures,
        },
        fileUrl: failures.length > 0 ? `/mock-files/batch-fail-${taskId}.csv` : null,
      })
      ok(ctx.res, { taskId })
    },
  },
  {
    // 批量禁用：异步任务；已是禁用/注销的用户计入失败明细
    method: 'POST',
    pattern: /^\/user\/batch\/disable$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:operate')) {
        bizFail(ctx.res, 403, '没有用户管理操作的权限')
        return
      }
      const ids = (ctx.body.ids as number[]) ?? []
      const reason = String(ctx.body.reason ?? '').trim()
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要禁用的用户')
        return
      }
      if (!reason) {
        bizFail(ctx.res, 400, '操作原因必填')
        return
      }
      const failures: Array<{ id: number; nickname: string; reason: string }> = []
      ids.forEach((id) => {
        const target = platformUsers.find((item) => item.id === id)
        if (!target) {
          failures.push({ id, nickname: `用户${id}`, reason: '用户不存在' })
        } else if (target.status === 2) {
          failures.push({ id, nickname: target.nickname, reason: '已是禁用状态' })
        } else if (target.status === 4) {
          failures.push({ id, nickname: target.nickname, reason: '账号已注销' })
        } else {
          target.status = 2
          addUserOpLog({
            userId: id,
            operator: operator.username,
            action: '禁用',
            detail: `批量禁用用户 ${id}（${target.nickname}）`,
            reason,
            result: '成功',
          })
        }
      })
      addUserOpLog({
        userId: null,
        operator: operator.username,
        action: '批量禁用',
        detail: `批量禁用 ${ids.length} 个用户，成功 ${ids.length - failures.length}，失败 ${failures.length}`,
        reason,
        result: '成功',
      })
      const taskId = `utask-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      userTasks.set(taskId, {
        createdAt: Date.now(),
        result: {
          successCount: ids.length - failures.length,
          failCount: failures.length,
          failures,
        },
        fileUrl: failures.length > 0 ? `/mock-files/batch-fail-${taskId}.csv` : null,
      })
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/user\/batch\/task\/([\w-]+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      const task = userTasks.get(ctx.params[0] ?? '')
      if (!task) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 3000) * 100))
      if (progress >= 100) {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'success',
          progress: 100,
          ...task.result,
          failureFileUrl: task.fileUrl,
        })
      } else {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'processing',
          progress,
          successCount: 0,
          failCount: 0,
          failureFileUrl: null,
        })
      }
    },
  },
  {
    // 用户数据导出：user:export 权限；明文另需 user:mobile:plain；均记录审计日志
    method: 'POST',
    pattern: /^\/user\/export$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:export')) {
        bizFail(ctx.res, 403, '没有导出用户的权限')
        return
      }
      const plain = ctx.body.plain === true
      if (plain && !hasPermission(operator, 'user:mobile:plain')) {
        bizFail(ctx.res, 403, '没有明文导出权限')
        return
      }
      const query = (ctx.body.query ?? {}) as Record<string, unknown>
      const ids = (ctx.body.ids as number[]) ?? []
      const scopeText =
        ids.length > 0
          ? `选中 ${ids.length} 个用户`
          : Object.keys(query).length > 0
            ? `筛选：${JSON.stringify(query)}`
            : '全部'
      const visibleCount = platformUsers.filter((item) => visibleToOperator(item, operator)).length
      addUserOpLog({
        userId: null,
        operator: operator.username,
        action: plain ? '明文导出' : '导出',
        detail: `导出用户列表（${scopeText}，范围约 ${visibleCount} 条，${plain ? '明文' : '脱敏'}）`,
        reason: '后台导出',
        result: '成功',
      })
      const taskId = `uexp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      userTasks.set(taskId, {
        createdAt: Date.now(),
        result: { successCount: visibleCount, failCount: 0, failures: [] },
        fileUrl: `/mock-files/user-export-${taskId}.csv`,
      })
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/user\/export\/task\/([\w-]+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      const task = userTasks.get(ctx.params[0] ?? '')
      if (!task) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 3000) * 100))
      if (progress >= 100) {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'success',
          progress: 100,
          fileUrl: task.fileUrl,
          failureReason: null,
        })
      } else {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'processing',
          progress,
          fileUrl: null,
          failureReason: null,
        })
      }
    },
  },
  {
    // 查看明文手机号：单独高权限 + 审计留痕
    method: 'POST',
    pattern: /^\/user\/(\d+)\/mobile-plain$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:mobile:plain')) {
        bizFail(ctx.res, 403, '没有查看明文手机号的权限')
        return
      }
      const target = platformUsers.find((item) => item.id === Number(ctx.params[0]))
      if (!target) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      addUserOpLog({
        userId: target.id,
        operator: operator.username,
        action: '查看明文手机号',
        detail: `查看用户 ${target.id}（${target.nickname}）手机号明文`,
        reason: String(ctx.body.reason ?? '未填写'),
        result: '成功',
      })
      ok(ctx.res, { mobile: target.mobile })
    },
  },
  {
    method: 'GET',
    pattern: /^\/user\/segments\/stats$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'user:view')) {
        bizFail(ctx.res, 403, '没有查看用户的权限')
        return
      }
      const counter = new Map<string, number>()
      platformUsers
        .filter((item) => visibleToOperator(item, operator))
        .forEach((item) => {
          computeSegments(item).forEach((key) => counter.set(key, (counter.get(key) ?? 0) + 1))
        })
      ok(
        ctx.res,
        [...counter.entries()].map(([key, count]) => ({ key, count })),
      )
    },
  },

  // ===== 音乐管理：歌曲全生命周期（契约见 src/views/music/types.ts） =====
  // 权限：music:view 查看 / music:operate 上下架与删除 / music:import 批量导入 / music:copyright 版权维护
  {
    method: 'GET',
    pattern: /^\/music\/songs$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:view')) {
        bizFail(ctx.res, 403, '没有查看歌曲的权限')
        return
      }
      const name = (ctx.query.get('name') ?? '').trim().toLowerCase()
      const artist = (ctx.query.get('artist') ?? '').trim().toLowerCase()
      const album = (ctx.query.get('album') ?? '').trim().toLowerCase()
      const category = ctx.query.get('category')
      const status = ctx.query.get('status')
      const createTimeStart = ctx.query.get('createTimeStart')
      const createTimeEnd = ctx.query.get('createTimeEnd')
      const updateTimeStart = ctx.query.get('updateTimeStart')
      const updateTimeEnd = ctx.query.get('updateTimeEnd')

      let list = musicSongs.map((record) => toVoSong(record))
      if (name) list = list.filter((item) => item.name.toLowerCase().includes(name))
      if (artist) {
        list = list.filter((item) =>
          item.artistNames.some((itemName) => itemName.toLowerCase().includes(artist)),
        )
      }
      if (album) list = list.filter((item) => item.albumName.toLowerCase().includes(album))
      if (category) list = list.filter((item) => item.category === category)
      if (status) list = list.filter((item) => item.status === status)
      if (createTimeStart)
        list = list.filter((item) => item.createTime >= `${createTimeStart} 00:00:00`)
      if (createTimeEnd)
        list = list.filter((item) => item.createTime <= `${createTimeEnd} 23:59:59`)
      if (updateTimeStart)
        list = list.filter((item) => item.updateTime >= `${updateTimeStart} 00:00:00`)
      if (updateTimeEnd)
        list = list.filter((item) => item.updateTime <= `${updateTimeEnd} 23:59:59`)

      list = applySort(
        list,
        ctx.query.get('sortField') ?? 'updateTime',
        ctx.query.get('sortOrder') ?? 'DESC',
      )
      const page = Math.max(1, Number(ctx.query.get('page')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      ok(ctx.res, { list: paginate(list, page, pageSize).list, total: list.length, page, pageSize })
    },
  },
  {
    method: 'GET',
    pattern: /^\/music\/songs\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:view')) {
        bizFail(ctx.res, 403, '没有查看歌曲的权限')
        return
      }
      const record = musicSongs.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌曲不存在')
        return
      }
      ok(ctx.res, toVoSong(record))
    },
  },
  {
    method: 'POST',
    pattern: /^\/music\/songs$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:operate')) {
        bizFail(ctx.res, 403, '没有创建歌曲的权限')
        return
      }
      const name = String(ctx.body.name ?? '').trim()
      const artistIds = (ctx.body.artistIds as number[]) ?? []
      const audioFile = (ctx.body.files as Array<{ type: string }>)?.find(
        (file) => file.type === 'audio',
      )
      if (!name || artistIds.length === 0) {
        bizFail(ctx.res, 400, '歌曲名称与歌手为必填项')
        return
      }
      if (!audioFile) {
        bizFail(ctx.res, 400, '请上传音频文件')
        return
      }
      const submitForReview = ctx.body.submitForReview === true
      const status = submitForReview ? 'pending' : 'draft'
      const record: MusicSongRecord = {
        id: nextId(musicSongs),
        name,
        cover: '',
        artistIds,
        artistNames: artistIds.map(
          (id) => MUSIC_ARTISTS.find((artist) => artist.id === id)?.name ?? `歌手${id}`,
        ),
        albumName: String(ctx.body.albumName ?? ''),
        durationSec: Number(ctx.body.durationSec ?? 0),
        category: String(ctx.body.category ?? ''),
        tags: (ctx.body.tags as string[]) ?? [],
        language: String(ctx.body.language ?? '国语'),
        releaseDate: String(ctx.body.releaseDate ?? ''),
        description: String(ctx.body.description ?? ''),
        status,
        playCount: 0,
        createTime: nowText(),
        updateTime: nowText(),
        operator: operator.username,
        lastAuditComment: undefined,
        files: (ctx.body.files as SongFile[]) ?? [],
        copyright: (ctx.body.copyright as CopyrightInfo) ?? null,
        auditRecords: submitForReview
          ? [
              {
                id: 1,
                status: 'submitted',
                auditor: '待分配',
                comment: '等待审核队列分配',
                time: nowText(),
              },
            ]
          : [],
        operationRecords: [
          {
            id: 1,
            operator: operator.username,
            action: '创建',
            detail: `创建歌曲「${name}」`,
            time: nowText(),
          },
        ],
      }
      musicSongs.unshift(record)
      ok(ctx.res, { id: record.id })
    },
  },
  {
    method: 'PUT',
    pattern: /^\/music\/songs\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:operate')) {
        bizFail(ctx.res, 403, '没有编辑歌曲的权限')
        return
      }
      const record = musicSongs.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌曲不存在')
        return
      }
      if (record.status === 'deleted') {
        bizFail(ctx.res, 400, '已删除的歌曲不可编辑')
        return
      }
      const name = String(ctx.body.name ?? record.name).trim()
      const artistIds = (ctx.body.artistIds as number[]) ?? record.artistIds
      const audioFile = (ctx.body.files as Array<{ type: string }>)?.find(
        (file) => file.type === 'audio',
      )
      if (!name || artistIds.length === 0 || !audioFile) {
        bizFail(ctx.res, 400, '歌曲名称、歌手与音频文件为必填项')
        return
      }
      Object.assign(record, {
        name,
        artistIds,
        artistNames: artistIds.map(
          (id) => MUSIC_ARTISTS.find((artist) => artist.id === id)?.name ?? `歌手${id}`,
        ),
        albumName: String(ctx.body.albumName ?? record.albumName),
        durationSec: Number(ctx.body.durationSec ?? record.durationSec),
        category: String(ctx.body.category ?? record.category),
        tags: (ctx.body.tags as string[]) ?? record.tags,
        language: String(ctx.body.language ?? record.language),
        releaseDate: String(ctx.body.releaseDate ?? record.releaseDate),
        description: String(ctx.body.description ?? record.description),
        files: (ctx.body.files as SongFile[]) ?? record.files,
        copyright: (ctx.body.copyright as CopyrightInfo) ?? record.copyright,
        updateTime: nowText(),
        operator: operator.username,
      })
      // 草稿/驳回状态的歌随编辑提交审核（页面上的"提交审核"按钮）
      const submitForReview = ctx.body.submitForReview === true
      if (submitForReview && (record.status === 'draft' || record.status === 'rejected')) {
        record.status = 'pending'
        record.auditRecords.unshift({
          id: record.auditRecords.length + 1,
          status: 'submitted',
          auditor: '待分配',
          comment: '等待审核队列分配',
          time: nowText(),
        })
        musicOp(record, operator.username, '提交审核', `提交「${record.name}」进入审核`)
      } else {
        musicOp(record, operator.username, '编辑', `编辑歌曲「${record.name}」`)
      }
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/music\/songs$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:operate')) {
        bizFail(ctx.res, 403, '没有删除歌曲的权限')
        return
      }
      const ids = (ctx.query.get('ids') ?? '')
        .split(',')
        .map(Number)
        .filter((id) => !Number.isNaN(id))
      ids.forEach((id) => {
        const record = musicSongs.find((item) => item.id === id)
        if (record && record.status !== 'deleted') {
          record.status = 'deleted'
          record.updateTime = nowText()
          record.operator = operator.username
          musicOp(record, operator.username, '删除', `歌曲「${record.name}」移入回收站`)
        }
      })
      ok(ctx.res)
    },
  },
  {
    method: 'POST',
    pattern: /^\/music\/songs\/(\d+)\/publish$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:operate')) {
        bizFail(ctx.res, 403, '没有上下架操作的权限')
        return
      }
      const record = musicSongs.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌曲不存在')
        return
      }
      // 状态机：仅"审核通过 / 已下架"可上架
      if (record.status !== 'approved' && record.status !== 'offline') {
        bizFail(ctx.res, 400, `当前状态（${record.status}）不允许上架，需先通过审核`)
        return
      }
      record.status = 'online'
      record.updateTime = nowText()
      record.operator = operator.username
      musicOp(record, operator.username, '上架', `歌曲「${record.name}」上架`)
      ok(ctx.res)
    },
  },
  {
    method: 'POST',
    pattern: /^\/music\/songs\/(\d+)\/unpublish$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:operate')) {
        bizFail(ctx.res, 403, '没有上下架操作的权限')
        return
      }
      const record = musicSongs.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌曲不存在')
        return
      }
      if (record.status !== 'online') {
        bizFail(ctx.res, 400, '仅"已上架"的歌曲可下架')
        return
      }
      record.status = 'offline'
      record.updateTime = nowText()
      record.operator = operator.username
      musicOp(record, operator.username, '下架', `歌曲「${record.name}」下架`)
      ok(ctx.res)
    },
  },
  {
    method: 'POST',
    pattern: /^\/music\/songs\/batch\/(publish|unpublish)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:operate')) {
        bizFail(ctx.res, 403, '没有上下架操作的权限')
        return
      }
      const action = ctx.params[0] === 'publish' ? 'publish' : 'unpublish'
      const ids = (ctx.body.ids as number[]) ?? []
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要操作的歌曲')
        return
      }
      const failures: Array<{ id: number; name: string; reason: string }> = []
      ids.forEach((id) => {
        const record = musicSongs.find((item) => item.id === id)
        if (!record) {
          failures.push({ id, name: `歌曲${id}`, reason: '歌曲不存在' })
          return
        }
        if (action === 'publish') {
          if (record.status !== 'approved' && record.status !== 'offline') {
            failures.push({ id, name: record.name, reason: '状态不允许上架（需审核通过或已下架）' })
            return
          }
          record.status = 'online'
          musicOp(record, operator.username, '上架', `批量上架：歌曲「${record.name}」上架`)
        } else {
          if (record.status !== 'online') {
            failures.push({ id, name: record.name, reason: '仅"已上架"的歌曲可下架' })
            return
          }
          record.status = 'offline'
          musicOp(record, operator.username, '下架', `批量下架：歌曲「${record.name}」下架`)
        }
        record.updateTime = nowText()
        record.operator = operator.username
      })
      const taskId = `mtask-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      musicTasks.set(taskId, {
        createdAt: Date.now(),
        successCount: ids.length - failures.length,
        failCount: failures.length,
        failures,
        importResult: null,
        fileUrl: failures.length > 0 ? `/mock-files/batch-fail-${taskId}.csv` : null,
      })
      ok(ctx.res, { taskId })
    },
  },
  {
    // 批量导入：模拟解析上传文件，10 行成功（生成草稿歌曲）、2 行失败（含错误行明细）
    method: 'POST',
    pattern: /^\/music\/songs\/import$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:import')) {
        bizFail(ctx.res, 403, '没有批量导入的权限')
        return
      }
      const fileName = String(ctx.body.fileName ?? 'songs.xlsx')
      const errors = [
        { row: 3, name: '第 3 行歌曲', message: '歌手名在系统中不存在，请先创建歌手' },
        { row: 7, name: '第 7 行歌曲', message: '音频地址无法访问（404）' },
      ]
      const successCount = 10
      // 成功行生成草稿歌曲，可在列表中筛选"草稿"查看
      for (let i = 0; i < successCount; i++) {
        musicSongs.unshift({
          id: nextId(musicSongs),
          name: `导入歌曲 ${fileName.replace(/\.[^.]+$/, '')}-${i + 1}`,
          cover: '',
          artistIds: [MUSIC_ARTISTS[i % MUSIC_ARTISTS.length].id],
          artistNames: [MUSIC_ARTISTS[i % MUSIC_ARTISTS.length].name],
          albumName: '批量导入',
          durationSec: 200,
          category: '流行',
          tags: [],
          language: '国语',
          releaseDate: nowText().slice(0, 10),
          description: '由批量导入创建，请补全资料后提交审核。',
          status: 'draft',
          playCount: 0,
          createTime: nowText(),
          updateTime: nowText(),
          operator: operator.username,
          files: [
            {
              type: 'audio',
              name: `import-${i + 1}.mp3`,
              url: `/mock-files/import-${i + 1}.mp3`,
              format: 'mp3',
              sizeBytes: 5_000_000,
              durationSec: 200,
              checkStatus: 'pending',
              checkMessage: '待校验：提交审核前将自动校验',
            },
          ],
          copyright: null,
          auditRecords: [],
          operationRecords: [
            {
              id: 1,
              operator: operator.username,
              action: '批量导入',
              detail: `由文件「${fileName}」导入`,
              time: nowText(),
            },
          ],
        })
      }
      const taskId = `mimp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      musicTasks.set(taskId, {
        createdAt: Date.now(),
        successCount,
        failCount: errors.length,
        failures: [],
        importResult: {
          total: successCount + errors.length,
          successCount,
          failCount: errors.length,
          errors,
        },
        fileUrl: `/mock-files/import-errors-${taskId}.csv`,
      })
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/music\/tasks\/([\w-]+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      const task = musicTasks.get(ctx.params[0] ?? '')
      if (!task) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      // 模拟异步任务：约 3.5 秒完成
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 3500) * 100))
      if (progress >= 100) {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'success',
          progress: 100,
          successCount: task.successCount,
          failCount: task.failCount,
          failures: task.failures,
          importResult: task.importResult,
          failureFileUrl: task.fileUrl,
        })
      } else {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'processing',
          progress,
          successCount: 0,
          failCount: 0,
          failures: [],
          importResult: null,
          failureFileUrl: null,
        })
      }
    },
  },
  {
    method: 'POST',
    pattern: /^\/music\/songs\/(\d+)\/replace-resource$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:operate')) {
        bizFail(ctx.res, 403, '没有替换资源的权限')
        return
      }
      const record = musicSongs.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌曲不存在')
        return
      }
      const reason = String(ctx.body.reason ?? '').trim()
      if (!reason) {
        bizFail(ctx.res, 400, '替换原因必填')
        return
      }
      const newFile = ctx.body.newFile as
        | { name: string; url: string; format: string; sizeBytes: number; durationSec?: number }
        | undefined
      if (!newFile) {
        bizFail(ctx.res, 400, '请上传新的音频文件')
        return
      }
      const oldFile = record.files.find((file) => file.type === 'audio')
      // 替换后进入校验中，3 秒后自动置为通过（模拟后端异步校验）
      const replacedFile: SongFile = {
        type: 'audio',
        name: newFile.name,
        url: newFile.url,
        format: newFile.format,
        sizeBytes: newFile.sizeBytes,
        durationSec: newFile.durationSec,
        checkStatus: 'checking',
        checkMessage: '校验中：格式 / 比特率 / 响度检测',
      }
      record.files = [replacedFile, ...record.files.filter((file) => file.type !== 'audio')]
      record.updateTime = nowText()
      record.operator = operator.username
      musicOp(
        record,
        operator.username,
        '替换资源',
        `替换音频：${oldFile?.name ?? '无'} → ${newFile.name}（原因：${reason}）`,
      )
      setTimeout(() => {
        replacedFile.checkStatus = 'passed'
        replacedFile.checkMessage = '已通过：替换后自动校验完成'
      }, 3000)
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/music\/songs\/(\d+)\/audit-records$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:view')) {
        bizFail(ctx.res, 403, '没有查看歌曲的权限')
        return
      }
      const record = musicSongs.find((item) => item.id === Number(ctx.params[0]))
      ok(ctx.res, record ? record.auditRecords : [])
    },
  },
  {
    method: 'GET',
    pattern: /^\/music\/songs\/(\d+)\/operation-records$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:view')) {
        bizFail(ctx.res, 403, '没有查看歌曲的权限')
        return
      }
      const record = musicSongs.find((item) => item.id === Number(ctx.params[0]))
      ok(ctx.res, record ? record.operationRecords : [])
    },
  },
  {
    method: 'GET',
    pattern: /^\/music\/songs\/(\d+)\/copyright$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:view')) {
        bizFail(ctx.res, 403, '没有查看歌曲的权限')
        return
      }
      const record = musicSongs.find((item) => item.id === Number(ctx.params[0]))
      ok(ctx.res, record ? record.copyright : null)
    },
  },
  {
    // 版权信息变更：敏感操作，写入操作记录
    method: 'PUT',
    pattern: /^\/music\/songs\/(\d+)\/copyright$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'music:copyright')) {
        bizFail(ctx.res, 403, '没有维护版权信息的权限')
        return
      }
      const record = musicSongs.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌曲不存在')
        return
      }
      const copyright = ctx.body as unknown as CopyrightInfo
      if (!copyright.source || !copyright.licensor || !copyright.scope) {
        bizFail(ctx.res, 400, '来源、授权方、授权范围为必填项')
        return
      }
      record.copyright = copyright
      record.updateTime = nowText()
      record.operator = operator.username
      musicOp(
        record,
        operator.username,
        '版权变更',
        `更新歌曲「${record.name}」版权信息（授权方：${copyright.licensor}）`,
      )
      ok(ctx.res)
    },
  },

  // ===== 歌手管理：歌手全生命周期（契约见 src/views/artist/types.ts） =====
  // 权限：artist:view 查看 / artist:operate 资料与关联维护、审核、删除 /
  //       artist:import 批量导入与批量调整标签 / artist:category 分类维护
  {
    method: 'GET',
    pattern: /^\/artist\/artists$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:view')) {
        bizFail(ctx.res, 403, '没有查看歌手的权限')
        return
      }
      const name = (ctx.query.get('name') ?? '').trim().toLowerCase()
      const stageName = (ctx.query.get('stageName') ?? '').trim().toLowerCase()
      const alias = (ctx.query.get('alias') ?? '').trim().toLowerCase()
      const pinyin = (ctx.query.get('pinyin') ?? '').trim().toLowerCase()
      const region = ctx.query.get('region')
      const category = ctx.query.get('category')
      const auditStatus = ctx.query.get('auditStatus')
      const visibility = ctx.query.get('visibility')
      const createTimeStart = ctx.query.get('createTimeStart')
      const createTimeEnd = ctx.query.get('createTimeEnd')

      let list = artists.map((record) => toVoArtist(record))
      if (name) list = list.filter((item) => item.name.toLowerCase().includes(name))
      if (stageName) list = list.filter((item) => item.stageName.toLowerCase().includes(stageName))
      if (alias) {
        // 别名搜索：匹配该歌手的全部别名 / 检索词（含艺名、曾用名、英文名等）
        list = list.filter((item) =>
          (artists.find((a) => a.id === item.id)?.aliases ?? []).some((row) =>
            row.name.toLowerCase().includes(alias),
          ),
        )
      }
      if (pinyin) {
        // 拼音搜索：仅匹配拼音 / 首字母两类检索词
        list = list.filter((item) =>
          (artists.find((a) => a.id === item.id)?.aliases ?? []).some(
            (row) =>
              (row.type === 'pinyin' || row.type === 'initial') &&
              row.name.toLowerCase().includes(pinyin),
          ),
        )
      }
      if (region) list = list.filter((item) => item.region === region)
      if (category) list = list.filter((item) => item.categoryIds.includes(Number(category)))
      if (auditStatus) list = list.filter((item) => item.auditStatus === auditStatus)
      if (visibility) list = list.filter((item) => item.visibility === visibility)
      if (createTimeStart)
        list = list.filter((item) => item.createTime >= `${createTimeStart} 00:00:00`)
      if (createTimeEnd)
        list = list.filter((item) => item.createTime <= `${createTimeEnd} 23:59:59`)

      list = applySort(
        list,
        ctx.query.get('sortField') ?? 'updateTime',
        ctx.query.get('sortOrder') ?? 'DESC',
      )
      const page = Math.max(1, Number(ctx.query.get('page')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      ok(ctx.res, { list: paginate(list, page, pageSize).list, total: list.length, page, pageSize })
    },
  },
  {
    method: 'GET',
    pattern: /^\/artist\/artists\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:view')) {
        bizFail(ctx.res, 403, '没有查看歌手的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      ok(ctx.res, { ...toVoArtist(record), aliases: record.aliases })
    },
  },
  {
    method: 'POST',
    pattern: /^\/artist\/artists$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有创建歌手的权限')
        return
      }
      const name = String(ctx.body.name ?? '').trim()
      const region = String(ctx.body.region ?? '').trim()
      if (!name || !region) {
        bizFail(ctx.res, 400, '歌手姓名与地区为必填项')
        return
      }
      if (artists.some((item) => item.name === name)) {
        bizFail(ctx.res, 409, `歌手「${name}」已存在，可检查别名是否重复`)
        return
      }
      const submitForReview = ctx.body.submitForReview === true
      const status = submitForReview ? 'pending' : 'draft'
      const record: ArtistRecord = {
        id: nextId(artists),
        name,
        stageName: String(ctx.body.stageName ?? '').trim() || name,
        avatar: String(ctx.body.avatar ?? ''),
        region,
        gender: Number(ctx.body.gender ?? 1) as ArtistGender,
        birthday: String(ctx.body.birthday ?? ''),
        debutDate: String(ctx.body.debutDate ?? ''),
        company: String(ctx.body.company ?? ''),
        tags: (ctx.body.tags as string[]) ?? [],
        description: String(ctx.body.description ?? ''),
        categoryIds: ((ctx.body.categoryIds as number[]) ?? []).map(Number),
        categoryNames: [],
        auditStatus: status,
        // 新建歌手不可能"审核通过"，展示状态一律先置为隐藏
        visibility: 'hidden',
        songCount: 0,
        albumCount: 0,
        createTime: nowText(),
        updateTime: nowText(),
        operator: operator.username,
        aliases: [],
        // 仅提交审核时产生"已提交"记录；草稿不进审核队列
        auditRecords: submitForReview
          ? [
              {
                id: artistOpSeq++,
                status: 'submitted',
                auditor: '待分配',
                comment: '等待审核队列分配',
                time: nowText(),
              },
            ]
          : [],
        operationRecords: [],
      }
      syncArtistCategoryNames(record)
      artistOp(record, operator.username, '创建', `创建歌手「${record.name}」资料`)
      artists.unshift(record)
      ok(ctx.res, { id: record.id })
    },
  },
  {
    method: 'PUT',
    pattern: /^\/artist\/artists\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有编辑歌手的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      // 业务规则："待审核"资料锁定不可编辑（前端按钮同样禁用并提示原因）
      if (record.auditStatus === 'pending') {
        bizFail(ctx.res, 400, '"待审核"的歌手资料已锁定，请先完成审核再编辑')
        return
      }
      const wantVisible = ctx.body.visibility === 'visible'
      if (wantVisible && record.auditStatus !== 'approved') {
        bizFail(ctx.res, 400, '仅"审核通过"的歌手可设为展示中')
        return
      }
      record.name = String(ctx.body.name ?? record.name).trim() || record.name
      record.stageName = String(ctx.body.stageName ?? '').trim() || record.name
      record.avatar = String(ctx.body.avatar ?? record.avatar)
      record.region = String(ctx.body.region ?? record.region).trim() || record.region
      record.gender = Number(ctx.body.gender ?? record.gender) as ArtistGender
      record.birthday = String(ctx.body.birthday ?? record.birthday)
      record.debutDate = String(ctx.body.debutDate ?? record.debutDate)
      record.company = String(ctx.body.company ?? record.company)
      record.tags = (ctx.body.tags as string[]) ?? record.tags
      record.description = String(ctx.body.description ?? record.description)
      record.categoryIds = ((ctx.body.categoryIds as number[]) ?? record.categoryIds).map(Number)
      record.visibility = wantVisible ? 'visible' : 'hidden'
      syncArtistCategoryNames(record)
      // 艺名与 stage 类型别名保持同步（别名弹窗也可反向维护艺名）
      const stageAlias = record.aliases.find((alias) => alias.type === 'stage')
      if (stageAlias && record.stageName !== record.name) stageAlias.name = record.stageName
      // 编辑时可顺带重新提交审核（仅草稿 / 驳回状态；提交后资料锁定待审核）
      const submitForReview = ctx.body.submitForReview === true
      if (
        submitForReview &&
        (record.auditStatus === 'draft' || record.auditStatus === 'rejected')
      ) {
        record.auditStatus = 'pending'
        record.visibility = 'hidden'
        record.lastAuditComment = undefined
        record.auditRecords.unshift({
          id: artistOpSeq++,
          status: 'submitted',
          auditor: '待分配',
          comment: '等待审核队列分配',
          time: nowText(),
        })
        artistOp(record, operator.username, '提交审核', `修改并重新提交「${record.name}」进入审核`)
      } else {
        artistOp(record, operator.username, '编辑', `编辑歌手「${record.name}」资料`)
      }
      record.updateTime = nowText()
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/artist\/artists$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有删除歌手的权限')
        return
      }
      const ids = (ctx.query.get('ids') ?? '')
        .split(',')
        .map(Number)
        .filter((id) => Number.isFinite(id))
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要删除的歌手')
        return
      }
      // 业务规则："待审核"资料锁定不可删除（前端按钮同样禁用并提示原因）
      const pendingNames = ids
        .map((id) => artists.find((item) => item.id === id))
        .filter((item): item is ArtistRecord => !!item && item.auditStatus === 'pending')
        .map((item) => item.name)
      if (pendingNames.length > 0) {
        bizFail(ctx.res, 400, `以下歌手待审核中，不可删除：${pendingNames.join('、')}`)
        return
      }
      ids.forEach((id) => {
        const record = artists.find((item) => item.id === id)
        if (!record) return
        artists.splice(artists.indexOf(record), 1)
        delete artistSongRelations[id]
        delete artistAlbumRelations[id]
      })
      ok(ctx.res)
    },
  },
  {
    method: 'POST',
    pattern: /^\/artist\/artists\/(\d+)\/audit$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有资料审核的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      if (record.auditStatus !== 'pending') {
        bizFail(ctx.res, 400, '仅"待审核"的歌手可执行资料审核')
        return
      }
      const action = ctx.body.action === 'approve' ? 'approve' : 'reject'
      const reason = String(ctx.body.reason ?? '').trim()
      if (action === 'reject' && !reason) {
        bizFail(ctx.res, 400, '驳回时必须填写驳回原因')
        return
      }
      record.auditRecords.unshift({
        id: artistOpSeq++,
        status: action === 'approve' ? 'approved' : 'rejected',
        auditor: operator.username,
        comment: action === 'approve' ? reason || '资料完整，审核通过' : reason,
        time: nowText(),
      })
      if (action === 'approve') {
        record.auditStatus = 'approved'
        // 审核通过后自动进入展示状态（用户端可见），后续可手动隐藏
        record.visibility = 'visible'
        record.lastAuditComment = undefined
        artistOp(record, operator.username, '审核通过', `「${record.name}」资料审核通过`)
      } else {
        record.auditStatus = 'rejected'
        record.visibility = 'hidden'
        record.lastAuditComment = reason
        artistOp(record, operator.username, '审核驳回', `「${record.name}」资料审核驳回：${reason}`)
      }
      record.updateTime = nowText()
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/artist\/artists\/(\d+)\/visibility$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有切换展示状态的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      const visible = ctx.body.visible === true
      if (visible && record.auditStatus !== 'approved') {
        bizFail(ctx.res, 400, '仅"审核通过"的歌手可设为展示中')
        return
      }
      record.visibility = visible ? 'visible' : 'hidden'
      record.updateTime = nowText()
      artistOp(
        record,
        operator.username,
        visible ? '展示' : '隐藏',
        `${visible ? '展示' : '隐藏'}歌手「${record.name}」`,
      )
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/artist\/artists\/(\d+)\/songs$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:view')) {
        bizFail(ctx.res, 403, '没有查看歌手的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      ok(ctx.res, artistSongRelations[record.id] ?? [])
    },
  },
  {
    method: 'POST',
    pattern: /^\/artist\/artists\/(\d+)\/songs$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有维护关联歌曲的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      const songId = Number(ctx.body.songId ?? 0)
      const relation = String(ctx.body.relation ?? 'collab')
      if (!(relation in SONG_RELATION_META)) {
        bizFail(ctx.res, 400, '关联关系不合法')
        return
      }
      const song = musicSongs.find((item) => item.id === songId)
      if (!song) {
        bizFail(ctx.res, 404, '歌曲不存在')
        return
      }
      const list = artistSongRelations[record.id] ?? (artistSongRelations[record.id] = [])
      if (list.some((item) => item.songId === songId)) {
        bizFail(ctx.res, 409, `歌曲「${song.name}」已关联该歌手`)
        return
      }
      list.push({
        songId,
        songName: song.name,
        albumName: song.albumName,
        durationSec: song.durationSec,
        status: song.status,
        relation: relation as SongRelationType,
      })
      refreshArtistCounts(record)
      record.updateTime = nowText()
      artistOp(
        record,
        operator.username,
        '关联歌曲',
        `以「${SONG_RELATION_META[relation as SongRelationType]}」关联歌曲「${song.name}」`,
      )
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/artist\/artists\/(\d+)\/songs\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有维护关联歌曲的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      const songId = Number(ctx.params[1])
      const item = (artistSongRelations[record.id] ?? []).find((row) => row.songId === songId)
      if (!item) {
        bizFail(ctx.res, 404, '该歌手未关联此歌曲')
        return
      }
      const relation = String(ctx.body.relation ?? '')
      if (!(relation in SONG_RELATION_META)) {
        bizFail(ctx.res, 400, '关联关系不合法')
        return
      }
      // 业务规则：每首被引用的歌曲至少一个主唱（降级最后一个主唱时拦截）
      if (item.relation === 'lead' && relation !== 'lead' && leadCountOf(songId) <= 1) {
        bizFail(
          ctx.res,
          400,
          `歌曲「${item.songName}」当前仅有此歌手作为主唱，请先为歌曲指定其他主唱`,
        )
        return
      }
      item.relation = relation as SongRelationType
      record.updateTime = nowText()
      artistOp(
        record,
        operator.username,
        '调整关联',
        `歌曲「${item.songName}」关联关系调整为「${SONG_RELATION_META[relation as SongRelationType]}」`,
      )
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/artist\/artists\/(\d+)\/songs\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有维护关联歌曲的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      const songId = Number(ctx.params[1])
      const list = artistSongRelations[record.id] ?? []
      const index = list.findIndex((row) => row.songId === songId)
      if (index < 0) {
        bizFail(ctx.res, 404, '该歌手未关联此歌曲')
        return
      }
      const item = list[index]
      if (!item) return
      // 业务规则：解除最后一个"主唱"关联时拦截，保证歌曲始终有主唱
      if (item.relation === 'lead' && leadCountOf(songId) <= 1) {
        bizFail(ctx.res, 400, `解除后歌曲「${item.songName}」将没有主唱，请先为该歌曲指定其他主唱`)
        return
      }
      list.splice(index, 1)
      refreshArtistCounts(record)
      record.updateTime = nowText()
      artistOp(record, operator.username, '解除关联', `解除歌曲「${item.songName}」的关联`)
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/artist\/artists\/(\d+)\/albums$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:view')) {
        bizFail(ctx.res, 403, '没有查看歌手的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      ok(ctx.res, artistAlbumRelations[record.id] ?? [])
    },
  },
  {
    method: 'POST',
    pattern: /^\/artist\/artists\/(\d+)\/albums$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有维护关联专辑的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      const albumId = Number(ctx.body.albumId ?? 0)
      const relation = String(ctx.body.relation ?? 'guest')
      if (!(relation in ALBUM_RELATION_META)) {
        bizFail(ctx.res, 400, '参与关系不合法')
        return
      }
      const album = ARTIST_ALBUMS.find((item) => item.id === albumId)
      if (!album) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      const list = artistAlbumRelations[record.id] ?? (artistAlbumRelations[record.id] = [])
      if (list.some((item) => item.albumId === albumId)) {
        bizFail(ctx.res, 409, `专辑「${album.name}」已关联该歌手`)
        return
      }
      list.push({
        albumId,
        albumName: album.name,
        releaseDate: album.releaseDate,
        albumType: album.albumType,
        relation: relation as AlbumRelationType,
      })
      refreshArtistCounts(record)
      record.updateTime = nowText()
      artistOp(
        record,
        operator.username,
        '关联专辑',
        `以「${ALBUM_RELATION_META[relation as AlbumRelationType]}」参与专辑「${album.name}」`,
      )
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/artist\/artists\/(\d+)\/albums\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有维护关联专辑的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      const albumId = Number(ctx.params[1])
      const item = (artistAlbumRelations[record.id] ?? []).find((row) => row.albumId === albumId)
      if (!item) {
        bizFail(ctx.res, 404, '该歌手未参与此专辑')
        return
      }
      const relation = String(ctx.body.relation ?? '')
      if (!(relation in ALBUM_RELATION_META)) {
        bizFail(ctx.res, 400, '参与关系不合法')
        return
      }
      item.relation = relation as AlbumRelationType
      record.updateTime = nowText()
      artistOp(
        record,
        operator.username,
        '调整关系',
        `专辑「${item.albumName}」参与关系调整为「${ALBUM_RELATION_META[relation as AlbumRelationType]}」`,
      )
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/artist\/artists\/(\d+)\/albums\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有维护关联专辑的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      const albumId = Number(ctx.params[1])
      const list = artistAlbumRelations[record.id] ?? []
      const index = list.findIndex((row) => row.albumId === albumId)
      if (index < 0) {
        bizFail(ctx.res, 404, '该歌手未参与此专辑')
        return
      }
      const item = list[index]
      if (!item) return
      list.splice(index, 1)
      refreshArtistCounts(record)
      record.updateTime = nowText()
      artistOp(record, operator.username, '解除关联', `解除专辑「${item.albumName}」的参与关系`)
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/artist\/artists\/(\d+)\/aliases$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:operate')) {
        bizFail(ctx.res, 403, '没有维护别名的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      // 业务规则："待审核"资料锁定，别名不可维护（前端按钮同样禁用并提示原因）
      if (record.auditStatus === 'pending') {
        bizFail(ctx.res, 400, '"待审核"的歌手资料已锁定，请先完成审核再维护别名')
        return
      }
      const rows =
        (ctx.body.aliases as Array<{
          id?: number
          type?: string
          name?: string
          isPrimary?: boolean
        }>) ?? []
      // 校验：类型合法、名称非空、同类型同名不重复
      const seen = new Set<string>()
      for (const row of rows) {
        const name = String(row.name ?? '').trim()
        const type = String(row.type ?? '')
        if (!name || !(type in ALIAS_TYPE_META)) {
          bizFail(ctx.res, 400, '别名类型与名称为必填项')
          return
        }
        const key = `${type}:${name}`
        if (seen.has(key)) {
          bizFail(ctx.res, 409, `别名「${name}」重复`)
          return
        }
        seen.add(key)
      }
      let primaryAssigned = false
      record.aliases = rows.map((row) => {
        // 主别名最多一个：客户端可能多选，服务端保序取第一个
        const isPrimary = row.isPrimary === true && !primaryAssigned
        if (isPrimary) primaryAssigned = true
        return {
          id: Number(row.id) > 0 ? Number(row.id) : nextAliasId(),
          type: String(row.type) as ArtistAliasType,
          name: String(row.name).trim(),
          isPrimary,
        }
      })
      // 保底：未设置主别名时取第一行
      const firstAlias = record.aliases[0]
      if (firstAlias && !record.aliases.some((alias) => alias.isPrimary)) {
        firstAlias.isPrimary = true
      }
      // stage 类型别名与歌手艺名保持同步
      const stageAlias = record.aliases.find((alias) => alias.type === 'stage')
      if (stageAlias) record.stageName = stageAlias.name
      record.updateTime = nowText()
      artistOp(
        record,
        operator.username,
        '更新别名',
        `更新「${record.name}」别名与检索词（共 ${record.aliases.length} 条）`,
      )
      ok(ctx.res, record.aliases)
    },
  },
  {
    method: 'GET',
    pattern: /^\/artist\/categories$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:view')) {
        bizFail(ctx.res, 403, '没有查看歌手的权限')
        return
      }
      // 引用数动态计算，保证与歌手数据自洽（删除 / 禁用时的"影响范围"提示）
      ok(
        ctx.res,
        ARTIST_CATEGORIES.map((item) => ({ ...item, artistCount: categoryUsageCount(item.id) })),
      )
    },
  },
  {
    method: 'POST',
    pattern: /^\/artist\/categories$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:category')) {
        bizFail(ctx.res, 403, '没有维护分类的权限')
        return
      }
      const name = String(ctx.body.name ?? '').trim()
      if (!name) {
        bizFail(ctx.res, 400, '分类名称为必填项')
        return
      }
      if (ARTIST_CATEGORIES.some((item) => item.name === name)) {
        bizFail(ctx.res, 409, `分类「${name}」已存在`)
        return
      }
      const maxSort = Math.max(0, ...ARTIST_CATEGORIES.map((item) => item.sort))
      ARTIST_CATEGORIES.push({
        id: nextId(ARTIST_CATEGORIES),
        name,
        sort: Number(ctx.body.sort) || maxSort + 1,
        status: 'enabled',
        remark: String(ctx.body.remark ?? ''),
      })
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/artist\/categories\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:category')) {
        bizFail(ctx.res, 403, '没有维护分类的权限')
        return
      }
      const category = ARTIST_CATEGORIES.find((item) => item.id === Number(ctx.params[0]))
      if (!category) {
        bizFail(ctx.res, 404, '分类不存在')
        return
      }
      const newName = String(ctx.body.name ?? '').trim()
      if (
        newName &&
        ARTIST_CATEGORIES.some((item) => item.name === newName && item.id !== category.id)
      ) {
        bizFail(ctx.res, 409, `分类「${newName}」已存在`)
        return
      }
      if (newName) category.name = newName
      if (ctx.body.sort !== undefined && Number(ctx.body.sort) > 0)
        category.sort = Number(ctx.body.sort)
      if (ctx.body.status === 'enabled' || ctx.body.status === 'disabled')
        category.status = ctx.body.status
      if (ctx.body.remark !== undefined) category.remark = String(ctx.body.remark)
      // 分类改名后同步所有歌手的分类名冗余字段
      artists.forEach(syncArtistCategoryNames)
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/artist\/categories\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:category')) {
        bizFail(ctx.res, 403, '没有维护分类的权限')
        return
      }
      const category = ARTIST_CATEGORIES.find((item) => item.id === Number(ctx.params[0]))
      if (!category) {
        bizFail(ctx.res, 404, '分类不存在')
        return
      }
      // 被引用时拦截并提示影响范围（前端同样在确认框中提示）
      const count = categoryUsageCount(category.id)
      if (count > 0) {
        bizFail(
          ctx.res,
          400,
          `分类「${category.name}」被 ${count} 位歌手引用，无法删除，请先解除引用`,
        )
        return
      }
      ARTIST_CATEGORIES.splice(ARTIST_CATEGORIES.indexOf(category), 1)
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/artist\/song-options$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:view')) {
        bizFail(ctx.res, 403, '没有查看歌手的权限')
        return
      }
      // 可关联的歌曲：仅"审核通过 / 已上架"的歌曲
      ok(
        ctx.res,
        musicSongs
          .filter((item) => item.status === 'online' || item.status === 'approved')
          .map((item) => ({
            id: item.id,
            name: item.name,
            albumName: item.albumName,
            durationSec: item.durationSec,
            status: item.status,
          })),
      )
    },
  },
  {
    method: 'GET',
    pattern: /^\/artist\/album-options$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:view')) {
        bizFail(ctx.res, 403, '没有查看歌手的权限')
        return
      }
      ok(ctx.res, ARTIST_ALBUMS)
    },
  },
  {
    // 批量调整标签：异步任务；"待审核"的歌手资料锁定，将被跳过并计入失败
    method: 'POST',
    pattern: /^\/artist\/artists\/batch\/tags$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:import')) {
        bizFail(ctx.res, 403, '没有批量调整标签的权限')
        return
      }
      const ids = ((ctx.body.ids as number[]) ?? []).map(Number)
      const tags = ((ctx.body.tags as string[]) ?? [])
        .map((tag) => String(tag).trim())
        .filter(Boolean)
      const mode =
        ctx.body.mode === 'remove' ? 'remove' : ctx.body.mode === 'replace' ? 'replace' : 'append'
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要调整的歌手')
        return
      }
      if (tags.length === 0) {
        bizFail(ctx.res, 400, '请选择要调整的标签')
        return
      }
      const modeLabel = mode === 'append' ? '追加' : mode === 'remove' ? '移除' : '覆盖'
      const taskId = `atag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const entry: ArtistTaskEntry = {
        createdAt: Date.now(),
        successCount: 0,
        failCount: 0,
        failures: [],
        importResult: null,
        fileUrl: null,
      }
      // 落库延迟到任务完成时执行（见 ArtistTaskEntry.commit），完成前歌手数据不变
      entry.commit = () => {
        const failures: Array<{ id: number; name: string; reason: string }> = []
        let success = 0
        ids.forEach((id) => {
          const record = artists.find((item) => item.id === id)
          if (!record) {
            failures.push({ id, name: `歌手 ${id}`, reason: '歌手不存在' })
            return
          }
          if (record.auditStatus === 'pending') {
            failures.push({ id, name: record.name, reason: '待审核资料锁定，已跳过' })
            return
          }
          if (mode === 'append') {
            record.tags = [...new Set([...record.tags, ...tags])]
          } else if (mode === 'remove') {
            record.tags = record.tags.filter((tag) => !tags.includes(tag))
          } else {
            record.tags = [...tags]
          }
          record.updateTime = nowText()
          artistOp(
            record,
            operator.username,
            '批量标签',
            `${modeLabel}标签：${tags.length > 0 ? tags.join('、') : '（无）'}`,
          )
          success++
        })
        entry.successCount = success
        entry.failCount = failures.length
        entry.failures = failures
        entry.fileUrl = failures.length > 0 ? `/mock-files/batch-tag-fail-${taskId}.csv` : null
      }
      artistTasks.set(taskId, entry)
      ok(ctx.res, { taskId })
    },
  },
  {
    // 批量导入：模拟解析上传文件，10 行成功（生成草稿歌手）、2 行失败（含错误行明细）
    method: 'POST',
    pattern: /^\/artist\/artists\/import$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:import')) {
        bizFail(ctx.res, 403, '没有批量导入的权限')
        return
      }
      const fileName = String(ctx.body.fileName ?? 'artists.xlsx')
      // 失败重试：仅重新导入指定行号（视为用户已修正错误行），不重复导入已成功的行
      const retryRows = Array.isArray(ctx.body.retryRows)
        ? (ctx.body.retryRows as unknown[]).map(Number).filter((row) => Number.isFinite(row))
        : []
      const baseName = fileName.replace(/\.[^.]+$/, '')
      // 闭包内无法继承 operator 的非空收窄，先提取用户名
      const operatorName = operator.username
      const taskId = `aimp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const entry: ArtistTaskEntry = {
        createdAt: Date.now(),
        successCount: 0,
        failCount: 0,
        failures: [],
        importResult: null,
        fileUrl: null,
      }

      /** 生成一条"批量导入"的草稿歌手（落库延迟到任务完成时执行） */
      function createImported(name: string): void {
        const id = nextId(artists)
        const record: ArtistRecord = {
          id,
          name,
          stageName: name,
          avatar: '',
          region: '中国大陆',
          gender: 1,
          birthday: '',
          debutDate: '',
          company: '',
          tags: [],
          description: '由批量导入创建，请补全资料后提交审核。',
          categoryIds: [],
          categoryNames: [],
          auditStatus: 'draft',
          visibility: 'hidden',
          songCount: 0,
          albumCount: 0,
          createTime: nowText(),
          updateTime: nowText(),
          operator: operatorName,
          aliases: [],
          auditRecords: [],
          operationRecords: [
            {
              id: artistOpSeq++,
              operator: operatorName,
              action: '批量导入',
              detail: `由文件「${fileName}」导入`,
              time: nowText(),
            },
          ],
        }
        artists.unshift(record)
      }

      entry.commit = () => {
        if (retryRows.length > 0) {
          retryRows.forEach((row) => createImported(`导入歌手 ${baseName}-重试-${row}`))
          entry.importResult = {
            total: retryRows.length,
            successCount: retryRows.length,
            failCount: 0,
            errors: [],
          }
          entry.successCount = retryRows.length
          entry.fileUrl = null
          return
        }
        // 模拟解析上传文件：10 行成功（生成草稿歌手）、2 行失败（含错误行明细）
        const errors = [
          { row: 3, name: '第 3 行歌手', message: '歌手姓名为空' },
          {
            row: 7,
            name: '第 7 行歌手',
            message:
              '地区不在支持范围内（中国大陆 / 中国台湾 / 中国香港 / 日本 / 韩国 / 欧美 / 东南亚）',
          },
        ]
        const successCount = 10
        for (let i = 0; i < successCount; i++) {
          // 成功行生成草稿歌手，可在列表中筛选"草稿"查看
          createImported(`导入歌手 ${baseName}-${i + 1}`)
        }
        entry.importResult = {
          total: successCount + errors.length,
          successCount,
          failCount: errors.length,
          errors,
        }
        entry.successCount = successCount
        entry.failCount = errors.length
        entry.fileUrl = `/mock-files/import-errors-${taskId}.csv`
      }
      artistTasks.set(taskId, entry)
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/artist\/tasks\/([\w-]+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      const task = artistTasks.get(ctx.params[0] ?? '')
      if (!task) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      // 模拟异步任务：约 3.5 秒完成
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 3500) * 100))
      if (progress >= 100) {
        // 首次到达完成态时执行落库回调（模拟后台任务真正完成时写入数据）
        if (task.commit) {
          const commit = task.commit
          task.commit = undefined
          commit()
        }
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'success',
          progress: 100,
          successCount: task.successCount,
          failCount: task.failCount,
          failures: task.failures,
          importResult: task.importResult,
          failureFileUrl: task.fileUrl,
        })
      } else {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'processing',
          progress,
          successCount: 0,
          failCount: 0,
          failures: [],
          importResult: null,
          failureFileUrl: null,
        })
      }
    },
  },
  {
    method: 'GET',
    pattern: /^\/artist\/artists\/(\d+)\/audit-records$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:view')) {
        bizFail(ctx.res, 403, '没有查看歌手的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      ok(ctx.res, record.auditRecords)
    },
  },
  {
    method: 'GET',
    pattern: /^\/artist\/artists\/(\d+)\/operation-records$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'artist:view')) {
        bizFail(ctx.res, 403, '没有查看歌手的权限')
        return
      }
      const record = artists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌手不存在')
        return
      }
      ok(ctx.res, record.operationRecords)
    },
  },

  // ===== 专辑管理：专辑全生命周期（契约见 src/views/album/types.ts） =====
  // 权限：album:view 查看 / album:operate 资料与曲目维护、展示控制、版本管理、删除 /
  //       album:import 批量导入
  {
    method: 'GET',
    pattern: /^\/album\/albums$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:view')) {
        bizFail(ctx.res, 403, '没有查看专辑的权限')
        return
      }
      const name = (ctx.query.get('name') ?? '').trim().toLowerCase()
      const artist = (ctx.query.get('artist') ?? '').trim().toLowerCase()
      const releaseDateStart = ctx.query.get('releaseDateStart')
      const releaseDateEnd = ctx.query.get('releaseDateEnd')
      const albumType = ctx.query.get('albumType')
      const versionType = ctx.query.get('versionType')
      const status = ctx.query.get('status')
      const completeness = ctx.query.get('completeness')
      const createTimeStart = ctx.query.get('createTimeStart')
      const createTimeEnd = ctx.query.get('createTimeEnd')

      let list = albums.map((record) => toVoAlbum(record))
      if (name) list = list.filter((item) => item.name.toLowerCase().includes(name))
      if (artist) {
        list = list.filter((item) =>
          item.artistNames.some((itemName) => itemName.toLowerCase().includes(artist)),
        )
      }
      if (releaseDateStart) list = list.filter((item) => item.releaseDate >= releaseDateStart)
      if (releaseDateEnd) list = list.filter((item) => item.releaseDate <= releaseDateEnd)
      if (albumType) list = list.filter((item) => item.albumType === albumType)
      if (versionType) list = list.filter((item) => item.versionType === versionType)
      if (status) list = list.filter((item) => item.status === status)
      if (completeness) list = list.filter((item) => item.completenessStatus === completeness)
      if (createTimeStart)
        list = list.filter((item) => item.createTime >= `${createTimeStart} 00:00:00`)
      if (createTimeEnd)
        list = list.filter((item) => item.createTime <= `${createTimeEnd} 23:59:59`)

      list = applySort(
        list,
        ctx.query.get('sortField') ?? 'updateTime',
        ctx.query.get('sortOrder') ?? 'DESC',
      )
      const page = Math.max(1, Number(ctx.query.get('page')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      ok(ctx.res, { list: paginate(list, page, pageSize).list, total: list.length, page, pageSize })
    },
  },
  {
    method: 'GET',
    pattern: /^\/album\/albums\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:view')) {
        bizFail(ctx.res, 403, '没有查看专辑的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      // 详情携带提交展示的检查记录（完整性 Tab 展示最近一次放行 / 拦截）
      ok(ctx.res, { ...toVoAlbum(record), auditRecords: record.auditRecords })
    },
  },
  {
    method: 'POST',
    pattern: /^\/album\/albums$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有创建专辑的权限')
        return
      }
      const name = String(ctx.body.name ?? '').trim()
      if (!name) {
        bizFail(ctx.res, 400, '专辑名称为必填项')
        return
      }
      if (albums.some((item) => item.name === name)) {
        bizFail(ctx.res, 409, `专辑「${name}」已存在`)
        return
      }
      const submitForShow = ctx.body.submitForShow === true
      const artistIds = ((ctx.body.artistIds as number[]) ?? []).map(Number)
      const record: AlbumRecord = {
        id: nextId(albums),
        name,
        cover: String(ctx.body.cover ?? ''),
        artistIds,
        artistNames: artistIds.map(
          (id) => artists.find((item) => item.id === id)?.name ?? `歌手${id}`,
        ),
        releaseDate: String(ctx.body.releaseDate ?? ''),
        albumType: String(ctx.body.albumType ?? '录音室专辑'),
        versionType: String(ctx.body.versionType ?? '标准版'),
        language: String(ctx.body.language ?? '国语'),
        company: String(ctx.body.company ?? ''),
        copyright: String(ctx.body.copyright ?? ''),
        description: String(ctx.body.description ?? ''),
        status: 'draft',
        // 新建专辑先隐藏，提交展示并通过完整性检查后才可见
        visibility: 'hidden',
        groupKey: name,
        isMain: true,
        trackCount: 0,
        completenessStatus: 'complete',
        createTime: nowText(),
        updateTime: nowText(),
        operator: operator.username,
        auditRecords: [],
        operationRecords: [],
      }
      albumOp(record, operator.username, '创建', `创建专辑「${record.name}」`)
      if (submitForShow) {
        // 提交展示：触发完整性检查；不通过则落库为草稿并返回缺失项明细（便于逐项修正）
        const completeness = getCompleteness(record)
        if (completeness.status !== 'complete') {
          record.auditRecords.unshift(albumAuditRecord('blocked', completeness.summary))
          albumOp(
            record,
            operator.username,
            '提交展示',
            `专辑「${record.name}」提交展示被拦截：${completeness.summary}`,
          )
          albums.unshift(record)
          bizFail(ctx.res, 400, completeness.summary)
          return
        }
        record.status = 'published'
        record.visibility = 'visible'
        record.auditRecords.unshift(albumAuditRecord('passed', '完整性检查通过，已提交展示'))
        albumOp(
          record,
          operator.username,
          '提交展示',
          `专辑「${record.name}」提交展示（完整性检查通过）`,
        )
      }
      albums.unshift(record)
      ok(ctx.res, { id: record.id })
    },
  },
  {
    method: 'PUT',
    pattern: /^\/album\/albums\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有编辑专辑的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      const oldName = record.name
      record.name = String(ctx.body.name ?? record.name).trim() || record.name
      record.cover = String(ctx.body.cover ?? record.cover)
      record.releaseDate = String(ctx.body.releaseDate ?? record.releaseDate)
      record.description = String(ctx.body.description ?? record.description)
      record.artistIds = ((ctx.body.artistIds as number[]) ?? record.artistIds).map(Number)
      record.artistNames = record.artistIds.map(
        (id) => artists.find((item) => item.id === id)?.name ?? `歌手${id}`,
      )
      record.albumType = String(ctx.body.albumType ?? record.albumType)
      record.versionType = String(ctx.body.versionType ?? record.versionType)
      record.language = String(ctx.body.language ?? record.language)
      record.company = String(ctx.body.company ?? record.company)
      record.copyright = String(ctx.body.copyright ?? record.copyright)
      // 独立专辑改名时同步版本组标识（组内版本不受影响）
      if (record.groupKey === oldName) record.groupKey = record.name
      const submitForShow = ctx.body.submitForShow === true
      if (submitForShow && record.status === 'draft') {
        // 提交展示：字段先落库（便于逐项修正），完整性不通过则保持草稿并返回原因
        const completeness = getCompleteness(record)
        if (completeness.status !== 'complete') {
          record.auditRecords.unshift(albumAuditRecord('blocked', completeness.summary))
          record.updateTime = nowText()
          albumOp(
            record,
            operator.username,
            '提交展示',
            `专辑「${record.name}」提交展示被拦截：${completeness.summary}`,
          )
          bizFail(ctx.res, 400, completeness.summary)
          return
        }
        record.status = 'published'
        record.visibility = 'visible'
        record.auditRecords.unshift(albumAuditRecord('passed', '完整性检查通过，已提交展示'))
        albumOp(
          record,
          operator.username,
          '提交展示',
          `专辑「${record.name}」提交展示（完整性检查通过）`,
        )
      } else {
        albumOp(record, operator.username, '编辑', `编辑专辑「${record.name}」资料`)
      }
      record.updateTime = nowText()
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/album\/albums$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有删除专辑的权限')
        return
      }
      const ids = (ctx.query.get('ids') ?? '')
        .split(',')
        .map(Number)
        .filter((id) => Number.isFinite(id))
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要删除的专辑')
        return
      }
      ids.forEach((id) => {
        const record = albums.find((item) => item.id === id)
        if (!record) return
        albums.splice(albums.indexOf(record), 1)
        delete albumSongs[id]
        // 同步移除歌手模块中的反向"参与专辑"关系
        Object.values(artistAlbumRelations).forEach((list) => {
          const index = (list ?? []).findIndex((relation) => relation.albumId === id)
          if (index >= 0) list?.splice(index, 1)
        })
      })
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/album\/albums\/(\d+)\/visibility$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有切换展示状态的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      const visible = ctx.body.visible === true
      if (visible) {
        // 业务规则：已提交 + 完整性检查通过才可展示（批量展示同样受此约束）
        const reason = showBlockReason(record)
        if (reason) {
          bizFail(ctx.res, 400, reason)
          return
        }
      }
      record.visibility = visible ? 'visible' : 'hidden'
      record.updateTime = nowText()
      albumOp(
        record,
        operator.username,
        visible ? '展示' : '隐藏',
        `${visible ? '展示' : '隐藏'}专辑「${record.name}」`,
      )
      ok(ctx.res)
    },
  },
  {
    method: 'POST',
    pattern: /^\/album\/albums\/batch\/(show|hide)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有批量展示操作的权限')
        return
      }
      const show = ctx.params[0] === 'show'
      const ids = ((ctx.body.ids as number[]) ?? []).map(Number)
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要操作的专辑')
        return
      }
      const taskId = `alb-${show ? 'show' : 'hide'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const entry: AlbumTaskEntry = {
        createdAt: Date.now(),
        successCount: 0,
        failCount: 0,
        failures: [],
        importResult: null,
        checkResults: null,
        fileUrl: null,
      }
      entry.commit = () => {
        const failures: Array<{ id: number; name: string; reason: string }> = []
        let success = 0
        ids.forEach((id) => {
          const record = albums.find((item) => item.id === id)
          if (!record) {
            failures.push({ id, name: `专辑 ${id}`, reason: '专辑不存在' })
            return
          }
          if (show) {
            const reason = showBlockReason(record)
            if (reason) {
              failures.push({ id, name: record.name, reason })
              return
            }
            record.visibility = 'visible'
          } else {
            if (record.visibility !== 'visible') {
              failures.push({ id, name: record.name, reason: '已是隐藏状态，无需重复操作' })
              return
            }
            record.visibility = 'hidden'
          }
          record.updateTime = nowText()
          albumOp(
            record,
            operator.username,
            show ? '展示' : '隐藏',
            `批量${show ? '展示' : '隐藏'}：专辑「${record.name}」`,
          )
          success++
        })
        entry.successCount = success
        entry.failCount = failures.length
        entry.failures = failures
        entry.fileUrl = failures.length > 0 ? `/mock-files/batch-show-fail-${taskId}.csv` : null
      }
      albumTasks.set(taskId, entry)
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'POST',
    pattern: /^\/album\/albums\/batch\/validate$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有批量校验的权限')
        return
      }
      const ids = ((ctx.body.ids as number[]) ?? []).map(Number)
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要校验的专辑')
        return
      }
      const taskId = `alb-val-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const entry: AlbumTaskEntry = {
        createdAt: Date.now(),
        successCount: 0,
        failCount: 0,
        failures: [],
        importResult: null,
        checkResults: null,
        fileUrl: null,
      }
      // 校验为只读操作：完成时汇总每张专辑的完整性缺失项与关联校验问题
      entry.commit = () => {
        const failures: Array<{ id: number; name: string; reason: string }> = []
        const checkResults: Array<{
          albumId: number
          albumName: string
          completenessStatus: string
          issues: string[]
        }> = []
        ids.forEach((id) => {
          const record = albums.find((item) => item.id === id)
          if (!record) {
            failures.push({ id, name: `专辑 ${id}`, reason: '专辑不存在' })
            return
          }
          const completeness = getCompleteness(record)
          const validation = buildValidation(record)
          const issues = [
            ...completeness.items
              .filter((item) => item.status !== 'pass')
              .map((item) => `${item.label}：${item.detail}`),
            ...validation.items
              .filter((item) => item.status !== 'pass')
              .map(
                (item) =>
                  `${item.label}（${item.status === 'error' ? '错误' : '警告'}）：${item.message}`,
              ),
          ]
          checkResults.push({
            albumId: record.id,
            albumName: record.name,
            completenessStatus: completeness.status,
            issues,
          })
        })
        entry.checkResults = checkResults
        entry.successCount = checkResults.length
        entry.failCount = failures.length
        entry.failures = failures
      }
      albumTasks.set(taskId, entry)
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/album\/albums\/(\d+)\/songs$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:view')) {
        bizFail(ctx.res, 403, '没有查看专辑的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      const tracks = [...(albumSongs[record.id] ?? [])].sort((a, b) => a.orderNo - b.orderNo)
      ok(ctx.res, tracks)
    },
  },
  {
    method: 'POST',
    pattern: /^\/album\/albums\/(\d+)\/songs$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有维护曲目的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      const songId = Number(ctx.body.songId ?? 0)
      const song = musicSongs.find((item) => item.id === songId)
      if (!song || song.status === 'deleted') {
        bizFail(ctx.res, 404, '歌曲不存在或已删除')
        return
      }
      const list = albumSongs[record.id] ?? (albumSongs[record.id] = [])
      if (list.some((item) => item.songId === songId)) {
        bizFail(ctx.res, 409, `歌曲「${song.name}」已在曲目列表中`)
        return
      }
      // 追加到末尾：序号 = 现有最大序号 + 1
      const maxOrder = Math.max(0, ...list.map((item) => item.orderNo))
      list.push({
        songId,
        songName: song.name,
        artistNames: song.artistNames,
        durationSec: song.durationSec,
        status: song.status,
        orderNo: maxOrder + 1,
      })
      record.updateTime = nowText()
      albumOp(
        record,
        operator.username,
        '关联曲目',
        `关联歌曲「${song.name}」为第 ${maxOrder + 1} 轨`,
      )
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/album\/albums\/(\d+)\/songs\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有维护曲目的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      const songId = Number(ctx.params[1])
      const list = albumSongs[record.id] ?? []
      const index = list.findIndex((item) => item.songId === songId)
      if (index < 0) {
        bizFail(ctx.res, 404, '该专辑未关联此歌曲')
        return
      }
      const track = list[index]
      if (!track) return
      list.splice(index, 1)
      record.updateTime = nowText()
      albumOp(record, operator.username, '移除曲目', `移除歌曲「${track.songName}」的关联`)
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/album\/albums\/(\d+)\/songs\/order$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有维护曲目的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      const songIds = ((ctx.body.songIds as number[]) ?? []).map(Number)
      const list = albumSongs[record.id] ?? []
      // 关联校验：目标顺序必须与现有曲目集合一致且无重复
      const hasDup = new Set(songIds).size !== songIds.length
      const sameSet =
        !hasDup &&
        songIds.length === list.length &&
        songIds.every((songId) => list.some((item) => item.songId === songId))
      if (!sameSet) {
        bizFail(ctx.res, 400, '曲目序号存在重复或与当前曲目不一致，请调整后重试')
        return
      }
      albumSongs[record.id] = songIds.map((songId, index) => {
        const track = list.find((item) => item.songId === songId)
        return { ...(track as (typeof list)[number]), orderNo: index + 1 }
      })
      record.updateTime = nowText()
      albumOp(
        record,
        operator.username,
        '保存排序',
        `调整专辑「${record.name}」曲目顺序（共 ${songIds.length} 轨）`,
      )
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/album\/albums\/(\d+)\/versions$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:view')) {
        bizFail(ctx.res, 403, '没有查看专辑的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      // 同 groupKey 的全部版本（含各版本曲目，用于差异对比）
      const versions = albums
        .filter((item) => item.groupKey === record.groupKey)
        .map((item) => ({
          albumId: item.id,
          name: item.name,
          versionType: item.versionType,
          releaseDate: item.releaseDate,
          isMain: item.isMain,
          trackCount: (albumSongs[item.id] ?? []).length,
          tracks: [...(albumSongs[item.id] ?? [])]
            .sort((a, b) => a.orderNo - b.orderNo)
            .map((track) => ({ orderNo: track.orderNo, songName: track.songName })),
        }))
        .sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.albumId - b.albumId)
      ok(ctx.res, { groupKey: record.groupKey, versions })
    },
  },
  {
    method: 'PUT',
    pattern: /^\/album\/albums\/(\d+)\/main-version$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:operate')) {
        bizFail(ctx.res, 403, '没有维护版本的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      if (record.isMain) {
        bizFail(ctx.res, 400, '该专辑已是本版本组的主版本')
        return
      }
      // 同组仅一个主版本：先清除其余，再设置当前
      albums
        .filter((item) => item.groupKey === record.groupKey)
        .forEach((item) => {
          item.isMain = item.id === record.id
        })
      albums
        .filter((item) => item.groupKey === record.groupKey)
        .forEach((item) => {
          albumOp(
            item,
            operator.username,
            '版本调整',
            item.id === record.id
              ? `「${item.name}」被设为版本组「${record.groupKey}」的主版本`
              : `「${item.name}」不再作为版本组「${record.groupKey}」的主版本`,
          )
          item.updateTime = nowText()
        })
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/album\/albums\/(\d+)\/completeness$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:view')) {
        bizFail(ctx.res, 403, '没有查看专辑的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      ok(ctx.res, getCompleteness(record))
    },
  },
  {
    method: 'GET',
    pattern: /^\/album\/albums\/(\d+)\/validation$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:view')) {
        bizFail(ctx.res, 403, '没有查看专辑的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      ok(ctx.res, buildValidation(record))
    },
  },
  {
    method: 'GET',
    pattern: /^\/album\/song-options$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:view')) {
        bizFail(ctx.res, 403, '没有查看专辑的权限')
        return
      }
      // 可关联的歌曲：仅"审核通过 / 已上架"的歌曲
      ok(
        ctx.res,
        musicSongs
          .filter((item) => item.status === 'online' || item.status === 'approved')
          .map((item) => ({
            id: item.id,
            name: item.name,
            artistNames: item.artistNames,
            albumName: item.albumName,
            durationSec: item.durationSec,
            status: item.status,
          })),
      )
    },
  },
  {
    // 批量导入：模拟解析上传文件，8 行成功（生成草稿专辑）、2 行失败（含错误行明细）
    method: 'POST',
    pattern: /^\/album\/albums\/import$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:import')) {
        bizFail(ctx.res, 403, '没有批量导入的权限')
        return
      }
      const fileName = String(ctx.body.fileName ?? 'albums.xlsx')
      const retryRows = Array.isArray(ctx.body.retryRows)
        ? (ctx.body.retryRows as unknown[]).map(Number).filter((row) => Number.isFinite(row))
        : []
      const baseName = fileName.replace(/\.[^.]+$/, '')
      // 闭包内无法继承 operator 的非空收窄，先提取用户名
      const operatorName = operator.username
      const taskId = `alimp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const entry: AlbumTaskEntry = {
        createdAt: Date.now(),
        successCount: 0,
        failCount: 0,
        failures: [],
        importResult: null,
        checkResults: null,
        fileUrl: null,
      }

      /** 生成一条"批量导入"的草稿专辑（无曲目 → 完整性为"缺失必填项"） */
      function createImported(name: string): void {
        const id = nextId(albums)
        const record: AlbumRecord = {
          id,
          name,
          cover: '',
          artistIds: [],
          artistNames: [],
          releaseDate: nowText().slice(0, 10),
          albumType: '录音室专辑',
          versionType: '标准版',
          language: '国语',
          company: '',
          copyright: '',
          description: '由批量导入创建，请补全封面、曲目等资料后提交展示。',
          status: 'draft',
          visibility: 'hidden',
          groupKey: name,
          isMain: true,
          trackCount: 0,
          completenessStatus: 'missing',
          createTime: nowText(),
          updateTime: nowText(),
          operator: operatorName,
          auditRecords: [],
          operationRecords: [
            {
              id: albumOpSeq++,
              operator: operatorName,
              action: '批量导入',
              detail: `由文件「${fileName}」导入`,
              time: nowText(),
            },
          ],
        }
        albums.unshift(record)
      }

      entry.commit = () => {
        if (retryRows.length > 0) {
          retryRows.forEach((row) => createImported(`导入专辑 ${baseName}-重试-${row}`))
          entry.importResult = {
            total: retryRows.length,
            successCount: retryRows.length,
            failCount: 0,
            errors: [],
          }
          entry.successCount = retryRows.length
          entry.fileUrl = null
          return
        }
        const errors = [
          { row: 4, name: '第 4 行专辑', message: '发行日期格式错误，应为 YYYY-MM-DD' },
          { row: 9, name: '第 9 行专辑', message: '专辑名称为空' },
        ]
        const successCount = 8
        for (let i = 0; i < successCount; i++) {
          // 成功行生成草稿专辑，可在列表中筛选"草稿"查看
          createImported(`导入专辑 ${baseName}-${i + 1}`)
        }
        entry.importResult = {
          total: successCount + errors.length,
          successCount,
          failCount: errors.length,
          errors,
        }
        entry.successCount = successCount
        entry.failCount = errors.length
        entry.fileUrl = `/mock-files/import-errors-${taskId}.csv`
      }
      albumTasks.set(taskId, entry)
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/album\/tasks\/([\w-]+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      const task = albumTasks.get(ctx.params[0] ?? '')
      if (!task) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      // 模拟异步任务：约 3.5 秒完成
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 3500) * 100))
      if (progress >= 100) {
        // 首次到达完成态时执行落库回调（模拟后台任务真正完成时写入数据）
        if (task.commit) {
          const commit = task.commit
          task.commit = undefined
          commit()
        }
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'success',
          progress: 100,
          successCount: task.successCount,
          failCount: task.failCount,
          failures: task.failures,
          importResult: task.importResult,
          checkResults: task.checkResults,
          failureFileUrl: task.fileUrl,
        })
      } else {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'processing',
          progress,
          successCount: 0,
          failCount: 0,
          failures: [],
          importResult: null,
          checkResults: null,
          failureFileUrl: null,
        })
      }
    },
  },
  {
    method: 'GET',
    pattern: /^\/album\/albums\/(\d+)\/operation-records$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'album:view')) {
        bizFail(ctx.res, 403, '没有查看专辑的权限')
        return
      }
      const record = albums.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '专辑不存在')
        return
      }
      ok(ctx.res, record.operationRecords)
    },
  },

  // ===== 歌单管理：歌单全生命周期（契约见 src/views/playlist/types.ts） =====
  // 权限：playlist:view 查看 / playlist:operate 审核、下架、删除、举报处理 /
  //       playlist:feature 精选设置与排期管理 / playlist:export 运营统计导出
  {
    method: 'GET',
    pattern: /^\/playlist\/playlists$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:view')) {
        bizFail(ctx.res, 403, '没有查看歌单的权限')
        return
      }
      const name = (ctx.query.get('name') ?? '').trim().toLowerCase()
      const creator = (ctx.query.get('creator') ?? '').trim().toLowerCase()
      const playlistType = ctx.query.get('playlistType')
      const songCountMin = ctx.query.get('songCountMin')
      const songCountMax = ctx.query.get('songCountMax')
      const auditStatus = ctx.query.get('auditStatus')
      const displayStatus = ctx.query.get('displayStatus')
      const featureStatus = ctx.query.get('featureStatus')
      const reportMin = ctx.query.get('reportMin')
      const createTimeStart = ctx.query.get('createTimeStart')
      const createTimeEnd = ctx.query.get('createTimeEnd')

      let list = playlists.map((record) => toVoPlaylist(record))
      if (name) list = list.filter((item) => item.name.toLowerCase().includes(name))
      if (creator) list = list.filter((item) => item.creator.toLowerCase().includes(creator))
      if (playlistType) list = list.filter((item) => item.playlistType === playlistType)
      if (songCountMin) list = list.filter((item) => item.songCount >= Number(songCountMin))
      if (songCountMax) list = list.filter((item) => item.songCount <= Number(songCountMax))
      if (auditStatus) list = list.filter((item) => item.auditStatus === auditStatus)
      if (displayStatus) list = list.filter((item) => item.displayStatus === displayStatus)
      if (featureStatus) list = list.filter((item) => item.featureStatus === featureStatus)
      if (reportMin) list = list.filter((item) => item.reportCount >= Number(reportMin))
      if (createTimeStart)
        list = list.filter((item) => item.createTime >= `${createTimeStart} 00:00:00`)
      if (createTimeEnd)
        list = list.filter((item) => item.createTime <= `${createTimeEnd} 23:59:59`)

      list = applySort(
        list,
        ctx.query.get('sortField') ?? 'updateTime',
        ctx.query.get('sortOrder') ?? 'DESC',
      )
      const page = Math.max(1, Number(ctx.query.get('page')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      ok(ctx.res, { list: paginate(list, page, pageSize).list, total: list.length, page, pageSize })
    },
  },
  {
    method: 'GET',
    pattern: /^\/playlist\/playlists\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:view')) {
        bizFail(ctx.res, 403, '没有查看歌单的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      // 详情携带审核记录（审核历史 Tab 展示流水）
      ok(ctx.res, { ...toVoPlaylist(record), auditRecords: record.auditRecords })
    },
  },
  {
    // 新增平台歌单：官方歌单，创建后进入待审核流程（与用户创建歌单一致，保证流转规则统一）
    method: 'POST',
    pattern: /^\/playlist\/playlists$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:operate')) {
        bizFail(ctx.res, 403, '没有新增平台歌单的权限')
        return
      }
      const name = String(ctx.body.name ?? '').trim()
      if (!name) {
        bizFail(ctx.res, 400, '歌单名称为必填项')
        return
      }
      if (playlists.some((item) => item.name === name)) {
        bizFail(ctx.res, 409, `歌单「${name}」已存在`)
        return
      }
      const id = nextId(playlists)
      const description = String(ctx.body.description ?? '').trim()
      // 平台歌单初始预置 5 首上架歌曲，创建人可后续在详情中维护
      const presetSongs = validSongs.slice(0, 5).map((song, index) => ({
        orderNo: index + 1,
        songId: song.id,
        songName: song.name,
        artistNames: song.artistNames,
        durationSec: song.durationSec,
        status: song.status,
        resourceStatus: 'valid' as const,
        invalidReason: undefined,
      }))
      playlistSongs[id] = presetSongs
      const record: PlaylistRecord = {
        id,
        name,
        cover: '',
        creator: '平台运营',
        playlistType: String(ctx.body.playlistType ?? '流行'),
        songCount: presetSongs.length,
        auditStatus: 'pending',
        displayStatus: 'hidden',
        featureStatus: 'none',
        reportCount: 0,
        qualityStatus: 'pass',
        description,
        createTime: nowText(),
        updateTime: nowText(),
        operator: operator.username,
        auditRecords: [
          {
            id: id * 10 + 1,
            auditor: operator.username,
            result: 'submitted',
            reason: '平台歌单创建，提交审核',
            time: nowText(),
          },
        ],
        operationRecords: [
          {
            id: playlistOpSeq++,
            operator: operator.username,
            action: '创建',
            detail: `创建平台歌单「${name}」`,
            time: nowText(),
          },
        ],
      }
      record.qualityStatus = getQuality(record).status
      playlists.unshift(record)
      refreshFeatureStatus()
      refreshReportCount()
      ok(ctx.res, { id: record.id })
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/playlist\/playlists$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:operate')) {
        bizFail(ctx.res, 403, '没有删除歌单的权限')
        return
      }
      const ids = (ctx.query.get('ids') ?? '')
        .split(',')
        .map(Number)
        .filter((id) => Number.isFinite(id))
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要删除的歌单')
        return
      }
      ids.forEach((id) => {
        const record = playlists.find((item) => item.id === id)
        if (!record) return
        playlists.splice(playlists.indexOf(record), 1)
        delete playlistSongs[id]
        // 同步移除精选排期（举报记录保留为历史流水）
        for (let i = featureSchedules.length - 1; i >= 0; i--) {
          if (featureSchedules[i]?.playlistId === id) featureSchedules.splice(i, 1)
        }
      })
      refreshFeatureStatus()
      refreshReportCount()
      ok(ctx.res)
    },
  },
  {
    // 审核：approved / rejected 二合一；驳回原因必填；通过受质量检查约束
    method: 'POST',
    pattern: /^\/playlist\/playlists\/(\d+)\/audit$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:operate')) {
        bizFail(ctx.res, 403, '没有审核歌单的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      const result = ctx.body.result === 'approved' ? 'approved' : 'rejected'
      const reason = String(ctx.body.reason ?? '').trim()
      const comment = String(ctx.body.comment ?? '').trim()
      if (result === 'approved') {
        const blockReason = auditApproveBlockReason(record)
        if (blockReason) {
          bizFail(ctx.res, 400, blockReason)
          return
        }
        record.auditStatus = 'approved'
        record.auditRecords.unshift({
          id: playlistOpSeq++,
          auditor: operator.username,
          result: 'approved',
          reason: comment || '内容与资源检查通过，予以通过',
          time: nowText(),
        })
        playlistOp(record, operator.username, '审核通过', `歌单「${record.name}」审核通过`)
      } else {
        if (record.auditStatus !== 'pending') {
          bizFail(ctx.res, 400, '仅"待审核"状态的歌单可以驳回')
          return
        }
        if (!reason) {
          bizFail(ctx.res, 400, '驳回原因必填')
          return
        }
        record.auditStatus = 'rejected'
        record.auditRecords.unshift({
          id: playlistOpSeq++,
          auditor: operator.username,
          result: 'rejected',
          reason,
          time: nowText(),
        })
        playlistOp(
          record,
          operator.username,
          '审核驳回',
          `歌单「${record.name}」审核驳回：${reason}`,
        )
      }
      record.updateTime = nowText()
      record.operator = operator.username
      ok(ctx.res)
    },
  },
  {
    // 下架：原因必填；下架后展示状态置为已隐藏（用户端不可见）
    method: 'PUT',
    pattern: /^\/playlist\/playlists\/(\d+)\/offline$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:operate')) {
        bizFail(ctx.res, 403, '没有下架歌单的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      if (record.auditStatus !== 'approved') {
        bizFail(ctx.res, 400, '仅"审核通过"的歌单可下架')
        return
      }
      const reason = String(ctx.body.reason ?? '').trim()
      if (!reason) {
        bizFail(ctx.res, 400, '下架原因必填')
        return
      }
      record.auditStatus = 'offline'
      record.displayStatus = 'hidden'
      record.auditRecords.unshift({
        id: playlistOpSeq++,
        auditor: operator.username,
        result: 'offline',
        reason,
        time: nowText(),
      })
      playlistOp(record, operator.username, '下架', `歌单「${record.name}」下架：${reason}`)
      record.updateTime = nowText()
      record.operator = operator.username
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/playlist\/playlists\/(\d+)\/display$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:operate')) {
        bizFail(ctx.res, 403, '没有切换展示状态的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      const visible = ctx.body.visible === true
      if (visible) {
        // 业务规则：仅"审核通过"的歌单可展示（下架 / 驳回 / 待审核一律拦截）
        if (record.auditStatus !== 'approved') {
          bizFail(ctx.res, 400, '仅"审核通过"的歌单可设为展示中')
          return
        }
      }
      record.displayStatus = visible ? 'visible' : 'hidden'
      record.updateTime = nowText()
      playlistOp(
        record,
        operator.username,
        visible ? '展示' : '隐藏',
        `${visible ? '展示' : '隐藏'}歌单「${record.name}」`,
      )
      ok(ctx.res)
    },
  },
  {
    // 批量审核：异步任务；待审核之外的状态、驳回缺原因、质量错误强过，均计入失败明细
    method: 'POST',
    pattern: /^\/playlist\/batch\/audit$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:operate')) {
        bizFail(ctx.res, 403, '没有批量审核的权限')
        return
      }
      const result = ctx.body.result === 'approved' ? 'approved' : 'rejected'
      const items = (ctx.body.items as Array<{ id: number; reason?: string }>) ?? []
      if (items.length === 0) {
        bizFail(ctx.res, 400, '请选择要审核的歌单')
        return
      }
      const operatorName = operator.username
      const taskId = `pl-audit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const entry: PlaylistTaskEntry = {
        createdAt: Date.now(),
        successCount: 0,
        failCount: 0,
        failures: [],
        fileUrl: null,
      }
      entry.commit = () => {
        const failures: Array<{ id: number; name: string; reason: string }> = []
        let success = 0
        items.forEach((item) => {
          const record = playlists.find((row) => row.id === Number(item.id))
          if (!record) {
            failures.push({ id: item.id, name: `歌单 ${item.id}`, reason: '歌单不存在' })
            return
          }
          const reason = String(item.reason ?? '').trim()
          if (result === 'approved') {
            const blockReason = auditApproveBlockReason(record)
            if (blockReason) {
              failures.push({ id: record.id, name: record.name, reason: blockReason })
              return
            }
            record.auditStatus = 'approved'
            record.auditRecords.unshift({
              id: playlistOpSeq++,
              auditor: operatorName,
              result: 'approved',
              reason: reason || '批量审核通过',
              time: nowText(),
            })
            playlistOp(record, operatorName, '批量审核通过', `批量审核：歌单「${record.name}」通过`)
          } else {
            if (record.auditStatus !== 'pending') {
              failures.push({
                id: record.id,
                name: record.name,
                reason: '仅"待审核"状态的歌单可以驳回',
              })
              return
            }
            if (!reason) {
              failures.push({ id: record.id, name: record.name, reason: '驳回原因必填' })
              return
            }
            record.auditStatus = 'rejected'
            record.auditRecords.unshift({
              id: playlistOpSeq++,
              auditor: operatorName,
              result: 'rejected',
              reason,
              time: nowText(),
            })
            playlistOp(
              record,
              operatorName,
              '批量审核驳回',
              `批量审核：歌单「${record.name}」驳回（${reason}）`,
            )
          }
          record.updateTime = nowText()
          record.operator = operatorName
          success++
        })
        entry.successCount = success
        entry.failCount = failures.length
        entry.failures = failures
        entry.fileUrl = failures.length > 0 ? `/mock-files/batch-audit-fail-${taskId}.csv` : null
      }
      playlistTasks.set(taskId, entry)
      ok(ctx.res, { taskId })
    },
  },
  {
    // 批量下架：异步任务；非"审核通过"状态的歌单计入失败明细
    method: 'POST',
    pattern: /^\/playlist\/batch\/offline$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:operate')) {
        bizFail(ctx.res, 403, '没有批量下架的权限')
        return
      }
      const ids = ((ctx.body.ids as number[]) ?? []).map(Number)
      const reason = String(ctx.body.reason ?? '').trim()
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要下架的歌单')
        return
      }
      if (!reason) {
        bizFail(ctx.res, 400, '下架原因必填')
        return
      }
      const operatorName = operator.username
      const taskId = `pl-offline-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const entry: PlaylistTaskEntry = {
        createdAt: Date.now(),
        successCount: 0,
        failCount: 0,
        failures: [],
        fileUrl: null,
      }
      entry.commit = () => {
        const failures: Array<{ id: number; name: string; reason: string }> = []
        let success = 0
        ids.forEach((id) => {
          const record = playlists.find((item) => item.id === id)
          if (!record) {
            failures.push({ id, name: `歌单 ${id}`, reason: '歌单不存在' })
            return
          }
          if (record.auditStatus !== 'approved') {
            failures.push({ id: record.id, name: record.name, reason: '仅"审核通过"的歌单可下架' })
            return
          }
          record.auditStatus = 'offline'
          record.displayStatus = 'hidden'
          record.auditRecords.unshift({
            id: playlistOpSeq++,
            auditor: operatorName,
            result: 'offline',
            reason,
            time: nowText(),
          })
          playlistOp(
            record,
            operatorName,
            '批量下架',
            `批量下架：歌单「${record.name}」（${reason}）`,
          )
          record.updateTime = nowText()
          record.operator = operatorName
          success++
        })
        entry.successCount = success
        entry.failCount = failures.length
        entry.failures = failures
        entry.fileUrl = failures.length > 0 ? `/mock-files/batch-offline-fail-${taskId}.csv` : null
      }
      playlistTasks.set(taskId, entry)
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/playlist\/tasks\/([\w-]+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      const task = playlistTasks.get(ctx.params[0] ?? '')
      if (!task) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      // 模拟异步任务：约 3 秒完成
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 3000) * 100))
      if (progress >= 100) {
        // 首次到达完成态时执行落库回调（模拟后台任务真正完成时写入数据）
        if (task.commit) {
          const commit = task.commit
          task.commit = undefined
          commit()
        }
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'success',
          progress: 100,
          successCount: task.successCount,
          failCount: task.failCount,
          failures: task.failures,
          failureFileUrl: task.fileUrl,
        })
      } else {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'processing',
          progress,
          successCount: 0,
          failCount: 0,
          failures: [],
          failureFileUrl: null,
        })
      }
    },
  },
  {
    // 精选设置：审核通过 + 质量无错误；同一推荐位时间冲突返回 409 与冲突明细
    method: 'POST',
    pattern: /^\/playlist\/playlists\/(\d+)\/feature$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:feature')) {
        bizFail(ctx.res, 403, '没有精选设置的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      if (record.auditStatus !== 'approved') {
        bizFail(ctx.res, 400, '仅"审核通过"的歌单可设置精选')
        return
      }
      const quality = getQuality(record)
      if (quality.status === 'error') {
        bizFail(ctx.res, 400, `质量检查存在错误，禁止设置精选：${quality.summary}`)
        return
      }
      const position = String(ctx.body.position ?? '')
      const startTime = String(ctx.body.startTime ?? '')
      const endTime = String(ctx.body.endTime ?? '')
      if (!position || !startTime || !endTime) {
        bizFail(ctx.res, 400, '推荐位与起止时间为必填项')
        return
      }
      if (endTime <= startTime) {
        bizFail(ctx.res, 400, '结束时间必须晚于开始时间')
        return
      }
      const conflict = scheduleConflict(position, startTime, endTime)
      if (conflict) {
        bizFail(
          ctx.res,
          409,
          `推荐位「${position}」在所选时间段已有排期：歌单「${conflict.playlistName}」（${conflict.startTime} ~ ${conflict.endTime}），请调整时间或推荐位`,
        )
        return
      }
      featureSchedules.push({
        id: nextId(featureSchedules),
        playlistId: record.id,
        playlistName: record.name,
        position,
        startTime,
        endTime,
        sortOrder: Math.max(1, Number(ctx.body.sortOrder) || 1),
        enabled: ctx.body.enabled !== false,
        createTime: nowText(),
      })
      refreshFeatureStatus()
      playlistOp(
        record,
        operator.username,
        '精选设置',
        `歌单「${record.name}」加入精选位「${position}」（${startTime} ~ ${endTime}）`,
      )
      record.updateTime = nowText()
      record.operator = operator.username
      ok(ctx.res)
    },
  },
  {
    // 取消精选：移除该歌单的全部排期（历史排期同步清理，简化演示）
    method: 'DELETE',
    pattern: /^\/playlist\/playlists\/(\d+)\/feature$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:feature')) {
        bizFail(ctx.res, 403, '没有精选设置的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      if (!featureSchedules.some((item) => item.playlistId === record.id)) {
        bizFail(ctx.res, 400, '该歌单未设置精选')
        return
      }
      for (let i = featureSchedules.length - 1; i >= 0; i--) {
        if (featureSchedules[i]?.playlistId === record.id) featureSchedules.splice(i, 1)
      }
      refreshFeatureStatus()
      playlistOp(record, operator.username, '取消精选', `歌单「${record.name}」取消精选`)
      record.updateTime = nowText()
      record.operator = operator.username
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/playlist\/feature-schedules$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:view')) {
        bizFail(ctx.res, 403, '没有查看排期的权限')
        return
      }
      const playlistId = ctx.query.get('playlistId')
      let list = [...featureSchedules].sort(
        (a, b) => a.position.localeCompare(b.position) || a.sortOrder - b.sortOrder || a.id - b.id,
      )
      if (playlistId) list = list.filter((item) => String(item.playlistId) === playlistId)
      ok(ctx.res, list)
    },
  },
  {
    // 启用 / 停用排期：启用时做时间冲突校验（与新增排期同一规则）
    method: 'PUT',
    pattern: /^\/playlist\/feature-schedules\/(\d+)\/enabled$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:feature')) {
        bizFail(ctx.res, 403, '没有排期管理的权限')
        return
      }
      const schedule = featureSchedules.find((item) => item.id === Number(ctx.params[0]))
      if (!schedule) {
        bizFail(ctx.res, 404, '排期不存在')
        return
      }
      const enabled = ctx.body.enabled === true
      if (enabled) {
        const conflict = scheduleConflict(
          schedule.position,
          schedule.startTime,
          schedule.endTime,
          schedule.id,
        )
        if (conflict) {
          bizFail(
            ctx.res,
            409,
            `推荐位「${schedule.position}」在该时间段与歌单「${conflict.playlistName}」的排期冲突，启用失败`,
          )
          return
        }
      }
      schedule.enabled = enabled
      const record = playlists.find((item) => item.id === schedule.playlistId)
      if (record) {
        playlistOp(
          record,
          operator.username,
          enabled ? '启用排期' : '停用排期',
          `${enabled ? '启用' : '停用'}歌单「${record.name}」在推荐位「${schedule.position}」的排期`,
        )
        record.operator = operator.username
        record.updateTime = nowText()
      }
      ok(ctx.res)
    },
  },
  {
    // 保存排期展示顺序：scheduleIds 为目标顺序，按 1..N 重排
    method: 'PUT',
    pattern: /^\/playlist\/feature-schedules\/order$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:feature')) {
        bizFail(ctx.res, 403, '没有排期管理的权限')
        return
      }
      const scheduleIds = ((ctx.body.scheduleIds as number[]) ?? []).map(Number)
      const hasDup = new Set(scheduleIds).size !== scheduleIds.length
      const sameSet =
        !hasDup &&
        scheduleIds.length === featureSchedules.length &&
        scheduleIds.every((id) => featureSchedules.some((item) => item.id === id))
      if (!sameSet) {
        bizFail(ctx.res, 400, '排期集合发生变化，请刷新后重试')
        return
      }
      scheduleIds.forEach((id, index) => {
        const schedule = featureSchedules.find((item) => item.id === id)
        if (schedule) schedule.sortOrder = index + 1
      })
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/playlist\/playlists\/(\d+)\/quality$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:view')) {
        bizFail(ctx.res, 403, '没有查看歌单的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      ok(ctx.res, getQuality(record))
    },
  },
  {
    method: 'GET',
    pattern: /^\/playlist\/playlists\/(\d+)\/songs$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:view')) {
        bizFail(ctx.res, 403, '没有查看歌单的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      const songs = [...(playlistSongs[record.id] ?? [])].sort((a, b) => a.orderNo - b.orderNo)
      ok(ctx.res, songs)
    },
  },
  {
    method: 'GET',
    pattern: /^\/playlist\/playlists\/(\d+)\/operation-records$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:view')) {
        bizFail(ctx.res, 403, '没有查看歌单的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      ok(ctx.res, record.operationRecords)
    },
  },
  {
    method: 'GET',
    pattern: /^\/playlist\/reports$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:view')) {
        bizFail(ctx.res, 403, '没有查看举报记录的权限')
        return
      }
      const playlistId = ctx.query.get('playlistId')
      const status = ctx.query.get('status')
      let list = [...reports].sort((a, b) => b.reportTime.localeCompare(a.reportTime))
      if (playlistId) list = list.filter((item) => String(item.playlistId) === playlistId)
      if (status) list = list.filter((item) => item.status === status)
      ok(ctx.res, list)
    },
  },
  {
    // 举报处理：联动重新审核（重置为待审核并隐藏）/ 联动下架（原因必填）/ 忽略
    method: 'POST',
    pattern: /^\/playlist\/reports\/(\d+)\/handle$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:operate')) {
        bizFail(ctx.res, 403, '没有处理举报的权限')
        return
      }
      const report = reports.find((item) => item.id === Number(ctx.params[0]))
      if (!report) {
        bizFail(ctx.res, 404, '举报记录不存在')
        return
      }
      if (report.status !== 'pending') {
        bizFail(ctx.res, 400, '该举报已处理')
        return
      }
      const handleResult = String(ctx.body.handleResult ?? '')
      const comment = String(ctx.body.comment ?? '').trim()
      if (!['linkage_audit', 'offline', 'ignore'].includes(handleResult)) {
        bizFail(ctx.res, 400, '请选择处理方式')
        return
      }
      if (!comment) {
        bizFail(ctx.res, 400, '处理意见必填')
        return
      }
      const record = playlists.find((item) => item.id === report.playlistId)
      if (handleResult === 'linkage_audit' && record) {
        // 联动重新审核：歌单回到待审核队列并先隐藏，等待重新确认
        record.auditStatus = 'pending'
        record.displayStatus = 'hidden'
        record.auditRecords.unshift({
          id: playlistOpSeq++,
          auditor: operator.username,
          result: 'submitted',
          reason: `举报联动重新审核：${comment}`,
          time: nowText(),
        })
        playlistOp(
          record,
          operator.username,
          '举报联动',
          `举报 #${report.id} 联动重新审核：${comment}`,
        )
      } else if (handleResult === 'offline' && record) {
        // 联动下架：任意审核状态可强制下架（举报属实场景），原因取处理意见
        record.auditStatus = 'offline'
        record.displayStatus = 'hidden'
        record.auditRecords.unshift({
          id: playlistOpSeq++,
          auditor: operator.username,
          result: 'offline',
          reason: `举报联动下架：${comment}`,
          time: nowText(),
        })
        playlistOp(record, operator.username, '举报联动', `举报 #${report.id} 联动下架：${comment}`)
      }
      if (record) {
        record.operator = operator.username
        record.updateTime = nowText()
      }
      report.status = handleResult === 'ignore' ? 'ignored' : 'handled'
      report.handleResult = handleResult as ReportRecord['handleResult']
      report.handleComment = comment
      report.handler = operator.username
      report.handleTime = nowText()
      refreshReportCount()
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/playlist\/playlists\/(\d+)\/stats$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:view')) {
        bizFail(ctx.res, 403, '没有查看歌单的权限')
        return
      }
      const record = playlists.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '歌单不存在')
        return
      }
      const days = Math.min(90, Math.max(7, Number(ctx.query.get('days')) || 7))
      const position = ctx.query.get('position') ?? ''
      ok(ctx.res, buildStats(record.id, days, position))
    },
  },
  {
    method: 'POST',
    pattern: /^\/playlist\/stats\/export$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'playlist:export')) {
        bizFail(ctx.res, 403, '没有导出运营统计的权限')
        return
      }
      ok(ctx.res, { fileUrl: `/mock-files/playlist-stats-${Date.now().toString(36)}.csv` })
    },
  },

  // ===== 评论管理：评论治理全流程（契约见 src/views/comment/types.ts） =====
  // 权限：comment:view 查看 / comment:operate 审核、隐藏、删除、恢复、举报处理 /
  //       comment:punish 用户处罚与申诉复核 / comment:word 敏感词配置
  {
    method: 'GET',
    pattern: /^\/comment\/comments$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:view')) {
        bizFail(ctx.res, 403, '没有查看评论的权限')
        return
      }
      const keyword = (ctx.query.get('keyword') ?? '').trim().toLowerCase()
      const user = (ctx.query.get('user') ?? '').trim().toLowerCase()
      const song = (ctx.query.get('song') ?? '').trim().toLowerCase()
      const commentStatus = ctx.query.get('commentStatus')
      const auditStatus = ctx.query.get('auditStatus')
      const reportStatus = ctx.query.get('reportStatus')
      const sensitiveHit = ctx.query.get('sensitiveHit')
      const createTimeStart = ctx.query.get('createTimeStart')
      const createTimeEnd = ctx.query.get('createTimeEnd')
      const handleTimeStart = ctx.query.get('handleTimeStart')
      const handleTimeEnd = ctx.query.get('handleTimeEnd')

      let list = comments.map((record) => toVoComment(record))
      if (keyword) list = list.filter((item) => item.content.toLowerCase().includes(keyword))
      if (user) list = list.filter((item) => item.userNickname.toLowerCase().includes(user))
      if (song) list = list.filter((item) => item.songName.toLowerCase().includes(song))
      if (commentStatus) list = list.filter((item) => item.commentStatus === commentStatus)
      if (auditStatus) list = list.filter((item) => item.auditStatus === auditStatus)
      if (reportStatus === 'reported') list = list.filter((item) => item.reportCount > 0)
      if (reportStatus === 'none') list = list.filter((item) => item.reportCount === 0)
      if (sensitiveHit === 'hit') list = list.filter((item) => item.sensitiveHitCount > 0)
      if (sensitiveHit === 'none') list = list.filter((item) => item.sensitiveHitCount === 0)
      if (createTimeStart)
        list = list.filter((item) => item.createTime >= `${createTimeStart} 00:00:00`)
      if (createTimeEnd)
        list = list.filter((item) => item.createTime <= `${createTimeEnd} 23:59:59`)
      if (handleTimeStart)
        list = list.filter((item) => (item.handleTime ?? '') >= `${handleTimeStart} 00:00:00`)
      if (handleTimeEnd)
        list = list.filter((item) => (item.handleTime ?? '') <= `${handleTimeEnd} 23:59:59`)

      list = applySort(
        list,
        ctx.query.get('sortField') ?? 'createTime',
        ctx.query.get('sortOrder') ?? 'DESC',
      )
      const page = Math.max(1, Number(ctx.query.get('page')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      ok(ctx.res, { list: paginate(list, page, pageSize).list, total: list.length, page, pageSize })
    },
  },
  {
    method: 'GET',
    pattern: /^\/comment\/comments\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:view')) {
        bizFail(ctx.res, 403, '没有查看评论的权限')
        return
      }
      const record = comments.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '评论不存在')
        return
      }
      const vo = toVoComment(record)
      const parent = record.parentId
        ? comments.find((item) => item.id === record.parentId)
        : undefined
      const replies = comments
        .filter((item) => item.parentId === record.id && item.commentStatus !== 'deleted')
        .map((item) => ({
          id: item.id,
          userNickname: item.userNickname,
          content: item.content,
          createTime: item.createTime,
        }))
      const user = commentUsers.find((item) => item.id === record.userId)
      ok(ctx.res, {
        ...vo,
        context: {
          parent: parent
            ? {
                id: parent.id,
                userNickname: parent.userNickname,
                content: parent.content,
                createTime: parent.createTime,
              }
            : null,
          replies,
        },
        detection: buildDetection(record),
        auditRecords: record.auditRecords,
        // 用户维度：注册时间 + 全部处罚记录（详情"用户信息"Tab）
        userInfo: user
          ? { ...user, punishCount: punishRecords.filter((item) => item.userId === user.id).length }
          : null,
        punishRecords: punishRecords.filter((item) => item.userId === record.userId),
        appealRecords: commentAppeals.filter((item) => item.commentId === record.id),
      })
    },
  },
  {
    method: 'GET',
    pattern: /^\/comment\/queue-stats$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:view')) {
        bizFail(ctx.res, 403, '没有查看评论的权限')
        return
      }
      ok(ctx.res, buildQueueStats())
    },
  },
  {
    // 审核通过：pending → approved（删除状态不可审核，状态机兜底）
    method: 'POST',
    pattern: /^\/comment\/comments\/(\d+)\/approve$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:operate')) {
        bizFail(ctx.res, 403, '没有审核评论的权限')
        return
      }
      const record = comments.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '评论不存在')
        return
      }
      if (record.auditStatus !== 'pending') {
        bizFail(ctx.res, 400, '仅"待处理"状态的评论可以审核')
        return
      }
      if (record.commentStatus === 'deleted') {
        bizFail(ctx.res, 400, '已删除的评论无法审核')
        return
      }
      const comment = String(ctx.body.comment ?? '').trim()
      record.auditStatus = 'approved'
      record.auditRecords.unshift({
        id: Date.now() % 100000,
        auditor: operator.username,
        result: 'approved',
        reason: comment || '人工审核通过',
        time: nowText(),
      })
      addOperationLog(
        record.id,
        operator.username,
        '审核通过',
        `评论 #${record.id} 审核通过`,
        comment || '人工审核通过',
        record.commentStatus,
        record.commentStatus,
      )
      record.updateTime = nowText()
      ok(ctx.res)
    },
  },
  {
    // 违规处理：hide 隐藏 / delete 删除（不可恢复）/ restore 恢复；原因必填
    method: 'POST',
    pattern: /^\/comment\/comments\/(\d+)\/handle$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:operate')) {
        bizFail(ctx.res, 403, '没有处置评论的权限')
        return
      }
      const record = comments.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '评论不存在')
        return
      }
      const action = String(ctx.body.action ?? '')
      const reason = String(ctx.body.reason ?? '').trim()
      if (!['hide', 'delete', 'restore'].includes(action)) {
        bizFail(ctx.res, 400, '请选择处理方式')
        return
      }
      if (!reason) {
        bizFail(ctx.res, 400, '处理原因必填')
        return
      }
      const blockReason = handleBlockReason(record, action)
      if (blockReason) {
        bizFail(ctx.res, 400, blockReason)
        return
      }
      const actionLabel = action === 'hide' ? '隐藏' : action === 'delete' ? '删除' : '恢复'
      applyCommentAction(
        record,
        action as 'hide' | 'delete' | 'restore',
        reason,
        operator.username,
        actionLabel,
      )
      ok(ctx.res)
    },
  },
  {
    // 批量通过：异步任务；非"待处理"状态 / 已删除的计入失败明细（无需原因，审核意见可选）
    method: 'POST',
    pattern: /^\/comment\/batch\/approve$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:operate')) {
        bizFail(ctx.res, 403, '没有批量审核的权限')
        return
      }
      const ids = ((ctx.body.ids as number[]) ?? []).map(Number)
      const comment = String(ctx.body.comment ?? '').trim()
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要审核的评论')
        return
      }
      const operatorName = operator.username
      const taskId = `cm-approve-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const entry: CommentTaskEntry = {
        createdAt: Date.now(),
        successCount: 0,
        failCount: 0,
        failures: [],
        fileUrl: null,
      }
      entry.commit = () => {
        const failures: Array<{ id: number; name: string; reason: string }> = []
        let success = 0
        ids.forEach((id) => {
          const record = comments.find((row) => row.id === id)
          if (!record) {
            failures.push({ id, name: `评论 ${id}`, reason: '评论不存在' })
            return
          }
          if (record.auditStatus !== 'pending') {
            failures.push({
              id: record.id,
              name: record.songName,
              reason: '仅"待处理"状态的评论可以审核',
            })
            return
          }
          if (record.commentStatus === 'deleted') {
            failures.push({ id: record.id, name: record.songName, reason: '已删除的评论无法审核' })
            return
          }
          record.auditStatus = 'approved'
          record.auditRecords.unshift({
            id: Date.now() % 100000,
            auditor: operatorName,
            result: 'approved',
            reason: comment || '批量审核通过',
            time: nowText(),
          })
          addOperationLog(
            record.id,
            operatorName,
            '批量审核通过',
            `批量审核：评论 #${record.id} 通过`,
            comment || '批量审核通过',
            record.commentStatus,
            record.commentStatus,
          )
          record.updateTime = nowText()
          success++
        })
        entry.successCount = success
        entry.failCount = failures.length
        entry.failures = failures
        entry.fileUrl =
          failures.length > 0 ? `/mock-files/comment-approve-fail-${taskId}.csv` : null
      }
      commentTasks.set(taskId, entry)
      ok(ctx.res, { taskId })
    },
  },
  {
    // 批量处理：异步任务；状态机不允许、缺原因的计入失败明细
    method: 'POST',
    pattern: /^\/comment\/batch\/handle$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:operate')) {
        bizFail(ctx.res, 403, '没有批量处理评论的权限')
        return
      }
      const action = ctx.body.action === 'delete' ? 'delete' : 'hide'
      const items = (ctx.body.items as Array<{ id: number; reason?: string }>) ?? []
      if (items.length === 0) {
        bizFail(ctx.res, 400, '请选择要处理的评论')
        return
      }
      const operatorName = operator.username
      const taskId = `cm-batch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const entry: CommentTaskEntry = {
        createdAt: Date.now(),
        successCount: 0,
        failCount: 0,
        failures: [],
        fileUrl: null,
      }
      entry.commit = () => {
        const failures: Array<{ id: number; name: string; reason: string }> = []
        let success = 0
        items.forEach((item) => {
          const record = comments.find((row) => row.id === Number(item.id))
          if (!record) {
            failures.push({ id: item.id, name: `评论 ${item.id}`, reason: '评论不存在' })
            return
          }
          const reason = String(item.reason ?? '').trim()
          if (!reason) {
            failures.push({ id: record.id, name: record.songName, reason: '处理原因必填' })
            return
          }
          const blockReason = handleBlockReason(record, action)
          if (blockReason) {
            failures.push({ id: record.id, name: record.songName, reason: blockReason })
            return
          }
          applyCommentAction(
            record,
            action,
            reason,
            operatorName,
            action === 'delete' ? '批量删除' : '批量隐藏',
          )
          success++
        })
        entry.successCount = success
        entry.failCount = failures.length
        entry.failures = failures
        entry.fileUrl = failures.length > 0 ? `/mock-files/comment-batch-fail-${taskId}.csv` : null
      }
      commentTasks.set(taskId, entry)
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/comment\/tasks\/([\w-]+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      const task = commentTasks.get(ctx.params[0] ?? '')
      if (!task) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      // 模拟异步任务：约 3 秒完成
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 3000) * 100))
      if (progress >= 100) {
        if (task.commit) {
          const commit = task.commit
          task.commit = undefined
          commit()
        }
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'success',
          progress: 100,
          successCount: task.successCount,
          failCount: task.failCount,
          failures: task.failures,
          failureFileUrl: task.fileUrl,
        })
      } else {
        ok(ctx.res, {
          taskId: ctx.params[0],
          status: 'processing',
          progress,
          successCount: 0,
          failCount: 0,
          failures: [],
          failureFileUrl: null,
        })
      }
    },
  },
  {
    method: 'GET',
    pattern: /^\/comment\/reports$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:view')) {
        bizFail(ctx.res, 403, '没有查看举报记录的权限')
        return
      }
      const commentId = ctx.query.get('commentId')
      const status = ctx.query.get('status')
      let list = [...commentReports].sort((a, b) => b.reportTime.localeCompare(a.reportTime))
      if (commentId) list = list.filter((item) => String(item.commentId) === commentId)
      if (status) list = list.filter((item) => item.status === status)
      ok(ctx.res, list)
    },
  },
  {
    // 举报合并处理：多条举报一次性处理；联动 hide / delete / restore / ignore
    method: 'POST',
    pattern: /^\/comment\/reports\/handle$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:operate')) {
        bizFail(ctx.res, 403, '没有处理举报的权限')
        return
      }
      const ids = ((ctx.body.ids as number[]) ?? []).map(Number)
      const handleResult = String(ctx.body.handleResult ?? '')
      const comment = String(ctx.body.comment ?? '').trim()
      if (ids.length === 0) {
        bizFail(ctx.res, 400, '请选择要处理的举报')
        return
      }
      if (!['hide', 'delete', 'restore', 'ignore'].includes(handleResult)) {
        bizFail(ctx.res, 400, '请选择处理方式')
        return
      }
      if (!comment) {
        bizFail(ctx.res, 400, '处理意见必填')
        return
      }
      const targets = commentReports.filter((item) => ids.includes(item.id))
      const pendingTargets = targets.filter((item) => item.status === 'pending')
      if (pendingTargets.length === 0) {
        bizFail(ctx.res, 400, '所选举报均已处理')
        return
      }
      const operatorName = operator.username
      // 联动处置：按评论聚合（合并处理的举报可能跨评论，逐一执行状态机校验）
      if (handleResult !== 'ignore') {
        const action = handleResult as 'hide' | 'delete' | 'restore'
        const commentIds = [...new Set(pendingTargets.map((item) => item.commentId))]
        const blocked: string[] = []
        commentIds.forEach((commentId) => {
          const record = comments.find((item) => item.id === commentId)
          if (!record) return
          const blockReason = handleBlockReason(record, action)
          if (blockReason) {
            blocked.push(`评论 #${commentId}：${blockReason}`)
            return
          }
          applyCommentAction(
            record,
            action,
            comment,
            operatorName,
            `举报联动${action === 'hide' ? '隐藏' : action === 'delete' ? '删除' : '恢复'}`,
          )
        })
        if (blocked.length > 0) {
          bizFail(ctx.res, 400, blocked.join('；'))
          return
        }
      }
      pendingTargets.forEach((item) => {
        item.status = handleResult === 'ignore' ? 'ignored' : 'handled'
        item.handleResult = handleResult as CommentReportRecord['handleResult']
        item.handleComment = comment
        item.handler = operatorName
        item.handleTime = nowText()
      })
      refreshCommentReportCount()
      ok(ctx.res)
    },
  },
  {
    // 用户处罚：warning 警告 / comment_ban 限制评论（按天）/ ban_submit 提交封禁（可永久）
    method: 'POST',
    pattern: /^\/comment\/users\/(\d+)\/punish$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:punish')) {
        bizFail(ctx.res, 403, '没有处罚用户的权限')
        return
      }
      const userId = Number(ctx.params[0])
      const user = commentUsers.find((item) => item.id === userId)
      if (!user) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      const type = String(ctx.body.type ?? '')
      const reason = String(ctx.body.reason ?? '').trim()
      const durationDays = Number(ctx.body.durationDays ?? 0)
      if (!['warning', 'comment_ban', 'ban_submit'].includes(type)) {
        bizFail(ctx.res, 400, '请选择处罚方式')
        return
      }
      if (!reason) {
        bizFail(ctx.res, 400, '处罚原因必填')
        return
      }
      if (type !== 'warning' && (!Number.isFinite(durationDays) || durationDays < 0)) {
        bizFail(ctx.res, 400, '处罚期限不合法')
        return
      }
      const record: (typeof punishRecords)[number] = {
        id: Math.max(0, ...punishRecords.map((item) => item.id)) + 1,
        userId,
        userNickname: user.nickname,
        type: type as 'warning' | 'comment_ban' | 'ban_submit',
        reason,
        // warning 无期限；ban_submit 传 0 表示永久
        durationDays: type === 'warning' ? null : durationDays === 0 ? null : durationDays,
        startTime: nowText(),
        endTime:
          type === 'warning' || durationDays === 0
            ? null
            : dayOffsetText(durationDays, new Date().getHours(), new Date().getMinutes()),
        operator: operator.username,
        status: 'active',
      }
      punishRecords.unshift(record)
      addOperationLog(
        Number(ctx.body.commentId ?? 0),
        operator.username,
        '用户处罚',
        `处罚用户 ${user.nickname}（${type === 'warning' ? '警告' : type === 'comment_ban' ? '限制评论' : '提交封禁'}${record.durationDays ? ` ${record.durationDays} 天` : record.durationDays === null && type !== 'warning' ? '（永久）' : ''}）`,
        reason,
        'normal',
        'normal',
      )
      ok(ctx.res, { id: record.id })
    },
  },
  {
    method: 'GET',
    pattern: /^\/comment\/punish-records$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:view')) {
        bizFail(ctx.res, 403, '没有查看处罚记录的权限')
        return
      }
      const userId = ctx.query.get('userId')
      let list = [...punishRecords].sort((a, b) => b.startTime.localeCompare(a.startTime))
      if (userId) list = list.filter((item) => String(item.userId) === userId)
      ok(ctx.res, list)
    },
  },
  {
    method: 'GET',
    pattern: /^\/comment\/appeals$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:view')) {
        bizFail(ctx.res, 403, '没有查看申诉记录的权限')
        return
      }
      const commentId = ctx.query.get('commentId')
      const status = ctx.query.get('status')
      let list = [...commentAppeals].sort((a, b) => b.appealTime.localeCompare(a.appealTime))
      if (commentId) list = list.filter((item) => String(item.commentId) === commentId)
      if (status) list = list.filter((item) => item.status === status)
      ok(ctx.res, list)
    },
  },
  {
    // 申诉复核：maintain 维持 / restore 恢复评论（管理端对误删的救济通道）/ revoke 撤销处罚
    method: 'POST',
    pattern: /^\/comment\/appeals\/(\d+)\/review$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:punish')) {
        bizFail(ctx.res, 403, '没有复核申诉的权限')
        return
      }
      const appeal = commentAppeals.find((item) => item.id === Number(ctx.params[0]))
      if (!appeal) {
        bizFail(ctx.res, 404, '申诉记录不存在')
        return
      }
      if (appeal.status !== 'pending') {
        bizFail(ctx.res, 400, '该申诉已复核')
        return
      }
      const result = String(ctx.body.result ?? '')
      const comment = String(ctx.body.comment ?? '').trim()
      if (!['maintain', 'restore', 'revoke'].includes(result)) {
        bizFail(ctx.res, 400, '请选择复核方式')
        return
      }
      if (!comment) {
        bizFail(ctx.res, 400, '复核意见必填')
        return
      }
      const operatorName = operator.username
      const record = comments.find((item) => item.id === appeal.commentId)
      if (result === 'restore' && record) {
        // 恢复评论：误删 / 误隐藏的救济（删除不可恢复规则的唯一例外，需审批级权限）
        const beforeStatus = record.commentStatus
        record.commentStatus = 'normal'
        record.auditStatus = 'handled'
        record.handler = operatorName
        record.handleTime = nowText()
        record.updateTime = nowText()
        addOperationLog(
          record.id,
          operatorName,
          '申诉复核-恢复',
          `申诉 #${appeal.id} 复核通过，恢复评论`,
          comment,
          beforeStatus,
          record.commentStatus,
        )
      } else if (result === 'revoke') {
        // 撤销处罚：该用户生效中的限制评论 / 提交封禁全部置为已撤销
        punishRecords.forEach((item) => {
          if (item.userId === appeal.userId && item.status === 'active') item.status = 'revoked'
        })
        if (record) {
          addOperationLog(
            record.id,
            operatorName,
            '申诉复核-撤销处罚',
            `申诉 #${appeal.id} 复核通过，撤销用户处罚`,
            comment,
            record.commentStatus,
            record.commentStatus,
          )
        }
      } else if (record) {
        addOperationLog(
          record.id,
          operatorName,
          '申诉复核-维持',
          `申诉 #${appeal.id} 复核完成，维持原处理`,
          comment,
          record.commentStatus,
          record.commentStatus,
        )
      }
      appeal.status = 'reviewed'
      appeal.reviewResult = result as 'maintain' | 'restore' | 'revoke'
      appeal.reviewComment = comment
      appeal.reviewer = operatorName
      appeal.reviewTime = nowText()
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/comment\/operation-records$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:view')) {
        bizFail(ctx.res, 403, '没有查看操作记录的权限')
        return
      }
      const commentId = ctx.query.get('commentId')
      const operatorName = (ctx.query.get('operator') ?? '').trim().toLowerCase()
      const action = ctx.query.get('action')
      const timeStart = ctx.query.get('timeStart')
      const timeEnd = ctx.query.get('timeEnd')
      let list = [...operationRecords].sort((a, b) => b.time.localeCompare(a.time))
      if (commentId) list = list.filter((item) => String(item.commentId) === commentId)
      if (operatorName)
        list = list.filter((item) => item.operator.toLowerCase().includes(operatorName))
      if (action) list = list.filter((item) => item.action === action)
      if (timeStart) list = list.filter((item) => item.time >= `${timeStart} 00:00:00`)
      if (timeEnd) list = list.filter((item) => item.time <= `${timeEnd} 23:59:59`)
      ok(ctx.res, list)
    },
  },
  {
    // 规则检测：以当前敏感词表实时计算（敏感词配置变更后可随时重跑）
    method: 'POST',
    pattern: /^\/comment\/comments\/(\d+)\/detection$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:view')) {
        bizFail(ctx.res, 403, '没有查看评论的权限')
        return
      }
      const record = comments.find((item) => item.id === Number(ctx.params[0]))
      if (!record) {
        bizFail(ctx.res, 404, '评论不存在')
        return
      }
      ok(ctx.res, buildDetection(record))
    },
  },
  {
    method: 'GET',
    pattern: /^\/comment\/sensitive-words$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:view')) {
        bizFail(ctx.res, 403, '没有查看敏感词的权限')
        return
      }
      refreshDetection()
      ok(
        ctx.res,
        [...sensitiveWords].sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.id - b.id),
      )
    },
  },
  {
    // 新增 / 编辑敏感词：word 必填且不重复；保存后重跑全量检测（命中数自动刷新）
    method: 'POST',
    pattern: /^\/comment\/sensitive-words$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:word')) {
        bizFail(ctx.res, 403, '没有配置敏感词的权限')
        return
      }
      const word = String(ctx.body.word ?? '').trim()
      const ruleType = String(ctx.body.ruleType ?? 'normal')
      if (!word) {
        bizFail(ctx.res, 400, '敏感词内容必填')
        return
      }
      if (!['normal', 'regex', 'variant'].includes(ruleType)) {
        bizFail(ctx.res, 400, '规则类型不合法')
        return
      }
      if (ruleType === 'regex') {
        // 正则合法性预校验：避免保存后检测引擎崩溃
        try {
          new RegExp(word)
        } catch {
          bizFail(ctx.res, 400, '正则表达式不合法，请检查语法')
          return
        }
      }
      const id = Number(ctx.body.id ?? 0)
      if (id) {
        const target = sensitiveWords.find((item) => item.id === id)
        if (!target) {
          bizFail(ctx.res, 404, '敏感词不存在')
          return
        }
        if (sensitiveWords.some((item) => item.id !== id && item.word === word)) {
          bizFail(ctx.res, 409, `敏感词「${word}」已存在`)
          return
        }
        target.word = word
        target.ruleType = ruleType as SensitiveWord['ruleType']
        target.enabled = ctx.body.enabled !== false
        target.remark = String(ctx.body.remark ?? target.remark)
        refreshDetection()
        ok(ctx.res)
        return
      }
      if (sensitiveWords.some((item) => item.word === word)) {
        bizFail(ctx.res, 409, `敏感词「${word}」已存在`)
        return
      }
      sensitiveWords.push({
        id: Math.max(0, ...sensitiveWords.map((item) => item.id)) + 1,
        word,
        ruleType: ruleType as SensitiveWord['ruleType'],
        enabled: ctx.body.enabled !== false,
        hitCount: 0,
        remark: String(ctx.body.remark ?? ''),
        createTime: nowText(),
      })
      refreshDetection()
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/comment\/sensitive-words\/(\d+)$/,
    handler: (ctx) => {
      const operator = requireAuth(ctx)
      if (!operator) return
      if (!hasPermission(operator, 'comment:word')) {
        bizFail(ctx.res, 403, '没有配置敏感词的权限')
        return
      }
      const index = sensitiveWords.findIndex((item) => item.id === Number(ctx.params[0]))
      if (index < 0) {
        bizFail(ctx.res, 404, '敏感词不存在')
        return
      }
      sensitiveWords.splice(index, 1)
      refreshDetection()
      ok(ctx.res)
    },
  },

  // ===== 系统管理：用户 =====
  {
    method: 'GET',
    pattern: /^\/system\/users$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:user:list')) {
        bizFail(ctx.res, 403, '没有查看用户的权限')
        return
      }
      const username = ctx.query.get('username')?.trim().toLowerCase() ?? ''
      const status = ctx.query.get('status')
      const createTimeStart = ctx.query.get('createTimeStart')
      const createTimeEnd = ctx.query.get('createTimeEnd')
      let list = users.map(toVoUser)
      if (username) {
        list = list.filter(
          (item) =>
            item.username.toLowerCase().includes(username) ||
            item.nickname.toLowerCase().includes(username),
        )
      }
      if (status !== null && status !== '') {
        list = list.filter((item) => String(item.status) === status)
      }
      // 注册时间范围（闭区间）：数据总览"今日新增用户"下钻时使用；
      // createTime 为零填充的 yyyy-MM-dd HH:mm:ss 格式，字符串比较即等价于时间比较
      if (createTimeStart) {
        list = list.filter((item) => item.createTime >= `${createTimeStart} 00:00:00`)
      }
      if (createTimeEnd) {
        list = list.filter((item) => item.createTime <= `${createTimeEnd} 23:59:59`)
      }
      list = applySort(list, ctx.query.get('sortField'), ctx.query.get('sortOrder'))
      const pageNum = Math.max(1, Number(ctx.query.get('pageNum')) || 1)
      const pageSize = Math.min(100, Math.max(1, Number(ctx.query.get('pageSize')) || 10))
      ok(ctx.res, paginate(list, pageNum, pageSize))
    },
  },
  {
    method: 'GET',
    pattern: /^\/system\/users\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const target = findUser(Number(ctx.params[0]))
      if (!target) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      ok(ctx.res, toVoUser(target))
    },
  },
  {
    method: 'POST',
    pattern: /^\/system\/users$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:user:add')) {
        bizFail(ctx.res, 403, '没有新增用户的权限')
        return
      }
      const username = String(ctx.body.username ?? '')
      if (users.some((item) => item.username === username)) {
        bizFail(ctx.res, 409, `用户名「${username}」已存在`)
        return
      }
      users.push({
        id: allocUserId(),
        username,
        nickname: String(ctx.body.nickname ?? ''),
        mobile: String(ctx.body.mobile ?? ''),
        email: String(ctx.body.email ?? ''),
        password: String(ctx.body.password ?? '123456'),
        gender: Number(ctx.body.gender ?? 0),
        status: Number(ctx.body.status ?? 1),
        deptId: Number(ctx.body.deptId ?? 0),
        remark: String(ctx.body.remark ?? ''),
        createTime: new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-'),
        roleCodes: [],
      })
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/system\/users\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:user:edit')) {
        bizFail(ctx.res, 403, '没有编辑用户的权限')
        return
      }
      const target = findUser(Number(ctx.params[0]))
      if (!target) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      Object.assign(target, {
        nickname: String(ctx.body.nickname ?? target.nickname),
        mobile: String(ctx.body.mobile ?? ''),
        email: String(ctx.body.email ?? ''),
        gender: Number(ctx.body.gender ?? target.gender),
        status: Number(ctx.body.status ?? target.status),
        deptId: Number(ctx.body.deptId ?? target.deptId),
        remark: String(ctx.body.remark ?? ''),
      })
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/system\/users$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:user:remove')) {
        bizFail(ctx.res, 403, '没有删除用户的权限')
        return
      }
      const ids = (ctx.query.get('ids') ?? '')
        .split(',')
        .map(Number)
        .filter((id) => !Number.isNaN(id))
      if (ids.includes(user.id)) {
        bizFail(ctx.res, 400, '不能删除当前登录账号')
        return
      }
      ids.forEach((id) => {
        const index = users.findIndex((item) => item.id === id)
        if (index >= 0) users.splice(index, 1)
      })
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/system\/users\/(\d+)\/status$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:user:edit')) {
        bizFail(ctx.res, 403, '没有修改用户状态的权限')
        return
      }
      const target = findUser(Number(ctx.params[0]))
      if (!target) {
        bizFail(ctx.res, 404, '用户不存在')
        return
      }
      target.status = Number(ctx.body.status ?? target.status)
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/system\/depts\/tree$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      ok(ctx.res, buildDeptTree())
    },
  },

  // ===== 系统管理：操作日志 / 审计检索（契约见 src/api/modules/system/audit.ts） =====
  // 统一日志视图：操作日志（userOpLogs，动作名）+ 审计日志（exportAuditLogs，权限编码 + 参数快照）
  {
    method: 'GET',
    pattern: /^\/system\/audit\/logs$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:audit:view')) {
        bizFail(ctx.res, 403, '没有查看操作日志的权限')
        return
      }
      const source = ctx.query.get('source') === 'audit' ? 'audit' : 'operation'
      const operator = (ctx.query.get('operator') ?? '').trim()
      const action = (ctx.query.get('action') ?? '').trim()
      const module = (ctx.query.get('module') ?? '').trim()
      const targetName = (ctx.query.get('targetName') ?? '').trim()
      const result = ctx.query.get('result') ?? ''
      const timeStart = ctx.query.get('timeStart') ?? ''
      const timeEnd = ctx.query.get('timeEnd') ?? ''

      const operationEntries = userOpLogs.map((log) => ({
        id: `op-${log.id}`,
        source: 'operation',
        operator: log.operator,
        action: log.action,
        module: auditModuleOf(log.action),
        targetName: log.userId ? `用户 #${log.userId}` : '—',
        detail: log.reason ? `${log.detail}（原因：${log.reason}）` : log.detail,
        params: '—',
        result: log.result === '成功' ? 'success' : 'failed',
        ip: '—',
        time: log.time,
      }))
      const auditEntries = exportAuditLogs.map((log, index) => ({
        id: `audit-${index}`,
        source: 'audit',
        operator: log.operator,
        action: log.action,
        module: auditModuleOf(log.action),
        targetName: '—',
        detail: log.result === 'submitted' ? '导出任务已提交' : `导出任务${log.result}`,
        params: JSON.stringify(log.params),
        result: log.result === 'submitted' ? 'success' : 'failed',
        ip: '—',
        time: log.time.replace('T', ' ').slice(0, 19),
      }))

      const keyword = (value: string, keyword: string) => !keyword || value.includes(keyword)
      const timeOf = (value: string) => {
        const parsed = Date.parse(value.replace(/-/g, '/'))
        return Number.isNaN(parsed) ? 0 : parsed
      }
      const start = timeStart ? timeOf(timeStart) : 0
      const end = timeEnd ? timeOf(timeEnd) : Number.MAX_SAFE_INTEGER

      const merged = [...operationEntries, ...auditEntries]
        .filter((item) => item.source === source)
        .filter((item) => keyword(item.operator, operator))
        .filter((item) => keyword(item.action, action))
        .filter((item) => keyword(item.targetName, targetName))
        .filter((item) => !module || item.module === module)
        .filter((item) => !result || item.result === result)
        .filter((item) => {
          const time = timeOf(item.time)
          return time >= start && time <= end
        })
        // 默认按时间倒序（最新在前）
        .sort((a, b) => timeOf(b.time) - timeOf(a.time))

      const sorted = applySort(merged, ctx.query.get('sortField'), ctx.query.get('sortOrder'))
      ok(
        ctx.res,
        paginate(sorted, Number(ctx.query.get('pageNum') ?? 1), Number(ctx.query.get('pageSize') ?? 10)),
      )
    },
  },
  {
    // 导出审计日志：异步任务；导出行为本身写审计（谁在什么时间导出了什么范围的日志）
    method: 'POST',
    pattern: /^\/system\/audit\/export$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:audit:export')) {
        bizFail(ctx.res, 403, '没有导出操作日志的权限')
        return
      }
      const taskId = `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      exportTasks.set(taskId, { createdAt: Date.now(), operator: user.username })
      exportAuditLogs.push({
        operator: user.username,
        time: new Date().toISOString(),
        action: 'system:audit:export',
        params: { ...ctx.body },
        result: 'submitted',
      })
      ok(ctx.res, { taskId })
    },
  },
  {
    method: 'GET',
    pattern: /^\/system\/audit\/export\/([\w-]+)$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      const taskId = ctx.params[0] ?? ''
      const task = exportTasks.get(taskId)
      if (!task) {
        bizFail(ctx.res, 404, '导出任务不存在')
        return
      }
      const elapsed = Date.now() - task.createdAt
      const progress = Math.min(100, Math.floor((elapsed / 4000) * 100))
      if (progress >= 100) {
        ok(ctx.res, {
          taskId,
          status: 'success',
          progress: 100,
          fileUrl: `/mock-files/system-audit-${taskId}.csv`,
          failureReason: null,
        })
      } else {
        ok(ctx.res, { taskId, status: 'processing', progress, fileUrl: null, failureReason: null })
      }
    },
  },

  // ===== 系统管理：任务中心（契约见 src/api/modules/system/task.ts） =====
  {
    // 任务历史列表：状态/类型筛选 + 服务端分页；processing 任务的实时进度以详情轮询为准
    method: 'GET',
    pattern: /^\/system\/tasks$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const statusRaw = ctx.query.get('status') ?? ''
      const typeRaw = ctx.query.get('type') ?? ''
      let list = systemTasks.filter(
        (task) =>
          (!statusRaw || task.status === statusRaw) && (!typeRaw || task.type === typeRaw),
      )
      // 最新任务在前（createdAt 为 YYYY-MM-DD HH:mm:ss，可直接字典序比较）
      list = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      ok(ctx.res, paginate(list.map(toVoTask), Number(ctx.query.get('pageNum') ?? 1), Number(ctx.query.get('pageSize') ?? 10)))
    },
  },
  {
    method: 'GET',
    pattern: /^\/system\/tasks\/([\w-]+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const record = systemTasks.find((task) => task.taskId === ctx.params[0])
      if (!record) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      ok(ctx.res, toVoTask(record))
    },
  },
  {
    // 失败重试：后端校验归属人（或管理员权限）与剩余次数，重新入队并递减 retryLeft
    method: 'POST',
    pattern: /^\/system\/tasks\/([\w-]+)\/retry$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const record = systemTasks.find((task) => task.taskId === ctx.params[0])
      if (!record) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      if (record.operator !== user.username && !hasPermission(user, 'system:task:retry')) {
        bizFail(ctx.res, 403, '只能重试本人提交的任务')
        return
      }
      if (record.status !== 'failed') {
        bizFail(ctx.res, 400, '仅失败的任务可以重试')
        return
      }
      if (record.retryLeft <= 0) {
        bizFail(ctx.res, 400, '该任务已无重试次数')
        return
      }
      record.retryLeft -= 1
      record.status = 'processing'
      record.processingSince = Date.now()
      record.failureReason = null
      record.finishedAt = null
      addUserOpLog({
        userId: null,
        operator: user.username,
        action: '重试任务',
        detail: `重试任务「${record.name}」（${record.taskId}），剩余次数 ${record.retryLeft}`,
        reason: '任务重试',
        result: '成功',
      })
      ok(ctx.res)
    },
  },
  {
    // 下载链接续期：对成功任务换取新的签名 URL（旧链接过期场景）
    method: 'POST',
    pattern: /^\/system\/tasks\/([\w-]+)\/refresh$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const record = systemTasks.find((task) => task.taskId === ctx.params[0])
      if (!record) {
        bizFail(ctx.res, 404, '任务不存在')
        return
      }
      if (record.status !== 'success' || !record.fileUrl) {
        bizFail(ctx.res, 400, '仅成功的任务可以续期下载链接')
        return
      }
      const sep = record.fileUrl.includes('?') ? '&' : '?'
      ok(ctx.res, { fileUrl: `${record.fileUrl}${sep}renew=${Date.now()}` })
    },
  },

  // ===== 系统管理：角色 =====
  {
    method: 'GET',
    pattern: /^\/system\/roles$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:user:list')) {
        bizFail(ctx.res, 403, '没有查看角色的权限')
        return
      }
      ok(ctx.res, roles.map(toVoRole))
    },
  },
  {
    method: 'GET',
    pattern: /^\/system\/roles\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const role = findRole(Number(ctx.params[0]))
      if (!role) {
        bizFail(ctx.res, 404, '角色不存在')
        return
      }
      ok(ctx.res, toVoRole(role))
    },
  },
  {
    method: 'POST',
    pattern: /^\/system\/roles$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:role:add')) {
        // 越权访问同样落操作审计（result=失败），便于事后追责
        addUserOpLog({
          userId: null,
          operator: user.username,
          action: '新增角色',
          detail: `尝试新增角色「${String(ctx.body.name ?? '')}」，无 system:role:add 权限被拒绝`,
          reason: '越权操作',
          result: '失败',
        })
        bizFail(ctx.res, 403, '没有新增角色的权限')
        return
      }
      const code = String(ctx.body.code ?? '')
      if (roles.some((item) => item.code === code)) {
        bizFail(ctx.res, 409, `角色编码「${code}」已存在`)
        return
      }
      const name = String(ctx.body.name ?? '')
      roles.push({
        id: nextId(roles),
        name,
        code,
        sort: Number(ctx.body.sort ?? 0),
        status: Number(ctx.body.status ?? 1),
        dataScope: Number(ctx.body.dataScope ?? 1),
        deptIds: (ctx.body.deptIds as number[]) ?? undefined,
        remark: String(ctx.body.remark ?? ''),
        menuIds: (ctx.body.menuIds as number[]) ?? [],
        createTime: new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-'),
      })
      addUserOpLog({
        userId: null,
        operator: user.username,
        action: '新增角色',
        detail: `新增角色「${name}」（编码 ${code}），数据范围 ${ctx.body.dataScope ?? 1}`,
        reason: '角色管理',
        result: '成功',
      })
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/system\/roles\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:role:edit')) {
        bizFail(ctx.res, 403, '没有编辑角色的权限')
        return
      }
      const role = findRole(Number(ctx.params[0]))
      if (!role) {
        bizFail(ctx.res, 404, '角色不存在')
        return
      }
      // 指定范围必须至少一个部门（前端已校验，此处二次校验）
      const dataScope = Number(ctx.body.dataScope ?? role.dataScope)
      const deptIds = (ctx.body.deptIds as number[] | undefined) ?? role.deptIds
      if (dataScope === 5 && (!deptIds || deptIds.length === 0)) {
        bizFail(ctx.res, 400, '指定范围至少勾选一个部门')
        return
      }
      const scopeChanged = role.dataScope !== dataScope
      Object.assign(role, {
        name: String(ctx.body.name ?? role.name),
        sort: Number(ctx.body.sort ?? role.sort),
        status: Number(ctx.body.status ?? role.status),
        dataScope,
        deptIds,
        remark: String(ctx.body.remark ?? ''),
        menuIds: (ctx.body.menuIds as number[]) ?? role.menuIds,
      })
      addUserOpLog({
        userId: null,
        operator: user.username,
        action: '修改角色',
        detail: scopeChanged
          ? `修改角色「${role.name}」，数据范围 ${role.dataScope} → ${dataScope}${dataScope === 5 ? `（${(deptIds ?? []).length} 个部门）` : ''}`
          : `修改角色「${role.name}」基本信息与菜单权限`,
        reason: scopeChanged ? '数据范围调整' : '角色管理',
        result: '成功',
      })
      ok(ctx.res)
    },
  },
  {
    // 启用/禁用角色：独立接口，权限同编辑；内置 admin 角色禁止禁用
    method: 'PUT',
    pattern: /^\/system\/roles\/(\d+)\/status$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:role:edit')) {
        bizFail(ctx.res, 403, '没有编辑角色的权限')
        return
      }
      const role = findRole(Number(ctx.params[0]))
      if (!role) {
        bizFail(ctx.res, 404, '角色不存在')
        return
      }
      const status = Number(ctx.body.status ?? role.status)
      if (role.code === 'admin' && status !== 1) {
        bizFail(ctx.res, 400, '内置超级管理员角色不允许禁用')
        return
      }
      const changed = role.status !== status
      role.status = status
      addUserOpLog({
        userId: null,
        operator: user.username,
        action: status === 1 ? '启用角色' : '禁用角色',
        detail: `${status === 1 ? '启用' : '禁用'}角色「${role.name}」${changed ? '' : '（状态未变化）'}`,
        reason: status === 1 ? '恢复角色' : '角色禁用',
        result: '成功',
      })
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/system\/roles$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:role:remove')) {
        bizFail(ctx.res, 403, '没有删除角色的权限')
        return
      }
      const ids = (ctx.query.get('ids') ?? '').split(',').map(Number)
      ids.forEach((id) => {
        const role = findRole(id)
        if (!role || role.code === 'admin') return
        const index = roles.findIndex((item) => item.id === id)
        if (index >= 0) {
          roles.splice(index, 1)
          addUserOpLog({
            userId: null,
            operator: user.username,
            action: '删除角色',
            detail: `删除角色「${role.name}」（编码 ${role.code}），关联成员失去该角色权限`,
            reason: '角色下线',
            result: '成功',
          })
        }
      })
      ok(ctx.res)
    },
  },

  // ===== 系统管理：系统配置（契约见 src/api/modules/system/config.ts） =====
  // 注：CONFIG_DEFS / CONFIG_GROUP_KEYS / validateConfigValue 在路由数组之前声明（模块作用域）

  {
    method: 'GET',
    pattern: /^\/system\/config$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      ok(
        ctx.res,
        CONFIG_GROUP_KEYS.map((group) => ({
          key: group.key,
          label: group.label,
          items: group.keys
            .map((key) => {
              const def = CONFIG_DEFS.find((item) => item.key === key)
              if (!def) return null
              return { key: def.key, label: def.label, value: systemConfig[def.key] ?? '', type: def.type, remark: def.remark }
            })
            .filter((item) => item !== null),
        })),
      )
    },
  },
  {
    // 保存配置：仅提交有变化的键；写变更记录（前后值 diff）+ 操作日志
    method: 'PUT',
    pattern: /^\/system\/config$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:config:edit')) {
        addUserOpLog({
          userId: null,
          operator: user.username,
          action: '修改系统配置',
          detail: '尝试修改系统配置，无 system:config:edit 权限被拒绝',
          reason: '越权操作',
          result: '失败',
        })
        bizFail(ctx.res, 403, '没有修改系统配置的权限')
        return
      }
      const changes = (ctx.body.changes as Array<{ key: string; value: string }>) ?? []
      if (changes.length === 0) {
        bizFail(ctx.res, 400, '没有需要保存的配置变更')
        return
      }
      // 逐键校验：未知键 / 格式错误直接拒绝（前端已校验，此处二次校验）
      for (const { key, value } of changes) {
        const def = CONFIG_DEFS.find((item) => item.key === key)
        if (!def) {
          bizFail(ctx.res, 400, `未知的配置项：${key}`)
          return
        }
        const error = validateConfigValue(def, String(value))
        if (error) {
          bizFail(ctx.res, 400, error)
          return
        }
      }
      // 应用变更并逐键生成变更记录（前后值 diff）
      const changedKeys: string[] = []
      changes.forEach(({ key, value }) => {
        const oldValue = systemConfig[key] ?? ''
        if (oldValue === value) return
        const def = CONFIG_DEFS.find((item) => item.key === key)
        systemConfig[key] = value
        changedKeys.push(key)
        addConfigChange({
          operator: user.username,
          key,
          label: def?.label ?? key,
          oldValue,
          newValue: value,
          time: nowText(),
        })
      })
      if (changedKeys.length === 0) {
        bizFail(ctx.res, 400, '配置内容无变化')
        return
      }
      const maintainOn = changedKeys.includes('maintain.enabled') && systemConfig['maintain.enabled'] === '1'
      addUserOpLog({
        userId: null,
        operator: user.username,
        action: '修改系统配置',
        detail: `修改 ${changedKeys.length} 项配置：${changedKeys.join('、')}${maintainOn ? '（含开启维护模式）' : ''}`,
        reason: '系统配置调整',
        result: '成功',
      })
      ok(ctx.res)
    },
  },
  {
    // 配置变更记录（进阶批次的"变更记录"Tab 数据源，先落接口）
    method: 'GET',
    pattern: /^\/system\/config\/changes$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      const pageNum = Number(ctx.query.get('pageNum') ?? 1)
      const pageSize = Number(ctx.query.get('pageSize') ?? 10)
      ok(ctx.res, paginate(configChanges, pageNum, pageSize))
    },
  },

  // ===== 系统管理：系统健康（契约见 src/api/modules/system/health.ts） =====
  {
    method: 'GET',
    pattern: /^\/system\/health$/,
    handler: (ctx) => {
      if (!requireAuth(ctx)) return
      const now = nowText()
      // 静态演示快照：刻意覆盖三种状态（正常/警告/异常）用于展示高亮规则
      ok(ctx.res, {
        items: [
          { key: 'api', label: '接口异常', status: 'ok', detail: '近 5 分钟 5xx 率 0.3%（阈值 1%）', checkedAt: now },
          { key: 'mq', label: '消息积压', status: 'warn', detail: '积压 1.2w 条（埋点上报队列），消费速率 800 条/分钟', checkedAt: now },
          { key: 'storage', label: '存储空间', status: 'ok', detail: '磁盘使用 67%（MinIO / MySQL）', checkedAt: now },
          { key: 'jobs', label: '关键任务', status: 'error', detail: '留存日表延迟 2.3 小时未产出（预计 06:00）', checkedAt: now },
        ],
        updateTime: now,
      })
    },
  },

  // ===== 系统管理：菜单 =====
  {
    method: 'GET',
    pattern: /^\/system\/menus$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      ok(ctx.res, buildMenuTree(menus))
    },
  },
  {
    method: 'POST',
    pattern: /^\/system\/menus$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:menu:add')) {
        bizFail(ctx.res, 403, '没有新增菜单的权限')
        return
      }
      const name = String(ctx.body.name ?? '')
      if (menus.some((item) => item.type !== 'button' && item.name === name)) {
        bizFail(ctx.res, 409, `路由名称「${name}」已存在`)
        return
      }
      menus.push({
        id: nextId(menus),
        parentId: Number(ctx.body.parentId ?? 0),
        name,
        path: (ctx.body.path as string) || undefined,
        component: (ctx.body.component as string) || undefined,
        title: String(ctx.body.title ?? ''),
        icon: (ctx.body.icon as string) || undefined,
        sort: Number(ctx.body.sort ?? 0),
        type: (ctx.body.type as 'directory' | 'menu' | 'button') ?? 'menu',
        permission: (ctx.body.permission as string) || undefined,
        visible: ctx.body.visible !== false,
        keepAlive: ctx.body.keepAlive === true,
        activeMenu: (ctx.body.activeMenu as string) || undefined,
      })
      ok(ctx.res)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/system\/menus\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:menu:edit')) {
        bizFail(ctx.res, 403, '没有编辑菜单的权限')
        return
      }
      const menu = menus.find((item) => item.id === Number(ctx.params[0]))
      if (!menu) {
        bizFail(ctx.res, 404, '菜单不存在')
        return
      }
      Object.assign(menu, {
        parentId: Number(ctx.body.parentId ?? menu.parentId),
        title: String(ctx.body.title ?? menu.title),
        icon: (ctx.body.icon as string) || undefined,
        sort: Number(ctx.body.sort ?? menu.sort),
        permission: (ctx.body.permission as string) || undefined,
        visible: ctx.body.visible !== false,
        keepAlive: ctx.body.keepAlive === true,
        activeMenu: (ctx.body.activeMenu as string) || undefined,
      })
      ok(ctx.res)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/system\/menus\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'system:menu:remove')) {
        bizFail(ctx.res, 403, '没有删除菜单的权限')
        return
      }
      const id = Number(ctx.params[0])
      const collectIds = (menuId: number): number[] => [
        menuId,
        ...menus.filter((item) => item.parentId === menuId).flatMap((item) => collectIds(item.id)),
      ]
      const target = menus.find((item) => item.id === id)
      if (target?.name === 'System' || target?.name === 'Dashboard') {
        bizFail(ctx.res, 400, '内置菜单不允许删除')
        return
      }
      collectIds(id).forEach((menuId) => {
        const index = menus.findIndex((item) => item.id === menuId)
        if (index >= 0) menus.splice(index, 1)
      })
      // 同步移除角色中已删除菜单的引用
      roles.forEach((role) => {
        role.menuIds = role.menuIds.filter((menuId) => menus.some((item) => item.id === menuId))
      })
      ok(ctx.res)
    },
  },

  // ===== 文件上传 =====
  {
    method: 'POST',
    pattern: /^\/file\/upload$/,
    handler: async (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const raw = await readBody(ctx.req)
      const fields = extractMultipartFields(raw)
      const fileName = fields.fileName || 'file'
      // 模拟对象存储地址：前端展示用，非真实文件
      ok(ctx.res, {
        url: `/mock-files/${Math.random().toString(36).slice(2, 12)}/${encodeURIComponent(fileName)}`,
      })
    },
  },
  {
    method: 'GET',
    pattern: /^\/file\/upload\/chunk\/status$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const hash = ctx.query.get('hash') ?? ''
      const uploaded = [...(chunkMap.get(hash) ?? [])]
      ok(ctx.res, { uploaded, url: mergedFiles.get(hash) })
    },
  },
  {
    method: 'POST',
    pattern: /^\/file\/upload\/chunk$/,
    handler: async (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const raw = await readBody(ctx.req)
      const fields = extractMultipartFields(raw)
      const hash = fields.hash ?? ''
      const index = Number(fields.index ?? 0)
      if (!hash) {
        bizFail(ctx.res, 400, '缺少文件指纹')
        return
      }
      let set = chunkMap.get(hash)
      if (!set) {
        set = new Set()
        chunkMap.set(hash, set)
      }
      if (fields.fileName) fileNames.set(hash, fields.fileName)
      // 模拟网络与磁盘写入耗时
      await new Promise((resolve) => setTimeout(resolve, 40 + Math.random() * 80))
      set.add(index)
      ok(ctx.res)
    },
  },
  {
    method: 'POST',
    pattern: /^\/file\/upload\/merge$/,
    handler: async (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const hash = String(ctx.body.hash ?? '')
      const fileName = String(ctx.body.fileName ?? fileNames.get(hash) ?? 'audio.mp3')
      const total = Number(ctx.body.total ?? 0)
      const uploaded = chunkMap.get(hash)
      if (uploaded && uploaded.size < total) {
        bizFail(ctx.res, 400, `分片不完整（${uploaded.size}/${total}），请续传`)
        return
      }
      // 模拟合并耗时
      await new Promise((resolve) => setTimeout(resolve, 300 + Math.random() * 500))
      const url = `/mock-files/${hash}/${encodeURIComponent(fileName)}`
      mergedFiles.set(hash, url)
      ok(ctx.res, { url })
    },
  },

  // ===== 推荐管理 =====
  {
    // 策略列表（recommend:view）
    method: 'GET',
    pattern: /^\/recommend\/strategies$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:view')) {
        bizFail(ctx.res, 403, '没有查看推荐管理的权限')
        return
      }
      const name = ctx.query.get('name') ?? ''
      const type = ctx.query.get('type') ?? ''
      const status = ctx.query.get('status') ?? ''
      const filtered = strategies
        .filter((item) => (name ? item.name.includes(name) : true))
        .filter((item) => (type ? item.type === type : true))
        .filter((item) => (status ? item.status === status : true))
        .sort((a, b) => b.updateTime.localeCompare(a.updateTime))
      const page = Number(ctx.query.get('page') ?? 1)
      const pageSize = Number(ctx.query.get('pageSize') ?? 10)
      const { list, total } = paginate(filtered, page, pageSize)
      ok(ctx.res, { list, total, page, pageSize })
    },
  },
  {
    // 策略详情（recommend:view）
    method: 'GET',
    pattern: /^\/recommend\/strategies\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:view')) {
        bizFail(ctx.res, 403, '没有查看推荐管理的权限')
        return
      }
      const strategy = strategies.find((item) => item.id === Number(ctx.params[0]))
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      ok(ctx.res, strategy)
    },
  },
  {
    // 新建策略（草稿态；名称唯一）
    method: 'POST',
    pattern: /^\/recommend\/strategies$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护推荐策略的权限')
        return
      }
      const name = String(ctx.body.name ?? '').trim()
      if (!name) {
        bizFail(ctx.res, 400, '策略名称不能为空')
        return
      }
      if (strategies.some((item) => item.name === name)) {
        bizFail(ctx.res, 409, `策略名称「${name}」已存在`)
        return
      }
      const now = nowStamp()
      const strategy: (typeof strategies)[number] = {
        id: nextIdOf(strategies),
        name,
        type: (ctx.body.type as (typeof strategies)[number]['type']) ?? 'rule',
        scene: String(ctx.body.scene ?? '首页信息流'),
        priority: Number(ctx.body.priority ?? 50),
        mixRatio: Number(ctx.body.mixRatio ?? 10),
        params: (ctx.body.params as Record<string, string | number>) ?? {},
        weight: (ctx.body.weight as WeightConfig) ?? { items: [] },
        status: 'draft',
        currentVersion: null,
        grayStatus: 'none',
        lastEffectiveTime: null,
        modifier: user.nickname,
        updateTime: now,
      }
      strategies.push(strategy)
      addRecommendOperationLog(
        strategy.name,
        '新建策略',
        `新建策略「${name}」（${strategy.scene}）`,
        user.nickname,
      )
      ok(ctx.res, strategy)
    },
  },
  {
    // 修改策略（修改后需重新发布版本才生效）
    method: 'PUT',
    pattern: /^\/recommend\/strategies\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护推荐策略的权限')
        return
      }
      const strategy = strategies.find((item) => item.id === Number(ctx.params[0]))
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      const name = String(ctx.body.name ?? strategy.name).trim()
      if (strategies.some((item) => item.name === name && item.id !== strategy.id)) {
        bizFail(ctx.res, 409, `策略名称「${name}」已存在`)
        return
      }
      Object.assign(strategy, {
        name,
        type: (ctx.body.type as (typeof strategies)[number]['type']) ?? strategy.type,
        scene: String(ctx.body.scene ?? strategy.scene),
        priority: Number(ctx.body.priority ?? strategy.priority),
        mixRatio: Number(ctx.body.mixRatio ?? strategy.mixRatio),
        params: (ctx.body.params as Record<string, string | number>) ?? strategy.params,
        weight: (ctx.body.weight as WeightConfig) ?? strategy.weight,
        modifier: user.nickname,
        updateTime: nowStamp(),
      })
      addRecommendOperationLog(
        strategy.name,
        '编辑策略',
        '修改策略基础信息/参数（未发布版本）',
        user.nickname,
      )
      ok(ctx.res, strategy)
    },
  },
  {
    // 启用策略（权重异常禁止启用）
    method: 'PUT',
    pattern: /^\/recommend\/strategies\/(\d+)\/enable$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有发布推荐策略的权限')
        return
      }
      const strategy = strategies.find((item) => item.id === Number(ctx.params[0]))
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      const weightProblem = weightError(strategy.weight)
      if (weightProblem) {
        bizFail(ctx.res, 400, weightProblem)
        return
      }
      if (!strategy.currentVersion) {
        bizFail(ctx.res, 400, '策略尚无生效版本，请先在「版本与发布」中发布')
        return
      }
      strategy.status = 'enabled'
      strategy.modifier = user.nickname
      strategy.updateTime = nowStamp()
      addRecommendOperationLog(
        strategy.name,
        '启用策略',
        `策略「${strategy.name}」启用`,
        user.nickname,
      )
      ok(ctx.res)
    },
  },
  {
    // 停用策略（灰度中需先终止灰度）
    method: 'PUT',
    pattern: /^\/recommend\/strategies\/(\d+)\/disable$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有发布推荐策略的权限')
        return
      }
      const strategy = strategies.find((item) => item.id === Number(ctx.params[0]))
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      if (strategy.grayStatus === 'graying' || strategy.grayStatus === 'paused') {
        bizFail(ctx.res, 400, '策略灰度未结束，请先终止灰度再停用')
        return
      }
      strategy.status = 'disabled'
      strategy.modifier = user.nickname
      strategy.updateTime = nowStamp()
      addRecommendOperationLog(
        strategy.name,
        '停用策略',
        `策略「${strategy.name}」停用`,
        user.nickname,
      )
      ok(ctx.res)
    },
  },
  {
    // 删除策略（启用中/灰度中不可删）
    method: 'DELETE',
    pattern: /^\/recommend\/strategies\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护推荐策略的权限')
        return
      }
      const index = strategies.findIndex((item) => item.id === Number(ctx.params[0]))
      if (index < 0) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      const strategy = strategies[index]!
      if (strategy.status === 'enabled') {
        bizFail(ctx.res, 400, '启用中的策略不能删除，请先停用')
        return
      }
      if (strategy.grayStatus === 'graying' || strategy.grayStatus === 'paused') {
        bizFail(ctx.res, 400, '灰度中的策略不能删除，请先终止灰度')
        return
      }
      strategies.splice(index, 1)
      addRecommendOperationLog(
        strategy.name,
        '删除策略',
        `删除策略「${strategy.name}」`,
        user.nickname,
      )
      ok(ctx.res)
    },
  },
  {
    method: 'GET',
    pattern: /^\/recommend\/strategies\/(\d+)\/weights$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const strategy = strategies.find((item) => item.id === Number(ctx.params[0]))
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      ok(ctx.res, strategy.weight)
    },
  },
  {
    // 保存权重配置（总和超限返回 400；仅草稿/停用策略可保存）
    method: 'PUT',
    pattern: /^\/recommend\/strategies\/(\d+)\/weights$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护推荐策略的权限')
        return
      }
      const strategy = strategies.find((item) => item.id === Number(ctx.params[0]))
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      if (strategy.status === 'enabled') {
        bizFail(ctx.res, 400, '启用中的策略不能直接修改权重，请先停用')
        return
      }
      const weight = ctx.body as unknown as WeightConfig
      const problem = weightError(weight)
      if (problem) {
        bizFail(ctx.res, 400, problem)
        return
      }
      strategy.weight = weight
      strategy.modifier = user.nickname
      strategy.updateTime = nowStamp()
      addRecommendOperationLog(
        strategy.name,
        '权重配置',
        '保存权重配置（草稿/停用态）',
        user.nickname,
      )
      ok(ctx.res, strategy.weight)
    },
  },
  {
    // 运营位列表
    method: 'GET',
    pattern: /^\/recommend\/slots$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:view')) {
        bizFail(ctx.res, 403, '没有查看推荐管理的权限')
        return
      }
      const position = ctx.query.get('position') ?? ''
      const contentType = ctx.query.get('contentType') ?? ''
      const filtered = operationSlots
        .filter((item) => (position ? item.position === position : true))
        .filter((item) => (contentType ? item.contentType === contentType : true))
        .sort((a, b) => a.position.localeCompare(b.position) || a.order - b.order)
      const page = Number(ctx.query.get('page') ?? 1)
      const pageSize = Number(ctx.query.get('pageSize') ?? 10)
      const { list, total } = paginate(filtered, page, pageSize)
      ok(ctx.res, { list, total, page, pageSize })
    },
  },
  {
    // 保存运营位（同位置启用排期重叠返回 409）
    method: 'POST',
    pattern: /^\/recommend\/slots$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护运营位的权限')
        return
      }
      const payload = ctx.body as Record<string, unknown>
      const position = String(payload.position ?? '')
      const startTime = String(payload.startTime ?? '')
      const endTime = String(payload.endTime ?? '')
      if (!position || !startTime || !endTime) {
        bizFail(ctx.res, 400, '位置与排期为必填项')
        return
      }
      if (startTime >= endTime) {
        bizFail(ctx.res, 400, '排期开始时间必须早于结束时间')
        return
      }
      const conflict = operationSlots.find(
        (item) =>
          item.id !== payload.id &&
          item.position === position &&
          item.enabled &&
          item.startTime <= endTime &&
          startTime <= item.endTime,
      )
      if (conflict) {
        bizFail(
          ctx.res,
          409,
          `排期冲突：与运营位「${conflict.contentTitle}」（${conflict.startTime} ~ ${conflict.endTime}）时间重叠`,
        )
        return
      }
      const slot: (typeof operationSlots)[number] = {
        id: nextIdOf(operationSlots),
        position,
        contentType:
          (payload.contentType as (typeof operationSlots)[number]['contentType']) ?? 'banner',
        contentId: Number(payload.contentId ?? 0),
        contentTitle: String(payload.contentTitle ?? ''),
        startTime,
        endTime,
        order: Number(payload.order ?? 1),
        enabled: Boolean(payload.enabled ?? true),
        operator: user.nickname,
        updateTime: nowStamp(),
      }
      operationSlots.push(slot)
      addRecommendOperationLog(
        `${position} / ${slot.contentTitle}`,
        '新增运营位',
        `新增运营位（${position}，${startTime} ~ ${endTime}）`,
        user.nickname,
      )
      ok(ctx.res, slot)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/recommend\/slots\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护运营位的权限')
        return
      }
      const slot = operationSlots.find((item) => item.id === Number(ctx.params[0]))
      if (!slot) {
        bizFail(ctx.res, 404, '运营位不存在')
        return
      }
      const payload = ctx.body as Record<string, unknown>
      const position = String(payload.position ?? slot.position)
      const startTime = String(payload.startTime ?? slot.startTime)
      const endTime = String(payload.endTime ?? slot.endTime)
      if (startTime >= endTime) {
        bizFail(ctx.res, 400, '排期开始时间必须早于结束时间')
        return
      }
      const conflict = operationSlots.find(
        (item) =>
          item.id !== slot.id &&
          item.position === position &&
          item.enabled &&
          item.startTime <= endTime &&
          startTime <= item.endTime,
      )
      if (conflict) {
        bizFail(
          ctx.res,
          409,
          `排期冲突：与运营位「${conflict.contentTitle}」（${conflict.startTime} ~ ${conflict.endTime}）时间重叠`,
        )
        return
      }
      Object.assign(slot, {
        position,
        contentType:
          (payload.contentType as (typeof operationSlots)[number]['contentType']) ??
          slot.contentType,
        contentId: Number(payload.contentId ?? slot.contentId),
        contentTitle: String(payload.contentTitle ?? slot.contentTitle),
        startTime,
        endTime,
        order: Number(payload.order ?? slot.order),
        enabled: Boolean(payload.enabled ?? slot.enabled),
        operator: user.nickname,
        updateTime: nowStamp(),
      })
      addRecommendOperationLog(
        `${position} / ${slot.contentTitle}`,
        '编辑运营位',
        '修改运营位配置',
        user.nickname,
      )
      ok(ctx.res, slot)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/recommend\/slots\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护运营位的权限')
        return
      }
      const index = operationSlots.findIndex((item) => item.id === Number(ctx.params[0]))
      if (index < 0) {
        bizFail(ctx.res, 404, '运营位不存在')
        return
      }
      const [slot] = operationSlots.splice(index, 1)
      addRecommendOperationLog(
        `${slot!.position} / ${slot!.contentTitle}`,
        '删除运营位',
        '删除运营位配置',
        user.nickname,
      )
      ok(ctx.res)
    },
  },
  {
    // 推荐结果列表
    method: 'GET',
    pattern: /^\/recommend\/results$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:view')) {
        bizFail(ctx.res, 403, '没有查看推荐管理的权限')
        return
      }
      const userId = ctx.query.get('userId') ?? ''
      const scene = ctx.query.get('scene') ?? ''
      const source = ctx.query.get('source') ?? ''
      const startTime = ctx.query.get('startTime') ?? ''
      const endTime = ctx.query.get('endTime') ?? ''
      const filtered = recommendResults
        .filter((item) => (userId ? String(item.userId).includes(userId) : true))
        .filter((item) => (scene ? item.scene === scene : true))
        .filter((item) => (source ? item.source === source : true))
        .filter((item) => (startTime ? item.exposeTime >= startTime : true))
        .filter((item) => (endTime ? item.exposeTime <= endTime : true))
        .sort((a, b) => b.exposeTime.localeCompare(a.exposeTime))
      const page = Number(ctx.query.get('page') ?? 1)
      const pageSize = Number(ctx.query.get('pageSize') ?? 10)
      const { list, total } = paginate(filtered, page, pageSize)
      ok(ctx.res, { list, total, page, pageSize })
    },
  },
  {
    // 推荐原因追踪
    method: 'GET',
    pattern: /^\/recommend\/results\/(\d+)\/reason$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const result = recommendResults.find((item) => item.id === Number(ctx.params[0]))
      if (!result) {
        bizFail(ctx.res, 404, '推荐结果不存在')
        return
      }
      ok(ctx.res, buildRecommendReason(result))
    },
  },
  {
    // 推荐结果导出（recommend:export）
    method: 'GET',
    pattern: /^\/recommend\/results\/export$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:export')) {
        bizFail(ctx.res, 403, '没有导出推荐结果的权限')
        return
      }
      const header = '用户ID,推荐场景,推荐内容,排序位置,推荐来源,排序分数,曝光时间,点击'
      const rows = recommendResults.map((item) =>
        [
          item.userId,
          item.scene,
          item.contentTitle,
          item.position,
          item.source,
          item.score,
          item.exposeTime,
          item.clicked ? '是' : '否',
        ].join(','),
      )
      sendAttachment(ctx.res, 'recommend-results.csv', [header, ...rows].join('\n'))
    },
  },
  {
    // 策略版本列表
    method: 'GET',
    pattern: /^\/recommend\/strategies\/(\d+)\/versions$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const strategyId = Number(ctx.params[0])
      const list = strategyVersions
        .filter((item) => item.strategyId === strategyId)
        .sort((a, b) => b.createTime.localeCompare(a.createTime))
      ok(ctx.res, list)
    },
  },
  {
    // 版本对比
    method: 'GET',
    pattern: /^\/recommend\/versions\/compare$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const from = strategyVersions.find((item) => item.id === Number(ctx.query.get('fromId')))
      const to = strategyVersions.find((item) => item.id === Number(ctx.query.get('toId')))
      if (!from || !to) {
        bizFail(ctx.res, 404, '版本不存在')
        return
      }
      ok(ctx.res, buildVersionDiff(from, to))
    },
  },
  {
    // 复制版本为草稿
    method: 'POST',
    pattern: /^\/recommend\/versions\/(\d+)\/copy$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护推荐策略的权限')
        return
      }
      const source = strategyVersions.find((item) => item.id === Number(ctx.params[0]))
      if (!source) {
        bizFail(ctx.res, 404, '版本不存在')
        return
      }
      const strategy = strategies.find((item) => item.id === source.strategyId)
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      const nextNo = `v${strategyVersions.filter((item) => item.strategyId === source.strategyId).length + 1}`
      const version = buildVersion(
        nextIdOf(strategyVersions),
        strategy,
        nextNo,
        'draft',
        nowStamp(),
        null,
        user.nickname,
        {
          params: { ...source.snapshot.params },
          weight: { items: source.snapshot.weight.items.map((item) => ({ ...item })) },
          mixRatio: source.snapshot.mixRatio,
          priority: source.snapshot.priority,
        },
      )
      strategyVersions.push(version)
      addRecommendOperationLog(
        `${strategy.name} ${nextNo}`,
        '复制版本',
        `从 ${source.versionNo} 复制为草稿 ${nextNo}`,
        user.nickname,
      )
      ok(ctx.res, version)
    },
  },
  {
    // 发布版本（草稿 -> 生效；权重异常禁止发布）
    method: 'POST',
    pattern: /^\/recommend\/versions\/(\d+)\/publish$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有发布推荐策略的权限')
        return
      }
      const version = strategyVersions.find((item) => item.id === Number(ctx.params[0]))
      if (!version) {
        bizFail(ctx.res, 404, '版本不存在')
        return
      }
      if (version.status !== 'draft') {
        bizFail(ctx.res, 400, '仅草稿版本可发布')
        return
      }
      const problem = weightError(version.snapshot.weight)
      if (problem) {
        bizFail(ctx.res, 400, problem)
        return
      }
      const strategy = strategies.find((item) => item.id === version.strategyId)
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      const now = nowStamp()
      strategyVersions
        .filter((item) => item.strategyId === version.strategyId && item.status === 'current')
        .forEach((item) => {
          item.status = 'archived'
        })
      version.status = 'current'
      version.effectiveTime = now
      strategy.currentVersion = version.versionNo
      strategy.status = 'enabled'
      strategy.lastEffectiveTime = now
      strategy.modifier = user.nickname
      strategy.updateTime = now
      addRecommendOperationLog(
        `${strategy.name} ${version.versionNo}`,
        '发布版本',
        `版本 ${version.versionNo} 发布生效`,
        user.nickname,
      )
      ok(ctx.res, version)
    },
  },
  {
    // 回滚到历史版本（生成新当前版本；原因必填，审计）
    method: 'POST',
    pattern: /^\/recommend\/versions\/(\d+)\/rollback$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有发布推荐策略的权限')
        return
      }
      const target = strategyVersions.find((item) => item.id === Number(ctx.params[0]))
      if (!target) {
        bizFail(ctx.res, 404, '版本不存在')
        return
      }
      if (target.status === 'draft') {
        bizFail(ctx.res, 400, '草稿版本不能作为回滚目标')
        return
      }
      const reason = String(ctx.body.reason ?? '').trim()
      if (!reason) {
        bizFail(ctx.res, 400, '回滚原因不能为空')
        return
      }
      const strategy = strategies.find((item) => item.id === target.strategyId)
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      const now = nowStamp()
      const nextNo = `v${strategyVersions.filter((item) => item.strategyId === target.strategyId).length + 1}`
      strategyVersions
        .filter((item) => item.strategyId === target.strategyId && item.status === 'current')
        .forEach((item) => {
          item.status = 'archived'
        })
      const rollbackVersion = buildVersion(
        nextIdOf(strategyVersions),
        strategy,
        nextNo,
        'current',
        now,
        now,
        user.nickname,
        {
          params: { ...target.snapshot.params },
          weight: { items: target.snapshot.weight.items.map((item) => ({ ...item })) },
          mixRatio: target.snapshot.mixRatio,
          priority: target.snapshot.priority,
        },
      )
      strategyVersions.push(rollbackVersion)
      strategy.currentVersion = nextNo
      strategy.status = 'enabled'
      strategy.lastEffectiveTime = now
      strategy.modifier = user.nickname
      strategy.updateTime = now
      addRecommendOperationLog(
        `${strategy.name} ${nextNo}`,
        '回滚',
        `从 ${strategy.currentVersion ?? ''} 回滚到 ${target.versionNo}，原因：${reason}`,
        user.nickname,
      )
      ok(ctx.res, { newVersionNo: nextNo, rollbackTime: now })
    },
  },
  {
    // 灰度发布（需已有生效版本）
    method: 'POST',
    pattern: /^\/recommend\/strategies\/(\d+)\/gray-release$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有发布推荐策略的权限')
        return
      }
      const strategy = strategies.find((item) => item.id === Number(ctx.params[0]))
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      if (!strategy.currentVersion) {
        bizFail(ctx.res, 400, '策略尚无生效版本，请先发布')
        return
      }
      if (strategy.grayStatus === 'graying' || strategy.grayStatus === 'paused') {
        bizFail(ctx.res, 400, '当前灰度未结束，请先在灰度操作中扩大/终止')
        return
      }
      const dimension = String(ctx.body.dimension ?? 'ratio')
      const ratio = Number(ctx.body.ratio ?? 0)
      const targets = (ctx.body.targets as string[] | undefined) ?? []
      if (dimension === 'ratio' && (ratio <= 0 || ratio > 100)) {
        bizFail(ctx.res, 400, '灰度比例须在 (0, 100] 内')
        return
      }
      if (dimension !== 'ratio' && targets.length === 0) {
        bizFail(ctx.res, 400, '灰度目标不能为空')
        return
      }
      const estimatedUsers =
        dimension === 'ratio'
          ? Math.round(14000 * (ratio / 100))
          : dimension === 'segment'
            ? 4200
            : dimension === 'user'
              ? targets.length
              : targets.length * 1350
      const result: GrayReleaseResult = {
        grayId: nextIdOf(strategies) * 100,
        strategyId: strategy.id,
        dimension: dimension as GrayReleaseResult['dimension'],
        ratio,
        estimatedUsers,
        metrics: {
          exposure: estimatedUsers * 6,
          ctr: Number((7.2 + (strategy.id % 5) * 0.3).toFixed(2)),
          favoriteRate: Number((3.6 + (strategy.id % 3) * 0.25).toFixed(2)),
        },
        status: 'graying',
      }
      strategy.grayStatus = 'graying'
      strategy.modifier = user.nickname
      strategy.updateTime = nowStamp()
      addRecommendOperationLog(
        `${strategy.name} ${strategy.currentVersion}`,
        '灰度发布',
        `按${dimension === 'ratio' ? `比例 ${ratio}%` : dimension}灰度，预估覆盖用户 ${estimatedUsers}`,
        user.nickname,
      )
      ok(ctx.res, result)
    },
  },
  {
    // 灰度操作：扩大 / 暂停 / 终止 / 全量
    method: 'POST',
    pattern: /^\/recommend\/strategies\/(\d+)\/gray-action$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有发布推荐策略的权限')
        return
      }
      const strategy = strategies.find((item) => item.id === Number(ctx.params[0]))
      if (!strategy) {
        bizFail(ctx.res, 404, '策略不存在')
        return
      }
      const action = String(ctx.body.action ?? '')
      if (
        action !== 'expand' &&
        action !== 'pause' &&
        action !== 'terminate' &&
        action !== 'full'
      ) {
        bizFail(ctx.res, 400, '不支持的灰度操作')
        return
      }
      if (action === 'expand') {
        const ratio = Number(ctx.body.ratio ?? 0)
        if (ratio <= 0 || ratio > 100) {
          bizFail(ctx.res, 400, '扩大后的灰度比例须在 (0, 100] 内')
          return
        }
        strategy.grayStatus = 'graying'
        addRecommendOperationLog(
          strategy.name,
          '灰度扩大',
          `灰度比例扩大至 ${ratio}%`,
          user.nickname,
        )
        ok(ctx.res, {
          grayStatus: strategy.grayStatus,
          ratio,
          estimatedUsers: Math.round(14000 * (ratio / 100)),
        })
        return
      }
      if (action === 'pause') {
        if (strategy.grayStatus !== 'graying') {
          bizFail(ctx.res, 400, '当前不在灰度放量中，无需暂停')
          return
        }
        strategy.grayStatus = 'paused'
        addRecommendOperationLog(strategy.name, '灰度暂停', '灰度放量暂停', user.nickname)
        ok(ctx.res, { grayStatus: strategy.grayStatus })
        return
      }
      if (action === 'terminate') {
        strategy.grayStatus = 'none'
        addRecommendOperationLog(
          strategy.name,
          '灰度终止',
          '灰度终止，保持当前生效版本全量不变',
          user.nickname,
        )
        ok(ctx.res, { grayStatus: strategy.grayStatus })
        return
      }
      const problem = weightError(strategy.weight)
      if (problem) {
        bizFail(ctx.res, 400, problem)
        return
      }
      strategy.grayStatus = 'full'
      strategy.lastEffectiveTime = nowStamp()
      strategy.updateTime = nowStamp()
      addRecommendOperationLog(strategy.name, '全量发布', '灰度转全量发布', user.nickname)
      ok(ctx.res, { grayStatus: strategy.grayStatus })
    },
  },
  {
    // 实验列表
    method: 'GET',
    pattern: /^\/recommend\/experiments$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:view')) {
        bizFail(ctx.res, 403, '没有查看推荐管理的权限')
        return
      }
      ok(ctx.res, experiments)
    },
  },
  {
    // 新建实验（流量占比合计须为 100）
    method: 'POST',
    pattern: /^\/recommend\/experiments$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有操作推荐实验的权限')
        return
      }
      const name = String(ctx.body.name ?? '').trim()
      if (!name) {
        bizFail(ctx.res, 400, '实验名称不能为空')
        return
      }
      const groups = (ctx.body.groups as Array<{ name: string; type: string; ratio: number }>) ?? []
      if (
        groups.length < 2 ||
        !groups.some((g) => g.type === 'experiment') ||
        !groups.some((g) => g.type === 'control')
      ) {
        bizFail(ctx.res, 400, '实验需包含一个实验组和一个对照组')
        return
      }
      const ratioSum = groups.reduce((acc, g) => acc + Number(g.ratio ?? 0), 0)
      if (ratioSum !== 100) {
        bizFail(ctx.res, 400, `流量占比合计须为 100%，当前为 ${ratioSum}%`)
        return
      }
      const strategyId = Number(ctx.body.strategyId ?? 0)
      const strategy = strategies.find((item) => item.id === strategyId)
      if (!strategy) {
        bizFail(ctx.res, 404, '关联策略不存在')
        return
      }
      const experiment: (typeof experiments)[number] = {
        id: nextIdOf(experiments),
        name,
        strategyId,
        strategyName: strategy.name,
        status: 'draft',
        groups: groups as (typeof experiments)[number]['groups'],
        startTime: String(ctx.body.startTime ?? ''),
        endTime: String(ctx.body.endTime ?? ''),
        coreMetric: (ctx.body.coreMetric as (typeof experiments)[number]['coreMetric']) ?? 'ctr',
        results: null,
        pValue: null,
        modifier: user.nickname,
      }
      experiments.push(experiment)
      addRecommendOperationLog(
        experiment.name,
        '新建实验',
        `新建实验（关联策略：${strategy.name}）`,
        user.nickname,
      )
      ok(ctx.res, experiment)
    },
  },
  {
    // 暂停实验
    method: 'POST',
    pattern: /^\/recommend\/experiments\/(\d+)\/pause$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有操作推荐实验的权限')
        return
      }
      const experiment = experiments.find((item) => item.id === Number(ctx.params[0]))
      if (!experiment) {
        bizFail(ctx.res, 404, '实验不存在')
        return
      }
      if (experiment.status !== 'running') {
        bizFail(ctx.res, 400, '仅进行中的实验可暂停')
        return
      }
      experiment.status = 'paused'
      addRecommendOperationLog(experiment.name, '实验暂停', '实验流量暂停', user.nickname)
      ok(ctx.res, experiment)
    },
  },
  {
    // 结束实验（计算各组结果）
    method: 'POST',
    pattern: /^\/recommend\/experiments\/(\d+)\/finish$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有操作推荐实验的权限')
        return
      }
      const experiment = experiments.find((item) => item.id === Number(ctx.params[0]))
      if (!experiment) {
        bizFail(ctx.res, 404, '实验不存在')
        return
      }
      if (experiment.status !== 'running' && experiment.status !== 'paused') {
        bizFail(ctx.res, 400, '仅进行中/已暂停的实验可结束')
        return
      }
      experiment.status = 'finished'
      experiment.results = buildExperimentResults(experiment)
      experiment.pValue = Number((0.01 + (experiment.id % 40) / 100).toFixed(3))
      addRecommendOperationLog(experiment.name, '实验结束', '实验结束，结果已生成', user.nickname)
      ok(ctx.res, experiment)
    },
  },
  {
    // 采纳优胜：优胜组配置写回策略并生成新版本
    method: 'POST',
    pattern: /^\/recommend\/experiments\/(\d+)\/adopt$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:publish')) {
        bizFail(ctx.res, 403, '没有操作推荐实验的权限')
        return
      }
      const experiment = experiments.find((item) => item.id === Number(ctx.params[0]))
      if (!experiment) {
        bizFail(ctx.res, 404, '实验不存在')
        return
      }
      if (experiment.status !== 'finished' || !experiment.results) {
        bizFail(ctx.res, 400, '实验尚未结束或无结果数据')
        return
      }
      const strategy = strategies.find((item) => item.id === experiment.strategyId)
      if (!strategy) {
        bizFail(ctx.res, 404, '关联策略不存在')
        return
      }
      const metricOf = (row: ABExperimentGroupResult): number =>
        row.ctr + row.playCompleteRate / 10 + row.favoriteRate
      const candidates = experiment.results.filter((row) => row.groupType === 'experiment')
      const winner = candidates.sort((a, b) => metricOf(b) - metricOf(a))[0]
      if (!winner || (winner.uplift ?? 0) <= 0) {
        bizFail(ctx.res, 400, '实验组核心指标未胜过对照组，无优胜可采纳')
        return
      }
      const now = nowStamp()
      const nextNo = `v${strategyVersions.filter((item) => item.strategyId === strategy.id).length + 1}`
      strategyVersions
        .filter((item) => item.strategyId === strategy.id && item.status === 'current')
        .forEach((item) => {
          item.status = 'archived'
        })
      const version = buildVersion(
        nextIdOf(strategyVersions),
        strategy,
        nextNo,
        'current',
        now,
        now,
        user.nickname,
        {
          params: { ...strategy.params, adoptedFrom: `experiment#${experiment.id}` },
          weight: { items: strategy.weight.items.map((item) => ({ ...item })) },
          mixRatio: strategy.mixRatio,
          priority: strategy.priority,
        },
      )
      strategyVersions.push(version)
      strategy.currentVersion = nextNo
      strategy.lastEffectiveTime = now
      strategy.updateTime = now
      addRecommendOperationLog(
        `${strategy.name} ${nextNo}`,
        '采纳优胜',
        `采纳实验「${experiment.name}」优胜组 ${winner.groupName}`,
        user.nickname,
      )
      ok(ctx.res, version)
    },
  },
  {
    // 效果总览
    method: 'GET',
    pattern: /^\/recommend\/effect\/metrics$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const scene = ctx.query.get('scene') ?? ''
      const filtered = scene
        ? recommendResults.filter((item) => item.scene === scene)
        : recommendResults
      ok(ctx.res, buildEffectOverview(filtered))
    },
  },
  {
    // 效果趋势
    method: 'GET',
    pattern: /^\/recommend\/effect\/trend$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const days = Math.min(30, Math.max(3, Number(ctx.query.get('days') ?? 14)))
      ok(ctx.res, buildEffectTrend(recommendResults, days))
    },
  },
  {
    // 策略间效果对比
    method: 'GET',
    pattern: /^\/recommend\/effect\/compare$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      ok(ctx.res, buildEffectCompare())
    },
  },
  {
    // 评估报告导出（recommend:export）
    method: 'GET',
    pattern: /^\/recommend\/effect\/export$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:export')) {
        bizFail(ctx.res, 403, '没有导出评估报告的权限')
        return
      }
      const overview = buildEffectOverview(recommendResults)
      const lines = [
        '指标,数值,单位,环比,口径',
        ...overview.items.map(
          (item) => `${item.label},${item.value},${item.unit},${item.changeRatio}%,${item.caliber}`,
        ),
      ]
      sendAttachment(ctx.res, 'recommend-effect-report.csv', lines.join('\n'))
    },
  },
  {
    // 黑白名单列表
    method: 'GET',
    pattern: /^\/recommend\/black-white$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:view')) {
        bizFail(ctx.res, 403, '没有查看推荐管理的权限')
        return
      }
      const type = ctx.query.get('type') ?? ''
      const objectType = ctx.query.get('objectType') ?? ''
      const filtered = blackWhiteItems
        .filter((item) => (type ? item.type === type : true))
        .filter((item) => (objectType ? item.objectType === objectType : true))
        .sort((a, b) => b.createTime.localeCompare(a.createTime))
      ok(ctx.res, filtered)
    },
  },
  {
    // 名单冲突检测
    method: 'GET',
    pattern: /^\/recommend\/black-white\/conflict$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const objectValue = String(ctx.query.get('objectValue') ?? '')
      const excludeId = Number(ctx.query.get('excludeId') ?? 0)
      const counterpart = blackWhiteItems.find(
        (item) => item.objectValue === objectValue && item.id !== excludeId,
      )
      if (!counterpart) {
        ok(ctx.res, { conflict: false, message: '' })
        return
      }
      ok(ctx.res, {
        conflict: true,
        message: `该对象已存在于${counterpart.type === 'black' ? '黑名单' : '白名单'}（生效范围：${counterpart.scope}），同一对象不可同时在黑白名单中`,
      })
    },
  },
  {
    // 保存名单条目（跨名单冲突返回 409）
    method: 'POST',
    pattern: /^\/recommend\/black-white$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护黑白名单的权限')
        return
      }
      const payload = ctx.body as Record<string, unknown>
      const objectValue = String(payload.objectValue ?? '').trim()
      const type = String(payload.type ?? 'black')
      if (!objectValue) {
        bizFail(ctx.res, 400, '对象值不能为空')
        return
      }
      const conflict = blackWhiteItems.find(
        (item) => item.objectValue === objectValue && item.type !== type && item.id !== payload.id,
      )
      if (conflict) {
        bizFail(
          ctx.res,
          409,
          `冲突：该对象已存在于${conflict.type === 'black' ? '黑名单' : '白名单'}，请先移除另一侧条目`,
        )
        return
      }
      const item: (typeof blackWhiteItems)[number] = {
        id: nextIdOf(blackWhiteItems),
        type: type as (typeof blackWhiteItems)[number]['type'],
        objectType:
          (payload.objectType as (typeof blackWhiteItems)[number]['objectType']) ?? 'content',
        objectValue,
        scope: String(payload.scope ?? '*'),
        expireTime: (payload.expireTime as string | null) ?? null,
        operator: user.nickname,
        createTime: nowStamp(),
      }
      blackWhiteItems.push(item)
      addRecommendOperationLog(
        `${item.type === 'black' ? '黑名单' : '白名单'} ${objectValue}`,
        '名单变更',
        `新增${item.type === 'black' ? '黑名单' : '白名单'}条目（${item.objectType}）`,
        user.nickname,
      )
      ok(ctx.res, item)
    },
  },
  {
    method: 'PUT',
    pattern: /^\/recommend\/black-white\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护黑白名单的权限')
        return
      }
      const item = blackWhiteItems.find((row) => row.id === Number(ctx.params[0]))
      if (!item) {
        bizFail(ctx.res, 404, '名单条目不存在')
        return
      }
      const payload = ctx.body as Record<string, unknown>
      const objectValue = String(payload.objectValue ?? item.objectValue).trim()
      const conflict = blackWhiteItems.find(
        (row) => row.objectValue === objectValue && row.type !== item.type && row.id !== item.id,
      )
      if (conflict) {
        bizFail(
          ctx.res,
          409,
          `冲突：该对象已存在于${conflict.type === 'black' ? '黑名单' : '白名单'}，请先移除另一侧条目`,
        )
        return
      }
      Object.assign(item, {
        type: (payload.type as (typeof blackWhiteItems)[number]['type']) ?? item.type,
        objectType:
          (payload.objectType as (typeof blackWhiteItems)[number]['objectType']) ?? item.objectType,
        objectValue,
        scope: String(payload.scope ?? item.scope),
        expireTime: (payload.expireTime as string | null) ?? null,
        operator: user.nickname,
      })
      addRecommendOperationLog(
        `${item.type === 'black' ? '黑名单' : '白名单'} ${objectValue}`,
        '名单变更',
        '修改名单条目',
        user.nickname,
      )
      ok(ctx.res, item)
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/recommend\/black-white\/(\d+)$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护黑白名单的权限')
        return
      }
      const index = blackWhiteItems.findIndex((row) => row.id === Number(ctx.params[0]))
      if (index < 0) {
        bizFail(ctx.res, 404, '名单条目不存在')
        return
      }
      const [item] = blackWhiteItems.splice(index, 1)
      addRecommendOperationLog(
        `${item!.type === 'black' ? '黑名单' : '白名单'} ${item!.objectValue}`,
        '名单变更',
        '移除名单条目',
        user.nickname,
      )
      ok(ctx.res)
    },
  },
  {
    // 冷启动配置查询
    method: 'GET',
    pattern: /^\/recommend\/cold-start$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      ok(ctx.res, coldStartConfig)
    },
  },
  {
    // 冷启动配置保存（publish=true 时先校验再生效）
    method: 'POST',
    pattern: /^\/recommend\/cold-start\/save$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      if (!hasPermission(user, 'recommend:operate')) {
        bizFail(ctx.res, 403, '没有维护冷启动配置的权限')
        return
      }
      const config = ctx.body.config as typeof coldStartConfig | undefined
      if (!config) {
        bizFail(ctx.res, 400, '配置不能为空')
        return
      }
      if (ctx.body.publish === true) {
        const problems: string[] = []
        if (!config.newUser.defaultStrategyId) problems.push('新用户默认策略未配置')
        if (config.newUser.exploreRatio < 0 || config.newUser.exploreRatio > 30)
          problems.push('新用户探索比例须在 0~30 之间')
        if (config.newSong.exploreRatio < 0 || config.newSong.exploreRatio > 30)
          problems.push('新歌曲探索流量比例须在 0~30 之间')
        if (config.newSong.cycleDays < 1) problems.push('冷启动周期至少 1 天')
        if (!config.newSong.initialExposure.trim()) problems.push('初始曝光策略未配置')
        config.sceneConfigs.forEach((sceneConfig) => {
          const exists = strategies.some((item) => item.id === sceneConfig.strategyId)
          if (sceneConfig.strategyId && !exists)
            problems.push(`场景「${sceneConfig.scene}」关联的策略不存在`)
        })
        if (problems.length > 0) {
          bizFail(ctx.res, 400, `配置校验失败：${problems.join('；')}`)
          return
        }
      }
      Object.assign(coldStartConfig, config)
      addRecommendOperationLog(
        '冷启动配置',
        ctx.body.publish === true ? '冷启动发布' : '冷启动草稿',
        ctx.body.publish === true ? '冷启动配置发布生效' : '冷启动配置保存为草稿',
        user.nickname,
      )
      ok(ctx.res, coldStartConfig)
    },
  },
  {
    // 操作记录
    method: 'GET',
    pattern: /^\/recommend\/operation-records$/,
    handler: (ctx) => {
      const user = requireAuth(ctx)
      if (!user) return
      const page = Number(ctx.query.get('page') ?? 1)
      const pageSize = Number(ctx.query.get('pageSize') ?? 10)
      const { list, total } = paginate(recommendOperationRecords, page, pageSize)
      ok(ctx.res, { list, total, page, pageSize })
    },
  },
]

/**
 * Mock 中间件（Vite dev server）
 * 拦截 /api 前缀的请求并按路由表处理；未命中时返回 404 结构化响应
 */
export function createMockHandler(): (
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) => void {
  return async (req, res, next) => {
    const url = req.url ?? ''
    const [pathname] = url.split('?')
    if (!pathname?.startsWith('/api/')) {
      next()
      return
    }
    const apiPath = pathname.slice('/api'.length)

    for (const route of routes) {
      if (route.method !== req.method) continue
      const match = route.pattern.exec(apiPath)
      if (!match) continue
      try {
        const query = new URL(url, 'http://localhost').searchParams
        let body: Record<string, unknown> = {}
        const contentType = req.headers['content-type'] ?? ''
        if (req.method !== 'GET' && !contentType.includes('multipart/form-data')) {
          const raw = await readBody(req)
          try {
            body = JSON.parse(raw || '{}') as Record<string, unknown>
          } catch {
            body = {}
          }
        }
        await route.handler({ req, res, params: match.slice(1), query, body })
      } catch (error) {
        console.error('[mock] handler error:', error)
        httpFail(res, 500, 'Mock 内部错误')
      }
      return
    }

    httpFail(res, 404, `Mock 未实现该接口: ${req.method} ${apiPath}`)
  }
}

/** 提供假文件内容下载（上传成功后的链接可打开验证） */
export function createMockFileHandler(): (
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) => void {
  return (req, res, next) => {
    const url = req.url ?? ''
    if (!url.startsWith('/mock-files/')) {
      next()
      return
    }
    const fileName = decodeURIComponent(url.split('/').pop() ?? 'file')
    // 图片类文件返回占位 SVG（mock 环境没有真实图片），保证封面 / 头像缩略图可渲染
    if (/\.(jpe?g|png|webp|gif|svg)$/i.test(fileName)) {
      const seed = Number(/(\d+)/.exec(fileName)?.[1] ?? 0)
      const hue = (seed * 47) % 360
      res.statusCode = 200
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8')
      res.end(
        `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">` +
          `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
          `<stop offset="0" stop-color="hsl(${hue},70%,74%)"/>` +
          `<stop offset="1" stop-color="hsl(${(hue + 40) % 360},70%,54%)"/>` +
          `</linearGradient></defs>` +
          `<rect width="200" height="200" fill="url(#g)"/>` +
          `<text x="100" y="122" font-size="64" text-anchor="middle" fill="rgba(255,255,255,0.92)" font-family="serif">&#9834;</text></svg>`,
      )
      return
    }
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`)
    res.end(
      `这是 Mock 环境生成的占位文件「${fileName}」。\n真实环境中，这里会是 MinIO 返回的音频文件地址。`,
    )
  }
}
