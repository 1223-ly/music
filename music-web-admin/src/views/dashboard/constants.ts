/**
 * 数据总览可配置项：阈值、颜色语义、状态映射、下钻路由表
 *
 * 抽取为常量的原因：告警阈值 / 状态颜色等产品口径会调整，
 * 集中维护避免散落在组件里被硬编码。
 */
import type {
  AlertLevel,
  ContentStatus,
  DashboardRangeType,
  DataFreshness,
  RankingMetric,
  TrendGranularity,
} from '@/api/modules/dashboard'

// ---------- 时间范围 ----------

/** 快捷时间范围选项（顺序即展示顺序） */
export const RANGE_OPTIONS: Array<{ label: string; value: DashboardRangeType }> = [
  { label: '今日', value: 'today' },
  { label: '近 7 天', value: 'last7d' },
  { label: '近 30 天', value: 'last30d' },
  { label: '自定义', value: 'custom' },
]

/** 自定义日期区间允许的最大跨度（天）：超出时选择器禁用远端日期 */
export const MAX_CUSTOM_SPAN_DAYS = 90

/** 切换为按周聚合的最小跨度（天）：跨度 ≤ 30 按日，> 30 按周 */
export const WEEKLY_THRESHOLD_DAYS = 30

/**
 * 时间范围 -> 趋势粒度
 * 今日 → 按小时；近 7 天 / 近 30 天 → 按日；自定义 > 30 天 → 按周
 * （前后端按同一规则计算，前端计算值用于图表标题，实际以后端返回为准）
 */
export function resolveGranularity(range: DashboardRangeType, spanDays: number): TrendGranularity {
  if (range === 'today') return 'hour'
  return spanDays > WEEKLY_THRESHOLD_DAYS ? 'week' : 'day'
}

export const GRANULARITY_LABELS: Record<TrendGranularity, string> = {
  hour: '小时',
  day: '日',
  week: '周',
}

// ---------- 数据更新频率标识 ----------

export const FRESHNESS_META: Record<
  DataFreshness,
  { label: string; tagType: 'success' | 'info' | 'warning' }
> = {
  realtime: { label: '实时', tagType: 'success' },
  hourly: { label: '小时级', tagType: 'info' },
  t1: { label: 'T+1', tagType: 'warning' },
}

// ---------- 环比颜色语义 ----------
// 约定：统一采用互联网后台/股票惯例——上升 = 红色 + 向上箭头、下降 = 绿色 + 向下箭头，
// 表达的是"涨跌"而非"好坏"（播放量下跌是需要关注的异常，绿色降低视觉压迫感）。
// 若产品后续要求"增长=绿、下降=红"，仅需修改这里的映射，组件全部引用此处。

export const CHANGE_COLORS = {
  up: 'var(--el-color-danger)',
  down: 'var(--el-color-success)',
  flat: 'var(--el-text-color-secondary)',
} as const

/** 环比显示阈值：绝对值小于该值视为持平，不标色 */
export const CHANGE_EPSILON = 0.0001

// ---------- 内容状态 ----------

/** 内容状态 -> 展示配置（文案与颜色全站统一：待审核=橙、已上架=绿、已下架=灰、驳回=红） */
export const CONTENT_STATUS_META: Record<
  ContentStatus,
  { label: string; color: string; tagType: 'info' | 'warning' | 'success' | 'danger' }
> = {
  draft: { label: '草稿', color: '#94a3b8', tagType: 'info' },
  pending: { label: '待审核', color: '#f59e0b', tagType: 'warning' },
  approved: { label: '已上架', color: '#10b981', tagType: 'success' },
  rejected: { label: '已驳回', color: '#ef4444', tagType: 'danger' },
  offline: { label: '已下架', color: '#94a3b8', tagType: 'info' },
}

/** 内容类型 -> 展示配置 */
export const CONTENT_TYPE_META: Record<string, { label: string }> = {
  song: { label: '歌曲' },
  artist: { label: '歌手' },
  album: { label: '专辑' },
  playlist: { label: '歌单' },
}

/** 待审核积压告警阈值：超过该数量在内容概况中标红 */
export const PENDING_BACKLOG_THRESHOLD = 50

/** 待审核积压时长告警阈值（小时） */
export const PENDING_STALE_HOURS = 24

// ---------- 异常提醒 ----------

export const ALERT_LEVEL_META: Record<
  AlertLevel,
  { label: string; tagType: 'danger' | 'warning' | 'info' }
> = {
  critical: { label: '严重', tagType: 'danger' },
  warning: { label: '警告', tagType: 'warning' },
  notice: { label: '提示', tagType: 'info' },
}

/** 异常提醒排序权重：严重 > 警告 > 提示 */
export const ALERT_LEVEL_ORDER: Record<AlertLevel, number> = {
  critical: 3,
  warning: 2,
  notice: 1,
}

// ---------- 排行 ----------

export const RANKING_METRIC_OPTIONS: Array<{ label: string; value: RankingMetric }> = [
  { label: '按播放量', value: 'play' },
  { label: '按收藏量', value: 'collect' },
]

export const RANKING_TYPE_LABELS: Record<'song' | 'artist' | 'playlist', string> = {
  song: '热门歌曲',
  artist: '热门歌手',
  playlist: '热门歌单',
}

/** 排行前三名的徽标颜色 */
export const RANKING_TOP_COLORS = ['#ef4444', '#f59e0b', '#eab308'] as const

// ---------- 下钻路由表 ----------
// 指标/内容/排行 -> 目标页面 + 自动应用的筛选条件。
// 目标页不存在（模块未上线）时，由 drillTo 统一兜底提示，避免跳到 404。

export interface DrillTarget {
  /** 模块名：目标未上线时用于提示 */
  moduleName: string
  /** 目标路由路径 */
  path: string
  /** 下钻时自动应用的筛选条件（目标列表页读取后自动应用） */
  query?: Record<string, string>
}

/** 指标卡片 -> 下钻目标（key 与后端 summary.metrics[].key 一一对应） */
export const METRIC_DRILL: Record<string, DrillTarget> = {
  'user-total': { moduleName: '用户管理', path: '/system/user' },
  'new-users-today': { moduleName: '用户管理', path: '/system/user' },
  'active-users': { moduleName: '数据分析-用户分析', path: '/analytics/users' },
  'song-total': { moduleName: '音乐管理', path: '/music' },
  'play-total': { moduleName: '数据分析-播放分析', path: '/analytics/play' },
  'play-today': { moduleName: '数据分析-播放分析', path: '/analytics/play' },
}

/** 内容类型 -> 下钻目标 */
export const CONTENT_DRILL: Record<string, DrillTarget> = {
  song: { moduleName: '音乐管理', path: '/music' },
  artist: { moduleName: '音乐管理', path: '/music/artist' },
  album: { moduleName: '音乐管理', path: '/music/album' },
  playlist: { moduleName: '音乐管理', path: '/music/playlist' },
}

/** 排行类型 -> 详情页目标（拼接条目 id 访问详情） */
export const RANKING_DRILL: Record<'song' | 'artist' | 'playlist', DrillTarget> = {
  song: { moduleName: '歌曲详情', path: '/music' },
  artist: { moduleName: '歌手详情', path: '/music/artist' },
  playlist: { moduleName: '歌单详情', path: '/music/playlist' },
}

// ---------- 导出 ----------

/** 轮询导出任务状态的间隔（毫秒） */
export const EXPORT_POLL_INTERVAL = 1500

/** 轮询超时（毫秒）：超过后停止轮询并提示用户到任务中心查看 */
export const EXPORT_POLL_TIMEOUT = 60_000
