/**
 * 数据分析模块可配置项：筛选项枚举、漏斗环节元信息与口径文案
 *
 * 抽取为常量的原因：筛选选项与统计口径属于产品口径，
 * 集中维护避免散落在组件里被硬编码；口径文案同时被页面展示与 Mock 使用，
 * 保证前后端演示数据与文案一致。
 */
// 注意：本文件会被 funnel/mock.ts、play/mock.ts 引入并纳入 mock/handlers 的 node 工程，
// 因此只能使用相对导入（见 tsconfig.node.json，无 `@/*` 路径映射）。
import type {
  FunnelSourcePage,
  FunnelStepKey,
  FunnelUserGroup,
  PlayDistributionDimension,
  PlayGranularity,
  QualityIssueLevel,
  QualityIssueType,
  RetentionPeriodKey,
  UserSegmentKey,
} from './types'

// ---------- 维度筛选项 ----------

/** 用户群体选项（顺序即展示顺序） */
export const USER_GROUP_OPTIONS: Array<{ label: string; value: FunnelUserGroup }> = [
  { label: '全部用户', value: 'all' },
  { label: '新用户', value: 'new' },
  { label: '活跃用户', value: 'active' },
  { label: '沉默用户', value: 'silent' },
]

/** 用户群体 -> 展示文案（表格/图表标签使用） */
export const USER_GROUP_LABELS: Record<FunnelUserGroup, string> = Object.fromEntries(
  USER_GROUP_OPTIONS.map((item) => [item.value, item.label]),
) as Record<FunnelUserGroup, string>

/** 来源页面选项 */
export const SOURCE_PAGE_OPTIONS: Array<{ label: string; value: FunnelSourcePage }> = [
  { label: '全部来源', value: 'all' },
  { label: '推荐页', value: 'recommend' },
  { label: '搜索页', value: 'search' },
  { label: '歌单页', value: 'playlist' },
  { label: '排行榜', value: 'ranking' },
  { label: '其他', value: 'other' },
]

/** 来源页面 -> 展示文案 */
export const SOURCE_PAGE_LABELS: Record<FunnelSourcePage, string> = Object.fromEntries(
  SOURCE_PAGE_OPTIONS.map((item) => [item.value, item.label]),
) as Record<FunnelSourcePage, string>

/**
 * 歌曲分类选项：编码需与音乐管理维护的分类保持一致
 * 空串表示"全部分类"，不作为具体分类下发
 */
export const SONG_CATEGORY_OPTIONS: Array<{ label: string; value: string }> = [
  { label: '流行', value: 'pop' },
  { label: '摇滚', value: 'rock' },
  { label: '说唱', value: 'rap' },
  { label: '电子', value: 'electronic' },
  { label: '民谣', value: 'folk' },
  { label: '古典', value: 'classical' },
  { label: '爵士', value: 'jazz' },
]

// ---------- 转化漏斗 ----------

/** 漏斗环节元信息：固定顺序与口径定义（环节增减需同步后端） */
export const FUNNEL_STEPS: Array<{
  key: FunnelStepKey
  name: string
  /** 环节口径：什么样的用户计入该环节 */
  definition: string
}> = [
  {
    key: 'exposure',
    name: '推荐曝光',
    definition: '统计期内被推荐位（首页推荐/每日推荐）展示过的去重用户数',
  },
  {
    key: 'click',
    name: '点击',
    definition: '统计期内点击过推荐位歌曲卡片（进入播放页）的去重用户数',
  },
  {
    key: 'play_start',
    name: '开始播放',
    definition: '统计期内对推荐歌曲产生有效播放（时长 ≥ 5s，过滤误触）的去重用户数',
  },
  {
    key: 'play_complete',
    name: '完整播放',
    definition: '单次播放时长 ≥ 歌曲时长 60% 计为完整播放；歌曲时长不足 30s 的不计入分母',
  },
  {
    key: 'collect',
    name: '收藏',
    definition: '统计期内对推荐歌曲执行过收藏或加入歌单操作的去重用户数',
  },
]

/** 漏斗整体口径说明（页面顶部展示，Mock 端也以此下发 definition 字段） */
export const FUNNEL_DEFINITION = [
  '转化漏斗为 T+1 数据（自然日切分，时区 Asia/Shanghai），最近一天可能未产出。',
  '各环节用户数按统计期内完成该环节事件的去重用户（userId）统计：用户只要在周期内完成即计入，不要求环节间严格相邻；',
  '环节转化率 = 该环节用户数 ÷ 上一环节用户数；累计转化率 = 该环节用户数 ÷ 曝光环节用户数。',
  '有效播放过滤规则与数据总览一致（单次播放时长 < 5s 视为误触，不计入）。',
].join('')

/** 漏斗各环节的图表配色（与全局语义色保持中性，按环节由深到浅） */
export const FUNNEL_STEP_COLORS: Record<FunnelStepKey, string> = {
  exposure: '#6366f1',
  click: '#8b5cf6',
  play_start: '#a78bfa',
  play_complete: '#c4b5fd',
  collect: '#f59e0b',
}

// ---------- 播放分析 ----------

/** 时间粒度选项（用户手动切换，顺序即展示顺序） */
export const GRANULARITY_OPTIONS: Array<{ label: string; value: PlayGranularity }> = [
  { label: '日', value: 'day' },
  { label: '周', value: 'week' },
  { label: '月', value: 'month' },
]

/** 播放分布维度选项 */
export const PLAY_DISTRIBUTION_OPTIONS: Array<{ label: string; value: PlayDistributionDimension }> = [
  { label: '按平台', value: 'platform' },
  { label: '按来源页面', value: 'sourcePage' },
  { label: '按歌曲分类', value: 'category' },
]

/** 平台枚举（编码需与用户端埋点上报保持一致） */
export const PLATFORM_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Android', value: 'android' },
  { label: 'iOS', value: 'ios' },
  { label: 'Web', value: 'web' },
]

/** 播放趋势整体口径说明（页面顶部展示，Mock 端也以此下发 definition 字段） */
export const PLAY_DEFINITION = [
  '播放量 = 统计期内有效播放次数（单次播放时长 ≥ 5s，过滤误触），不去重；',
  '活跃用户 = 统计期内有 ≥ 1 次有效播放的去重用户（userId），周期内跨天去重而非逐天累加。',
  '趋势数据小时级产出（时区 Asia/Shanghai），最近 1 小时数据可能延迟；时间粒度为用户手动切换的展示聚合，不改变统计口径。',
].join('')

// ---------- 用户分析 ----------

/** 分群对比固定覆盖的三个群体（FunnelUserGroup 子集，顺序即展示顺序） */
export const USER_SEGMENT_GROUPS: readonly UserSegmentKey[] = ['new', 'active', 'silent']

/** 群体口径：各分群的定义（口径弹窗与 Mock 的 definition 字段共用） */
export const USER_SEGMENT_DEFINITIONS: Record<UserSegmentKey, string> = {
  new: '注册时间 ≤ 7 天的用户（按注册事件实时划分）',
  active: '近 30 天有 ≥ 1 次有效播放，且注册超过 7 天的用户',
  silent: '注册超过 7 天，且近 30 天无有效播放、但历史上有播放记录的用户',
}

/** 用户活跃程度雷达维度（画像与分群对比共用，顺序即雷达轴顺序） */
export const USER_RADAR_DIMS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'play_freq', label: '播放频次' },
  { key: 'play_duration', label: '播放时长' },
  { key: 'collect', label: '收藏行为' },
  { key: 'share', label: '分享行为' },
  { key: 'completion', label: '播放完成率' },
  { key: 'active_days', label: '活跃天数' },
]

/** 群体图表配色：新用户/活跃用户/沉默用户（趋势线与雷达并列共用） */
export const USER_SEGMENT_COLORS: Record<UserSegmentKey, string> = {
  new: '#6366f1',
  active: '#10b981',
  silent: '#94a3b8',
}

/** 用户分析整体口径说明（页面顶部展示，Mock 端也以此下发 definition 字段） */
export const USER_PROFILE_DEFINITION = [
  '画像基于统计期内有有效播放的用户（userId 去重）计算；分群口径：新用户=注册 ≤ 7 天，活跃用户=近 30 天有有效播放且注册超 7 天，沉默用户=注册超 7 天且近 30 天无播放。',
  '活跃程度雷达为指数化展示：各维度（播放频次/时长/收藏/分享/完成率/活跃天数）按全体用户均值归一化到 0~100，全体均值 = 50。',
  '数据 T+1 产出（时区 Asia/Shanghai），最近一天可能未产出。',
].join('')

// ---------- 留存分析 ----------

/** 留存周期元信息（顺序即矩阵列 / 曲线系列 / 指标卡的展示顺序） */
export const RETENTION_PERIODS: ReadonlyArray<{ key: RetentionPeriodKey; label: string; days: number }> = [
  { key: 'd1', label: '次日留存', days: 1 },
  { key: 'd7', label: '7 日留存', days: 7 },
  { key: 'd30', label: '30 日留存', days: 30 },
]

/** 留存周期配色：矩阵表头 / 曲线系列 / 指标卡共用 */
export const RETENTION_PERIOD_COLORS: Record<RetentionPeriodKey, string> = {
  d1: '#6366f1',
  d7: '#f59e0b',
  d30: '#10b981',
}

/**
 * 留存口径说明（页面顶部强制展示，Mock 端也以此下发 definition 字段）。
 * 口径为全站唯一定义：留存分析、用户分析（分群的留存指标）、数据总览引用同一段文案。
 */
export const RETENTION_DEFINITION = [
  'N 日留存率 = 分母：cohort 日（D0）当日新增用户数；分子：D0 新增用户中在第 D+N 个自然日有 ≥ 1 次有效播放（时长 ≥ 5s，过滤误触）的人数。',
  '自然日按 0 点切分（时区 Asia/Shanghai）；数据 T+1 产出：cohort 日 + N 天的播放数据在次日 06:00 后才可用，未成熟的 cohort 显示「—」而非 0。',
  '顶部留存指标卡取每个周期最新可计算的 cohort（不随时间范围筛选变化）；矩阵与曲线随时间范围（即新增日期区间）变化。',
].join('')

// ---------- 数据质量监控 ----------

/** 问题类型选项（顺序即展示顺序） */
export const QUALITY_TYPE_OPTIONS: Array<{ label: string; value: QualityIssueType | 'all' }> = [
  { label: '全部类型', value: 'all' },
  { label: '缺失事件', value: 'missing' },
  { label: '重复事件', value: 'duplicate' },
  { label: '异常播放', value: 'abnormal' },
  { label: '延迟数据', value: 'delayed' },
]

/** 问题类型 -> 展示文案 */
export const QUALITY_TYPE_LABELS: Record<QualityIssueType, string> = {
  missing: '缺失事件',
  duplicate: '重复事件',
  abnormal: '异常播放',
  delayed: '延迟数据',
}

/** 问题级别 -> 展示配置（danger 级别行高亮） */
export const QUALITY_LEVEL_META: Record<QualityIssueLevel, { label: string; tagType: 'danger' | 'warning' }> = {
  danger: { label: '严重', tagType: 'danger' },
  warning: { label: '警告', tagType: 'warning' },
}

/** 数据质量口径说明（页面顶部展示，Mock 端也以此下发 definition 字段） */
export const QUALITY_DEFINITION = [
  '健康分 = 100 − 缺失/重复/异常/延迟四类问题的加权扣分（异常播放权重最高），低于 90 分判定为不健康。',
  '缺失事件 = 应上报但未上报的埋点事件数（按事件模板比对）；重复事件 = 同一会话内重复上报的事件数；异常播放 = 疑似刷量或异常会话的播放记录数（单用户单日播放 > 2000 次等规则）；延迟数据 = 未在预计时间产出的指标数。',
  '质量数据按单日核查（T+1：当日质量在次日 06:00 后可查），页面默认展示昨天。',
].join('')
