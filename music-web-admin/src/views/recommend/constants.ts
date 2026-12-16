/**
 * 推荐管理模块常量
 * 所有可配置项集中于此：状态语义映射、筛选选项、权限点、阈值。
 * 组件只引用常量，不散落字面量；标签颜色语义与项目其他模块保持一致。
 */

import type {
  ABExperiment,
  BWObjectType,
  BWType,
  CoreMetricKey,
  EffectMetricKey,
  ExperimentStatus,
  GrayDimension,
  GrayStatus,
  RecommendSource,
  SlotContentType,
  Strategy,
  StrategyStatus,
  StrategyType,
  VersionStatus,
} from './types'

// ---------- 权限点 ----------

/** 推荐管理权限点（mock rolePermissions / 后端权限标识保持一致） */
export const RECOMMEND_PERMS = {
  view: 'recommend:view',
  /** 策略/运营位/黑白名单/冷启动的写操作 */
  operate: 'recommend:operate',
  /** 发布/灰度/回滚/实验操作（敏感操作，二次确认后执行） */
  publish: 'recommend:publish',
  /** 推荐结果与评估报告导出 */
  export: 'recommend:export',
} as const

// ---------- 策略 ----------

export const STRATEGY_TYPE_META: Record<
  StrategyType,
  { label: string; tag: 'primary' | 'success' | 'warning' | 'info' | 'danger' }
> = {
  rule: { label: '规则策略', tag: 'primary' },
  collaborative: { label: '协同过滤', tag: 'success' },
  content: { label: '内容标签', tag: 'warning' },
  popular: { label: '热门热度', tag: 'danger' },
  hybrid: { label: '混合召回', tag: 'info' },
}

export const STRATEGY_STATUS_META: Record<
  StrategyStatus,
  { label: string; tag: 'success' | 'info' | 'warning' }
> = {
  enabled: { label: '已启用', tag: 'success' },
  disabled: { label: '已停用', tag: 'info' },
  draft: { label: '草稿', tag: 'warning' },
}

export const GRAY_STATUS_META: Record<
  GrayStatus,
  { label: string; tag: 'success' | 'info' | 'warning' | 'danger' }
> = {
  none: { label: '未灰度', tag: 'info' },
  graying: { label: '灰度中', tag: 'warning' },
  paused: { label: '灰度暂停', tag: 'danger' },
  full: { label: '已全量', tag: 'success' },
}

export const VERSION_STATUS_META: Record<
  VersionStatus,
  { label: string; tag: 'success' | 'primary' | 'warning' | 'info' }
> = {
  current: { label: '当前版本', tag: 'success' },
  published: { label: '历史生效', tag: 'primary' },
  draft: { label: '草稿', tag: 'warning' },
  archived: { label: '已归档', tag: 'info' },
}

/** 策略类型选项（表单/筛选） */
export const STRATEGY_TYPE_OPTIONS = (Object.keys(STRATEGY_TYPE_META) as StrategyType[]).map(
  (value) => ({
    value,
    label: STRATEGY_TYPE_META[value].label,
  }),
)

/** 策略状态选项 */
export const STRATEGY_STATUS_OPTIONS = (Object.keys(STRATEGY_STATUS_META) as StrategyStatus[]).map(
  (value) => ({
    value,
    label: STRATEGY_STATUS_META[value].label,
  }),
)

/** 推荐场景选项（策略适用场景 / 推荐结果筛选 / 运营位位置共用） */
export const RECOMMEND_SCENES = [
  '首页信息流',
  '播放页相关推荐',
  '搜索页推荐',
  '歌单详情页推荐',
] as const

// ---------- 权重配置 ----------

/**
 * 权重特征项（可配置的打分特征）。
 * 权重校验规则：全部为 0（无有效特征）或总和超过 100 时视为异常，禁止发布。
 */
export const WEIGHT_FEATURE_DEFS: Array<{ key: string; label: string }> = [
  { key: 'relevance', label: '内容相关性' },
  { key: 'preference', label: '用户偏好' },
  { key: 'freshness', label: '新鲜度' },
  { key: 'popularity', label: '热度' },
  { key: 'quality', label: '质量分' },
  { key: 'diversity', label: '多样性' },
]

/** 权重总和上限 */
export const WEIGHT_TOTAL_LIMIT = 100

// ---------- 运营位 ----------

export const SLOT_CONTENT_META: Record<
  SlotContentType,
  { label: string; tag: 'primary' | 'success' | 'warning' | 'info' }
> = {
  song: { label: '歌曲', tag: 'primary' },
  album: { label: '专辑', tag: 'success' },
  playlist: { label: '歌单', tag: 'warning' },
  banner: { label: 'Banner', tag: 'info' },
}

/** 运营位位置选项 */
export const SLOT_POSITIONS = ['首页 Banner', '首页弹窗', '播放页底部', '歌单页顶部'] as const

export const SLOT_CONTENT_OPTIONS = (Object.keys(SLOT_CONTENT_META) as SlotContentType[]).map(
  (value) => ({
    value,
    label: SLOT_CONTENT_META[value].label,
  }),
)

// ---------- 推荐结果 ----------

export const RECOMMEND_SOURCE_META: Record<
  RecommendSource,
  { label: string; tag: 'primary' | 'success' | 'warning' | 'info' }
> = {
  strategy: { label: '策略推荐', tag: 'primary' },
  slot: { label: '运营位', tag: 'warning' },
  'cold-start': { label: '冷启动', tag: 'info' },
  hot: { label: '热门兜底', tag: 'success' },
}

export const RECOMMEND_SOURCE_OPTIONS = (
  Object.keys(RECOMMEND_SOURCE_META) as RecommendSource[]
).map((value) => ({
  value,
  label: RECOMMEND_SOURCE_META[value].label,
}))

// ---------- 灰度发布 ----------

export const GRAY_DIMENSION_META: Record<GrayDimension, { label: string; hint: string }> = {
  ratio: { label: '按比例', hint: '按用户 ID 哈希取模，比例内用户进入灰度' },
  segment: { label: '按分群', hint: '指定用户分群（如"新注册 7 日内"）进入灰度' },
  user: { label: '按用户 ID', hint: '指定用户 ID 白名单进入灰度，多个用换行分隔' },
  region: { label: '按地区', hint: '指定省份/城市进入灰度，多个用换行分隔' },
}

// ---------- A/B 实验 ----------

export const EXPERIMENT_STATUS_META: Record<
  ExperimentStatus,
  { label: string; tag: 'success' | 'warning' | 'info' | 'primary' }
> = {
  draft: { label: '未开始', tag: 'info' },
  running: { label: '进行中', tag: 'success' },
  paused: { label: '已暂停', tag: 'warning' },
  finished: { label: '已结束', tag: 'primary' },
}

export const CORE_METRIC_META: Record<CoreMetricKey, { label: string; caliber: string }> = {
  ctr: { label: '点击率', caliber: '点击次数 / 曝光次数' },
  playComplete: { label: '播放完成率', caliber: '完整播放次数 / 播放次数' },
  favorite: { label: '收藏率', caliber: '收藏次数 / 曝光次数' },
  retention: { label: '次日留存', caliber: '次日回访用户 / 当日曝光用户' },
}

// ---------- 效果评估 ----------

export const EFFECT_METRIC_META: Record<
  EffectMetricKey,
  { label: string; unit: '次' | '%'; caliber: string }
> = {
  exposure: { label: '曝光量', unit: '次', caliber: '推荐内容进入用户可见区域的次数' },
  click: { label: '点击量', unit: '次', caliber: '曝光后用户点击的次数' },
  playComplete: { label: '播放完成率', unit: '%', caliber: '完整播放次数 / 播放开始次数' },
  favorite: { label: '收藏率', unit: '%', caliber: '收藏次数 / 曝光次数' },
  negative: { label: '负反馈率', unit: '%', caliber: '负反馈（不感兴趣/举报）次数 / 曝光次数' },
}

export const EFFECT_METRIC_KEYS = Object.keys(EFFECT_METRIC_META) as EffectMetricKey[]

/** 用户分群选项（效果评估筛选） */
export const USER_SEGMENT_OPTIONS = [
  '全部用户',
  '新注册 7 日内',
  '活跃用户（月）',
  '沉睡用户（30 日未活跃）',
] as const

// ---------- 黑白名单 ----------

export const BW_TYPE_META: Record<BWType, { label: string; tag: 'danger' | 'success' }> = {
  black: { label: '黑名单', tag: 'danger' },
  white: { label: '白名单', tag: 'success' },
}

export const BW_OBJECT_TYPE_META: Record<BWObjectType, { label: string }> = {
  content: { label: '内容' },
  user: { label: '用户' },
  tag: { label: '标签' },
  category: { label: '分类' },
}

export const BW_OBJECT_TYPE_OPTIONS = (Object.keys(BW_OBJECT_TYPE_META) as BWObjectType[]).map(
  (value) => ({
    value,
    label: BW_OBJECT_TYPE_META[value].label,
  }),
)

/** 名单生效范围选项（"*" 为全部场景） */
export const BW_SCOPE_OPTIONS = ['*', ...RECOMMEND_SCENES] as ReadonlyArray<string>

// ---------- 冷启动 ----------

/** 冷启动探索比例上限（超过视为配置异常，禁止发布） */
export const COLD_START_EXPLORE_LIMIT = 30

// ---------- 实验辅助 ----------

/** 判断实验是否可采纳优胜（已结束且有结果） */
export function canAdopt(experiment: ABExperiment): boolean {
  return (
    experiment.status === 'finished' && experiment.results !== null && experiment.results.length > 0
  )
}

/** 策略是否处于"可发布"状态（草稿且有参数才可发布；权重异常在发布前单独校验） */
export function canPublish(strategy: Strategy): boolean {
  return (
    strategy.status !== 'enabled' ||
    strategy.grayStatus === 'none' ||
    strategy.grayStatus === 'full'
  )
}
